// Friend streaks: thin client for the database functions.
const URL_ = 'https://dxqzmtuhgemhysvrznsd.supabase.co';
const KEY = 'sb_publishable_ZD_tnHzgq6JcPJgrNliWyQ_spRJkhZq'; // public by design

async function rpc(fn, args) {
  const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(body);
  return body ? JSON.parse(body) : null;
}

export function newIdentity() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return { id: crypto.randomUUID(), secret: [...bytes].map(b => b.toString(16).padStart(2, '0')).join('') };
}

const who = f => ({ p_id: f.id, p_secret: f.secret });
export const join = (f, name) => rpc('join_streaks', { ...who(f), p_name: name, p_offset: -new Date().getTimezoneOffset() });
export const setDay = (f, day, status) => rpc('set_day', { ...who(f), p_day: day, p_status: status });
export const createInvite = f => rpc('create_invite', who(f));
export const acceptInvite = (f, code) => rpc('accept_invite', { ...who(f), p_code: code });
export const myStreaks = f => rpc('my_streaks', who(f));
export const removePair = (f, pair) => rpc('remove_pair', { ...who(f), p_pair: pair });
export const leave = f => rpc('leave_streaks', who(f));
