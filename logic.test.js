import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './logic.js';
const full = () => ({ ...L.emptyDay(), p: { fajr: 'm', dhuhr: 'h', asr: 'm', maghrib: 'm', isha: 'h' } });
const excused = () => ({ ...L.emptyDay(), x: Object.fromEntries(L.ALL_ITEMS.map(k => [k, true])) });

test('week starts Monday', () => {
  assert.equal(L.weekStart('2026-12-23'), '2026-12-21');
  assert.equal(L.weekStart('2026-12-27'), '2026-12-21');
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
});
test('excused items leave the totals', () => {
  const s = L.weekScore({ '2026-12-21': full(), '2026-12-22': excused() }, '2026-12-21');
  assert.deepEqual([s.prayers, s.mosque, s.home, s.prayerMax, s.adhkarMax], [5, 3, 2, 30, 12]);
});
test('streak: open days and excused days do not break it', () => {
  const days = { '2026-12-20': full(), '2026-12-21': excused(), '2026-12-22': full() };
  assert.equal(L.personalStreak(days, new Date(2026, 11, 23, 9)), 2);
  assert.equal(L.personalStreak(days, new Date(2026, 11, 24, 9)), 2);
  assert.equal(L.personalStreak(days, new Date(2026, 11, 24, 13)), 0);
  assert.equal(L.personalStreak({}, new Date()), 0);
});
test('sanitize drops unexpected data', () => {
  const s = L.sanitize({ name: 'x'.repeat(99), days: { bad: {}, '2026-12-21': { p: { fajr: '<b>' }, q: '-3' } }, friend: { id: 'a', secret: 'b' } });
  assert.equal(s.name.length, 30);
  assert.deepEqual(Object.keys(s.days), ['2026-12-21']);
  assert.deepEqual(s.days['2026-12-21'].p, {});
  assert.equal(s.days['2026-12-21'].q, 0);
  assert.equal(s.friend, null);
});
