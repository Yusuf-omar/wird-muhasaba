import * as L from './logic.js';
import * as F from './friends.js';
import { makeCard } from './card.js';

const KEY = 'wird.v1';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const load = () => { try { return L.sanitize(JSON.parse(localStorage.getItem(KEY))); } catch { return L.sanitize(null); } };
let state = load();
let today = L.iso(new Date());
let week = L.weekStart(today);
let selected = today;
let pairs = null;
let friendError = '';

const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { toast('تعذّر الحفظ على هذا الجهاز'); }
};
const toast = msg => {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 3500);
};
const dayOf = d => state.days[d] || L.emptyDay();
const fmt = (d, opts, cal = 'gregory') => new Intl.DateTimeFormat(`ar-EG-u-ca-${cal}-nu-latn`, opts).format(L.parse(d));
const range = () => `من: ${fmt(week, { day: 'numeric', month: 'long' })} إلى: ${fmt(L.addDays(week, 6), { day: 'numeric', month: 'long', year: 'numeric' })}`;
const hijri = () => {
  const o = { day: 'numeric', month: 'long', year: 'numeric' };
  return `${fmt(week, o, 'islamic-umalqura')} – ${fmt(L.addDays(week, 6), o, 'islamic-umalqura')}`;
};

// ---------- rendering ----------
function box(d, k, v, on, label) {
  return `<button class="box${on ? ' on' : ''}" data-act="tick" data-d="${d}" data-k="${k}" data-v="${v}"
    aria-pressed="${on}" aria-label="${label}" ${d > today ? 'disabled' : ''}></button>`;
}

function renderSheet() {
  const rows = L.weekDates(week).map((d, i) => {
    const day = dayOf(d);
    const cells = L.PRAYERS.map(([k, n]) => {
      if (day.x[k]) return `<td colspan="2" class="excused">عذر</td>`;
      const where = `${n} ${L.DAY_NAMES[i]}`;
      const mosque = `<td>${box(d, k, 'm', day.p[k] === 'm', `${where} مسجد`)}</td>`;
      const home = k === 'dhuhr' && L.isFriday(d)
        ? `<td class="jumua">${day.p[k] === 'h' ? 'ظهرًا<br>في البيت ✓' : 'صلاة<br>الجمعة'}</td>`
        : `<td>${box(d, k, 'h', day.p[k] === 'h', `${where} بيت`)}</td>`;
      return mosque + home;
    }).join('');
    const extra = ['am', 'pm'].map(k => day.x[k] ? '<td class="excused">عذر</td>'
      : `<td>${box(d, k, '1', day[k], `${k === 'am' ? 'أذكار الصباح' : 'أذكار المساء'} ${L.DAY_NAMES[i]}`)}</td>`).join('');
    const q = day.x.q ? '<td class="excused">عذر</td>'
      : `<td><input class="pages" type="number" inputmode="numeric" min="0" max="604" data-d="${d}" value="${day.q || ''}"
          aria-label="صفحات ${L.DAY_NAMES[i]}" ${d > today ? 'disabled' : ''}></td>`;
    return `<tr class="${d === today ? 'today' : ''}"><th><button class="dayname" data-act="select" data-d="${d}">${L.DAY_NAMES[i]}</button></th>${cells}${extra}${q}</tr>`;
  }).join('');
  $('#sheet').innerHTML = `<table>
    <thead>
      <tr><th rowspan="3">📅 اليوم</th><th colspan="10">🕌 الصلوات الخمس</th><th rowspan="3">🌅<br>أذكار<br>الصباح</th>
        <th rowspan="3">🌙<br>أذكار<br>المساء</th><th rowspan="3">📖<br>ورد القرآن الكريم<small>عدد الصفحات</small></th></tr>
      <tr>${L.PRAYERS.map(([, n]) => `<th colspan="2" class="pname">${n}</th>`).join('')}</tr>
      <tr>${L.PRAYERS.map(() => '<th class="mosque">مسجد</th><th class="home">بيت</th>').join('')}</tr>
    </thead><tbody>${rows}</tbody></table>`;
}

function renderDay() {
  const d = selected, day = dayOf(d), i = (L.parse(d).getDay() + 6) % 7;
  const locked = d > today ? 'disabled' : '';
  const chip = (k, v, on, text) => `<button class="chip ${v === 'h' ? 'home' : ''}${on ? ' on' : ''}" data-act="tick"
    data-d="${d}" data-k="${k}" data-v="${v}" aria-pressed="${on}" ${locked || (day.x[k] ? 'disabled' : '')}>${text}</button>`;
  const excuse = k => `<button class="excuse${day.x[k] ? ' on' : ''}" data-act="excuse" data-d="${d}" data-k="${k}" aria-pressed="${!!day.x[k]}" ${locked}>عذر</button>`;
  const row = (title, controls, k) => `<div class="item${day.x[k] ? ' off' : ''}"><b>${title}</b><span>${controls}</span>${excuse(k)}</div>`;
  const all = L.ALL_ITEMS.every(k => day.x[k]);
  $('#day').innerHTML = `
    <div class="tabs">${L.weekDates(week).map((x, n) => `<button class="tab${x === d ? ' on' : ''}${L.dayStatus(state.days[x]) === 1 ? ' done' : ''}"
      data-act="select" data-d="${x}">${L.DAY_NAMES[n]}<small>${L.parse(x).getDate()}</small></button>`).join('')}</div>
    <h2>${L.DAY_NAMES[i]} ${fmt(d, { day: 'numeric', month: 'long' })}</h2>
    ${d > today ? '<p class="hint">لم يأتِ هذا اليوم بعد.</p>' : ''}
    ${L.PRAYERS.map(([k, n]) => {
      const fri = k === 'dhuhr' && L.isFriday(d);
      return row(fri ? 'الجمعة' : n, chip(k, 'm', day.p[k] === 'm', fri ? 'صلاة الجمعة' : 'مسجد') + chip(k, 'h', day.p[k] === 'h', fri ? 'ظهرًا في البيت' : 'بيت'), k);
    }).join('')}
    ${row('أذكار الصباح', chip('am', '1', day.am, 'تم'), 'am')}
    ${row('أذكار المساء', chip('pm', '1', day.pm, 'تم'), 'pm')}
    ${row('ورد القرآن', `<input class="pages" type="number" inputmode="numeric" min="0" max="604" placeholder="عدد الصفحات" data-d="${d}" value="${day.q || ''}" ${locked || (day.x.q ? 'disabled' : '')}>`, 'q')}
    <button class="wide" data-act="excuse-day" data-d="${d}" ${locked}>${all ? 'إلغاء عذر اليوم' : 'يوم عذر كامل'}</button>`;
}

function renderReview() {
  const s = L.weekScore(state.days, week);
  const last = L.weekScore(state.days, L.addDays(week, -7));
  const pct = x => x.prayerMax ? Math.round(100 * x.prayers / x.prayerMax) : 0;
  const diff = pct(s) - pct(last);
  const weeks = [7, 6, 5, 4, 3, 2, 1, 0].map(n => L.addDays(week, -7 * n));
  $('#review').innerHTML = `
    <h2>🗓️ مراجعة أسبوعية</h2>
    <div class="stats">
      <div><b>تقييم الصلاة</b><span>مسجد ${s.mosque} · بيت ${s.home}</span><strong dir="ltr">${s.prayers} / ${s.prayerMax}</strong></div>
      <div><b>تقييم الأذكار</b><span>الصباح ${s.am} · المساء ${s.pm}</span><strong dir="ltr">${s.adhkar} / ${s.adhkarMax}</strong></div>
      <div><b>تقييم ورد القرآن</b><span>عدد الصفحات</span><strong>${s.pages}</strong></div>
      <div><b>🔥 أيام متتالية</b><span>الصلوات الخمس</span><strong>${L.personalStreak(state.days)}</strong></div>
    </div>
    <p class="hint">مقارنة بالأسبوع السابق: <span dir="ltr">${diff > 0 ? '+' : ''}${diff}%</span></p>
    <div class="chart" dir="ltr">${weeks.map(w => {
      const v = pct(L.weekScore(state.days, w));
      return `<div title="${w}: ${v}%"><i style="height:${v}%"></i><small>${L.parse(w).getDate()}/${L.parse(w).getMonth() + 1}</small></div>`;
    }).join('')}</div>`;
}

function renderFriends() {
  const list = !state.friend ? '' : pairs === null ? '<p class="hint">جارٍ التحميل…</p>'
    : pairs.length === 0 ? '<p class="hint">لا يوجد أصدقاء بعد. أرسل دعوة.</p>'
    : pairs.map(p => `<div class="friend"><strong>🔥 ${Number(p.streak)}</strong><b>${esc(p.friend)}</b>
        <span>${p.friend_done ? '✅ أتمّ يومه' : '⏳ بانتظاره'}</span>
        <button class="link" data-act="unfriend" data-id="${esc(p.pair_id)}">إزالة</button></div>`).join('');
  $('#friends').innerHTML = `<h2>🔥 سلسلة مع الأصدقاء</h2>
    <p class="hint">تزيد السلسلة عندما يتمّ كلاكما الصلوات الخمس. يرى صديقك اسمك والعدد وهل اكتمل يومك فقط.</p>
    ${friendError ? `<p class="error">${esc(friendError)}</p>` : ''}${list}
    <button class="wide primary" data-act="invite">ادعُ صديقًا</button>
    ${state.friend ? '<button class="link" data-act="leave">إيقاف السلاسل وحذف بياناتي من الخادم</button>' : ''}`;
}

function render() {
  document.documentElement.dataset.theme = state.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  $('#who').textContent = state.name ? `✍️ ${state.name}` : 'اكتب اسمك';
  $('#range').textContent = range();
  $('#hijri').textContent = hijri();
  const note = $('#notes');
  if (note !== document.activeElement) note.value = state.notes[week] || '';
  renderSheet(); renderDay(); renderReview(); renderFriends();
}

// ---------- friend sync ----------
let queue = Promise.resolve();
function sync(dates = [L.addDays(today, -1), today]) {
  const f = state.friend;
  if (!f) return queue;
  queue = queue.then(async () => {
    await F.join(f, state.name);
    for (const d of dates) await F.setDay(f, d, L.dayStatus(state.days[d]));
    pairs = await F.myStreaks(f);
    friendError = '';
  }).catch(() => { friendError = 'تعذّر الاتصال. ستُزامَن السلسلة لاحقًا.'; })
    .then(renderFriends);
  return queue;
}

function askName() {
  const n = (prompt('ما اسمك؟', state.name) || '').trim().slice(0, 30);
  if (n) { state.name = n; save(); render(); sync(); }
  return !!state.name;
}

async function ensureFriend() {
  if (!state.name && !askName()) return false;
  if (!state.friend) {
    const f = F.newIdentity();
    await F.join(f, state.name);
    state.friend = f; save();
  }
  await sync();
  return true;
}

// ---------- actions ----------
function mutate(d, fn) {
  const day = state.days[d] || L.emptyDay();
  const before = L.dayStatus(day);
  fn(day);
  state.days[d] = day;
  save(); render();
  if (before !== L.dayStatus(day) && d >= L.addDays(today, -1)) sync([d]);
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const actions = {
  tick: ({ d, k, v }) => mutate(d, day => {
    if (k === 'am' || k === 'pm') day[k] = !day[k];
    else if (day.p[k] === v) delete day.p[k];
    else day.p[k] = v;
  }),
  excuse: ({ d, k }) => mutate(d, day => { if (day.x[k]) delete day.x[k]; else day.x[k] = true; }),
  'excuse-day': ({ d }) => mutate(d, day => {
    const all = L.ALL_ITEMS.every(k => day.x[k]);
    day.x = all ? {} : Object.fromEntries(L.ALL_ITEMS.map(k => [k, true]));
  }),
  select: ({ d }) => { selected = d; renderDay(); $('#day').classList.add('open'); if (innerWidth > 900) $('#day').scrollIntoView({ behavior: 'smooth' }); },
  week: ({ n }) => {
    week = L.addDays(week, 7 * Number(n));
    selected = week === L.weekStart(today) ? today : week;
    render();
  },
  name: askName,
  theme: () => { state.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; save(); render(); },
  print: () => print(),
  async card() {
    if (!state.name && !askName()) return;
    const blob = await makeCard({ name: state.name, range: range(), score: L.weekScore(state.days, week), streak: L.personalStreak(state.days) });
    const file = new File([blob], 'wird.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => {});
    else download(blob, 'wird.png');
  },
  async invite() {
    try {
      if (!(await ensureFriend())) return;
      const code = await F.createInvite(state.friend);
      const url = `${location.origin}${location.pathname}#invite=${code}`;
      $('#invite-link').value = url;
      $('#invite-wa').href = `https://wa.me/?text=${encodeURIComponent(`انضم إليّ في سلسلة ورد المحاسبة 🔥\n${url}`)}`;
      $('#invite-box').showModal();
    } catch { toast('تعذّر إنشاء الدعوة، تحقّق من الاتصال'); }
  },
  async copy() {
    try { await navigator.clipboard.writeText($('#invite-link').value); toast('تم نسخ الرابط'); }
    catch { $('#invite-link').select(); }
  },
  async unfriend({ id }) {
    if (!confirm('إزالة هذه السلسلة؟ ستُحذف عندكما معًا.')) return;
    try { await F.removePair(state.friend, id); await sync(); } catch { toast('تعذّرت الإزالة'); }
  },
  async leave() {
    if (!confirm('ستُحذف كل سلاسلك مع أصدقائك من الخادم. متابعة؟')) return;
    try { await F.leave(state.friend); state.friend = null; pairs = null; save(); render(); }
    catch { toast('تعذّر الحذف، حاول لاحقًا'); }
  },
  export: () => download(new Blob([JSON.stringify(state)], { type: 'application/json' }), `wird-backup-${today}.json`),
  reminder() {
    const t = $('#remind-at').value || '21:00';
    const stamp = `${today.replaceAll('-', '')}T${t.replace(':', '')}00`;
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//wird//AR', 'BEGIN:VEVENT', `UID:${crypto.randomUUID()}`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${stamp}`, 'DURATION:PT10M', 'RRULE:FREQ=DAILY',
      'SUMMARY:ورد المحاسبة اليومي', `DESCRIPTION:${location.origin}${location.pathname}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:ورد المحاسبة', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
    download(new Blob([ics], { type: 'text/calendar' }), 'wird-reminder.ics');
  },
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) actions[el.dataset.act]?.(el.dataset);
});

// Typing must not redraw the field being typed in.
document.addEventListener('input', e => {
  if (e.target.matches('.pages')) {
    const d = e.target.dataset.d;
    const day = state.days[d] || L.emptyDay();
    day.q = Math.min(604, Math.max(0, Math.floor(Number(e.target.value)) || 0));
    state.days[d] = day;
    document.querySelectorAll(`.pages[data-d="${d}"]`).forEach(x => { if (x !== e.target) x.value = day.q || ''; });
    save(); renderReview();
  } else if (e.target.id === 'notes') {
    state.notes[week] = e.target.value.slice(0, 2000); save();
  }
});

$('#import').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    if (!raw?.days) throw new Error('not a backup');
    if (!confirm('سيحلّ محتوى النسخة محلّ البيانات الحالية. متابعة؟')) return;
    state = L.sanitize(raw); pairs = null; save(); render(); sync();
    toast('تمت الاستعادة');
  } catch { toast('الملف ليس نسخة احتياطية صالحة'); }
});

async function handleInvite() {
  const code = location.hash.match(/^#invite=([0-9a-f-]{36})$/)?.[1];
  if (!code) return;
  history.replaceState(null, '', location.pathname);
  if (!confirm('وصلتك دعوة لسلسلة مع صديق. هل تقبلها؟\nسيرى اسمك وهل أتممت يومك فقط.')) return;
  try {
    if (!(await ensureFriend())) return;
    const result = await F.acceptInvite(state.friend, code);
    toast({ ok: 'تمت إضافة الصديق 🔥', self: 'هذه دعوتك أنت', already: 'أنتما صديقان بالفعل', used: 'استُخدمت هذه الدعوة من قبل', invalid: 'الدعوة غير صالحة' }[result]);
    await sync();
  } catch { toast('تعذّر قبول الدعوة، افتح الرابط مرة أخرى'); }
}

// Keep "today" right if the page stays open overnight.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const now = L.iso(new Date());
  if (now !== today) { today = now; week = L.weekStart(now); selected = now; render(); }
  sync();
});
addEventListener('online', () => sync());
addEventListener('hashchange', handleInvite);
addEventListener('storage', e => { if (e.key === KEY) { state = load(); render(); } });

render();
sync().then(handleInvite);
