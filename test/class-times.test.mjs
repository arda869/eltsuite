// The days and times of a class as series in the calendar (src/lib/classTimes.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
const out = await build({ stdin: { contents: "export * from './src/lib/classTimes'; export { eachTime } from './src/lib/repeat';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' }, bundle: true, write: false, format: 'cjs', platform: 'node' });
const m = { exports: {} }; new Function('module', 'exports', 'require', out.outputFiles[0].text)(m, m.exports, createRequire(import.meta.url));
const { seriesOf, pickDay, split, hasTimes, sessionsFor, startTimes, eachTime } = m.exports;
const tz = 'Europe/London', now = Date.UTC(2027, 0, 14, 10, 20); // a Thursday
const base = { days: [], time: '18:00', mins: 90, each: null, online: false, place: ' Room 4 ' };
const iso = (t) => new Date(t).toISOString().slice(0, 16);
const times = (s, n) => { const l = []; eachTime(s, s.tz, (i, t) => { l.push(iso(t)); return l.length < n; }); return l; };

test('two days at one time are one series, from the next of them', () => {
  const [s, ...more] = seriesOf({ ...base, days: [1, 3] }, { tz, now });
  assert.equal(more.length, 0); assert.deepEqual(s.repeat, { freq: 'week', every: 1, days: [1, 3], end: 'never' });
  assert.deepEqual(times(s, 3), ['2027-01-18T18:00', '2027-01-20T18:00', '2027-01-25T18:00']);
});
test('today counts while its time is still to come, not after', () => {
  assert.equal(iso(seriesOf({ ...base, days: [4] }, { tz, now })[0].start), '2027-01-14T18:00');
  assert.equal(iso(seriesOf({ ...base, days: [4], time: '09:00' }, { tz, now })[0].start), '2027-01-21T09:00');
  assert.equal(iso(seriesOf({ ...base, days: [2, 4], time: '09:00' }, { tz, now })[0].start), '2027-01-19T09:00');
  assert.equal(iso(seriesOf({ ...base, days: [4], time: '09:00' }, { tz, now, from: '2027-01-14' })[0].start), '2027-01-14T09:00', 'a first day the teacher chose stays');
});
test('another time on one day is a series of its own, and days that share a time share a series', () => {
  let t = split({ ...base, days: [1, 3, 5] }); t = { ...t, each: { ...t.each, 5: { time: '10:00', mins: 60 } } };
  const list = seriesOf(t, { tz, now });
  assert.deepEqual(list.map((s) => [iso(s.start), s.mins, s.repeat.days]), [['2027-01-15T10:00', 60, [5]], ['2027-01-18T18:00', 90, [1, 3]]]);
});
test('a first and a last day, and a last day too early', () => {
  const [s] = seriesOf({ ...base, days: [1] }, { tz, now, from: '2027-03-22', until: '2027-04-05' });
  assert.deepEqual(times(s, 9), ['2027-03-22T18:00', '2027-03-29T17:00', '2027-04-05T17:00'], 'the same time on the clock when the clocks change');
  assert.deepEqual(seriesOf({ ...base, days: [1] }, { tz, now, until: '2027-01-15' }), []);
});
test('days go in and out', () => {
  let t = pickDay(pickDay(base, 0), 2); assert.deepEqual(t.days, [2, 0], 'a week begins on its Monday');
  t = split(t); t = { ...t, each: { ...t.each, 2: { time: '', mins: 45 } } }; assert.equal(hasTimes(t), false);
  t = pickDay(t, 2); assert.deepEqual([t.days, t.each, t.time], [[0], null, '18:00'], 'with one day left there is one time');
  assert.deepEqual(pickDay(split(pickDay(pickDay(base, 1), 3)), 5).each[5], { time: '18:00', mins: 90 }, 'a new day starts with the time the others have');
});
test('what is saved is a session of the class as the calendar makes it', () => {
  const t = { ...base, days: [1] }, [s] = sessionsFor(seriesOf(t, { tz, now }), { id: 'c', name: 'A2' }, { uid: 'u', name: 'Arda' }, t);
  assert.deepEqual({ ...s, at: 0, start: 0 }, { start: 0, mins: 90, tz, repeat: { freq: 'week', every: 1, days: [1], end: 'never' }, owner: 'u', ownerName: 'Arda', kind: 'class', title: 'A2', classId: 'c', itemId: null, weeks: 1, skip: [], online: false, video: null, place: 'Room 4', attendees: [], names: {}, live: null, at: 0 });
  assert.ok(!('place' in sessionsFor(seriesOf(t, { tz, now }), { id: 'c', name: 'A2' }, { uid: 'u', name: 'A' }, { ...t, online: true })[0]));
});
test('a new class remembers the length and where, never the days, the time or the room', () => {
  const kept = {}; globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
  m.exports.keepTimes({ ...base, days: [1] }); assert.deepEqual(startTimes(), { days: [], time: '', mins: 90, each: null, online: false, place: '' });
});
