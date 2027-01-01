// “Tell the class”: what changed in a class's times, in words its learners can read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

process.env.TZ = 'Europe/London';
const out = await build({ stdin: { contents: "export * from './src/lib/classNews'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const HOUR = 3600e3, NOW = +new Date('2027-03-01T09:00'), at = (s) => +new Date(s);
Date.now = () => NOW;
const t = (s, o = {}) => ({ start: at(s), end: at(s) + HOUR, online: false, place: '', tz: 'Europe/London', ...o });
/** The same clock time every n days. */
const every = (s, n, times, o) => Array.from({ length: times }, (_, i) => { const d = new Date(at(s)); d.setDate(d.getDate() + n * i); return t(d, o); });
const text = (was, now, again) => { const n = m.classNews(was, now, NOW + m.AHEAD, NOW); return n && m.newsText(n, again).split('\n').slice(1).join('\n'); };
const wed = '2027-03-17T18:00', on = (l, o) => l.map((x) => ({ ...x, ...o })), longer = (l) => l.map((x) => ({ ...x, end: x.end + HOUR / 2 }));
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };

test('one class: another time, another day, off, longer, online, in another room', () => {
  assert.equal(text([t(wed)], [t('2027-03-17T19:00')]), 'Our class on Wednesday 17 March is now at 19:00, not 18:00.');
  assert.equal(text([t(wed)], [t('2027-03-16T17:00')]), 'Our class on Wednesday 17 March has moved. It is now on Tuesday 16 March at 17:00.');
  assert.equal(text([t(wed, { place: 'Room 4' })], [t('2027-03-17T19:00', { place: 'Room 4' })]), 'Our class on Wednesday 17 March is now at 19:00, not 18:00.', 'the same room isn’t said');
  assert.equal(text([t(wed, { place: 'Room 4' })], [t('2027-03-16T17:00', { place: 'Room 4' })]), 'Our class on Wednesday 17 March has moved. It is now on Tuesday 16 March at 17:00. The place is Room 4.');
  assert.equal(text([t(wed)], []), 'There is no class on Wednesday 17 March at 18:00.');
  assert.equal(text([t(wed)], longer([t(wed)])), 'Our class on Wednesday 17 March now finishes at 19:30, not 19:00.');
  assert.equal(text([t(wed)], longer([t('2027-03-17T19:00')])), 'Our class on Wednesday 17 March is now at 19:00, not 18:00. It finishes at 20:30.');
  assert.equal(text([t(wed)], [t(wed, { online: true })]), 'Our class on Wednesday 17 March is now online.\nThis is London time.');
  assert.equal(text([t(wed, { online: true })], [t(wed, { place: 'Room 4' })]), 'Our class on Wednesday 17 March is now in person. The place is Room 4.');
  assert.equal(text([t(wed, { place: 'Room 4' })], [t(wed, { place: 'The library' })]), 'Our class on Wednesday 17 March is now in a new place: The library.');
  // Two on one day: the hour says which.
  assert.equal(text([t(wed), t('2027-03-17T10:00')], [t('2027-03-17T10:00'), t(wed, { place: 'Room 2' })]), 'Our class on Wednesday 17 March at 18:00 is now in a new place: Room 2.');
});

test('nothing to tell: the same times, what is over, and a change that was undone', () => {
  assert.equal(text([t(wed)], [t(wed)]), null);
  assert.equal(text([t('2027-02-24T18:00')], []), null);
});

test('a class every week: one short sentence, with the last date only when some weeks change', () => {
  const was = every(wed, 7, 12), later = every('2027-03-17T19:00', 7, 12);
  assert.equal(text(was, later), 'From Wednesday 17 March, our Wednesday classes start at 19:00, not 18:00.');
  assert.equal(text(on(was, { online: true }), on(later, { online: true })), 'From Wednesday 17 March, our Wednesday classes start at 19:00, not 18:00.\nThis is London time.');
  assert.equal(text(was, [...later.slice(0, 4), ...was.slice(4)]), 'From Wednesday 17 March to Wednesday 7 April, our Wednesday classes start at 19:00, not 18:00.');
  assert.equal(text(was, [...later.slice(0, 2), ...was.slice(2)]), 'Our classes on Wed 17 March and Wed 24 March are now at 19:00, not 18:00.');
  assert.equal(text(was, longer(later)), 'From Wednesday 17 March, our Wednesday classes start at 19:00, not 18:00. They finish at 20:30.');
  assert.equal(text(was, longer(was)), 'From Wednesday 17 March, our Wednesday classes now finish at 19:30, not 19:00.');
  assert.equal(text(was, every('2027-03-16T17:00', 7, 12)), 'From Tuesday 16 March, our classes are on Tuesdays at 17:00, not Wednesdays at 18:00.');
  // A day later in the week: nobody comes on the old day by mistake.
  assert.equal(text(was, every('2027-03-18T17:00', 7, 12, { online: true })), 'From Wednesday 17 March, our classes are on Thursdays at 17:00, not Wednesdays at 18:00. The first one is on Thursday 18 March. They are online.\nThis is London time.');
  assert.equal(text(was, was.slice(0, 3)), 'From Wednesday 7 April, there are no Wednesday classes.');
  assert.equal(text(was, [...was.slice(0, 2), ...was.slice(6)]), 'From Wednesday 31 March to Wednesday 21 April, there are no classes on Wednesdays at 18:00.');
  assert.equal(text(was, was.slice(0, 10)), 'There are no classes on Wed 26 May and Wed 2 June at 18:00.');
  assert.equal(text(was, on(was, { online: true })), 'From Wednesday 17 March, our Wednesday classes are now online.\nThis is London time.');
  const both = [...every('2027-03-15T10:00', 7, 9), ...every('2027-03-17T10:00', 7, 9)];
  assert.equal(text(both, both.map((x) => t(x.start + HOUR))), 'From Monday 15 March, our Monday and Wednesday classes start at 11:00, not 10:00.');
  // New ones. The clocks change on 28 March: the time stays.
  assert.equal(text([], every(wed, 7, 70)), 'From Wednesday 17 March, there are classes on Wednesdays at 18:00.');
  assert.equal(text([], [...every('2027-03-15T10:00', 14, 6), ...every(wed, 14, 6)]), 'From Monday 15 March, there are classes on Mondays at 10:00 and Wednesdays at 18:00, every two weeks. The last one is on Wednesday 26 May.');
});

test('a week that is different is said, never hidden', () => {
  const now = every('2027-03-16T17:00', 7, 12);
  assert.match(text([], now.filter((_, i) => i !== 2)), /Tuesdays at 17:00, but not on 30 March\. The last one/);
  assert.match(text([now[2]], now), /^From Tuesday 16 March, there are classes on Tuesdays at 17:00\. /, 'the one that was there is there still');
  // One of them stays: “no Tuesday classes” would be wrong, so the dates are said.
  assert.match(text(now, [now[2]]), /^There are no classes on Tue 16 March, Tue 23 March, Tue 6 April, .* and Tue 1 June at 17:00\.$/);
  assert.match(text(now, now.map((x, i) => (i === 2 ? x : t(x.start + HOUR)))), /^Our classes on Tue 16 March, Tue 23 March, Tue 6 April, .* are now at 18:00, not 17:00\.$/);
  // Once a month has no day of the week to name.
  const month = Array.from({ length: 10 }, (_, i) => t(`2027-${String(i + 3).padStart(2, '0')}-15T10:00`));
  assert.match(text(month, []), /^There are no classes on Mon 15 March, Thu 15 April, /);
});

test('several changes: each thing once, and never a wrong pair', () => {
  const was = [t('2027-03-17T18:00'), t('2027-03-24T18:00'), t('2027-03-31T18:00', { place: 'Room 4' })];
  assert.equal(text(was, [t('2027-03-18T18:00'), t('2027-03-31T18:00', { place: 'Room 5' })]), 'There are no classes on Wed 17 March and Wed 24 March at 18:00.\nThere is a class on Thursday 18 March at 18:00.\nOur class on Wednesday 31 March is now in a new place: Room 5.');
});

test('another time zone: the class’s clock, by its place, and never “UTC”', () => {
  const o = { tz: 'America/New_York', online: true };
  assert.equal(text([t(wed, o)], [t('2027-03-17T20:00', o)]), 'Our class on Wednesday 17 March is now at 16:00, not 14:00.\nThis is New York time.');
  assert.match(text([t(wed, { tz: 'Asia/Tokyo' })], []), /Thursday 18 March at 03:00\.\nThis is Tokyo time\./, 'the teacher is somewhere else');
  for (const tz of ['UTC', 'Etc/UTC', 'Etc/GMT+3', 'GMT', 'EST']) assert.match(text([t(wed, { tz, online: true })], []), /\nThis is your teacher’s time\.$/, tz);
});

test('changes are one message with the latest times; after sending, only what is new; for a day, for one person', () => {
  let now = [t(wed)], clock = NOW;
  const real = Date.now; Date.now = () => clock;
  const left = (id = 'c', who = 'me') => m.untold(who, id, () => now), change = (next) => { m.beforeChange('me', 'c', now); now = next; }, sent = () => m.told('me', 'c', now, left().news);
  assert.equal(left(), null);
  change([t('2027-03-18T18:00')]); clock += 5 * HOUR; change([t('2027-03-19T18:00')]);
  assert.match(m.newsText(left().news), /Wednesday 17 March has moved\. It is now on Friday 19 March at 18:00/);
  assert.equal(left().again, false); assert.equal(left('c', 'somebody else'), null); assert.equal(left('another'), null);
  sent(); assert.equal(left(), null);
  // Undone after sending: the class has the wrong time.
  now = [t(wed)];
  assert.equal(left().again, true);
  assert.match(m.newsText(left().news, true), /^Hello everyone\. Please don’t use the times in my last message\.\nOur class on Friday 19 March has moved\. It is now on Wednesday 17 March/);
  sent();
  // Another class than the one in the last message: nothing in that is wrong.
  now = [t(wed), t('2027-03-24T18:00')]; assert.equal(left().again, false);
  clock += 25 * HOUR; assert.equal(left(), null, 'a day later it isn’t offered');
  change([t('2027-03-20T18:00')]); assert.equal(left().again, false);
  clock = at('2027-03-25T09:00'); assert.equal(left(), null);
  Date.now = real;
});

test('cancelled, and on again', () => {
  const was = every(wed, 7, 12), off = (l, name = '') => l.map((x) => ({ ...x, off: name }));
  assert.equal(text([t(wed)], off([t(wed)])), 'Our class on Wednesday 17 March is cancelled.');
  assert.equal(text(was, [...off(was.slice(0, 1)), ...was.slice(1)]), 'Our class on Wednesday 17 March is cancelled.');
  assert.equal(text(was, [...was.slice(0, 2), ...off(was.slice(2, 4), 'Spring holiday'), ...was.slice(4)]), 'Our classes on Wed 31 March and Wed 7 April are cancelled (Spring holiday).');
  assert.equal(text(was, [...was.slice(0, 2), ...off(was.slice(2))]), 'From Wednesday 31 March, our Wednesday classes are cancelled.');
  assert.equal(text(off([t(wed)]), [t(wed)]), 'Our class on Wednesday 17 March is on again, at 18:00.');
  assert.equal(text([t(wed)], [...off([t(wed)]), t('2027-03-19T18:00')]), 'Our class on Wednesday 17 March has moved. It is now on Friday 19 March at 18:00.', 'made up');
  assert.equal(text([t(wed), t('2027-03-17T10:00')], [t('2027-03-17T10:00'), ...off([t(wed)])]), 'Our class on Wednesday 17 March at 18:00 is cancelled.');
});

test('a holiday on days the learners hadn’t heard of yet is named first', () => {
  const mon = every('2027-03-22T18:00', 7, 10), off = (x, name = '') => ({ ...x, off: name });
  const with1 = [...mon.slice(0, 1), off(mon[1], 'Bank holiday'), ...mon.slice(2)];
  const fresh = text([t(wed)], with1), lines = fresh.split('\n');
  assert.equal(lines[0], 'There is no class on Monday 29 March (Bank holiday).'); assert.match(fresh, /From Monday 22 March, there are classes on Mondays at 18:00\./); assert.ok(!/but not on/.test(fresh), 'said once');
  // The days changed, with a holiday in between: one rule still, and the holiday before it.
  const weds = every(wed, 7, 11), moved = every('2027-03-18T18:00', 7, 12).map((x, i) => (i === 2 ? off(x, 'School trip') : x));
  assert.match(text(weds, moved), /^There is no class on Thursday 1 April \(School trip\)\.\nFrom Wednesday 17 March, our classes are on Thursdays at 18:00, not Wednesdays at 18:00\./);
  // A class they knew that falls on a holiday, and another day for it: the holiday has its name.
  assert.equal(text([t(wed)], [off(t(wed), 'Bank holiday'), t('2027-03-19T18:00')]).split('\n')[0], 'Our class on Wednesday 17 March is cancelled (Bank holiday).');
  // On its own it is no news: nobody had that time.
  assert.equal(m.classNews([t(wed)], [t(wed), off(t('2027-03-19T18:00'), 'Bank holiday')], at('2028-01-01'), at('2027-03-01')), null);
});

test('a class of one is greeted by name', () => {
  const n = m.classNews([t(wed)], [t('2027-03-17T19:00')], NOW + m.AHEAD, NOW);
  assert.match(m.newsText(n, false, 'Mia'), /^Hello Mia\.\n/); assert.match(m.newsText(n, true, 'Mia'), /^Hello Mia\. Please don’t use/); assert.match(m.newsText(n), /^Hello everyone\.\n/);
});
