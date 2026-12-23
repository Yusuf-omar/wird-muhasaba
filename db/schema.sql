-- Friend streaks. Only "day complete / paused" is ever stored; no prayer details.
-- Tables are closed to the API; all access goes through the functions below.

create table public.members (
  id uuid primary key,
  secret_hash bytea not null,
  name text not null check (char_length(name) between 1 and 30),
  utc_offset int not null default 0 check (utc_offset between -840 and 840),
  created_at timestamptz not null default now()
);

create table public.pairs (
  id uuid primary key default gen_random_uuid(),
  code uuid not null unique default gen_random_uuid(),
  inviter uuid not null references public.members on delete cascade,
  invitee uuid references public.members on delete cascade,
  start_day date,
  created_at timestamptz not null default now(),
  check (inviter is distinct from invitee)
);
create unique index pairs_once on public.pairs (least(inviter, invitee), greatest(inviter, invitee))
  where invitee is not null;
create index pairs_inviter on public.pairs (inviter);
create index pairs_invitee on public.pairs (invitee);

-- status 1 = day complete, 2 = paused. No row = not completed.
create table public.days (
  member uuid not null references public.members on delete cascade,
  day date not null,
  status smallint not null check (status in (1, 2)),
  primary key (member, day)
);

alter table public.members enable row level security;
alter table public.pairs enable row level security;
alter table public.days enable row level security;
revoke all on public.members, public.pairs, public.days from anon, authenticated;

create schema if not exists private;

create function private.auth(p_id uuid, p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.members m where m.id = p_id
                 and m.secret_hash = sha256(convert_to(p_secret, 'UTF8'))) then
    raise exception 'unauthorized';
  end if;
end $$;

create function private.local_now(p_offset int) returns timestamp
language sql stable set search_path = '' as $$
  select (now() at time zone 'utc') + make_interval(mins => p_offset)
$$;

-- A day stays open until 12:00 on the following day, in the member's own time.
create function private.is_closed(p_day date, p_offset int) returns boolean
language sql stable set search_path = '' as $$
  select private.local_now(p_offset) >= (p_day + 1) + time '12:00'
$$;

create function private.streak(p_a uuid, p_b uuid, p_start date) returns int
language plpgsql security definer set search_path = '' as $$
declare
  off_a int; off_b int; d date; last_day date; sa int; sb int; n int := 0;
begin
  select utc_offset into off_a from public.members where id = p_a;
  select utc_offset into off_b from public.members where id = p_b;
  last_day := greatest(private.local_now(off_a)::date, private.local_now(off_b)::date);
  d := p_start;
  while d <= last_day loop
    sa := null; sb := null;
    select status into sa from public.days where member = p_a and day = d;
    select status into sb from public.days where member = p_b and day = d;
    if (sa is null and private.is_closed(d, off_a)) or (sb is null and private.is_closed(d, off_b)) then
      n := 0;
    elsif sa = 1 and sb = 1 then
      n := n + 1;
    end if;
    d := d + 1;
  end loop;
  return n;
end $$;

create function public.join_streaks(p_id uuid, p_secret text, p_name text, p_offset int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if char_length(coalesce(p_secret, '')) < 32 then raise exception 'weak secret'; end if;
  insert into public.members (id, secret_hash, name, utc_offset)
  values (p_id, sha256(convert_to(p_secret, 'UTF8')), btrim(p_name), p_offset)
  on conflict (id) do nothing;
  perform private.auth(p_id, p_secret);
  update public.members set name = btrim(p_name), utc_offset = p_offset where id = p_id;
end $$;

create function public.set_day(p_id uuid, p_secret text, p_day date, p_status int) returns void
language plpgsql security definer set search_path = '' as $$
declare off int;
begin
  perform private.auth(p_id, p_secret);
  select utc_offset into off from public.members where id = p_id;
  if p_day > private.local_now(off)::date or private.is_closed(p_day, off) then
    return; -- closed or future days are never changed
  end if;
  if p_status in (1, 2) then
    insert into public.days values (p_id, p_day, p_status)
    on conflict (member, day) do update set status = excluded.status;
  else
    delete from public.days where member = p_id and day = p_day;
  end if;
end $$;

create function public.create_invite(p_id uuid, p_secret text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  perform private.auth(p_id, p_secret);
  select code into c from public.pairs where inviter = p_id and invitee is null
    order by created_at desc limit 1;
  if c is null then
    insert into public.pairs (inviter) values (p_id) returning code into c;
  end if;
  return c;
end $$;

create function public.accept_invite(p_id uuid, p_secret text, p_code uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare p public.pairs; off int;
begin
  perform private.auth(p_id, p_secret);
  select * into p from public.pairs where code = p_code for update;
  if p.id is null then return 'invalid'; end if;
  if p.inviter = p_id then return 'self'; end if;
  if p.invitee = p_id then return 'already'; end if;
  if p.invitee is not null then return 'used'; end if;
  if exists (select 1 from public.pairs x where (x.inviter = p.inviter and x.invitee = p_id)
             or (x.inviter = p_id and x.invitee = p.inviter)) then
    return 'already';
  end if;
  select utc_offset into off from public.members where id = p_id;
  update public.pairs set invitee = p_id, start_day = private.local_now(off)::date where id = p.id;
  return 'ok';
end $$;

create function public.my_streaks(p_id uuid, p_secret text)
returns table (pair_id uuid, friend text, streak int, friend_done boolean)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.auth(p_id, p_secret);
  return query
    select p.id, m.name, private.streak(p.inviter, p.invitee, p.start_day),
      exists (select 1 from public.days d where d.member = m.id and d.status = 1
              and d.day = private.local_now(m.utc_offset)::date)
    from public.pairs p
    join public.members m on m.id = case when p.inviter = p_id then p.invitee else p.inviter end
    where p.inviter = p_id or p.invitee = p_id
    order by m.name;
end $$;

create function public.remove_pair(p_id uuid, p_secret text, p_pair uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.auth(p_id, p_secret);
  delete from public.pairs where id = p_pair and (inviter = p_id or invitee = p_id);
end $$;

create function public.leave_streaks(p_id uuid, p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.auth(p_id, p_secret);
  delete from public.members where id = p_id;
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function
  public.join_streaks(uuid, text, text, int), public.set_day(uuid, text, date, int),
  public.create_invite(uuid, text), public.accept_invite(uuid, text, uuid),
  public.my_streaks(uuid, text), public.remove_pair(uuid, text, uuid),
  public.leave_streaks(uuid, text) from public, authenticated;
grant execute on function
  public.join_streaks(uuid, text, text, int), public.set_day(uuid, text, date, int),
  public.create_invite(uuid, text), public.accept_invite(uuid, text, uuid),
  public.my_streaks(uuid, text), public.remove_pair(uuid, text, uuid),
  public.leave_streaks(uuid, text) to anon;
