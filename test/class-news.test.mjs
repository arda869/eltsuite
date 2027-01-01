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
const wed = '2027-03-17T18:00', HOME = 'These are London times. Home in ELT Suite shows your next class in your own time.';

test('one class: moved, off, online, in another room', () => {
  assert.equal(text([t(wed)], [t('2027-03-16T17:00')]), 'Our class on Wednesday 17 March at 18:00 has moved. It is now on Tuesday 16 March at 17:00.');
  assert.equal(text([t(wed, { place: 'Room 4' })], [t('2027-03-16T17:00', { place: 'Room 4' })]), 'Our class on Wednesday 17 March at 18:00 has moved. It is now on Tuesday 16 March at 17:00. The place is Room 4.');
  assert.equal(text([t(wed)], []), 'There is no class on Wednesday 17 March at 18:00.');
  assert.equal(text([t(wed)], [t(wed, { online: true })]), `Our class on Wednesday 17 March at 18:00 is now online.\n${HOME}`);
  assert.equal(text([t(wed, { online: true })], [t(wed, { place: 'Room 4' })]), 'Our class on Wednesday 17 March at 18:00 is now in person. The place is Room 4.');
  assert.equal(text([t(wed, { place: 'Room 4' })], [t(wed, { place: 'The library' })]), 'Our class on Wednesday 17 March at 18:00 is in a new place: The library.');
});

test('nothing to tell: the same times, only the length, what is over, and a change that was undone', () => {
  assert.equal(text([t(wed)], [t(wed)]), null);
  assert.equal(text([t(wed)], [t(wed, { end: at(wed) + 2 * HOUR })]), null);
  assert.equal(text([t('2027-02-24T18:00')], []), null);
});

test('this one and the ones after: the day, the time and the dates', () => {
  const was = every(wed, 7, 12);
  assert.equal(text(was, every('2027-03-16T17:00', 7, 12)), 'Our classes on Wednesdays at 18:00, from 17 March to 2 June, have moved. They are now on Tuesdays at 17:00, from 16 March to 1 June.');
  assert.equal(text(was, was.slice(0, 3)), 'There are no classes on Wednesdays at 18:00, from 7 April to 2 June.');
  assert.equal(text(was, was.slice(0, 8)), 'There are no classes on Wed 12 May, Wed 19 May, Wed 26 May and Wed 2 June at 18:00.');
  assert.equal(text(was, was.map((x) => ({ ...x, online: true }))), `Our classes on Wednesdays at 18:00, from 17 March to 2 June, are now online.\n${HOME}`);
  // No end, two days a week, every two weeks. The clocks change on 28 March: the time stays.
  const long = every(wed, 7, 70);
  assert.equal(text(long, []), 'There are no classes on Wednesdays at 18:00, from 17 March.');
  assert.equal(text([], [...every('2027-03-15T10:00', 7, 70), ...every(wed, 7, 70)]), 'There are classes on Mondays at 10:00 and Wednesdays at 18:00, from 15 March.');
  assert.equal(text([], [...every('2027-03-15T18:00', 14, 6), ...every(wed, 14, 6)]), 'There are classes on Mondays and Wednesdays at 18:00, every two weeks, from 15 March to 26 May.');
});

test('a week that is different is said, never hidden', () => {
  const now = every('2027-03-16T17:00', 7, 12);
  assert.equal(text([], now.filter((_, i) => i !== 2)), 'There are classes on Tuesdays at 17:00, from 16 March to 1 June, but not on 30 March.');
  assert.equal(text([now[2]], now), 'There are classes on Tuesdays at 17:00, from 16 March to 1 June.', 'the one that was there is there still');
  // One of them stays: “no classes on Tuesdays” would be wrong, so the dates are said.
  assert.match(text(now, [now[2]]), /^There are no classes on Tue 16 March, Tue 23 March, Tue 6 April, .* and Tue 1 June at 17:00\.$/);
  // Once a month has no day of the week to name.
  const month = Array.from({ length: 11 }, (_, i) => t(`2027-${String(i + 3).padStart(2, '0')}-15T10:00`.replace('2027-13', '2028-01'))).filter((x) => x.start < NOW + m.AHEAD);
  assert.match(text(month, []), /^There are no classes on Mon 15 March, Thu 15 April, /);
});

test('several changes: each thing once, and never a wrong pair', () => {
  const was = [t('2027-03-17T18:00'), t('2027-03-24T18:00'), t('2027-03-31T18:00', { place: 'Room 4' })];
  assert.equal(text(was, [t('2027-03-18T18:00'), t('2027-03-31T18:00', { place: 'Room 5' })]), 'There are no classes on Wed 17 March and Wed 24 March at 18:00.\nThere is a class on Thursday 18 March at 18:00.\nOur class on Wednesday 31 March at 18:00 is in a new place: Room 5.');
});

test('another time zone: the class’s clock, named', () => {
  const o = { tz: 'America/New_York', online: true };
  assert.equal(text([t(wed, o)], [t('2027-03-17T20:00', o)]), 'Our class on Wednesday 17 March at 14:00 has moved. It is now on Wednesday 17 March at 16:00. It is online.\nThese are New York times. Home in ELT Suite shows your next class in your own time.');
  assert.match(text([t(wed, { tz: 'Asia/Tokyo' })], []), /Thursday 18 March at 03:00\.\nThese are Tokyo times\./, 'the teacher is somewhere else');
});

test('quick changes are one message with the latest times; after sending, only what is new', () => {
  let now = [t(wed)];
  const left = (id = 'c') => m.untold(id, () => now), change = (next, when = NOW) => { m.beforeChange('c', now, when); now = next; };
  assert.equal(left(), null);
  change([t('2027-03-18T18:00')]); change([t('2027-03-19T18:00')], NOW + 60000);
  assert.match(m.newsText(left().news), /Wednesday 17 March at 18:00 has moved\. It is now on Friday 19 March/);
  assert.equal(left().again, false);
  m.told('c', now, NOW + 120000); assert.equal(left(), null);
  // Undone after sending: the class has the wrong time.
  now = [t(wed)];
  assert.equal(left().again, true);
  assert.match(m.newsText(left().news, true), /^Hello everyone\. There is another change to our classes\. Please don’t use the times in my last message\.\nOur class on Friday 19 March at 18:00 has moved\. It is now on Wednesday 17 March/);
  // Much later, a new change is a message of its own.
  change([t('2027-03-20T18:00')], NOW + 60 * 60000);
  assert.equal(left().again, false); assert.match(m.newsText(left().news), /Our class on Wednesday 17 March/);
  assert.equal(left('another'), null);
});
