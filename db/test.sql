\set ON_ERROR_STOP on
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  sa text := repeat('a', 40); sb text := repeat('b', 40);
  c uuid; r record; today date := (now() at time zone 'utc')::date;
begin
  perform public.join_streaks(a, sa, 'A', 0);
  perform public.join_streaks(b, sb, 'B', 0);
  begin
    perform public.join_streaks(a, sb, 'thief', 0);
    raise exception 'wrong secret accepted';
  exception when others then
    assert sqlerrm = 'unauthorized', sqlerrm;
  end;
  c := public.create_invite(a, sa);
  assert public.create_invite(a, sa) = c, 'pending invite reused';
  assert public.accept_invite(a, sa, c) = 'self';
  assert public.accept_invite(b, sb, c) = 'ok';
  assert public.accept_invite(b, sb, c) = 'already';

  perform public.set_day(a, sa, today, 1);
  select * into r from public.my_streaks(b, sb);
  assert r.streak = 0 and r.friend_done, 'one side only';
  perform public.set_day(b, sb, today, 1);
  select * into r from public.my_streaks(a, sa);
  assert r.streak = 1 and r.friend = 'B', 'both done';

  -- history: 3 good days, 1 paused, today good = 4
  update public.pairs set start_day = today - 4;
  delete from public.days;
  insert into public.days select m, today - g, case when g = 2 and m = a then 2 else 1 end
    from unnest(array[a, b]) m, generate_series(0, 4) g;
  select * into r from public.my_streaks(a, sa);
  assert r.streak = 4, 'paused day is neutral: ' || r.streak;

  -- a closed missed day resets
  delete from public.days where member = b and day = today - 3;
  select * into r from public.my_streaks(a, sa);
  assert r.streak = 2, 'miss resets: ' || r.streak;

  perform public.set_day(a, sa, today - 3, 1);
  perform public.set_day(a, sa, today + 1, 1);
  assert not exists (select 1 from public.days where day = today + 1), 'future ignored';

  perform public.leave_streaks(b, sb);
  assert not exists (select 1 from public.pairs), 'pairs cascade';
  raise notice 'ALL STREAK TESTS PASSED';
end $$;
