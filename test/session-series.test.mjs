// Changing a repeating session: the right days, what was taken out stays out, and its lesson keeps the right date.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

process.env.TZ = 'Europe/London';
// The real module, with a small store in place of Firestore.
const fake = `
export const S = globalThis.__store;
const GONE = Symbol.for('gone');
export const deleteField = () => GONE;
export const collection = (_d, ...p) => ({ path: p.join('/') });
let n = 0;
export const doc = (a, ...p) => { const path = a?.path ? [a.path, ...(p.length ? p : ['new' + ++n])].join('/') : p.join('/'); return { path, id: path.split('/').pop() }; };
export const getDoc = async (r) => ({ exists: () => r.path in S, data: () => S[r.path] && structuredClone(S[r.path]) });
export const getDocs = async (c) => ({ docs: Object.entries(S).filter(([k]) => k.startsWith(c.path + '/') && !k.slice(c.path.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => structuredClone(v) })) });
export const writeBatch = () => { const ops = []; return {
  set: (r, d) => ops.push(() => { S[r.path] = structuredClone(d); }),
  update: (r, d) => ops.push(() => { if (!S[r.path]) throw Error('no ' + r.path); for (const [k, v] of Object.entries(d)) if (v === GONE) delete S[r.path][k]; else S[r.path][k] = structuredClone(v); }),
  delete: (r) => ops.push(() => { delete S[r.path]; }),
  commit: async () => ops.forEach((f) => f()) }; };
export const onSnapshot = () => () => {}, query = () => ({}), where = () => ({}), setDoc = async () => {}, updateDoc = async () => {};`;
const S = (globalThis.__store = {});
const { outputFiles } = await build({
  stdin: { contents: "export * from './src/lib/sessions'; export * from './src/lib/series'; export * from './src/lib/repeat'; export { shownItems } from './src/lib/lessonOpen';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node', external: ['react'],
  plugins: [{ name: 'fakes', setup(b) {
    b.onResolve({ filter: /^firebase\/firestore$|\/firebase$|discovery\/store$|\/proxy$/ }, (a) => ({ path: a.path, namespace: 'fake' }));
    b.onLoad({ filter: /.*/, namespace: 'fake' }, (a) => ({ contents: a.path === 'firebase/firestore' ? fake : a.path.endsWith('store') ? 'export const noteFeature = () => {};' : a.path.endsWith('proxy') ? 'export const isSupportTab = () => false;' : 'export const db = {}, auth = { currentUser: null };' }));
  } }],
});
// Beside the project, so React is found.
const { writeFileSync, rmSync } = await import('node:fs');
const file = new URL('./.session-series.bundle.mjs', import.meta.url);
writeFileSync(file, outputFiles[0].text);
const m = await import(file.href).finally(() => rmSync(file));

const tz = 'Europe/London';
const at = (s) => +new Date(s);
// Always before the dates below.
Date.now = () => at('2026-12-20T12:00');
const key = (t) => new Date(t).toLocaleDateString('en-CA');
const dates = (s, n = 6) => m.occurrences([{ id: 'x', mins: 60, tz, ...s }], 0, at('2028-01-01')).slice(0, n).map((o) => key(o.start));
const weekly = (o = {}) => ({ start: at('2027-01-04T10:00'), tz, repeat: { freq: 'week', every: 1, days: [1], end: 'count', count: 6 }, skip: [], ...o });

test('the day chosen last wins, and the repeat follows it', () => {
  assert.deepEqual(m.followDay([1], '2027-01-04', '2027-01-06'), [3]);
  assert.deepEqual(m.followDay([1, 3], '2027-01-04', '2027-01-05'), [2, 3]);
  assert.deepEqual(m.followDay([1, 3], '2027-01-04', '2027-01-06'), [1, 3]);
  assert.deepEqual(m.followDay([1], '2027-01-04', '2027-01-11'), [1]);
  assert.deepEqual(m.followDay([1], '2027-01-04', ''), [1]);
});

test('changing every time from a later week keeps the earlier ones', () => {
  const s = weekly();
  const same = m.editSeries(s, at('2027-01-18T10:00'), at('2027-01-18T10:00'), s.repeat, tz);
  assert.equal(same.start, s.start, 'nothing about the time changed');
  const tue = m.editSeries(s, at('2027-01-18T10:00'), at('2027-01-19T11:00'), { ...s.repeat, days: [2] }, tz);
  assert.deepEqual(dates(tue), ['2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26', '2027-02-02', '2027-02-09']);
  assert.equal(new Date(tue.start).getHours(), 11);
  // Monday and Wednesday: only the day that was changed moves.
  const two = weekly({ start: at('2027-01-06T10:00'), repeat: { freq: 'week', every: 1, days: [1, 3], end: 'never' } });
  const r = m.editSeries(two, at('2027-01-18T10:00'), at('2027-01-19T10:00'), { ...two.repeat, days: [2, 3] }, tz);
  assert.deepEqual(dates(r, 4), ['2027-01-06', '2027-01-12', '2027-01-13', '2027-01-19']);
  const month = { start: at('2027-01-15T10:00'), tz, repeat: { freq: 'month', every: 1, by: 'date', end: 'count', count: 4 } };
  assert.deepEqual(dates(m.editSeries(month, at('2027-03-15T10:00'), at('2027-03-16T10:00'), month.repeat, tz)), ['2027-01-16', '2027-02-16', '2027-03-16', '2027-04-16']);
});

test('times taken out stay out, by their date', () => {
  const s = weekly({ skip: [2] }); // 18 January
  assert.ok(!dates(s).includes('2027-01-18'));
  // It starts a week later now: 18 January is its second time, not its third.
  const later = m.editSeries(s, s.start, at('2027-01-11T10:00'), s.repeat, tz);
  assert.deepEqual(dates(later, 9), ['2027-01-11', '2027-01-25', '2027-02-01', '2027-02-08', '2027-02-15']);
  // Another end, or a day more: still out.
  const more = m.editSeries(s, s.start, s.start, { ...s.repeat, days: [1, 3], count: 9 }, tz);
  assert.ok(!dates(more, 9).includes('2027-01-18') && dates(more, 9).includes('2027-01-20'));
  // Dragged to Tuesday: that week stays out.
  assert.deepEqual(dates(m.dragSeries(s, s.start, at('2027-01-05T10:00')), 3), ['2027-01-05', '2027-01-12', '2027-01-26']);
  const month = { start: at('2027-01-15T10:00'), tz, skip: [1], repeat: { freq: 'month', every: 1, by: 'date', end: 'count', count: 4 } };
  assert.deepEqual(dates(m.dragSeries(month, month.start, at('2027-01-20T10:00'))), ['2027-01-20', '2027-03-20', '2027-04-20']);
});

test('dragging every time moves its last day too', () => {
  const s = weekly({ repeat: { freq: 'week', every: 1, days: [1], end: 'until', until: '2027-01-25' } });
  assert.deepEqual(dates(m.dragSeries(s, s.start, at('2027-01-07T10:00'))), ['2027-01-07', '2027-01-14', '2027-01-21', '2027-01-28']);
  assert.deepEqual(dates(m.dragSeries(s, at('2027-01-18T10:00'), at('2027-01-17T10:00'))), ['2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24']);
});

const L = 'classes/c/items/l1', L2 = 'classes/c/items/l2';
const ses = (o = {}) => ({ id: 's', owner: 'u', ownerName: 'U', kind: 'class', title: 'B1', classId: 'c', itemId: 'l1', mins: 60, online: true, ...weekly(), ...o });
const fresh = (s) => { for (const k of Object.keys(S)) delete S[k]; const { id: _i, ...rest } = s; S['sessions/s'] = structuredClone({ ...rest, gcal: { u: { id: 'g' } } }); S[L] = { title: 'One', answers: 3, schedule: { at: s.start, url: 'https://x.example' } }; S[L2] = { title: 'Two' }; return structuredClone(S); };

test('taking out or moving the first time moves the lesson’s date, and Undo brings it back', async () => {
  const s = ses();
  let was = fresh(s);
  let undo = await m.skipWeek(s, 0);
  assert.deepEqual(S[L].schedule, { at: at('2027-01-11T10:00'), url: 'https://x.example' });
  await undo();
  assert.deepEqual(S, was);
  const { id: _i, ...copy } = s;
  const moved = await m.replaceOccurrence(s, 0, { ...copy, repeat: null, skip: [], start: at('2027-01-05T10:00') });
  assert.equal(S[L].schedule.at, at('2027-01-05T10:00'));
  assert.equal(S['sessions/' + moved.id].start, at('2027-01-05T10:00'));
  await moved.undo();
  assert.deepEqual(S, was);
  undo = await m.skipWeek(s, 3);
  assert.equal(S[L].schedule.at, s.start, 'a later time leaves it');
  // A date the teacher set another way is theirs.
  was = fresh(s);
  S[L].schedule = { at: 5 };
  await m.skipWeek(s, 0);
  assert.equal(S[L].schedule.at, 5);
});

test('another lesson, another time and taking it out: dates follow, and Undo restores all of it', async () => {
  const s = ses();
  const was = fresh(s);
  let undo = await m.saveSession({ ...s, itemId: 'l2' });
  assert.equal(S[L].schedule, null, 'the old lesson no longer has this time');
  assert.equal(S[L].answers, 3);
  assert.equal(S[L2].schedule.at, s.start);
  await undo();
  assert.deepEqual(S[L], was[L]);
  assert.equal(S[L2].schedule, null);
  assert.deepEqual(S['sessions/s'], was['sessions/s']);
  // Undo takes away what the change added.
  const once = ses({ repeat: undefined, weeks: 1 }); delete once.repeat;
  const before = fresh(once);
  undo = await m.saveSession({ ...once, repeat: { freq: 'week', every: 1, end: 'never' } });
  await undo();
  assert.deepEqual(S, before);
  const whole = fresh(s);
  undo = await m.removeSession(s);
  assert.equal('sessions/s' in S, false);
  assert.equal(S[L].schedule, null);
  await undo();
  assert.deepEqual(S[L], whole[L]);
  assert.equal(S['sessions/s'].title, 'B1');
});

test('the clocks change: a class keeps its time where it is, here and in another time zone', () => {
  const clock = (t, z = tz) => new Date(t).toLocaleString('en-GB', { timeZone: z, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const from = (s, a, b) => m.occurrences([{ id: 'x', mins: 60, ...s }], at(a), at(b)).map((o) => o.start);
  const sundays = { start: at('2027-03-07T18:00'), tz, repeat: { freq: 'week', every: 1, days: [0], end: 'never' } };
  assert.deepEqual(from(sundays, '2027-03-20', '2027-04-05').map((t) => clock(t)), ['Sun 21 Mar, 18:00', 'Sun 28 Mar, 18:00', 'Sun 4 Apr, 18:00']);
  assert.deepEqual(from(sundays, '2027-10-23', '2027-11-08').map((t) => clock(t)), ['Sun 24 Oct, 18:00', 'Sun 31 Oct, 18:00', 'Sun 7 Nov, 18:00']);
  // Dragged on the day itself, and on to it: every time takes the time it was dropped at.
  const moved = m.dragSeries(sundays, at('2027-03-28T18:00'), at('2027-03-28T09:00'));
  assert.deepEqual(from(moved && { ...moved, tz }, '2027-03-20', '2027-04-05').map((t) => clock(t)), ['Sun 21 Mar, 09:00', 'Sun 28 Mar, 09:00', 'Sun 4 Apr, 09:00']);
  // A class in Hong Kong, whose clocks never change: an hour later in London from the end of March.
  const hk = 'Asia/Hong_Kong', away = { start: at('2027-03-01T23:30'), tz: hk, repeat: { freq: 'week', every: 1, days: [2], end: 'never' } };
  assert.deepEqual(from(away, '2027-03-22', '2027-04-01').map((t) => [clock(t, hk), clock(t)]), [['Tue 23 Mar, 07:30', 'Mon 22 Mar, 23:30'], ['Tue 30 Mar, 07:30', 'Tue 30 Mar, 00:30']]);
  // Every time, moved by the teacher in London from the Tuesday 00:30 to the Wednesday 00:30: Wednesdays in Hong Kong.
  const next = m.dragSeries(away, at('2027-03-30T00:30'), at('2027-03-31T00:30'));
  assert.deepEqual(next.repeat.days, [3]);
  assert.deepEqual(from({ ...next, tz: hk }, '2027-03-22', '2027-04-01').map((t) => clock(t, hk)), ['Wed 24 Mar, 07:30', 'Wed 31 Mar, 07:30']);
  // 01:30 doesn’t happen on 28 March: the class is just after the change, once, and not lost.
  const night = { start: at('2027-03-21T01:30'), tz, repeat: { freq: 'week', every: 1, days: [0], end: 'never' } };
  assert.deepEqual(from(night, '2027-03-20', '2027-04-05').map((t) => clock(t)), ['Sun 21 Mar, 01:30', 'Sun 28 Mar, 02:30', 'Sun 4 Apr, 01:30']);
});

// ------------------------------------------------------------------ which lesson a time is for
const les = (id, when, order = 0, o = {}) => ({ id, type: 'lesson', title: id.toUpperCase(), order, schedule: when ? { at: typeof when === 'string' ? at(when) : when } : null, ...o });
const times = (s, n = 6) => m.occurrences([s], at('2026-12-01'), at('2027-06-01')).slice(0, n);
const shows = (s, items, n) => times(s, n).map((o) => m.lessonOf(o, items)?.id ?? null);

test('a class’s time has the lesson dated to it, then the session’s own, then none', () => {
  const none = ses({ itemId: null });
  assert.deepEqual(shows(none, [les('b', '2027-01-11T10:00'), les('c', '2027-01-25T10:00'), les('x')]), [null, 'b', null, 'c', null, null]);
  // The session's own lesson is for the week of its own date, not every week.
  assert.deepEqual(shows(ses(), [les('l1', '2027-01-04T10:00'), les('b', '2027-01-11T10:00')]), ['l1', 'b', null, null, null, null]);
  assert.deepEqual(shows(ses(), [les('l1', '2027-01-20T15:00')]), [null, null, 'l1', null, null, null], 'another day that week');
  assert.deepEqual(shows(ses(), [les('l1')]), [null, null, null, null, null, null], 'no date: no week is its own');
  // Twice a week, it is in one of them.
  const two = ses({ repeat: { freq: 'week', every: 1, days: [1, 3], end: 'count', count: 4 } });
  assert.deepEqual(shows(two, [les('l1', '2027-01-06T09:00')], 4), [null, 'l1', null, null]);
  // Once: its own lesson, whatever date that has, unless another is dated to it.
  const once = ses({ repeat: null, weeks: 1 });
  assert.deepEqual(shows(once, [les('l1')]), ['l1']);
  assert.deepEqual(shows(once, [les('l1', '2027-03-01T10:00'), les('b', '2027-01-04T10:00')]), ['b']);
  // A meeting has none, and a lesson a learner can't see is not there.
  assert.equal(m.lessonOf({ s: { ...once, kind: 'meeting' }, start: once.start }, [les('l1')]), undefined);
  assert.equal(m.lessonOf({ s: once, start: once.start }, []), undefined);
});

test('two lessons at one time: the first in the list, unless one was chosen for the session', () => {
  const two = [les('b', '2027-01-04T10:00', 2), les('a', '2027-01-04T10:00', 1)];
  assert.equal(shows(ses({ itemId: null }), two)[0], 'a');
  assert.equal(shows(ses({ itemId: 'b' }), two)[0], 'b');
  // The other one is still in the calendar, on its own.
  assert.deepEqual(m.loneLessons([ses({ itemId: null })], two, 'c', 0, Infinity).map((i) => i.id), ['b']);
});

test('a few minutes off the hour is a time of its own; seconds are not', () => {
  const s = ses({ itemId: null }), off = les('b', '2027-01-04T10:05'), near = les('c', at('2027-01-11T10:00') + 20000);
  assert.deepEqual(shows(s, [off, near], 2), [null, 'c']);
  assert.deepEqual(m.loneLessons([s], [off, near], 'c', 0, Infinity).map((i) => i.id), ['b']);
});

test('what comes next: one list, each lesson once', () => {
  const s = ses({ itemId: null }), now = at('2027-01-04T09:00');
  const items = { c: [les('a', '2027-01-04T10:00'), les('late', '2027-01-04T08:00'), les('old', '2027-01-03T10:00'), les('b', '2027-01-06T12:00'), les('x')] };
  assert.deepEqual(m.comingUp([s], items, now).slice(0, 4).map((x) => [x.item?.id ?? null, key(x.at)]), [['late', '2027-01-04'], ['a', '2027-01-04'], ['b', '2027-01-06'], [null, '2027-01-11']]);
  // Undated is never taught: it is offered, after the last one taught, and never saved.
  const list = [les('one', null, 1, { topicId: 't2' }), les('two', '2027-01-03T10:00', 2, { topicId: 't1' }), les('three', null, 3, { topicId: 't1' }), les('hw', null, 0, { type: 'homework' }), les('zero', null, 1, { topicId: 't1' })];
  const topics = [{ id: 't1', order: 1 }, { id: 't2', order: 2 }];
  assert.equal(m.suggested(list, topics, now).id, 'three');
  assert.equal(m.suggested(list.filter((i) => i.id !== 'two'), topics, now).id, 'zero');
  assert.equal(m.suggested([list[1], list[4]], topics, now).id, 'zero', 'only one before it is left');
  assert.equal(m.suggested([list[1]], topics, now), undefined);
});

test('a session named after its lesson has the class’s name in the other weeks', () => {
  const s = ses({ title: 'L1' }), items = [les('l1', '2027-01-04T10:00')];
  assert.deepEqual(times(s, 2).map((o) => m.titleOf(o, items, 'B1')), ['L1', 'B1']);
  assert.equal(m.titleOf(times(ses({ title: 'Speaking club' }), 2)[1], items, 'B1'), 'Speaking club');
});

test('a lesson’s own time in the calendar', () => {
  assert.equal(m.timeOf(les('b', '2027-01-11T10:00'), [ses()]).week, 1);
  assert.equal(m.timeOf(les('b', '2027-01-12T10:00'), [ses()]), undefined);
  assert.equal(m.timeOf(les('l1'), [ses({ repeat: null })]).start, at('2027-01-04T10:00'));
});

const M2 = 'classes/c/items/m2', M3 = 'classes/c/items/m3';
const planned = (s) => { fresh(s); S[M2] = { type: 'lesson', title: 'Second', order: 2, schedule: { at: at('2027-01-11T10:00'), url: 'https://y.example' } }; S[M3] = { type: 'lesson', title: 'Third', order: 3, schedule: { at: at('2027-01-18T10:00') } }; S[L].type = 'lesson'; return structuredClone(S); };
const when = (p) => S[p].schedule && new Date(S[p].schedule.at).toLocaleString('sv').slice(0, 16);

test('moving a time takes its lesson along, and taking it out takes the date off', async () => {
  const s = ses();
  let was = planned(s);
  // Every time, from Monday at 10:00 to Tuesday at 11:00.
  let undo = await m.saveSession({ ...s, ...m.dragSeries(s, at('2027-01-11T10:00'), at('2027-01-12T11:00')) });
  assert.deepEqual([L, M2, M3].map(when), ['2027-01-05 11:00', '2027-01-12 11:00', '2027-01-19 11:00']);
  assert.equal(S[M2].schedule.url, 'https://y.example');
  await undo();
  assert.deepEqual(S, was);
  // This time only.
  const { id: _i, ...copy } = s;
  const moved = await m.replaceOccurrence(s, 1, { ...copy, itemId: 'm2', repeat: null, skip: [], start: at('2027-01-13T10:00') });
  assert.deepEqual([L, M2, M3].map(when), ['2027-01-04 10:00', '2027-01-13 10:00', '2027-01-18 10:00']);
  await moved.undo();
  assert.deepEqual(S, was);
  // Taken out: that lesson has no date; the others stay.
  undo = await m.skipWeek(s, 2);
  assert.deepEqual([L, M2, M3].map(when), ['2027-01-04 10:00', '2027-01-11 10:00', null]);
  await undo();
  assert.deepEqual(S, was);
  // The series' own lesson goes to the next time, but never on top of another lesson.
  await m.skipWeek(s, 0);
  assert.deepEqual([L, M2].map(when), [null, '2027-01-11 10:00']);
  was = planned(s);
  undo = await m.removeSession(s);
  assert.deepEqual([L, M2, M3].map(when), [null, null, null]);
  await undo();
  assert.deepEqual([L, M2, M3].map((p) => S[p]), [L, M2, M3].map((p) => was[p]));
  // Fewer times: the lesson of one that is gone loses its date.
  await m.saveSession({ ...s, repeat: { ...s.repeat, count: 2 } });
  assert.deepEqual([L, M2, M3].map(when), ['2027-01-04 10:00', '2027-01-11 10:00', null]);
  // A date off the class's times is the teacher's own.
  planned(s);
  S[M2].schedule.at = at('2027-01-11T10:05');
  await m.removeSession(s);
  assert.equal(when(M2), '2027-01-11 10:05');
});

test('times that are over keep the lessons taught at them', async () => {
  const s = ses(), then = Date.now;
  planned(s);
  Date.now = () => at('2027-01-12T09:00');
  try {
    await m.saveSession({ ...s, ...m.dragSeries(s, at('2027-01-18T10:00'), at('2027-01-19T10:00')) });
    assert.deepEqual([L, M2, M3].map(when), ['2027-01-04 10:00', '2027-01-11 10:00', '2027-01-19 10:00']);
  } finally { Date.now = then; }
});

test('choosing the lesson of one time', async () => {
  const s = ses(), was = planned(s), week = times(s)[1];
  S[L2].type = 'lesson'; was[L2].type = 'lesson';
  const undo = await m.giveLesson(week, { id: 'l2' });
  assert.deepEqual([M2, L2].map(when), [null, '2027-01-11 10:00']);
  assert.deepEqual(S['sessions/s'], was['sessions/s'], 'the session stays as it is');
  await undo();
  assert.equal(when(M2), '2027-01-11 10:00');
  assert.equal(S[L2].schedule, null);
  // A single one: the form with no lesson in it takes the date off the one it had.
  const once = ses({ repeat: null, weeks: 1, itemId: null });
  planned(once);
  await m.saveSession({ ...once, title: 'New name' });
  assert.equal(when(L), '2027-01-04 10:00', 'moving or renaming it says nothing about the lesson');
  await m.saveSession({ ...once, itemId: null }, true);
  assert.equal(when(L), null);
});

test('a learner’s next lesson is never one in a hidden topic', () => {
  const now = at('2027-01-04T09:00'), topics = [{ id: 'shown', name: 'Unit 1', order: 0 }];
  const items = [les('secret', now + 1e6, 0, { topicId: 'hiddenTopic' }), les('off', now + 1e5, 0, { hidden: true }), les('open', now + 2e6, 0, { topicId: 'shown' }), les('loose', now + 3e6)];
  const next = (list, sessions = []) => m.comingUp(sessions, { c: m.shownItems(list, topics) }, now)[0]?.item?.id;
  assert.equal(next(items), 'open');
  assert.equal(next([items[0]]), undefined);
  assert.equal(next([les('began', now - 3e6)]), 'began');
  // The class's time still shows, without the lesson's name.
  assert.equal(m.comingUp([ses({ itemId: 'secret' })], { c: m.shownItems([les('secret', '2027-01-04T10:00', 0, { hidden: true })], topics) }, now)[0].item, undefined);
});
