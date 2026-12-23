// Pure rules: dates, scoring, streaks. No DOM, so it can be tested in Node.
export const PRAYERS = [['fajr', 'الفجر'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];
export const OTHERS = [['am', 'أذكار الصباح'], ['pm', 'أذكار المساء'], ['q', 'ورد القرآن']];
export const DAY_NAMES = ['الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'];
export const ALL_ITEMS = [...PRAYERS, ...OTHERS].map(([k]) => k);

export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const weekStart = s => addDays(s, -((parse(s).getDay() + 6) % 7));
export const weekDates = start => [0, 1, 2, 3, 4, 5, 6].map(i => addDays(start, i));
export const emptyDay = () => ({ p: {}, am: false, pm: false, q: 0, x: {} });
export const isFriday = s => parse(s).getDay() === 5;

// 1 = complete, 2 = paused (all five excused), 0 = not complete
export function dayStatus(day) {
  if (!day) return 0;
  if (PRAYERS.every(([k]) => day.x[k])) return 2;
  return PRAYERS.every(([k]) => day.p[k] || day.x[k]) ? 1 : 0;
}

export function weekScore(days, start) {
  const s = { mosque: 0, home: 0, prayers: 0, prayerMax: 35, am: 0, pm: 0, adhkar: 0, adhkarMax: 14, pages: 0 };
  for (const date of weekDates(start)) {
    const day = days[date] || emptyDay();
    for (const [k] of PRAYERS) {
      if (day.x[k]) s.prayerMax--;
      else if (day.p[k] === 'm') s.mosque++;
      else if (day.p[k] === 'h') s.home++;
    }
    for (const k of ['am', 'pm']) {
      if (day.x[k]) s.adhkarMax--;
      else if (day[k]) s[k]++;
    }
    if (!day.x.q) s.pages += day.q;
  }
  s.prayers = s.mosque + s.home;
  s.adhkar = s.am + s.pm;
  return s;
}

// Today, and yesterday until noon, are still open and do not break the streak.
export function personalStreak(days, now = new Date()) {
  const today = iso(now);
  const first = Object.keys(days).sort()[0];
  let n = 0;
  for (let d = today; first && d >= first; d = addDays(d, -1)) {
    const st = dayStatus(days[d]);
    const open = d === today || (d === addDays(today, -1) && now.getHours() < 12);
    if (st === 1) n++;
    else if (st === 0 && !open) break;
  }
  return n;
}

// Accept only the shapes we write ourselves (used for stored and imported data).
export function sanitize(raw) {
  const out = { name: '', days: {}, notes: {}, friend: null, theme: '' };
  if (!raw || typeof raw !== 'object') return out;
  if (typeof raw.name === 'string') out.name = raw.name.slice(0, 30);
  if (raw.theme === 'dark' || raw.theme === 'light') out.theme = raw.theme;
  for (const [date, v] of Object.entries(raw.days || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !v) continue;
    const day = emptyDay();
    for (const [k] of PRAYERS) if (v.p?.[k] === 'm' || v.p?.[k] === 'h') day.p[k] = v.p[k];
    day.am = v.am === true;
    day.pm = v.pm === true;
    day.q = Math.min(604, Math.max(0, Math.floor(Number(v.q)) || 0));
    for (const k of ALL_ITEMS) if (v.x?.[k] === true) day.x[k] = true;
    out.days[date] = day;
  }
  for (const [date, v] of Object.entries(raw.notes || {}))
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && typeof v === 'string') out.notes[date] = v.slice(0, 2000);
  const f = raw.friend;
  if (f && /^[0-9a-f-]{36}$/.test(f.id) && /^[0-9a-f]{64}$/.test(f.secret)) out.friend = { id: f.id, secret: f.secret };
  return out;
}
