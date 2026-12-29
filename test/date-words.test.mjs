// The date boxes: what is typed, what is shown, the one-tap choices and the month (src/lib/dateWords.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const out = await build({ entryPoints: [new URL('../src/lib/dateWords.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const today = '2026-12-29'; // a Tuesday
const read = (t, o = {}) => m.readDate(t, { today, ...o });

test('a date in words, with its year only when it could be mistaken', () => {
  assert.equal(m.dateWords('2027-01-02', today), 'Sat 2 January');
  assert.equal(m.dateWords('2026-01-02', today), 'Fri 2 January 2026');
  assert.equal(m.dateWords('2031-05-06', today), 'Tue 6 May 2031');
  assert.equal(m.dateSaid('2027-01-02'), 'Saturday 2 January 2027');
});
test('typed dates are read the ways people write them', () => {
  for (const t of ['2027-01-02', '2/1/2027', '02.01.2027', '2-1-27', '2/1', '2 January', '2 jan', '2nd Jan 2027', 'January 2, 2027', 'Sat 2 January', 'saturday 2 jan']) assert.equal(read(t), '2027-01-02', t);
  assert.equal(read('1/2/2027', { dayFirst: false }), '2027-01-02');
  assert.equal(read('13/1/2027', { dayFirst: false }), '2027-01-13');
  assert.deepEqual(['today', 'Tomorrow', 'friday', 'next Friday', 'tue'].map((t) => read(t)), ['2026-12-29', '2026-12-30', '2027-01-01', '2027-01-01', '2027-01-05']);
  assert.equal(read('29 feb'), '2028-02-29');
});
test('what is not a date is never guessed', () => {
  for (const t of ['', 'soon', '31 June', '31/2/2027', '2 mango', '2', '2027', '2027-13-01', 'ju 3 4 5']) assert.equal(read(t), '', t);
});
test('half a date is not taken while it is being typed', () => {
  for (const t of ['2/1', '2/1/20', '2/1/202', '2 jan', '2 january 20', '2027-01-0', 'fri', 'today']) assert.equal(read(t, { whole: true }), '', t);
  for (const t of ['2/1/2027', '2 jan 2027', '2027-01-02']) assert.equal(read(t, { whole: true }), '2027-01-02', t);
});
test('without a year it is the next one, unless that is past the last day allowed', () => {
  assert.equal(read('28 December'), '2027-12-28');
  assert.equal(read('28 December', { max: today }), '2026-12-28');
});
test('the words in the box are read back as the same date', () => {
  for (let n = -900; n < 900; n++) { const day = m.plusDays(today, n); assert.equal(read(m.dateWords(day, today)), day, m.dateWords(day, today)); }
});
test('one tap: Today, Tomorrow, the next Friday and the next lesson', () => {
  const next = new Date(2027, 0, 5, 18, 30).getTime();
  const days = (o) => m.quickDates({ today, ...o }).map((q) => [q.label, q.day]);
  assert.deepEqual(days({ next }), [['Today', today], ['Tomorrow', '2026-12-30'], ['Fri 1 January', '2027-01-01'], ['Next lesson', '2027-01-05']]);
  assert.deepEqual(m.quickDates({ today, next }).at(-1), { key: 'next', label: 'Next lesson', hint: 'Tue 5 January', day: '2027-01-05', at: next });
  assert.deepEqual(days({}).length, 3);
  // On a Friday, and the day before one, it is the Friday after.
  assert.equal(m.quickDates({ today: '2027-01-01' })[2].day, '2027-01-08');
  assert.equal(m.quickDates({ today: '2026-12-31' })[2].day, '2027-01-08');
  assert.deepEqual(days({ min: '2026-12-30', max: '2026-12-31' }), [['Tomorrow', '2026-12-30']]);
  assert.deepEqual(days({ kind: 'today' }), [['Today', today]]);
  assert.deepEqual(days({ kind: 'none', next }), []);
});
test('a month is six weeks from a Monday, and a month on keeps the day where it can', () => {
  const w = m.monthWeeks('2027-01-15');
  assert.deepEqual([w.length, w[0][0], w[0][4], w[5][6]], [6, '2026-12-28', '2027-01-01', '2027-02-07']);
  assert.equal(m.plusMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(m.plusMonths('2027-01-31', -2), '2026-11-30');
  assert.equal(m.plusMonths('2028-02-29', 12), '2029-02-28');
});
