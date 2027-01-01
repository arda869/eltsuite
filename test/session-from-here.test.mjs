// “This one and the ones after”: what was before stays exactly as it was, the rest ends, moves or changes, and Undo puts it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { m, S } from './sessions-store.mjs';

const tz = 'Europe/London', HOUR = 3600e3;
const at = (s) => +new Date(s);
const stamp = (t) => new Date(t).toLocaleString('sv').slice(0, 16);
const times = (s, n = 800) => m.occurrences([{ id: 'x', mins: 60, tz, ...s }], 0, at('2030-01-01')).slice(0, n).map((o) => stamp(o.start));
const ses = (o = {}) => ({ id: 's', owner: 'u', ownerName: 'U', kind: 'class', title: 'B1', classId: 'c', itemId: null, start: at('2027-01-04T10:00'), mins: 60, tz, weeks: 1, repeat: { freq: 'week', every: 1, days: [1], end: 'count', count: 12 }, skip: [], online: true, notes: 'Room key', live: null, ...o });
const store = (s, lessons = {}) => {
  for (const k of Object.keys(S)) delete S[k];
  const { id: _i, ...rest } = s;
  S['sessions/s'] = structuredClone({ ...rest, gcal: { u: { id: 'g', h: 'x' } } });
  Object.entries(lessons).forEach(([id, when], n) => { S[`classes/c/items/${id}`] = { type: 'lesson', title: id, order: n, schedule: when ? { at: at(when) } : null, answers: 3 }; });
  return structuredClone(S);
};
const saved = () => Object.entries(S).filter(([k]) => k.startsWith('sessions/')).map(([k, v]) => ({ id: k.slice(9), ...v }));
const dated = (id) => S[`classes/c/items/${id}`].schedule && stamp(S[`classes/c/items/${id}`].schedule.at);
const on = async (when, run) => { const then = Date.now; Date.now = () => at(when); try { return await run(); } finally { Date.now = then; } };

test('a series in two has the same times as before, whatever its rule', () => {
  const rules = {
    'week 4 of 12': [ses(), 3],
    'no end': [ses({ repeat: { freq: 'week', every: 1, days: [1], end: 'never' } }), 40],
    'until a day': [ses({ repeat: { freq: 'week', every: 1, days: [1], end: 'until', until: '2027-05-10' } }), 6],
    'two weekdays, from the second of them': [ses({ repeat: { freq: 'week', every: 1, days: [1, 3], end: 'count', count: 20 } }), 5],
    'every other week on two days': [ses({ repeat: { freq: 'week', every: 2, days: [1, 4], end: 'count', count: 15 } }), 4],
    'no days said': [ses({ repeat: { freq: 'week', every: 3, end: 'count', count: 9 } }), 2],
    'from before rules: weeks': [ses({ repeat: undefined, weeks: 10 }), 4],
    'weekdays': [ses({ repeat: { freq: 'day', every: 1, weekdays: true, end: 'count', count: 30 } }), 7],
    'every third day': [ses({ repeat: { freq: 'day', every: 3, end: 'count', count: 30 } }), 11],
    'the 31st': [ses({ start: at('2027-01-31T10:00'), repeat: { freq: 'month', every: 1, by: 'date', end: 'count', count: 7 } }), 2],
    'the last Friday': [ses({ start: at('2027-01-29T10:00'), repeat: { freq: 'month', every: 1, by: 'last', end: 'never' } }), 5],
    'the second Tuesday': [ses({ start: at('2027-01-12T10:00'), repeat: { freq: 'month', every: 1, by: 'nth', end: 'count', count: 9 } }), 3],
    'some taken out': [ses({ skip: [1, 3, 5, 11] }), 4],
    'taken out at the cut’s own side': [ses({ skip: [2, 4] }), 3],
    'a clock elsewhere': [ses({ tz: 'America/New_York' }), 9],
    'the last time': [ses(), 11],
  };
  for (const [name, [s, week]] of Object.entries(rules)) {
    const all = times(s), { before, after } = m.cutAt(s, week), here = (s.skip ?? []).filter((i) => i < week).length;
    // A series for good shows 730 times in all; its second part starts counting again.
    assert.deepEqual([...times(before), ...times(after)].slice(0, all.length), all, name);
    assert.equal(times(before).length, week - here, name);
  }
});

test('the clocks change: both parts keep ten o’clock', () => {
  const s = ses({ start: at('2027-03-15T10:00') }), { after } = m.cutAt(s, 2);
  assert.deepEqual(times(after, 2), ['2027-03-29 10:00', '2027-04-05 10:00']);
  const moved = { ...after, ...m.dragSeries(after, after.start, after.start + 24.5 * HOUR) };
  assert.deepEqual(times(moved, 2), ['2027-03-30 10:30', '2027-04-06 10:30']);
  // Cut before the change, in a place whose clocks change on another day.
  const ny = ses({ tz: 'America/New_York', start: at('2027-03-01T15:00') }), cut = m.cutAt(ny, 1);
  assert.deepEqual([...times(cut.before), ...times(cut.after)], times(ny));
});

test('removed from week 4 of 12: three stay, later lessons lose their date, and none is deleted', async () => {
  const s = ses({ skip: [1] }), was = store(s, { one: '2027-01-04T10:00', four: '2027-01-25T10:00', own: '2027-02-01T10:20' });
  const { undo } = await m.changeFrom(s, m.cutAt(s, 3), null);
  const [left, ...more] = saved();
  assert.equal(more.length, 0);
  assert.deepEqual(times(left), ['2027-01-04 10:00', '2027-01-18 10:00']);
  const { repeat: _r, ...rest } = S['sessions/s'], { repeat: _w, ...had } = was['sessions/s'];
  assert.deepEqual(rest, had, 'only where it ends was written');
  assert.deepEqual([dated('one'), dated('four'), dated('own')], ['2027-01-04 10:00', null, '2027-02-01 10:20'], 'a date of its own stays');
  await undo();
  assert.deepEqual(S, was);
});

test('moved from week 4 on: the later lessons, the ones taken out and the people invited go along', async () => {
  const s = ses({ skip: [1, 5], guest: 'abc', guests: [{ email: 'sam@example.org', name: 'Sam', h: 'old', sent: 5 }] });
  const was = store(s, { one: '2027-01-04T10:00', three: '2027-01-18T10:00', four: '2027-01-25T10:00', five: '2027-02-01T10:00' });
  const cut = m.cutAt(s, 3), { id, undo } = await m.changeFrom(s, cut, { ...cut.after, ...m.dragSeries(cut.after, at('2027-01-25T10:00'), at('2027-01-26T14:00')) });
  const now = S['sessions/' + id];
  assert.deepEqual(times(S['sessions/s']), ['2027-01-04 10:00', '2027-01-18 10:00']);
  assert.deepEqual(times(now), ['2027-01-26 14:00', '2027-02-02 14:00', '2027-02-16 14:00', '2027-02-23 14:00', '2027-03-02 14:00', '2027-03-09 14:00', '2027-03-16 14:00', '2027-03-23 14:00']);
  assert.deepEqual(['one', 'three', 'four', 'five'].map(dated), ['2027-01-04 10:00', '2027-01-18 10:00', '2027-01-26 14:00', '2027-02-02 14:00']);
  assert.equal(now.notes, 'Room key'); assert.equal(now.from, 's'); assert.equal(now.guest, 'abc');
  assert.deepEqual(now.guests, [{ email: 'sam@example.org', name: 'Sam' }], 'invited, and not yet told about the new one');
  // Other calendars: the first keeps its event, the second gets one of its own.
  assert.equal(now.gcal, undefined); assert.deepEqual(S['sessions/s'].gcal, was['sessions/s'].gcal);
  assert.match(m.eventFor({ id: 's', ...S['sessions/s'] }).recurrence[0], /COUNT=3$/); assert.match(m.eventFor({ id, ...now }).recurrence[0], /BYDAY=TU;WKST=SU;COUNT=9$/);
  await undo();
  // Guests may have been told already: the server tells them it is off, then deletes it.
  assert.ok(S['sessions/' + id].cancelled); delete S['sessions/' + id];
  assert.deepEqual(S, was);
});

test('a time moved out of the series on its own stays where it was put', async () => {
  const s = ses(); store(s);
  const { id: _i, ...copy } = s;
  const one = await m.replaceOccurrence(s, 6, { ...copy, repeat: null, start: at('2027-02-16T09:00') });
  const now = { id: 's', ...S['sessions/s'] }, cut = m.cutAt(now, 3), was = structuredClone(S);
  const { undo } = await m.changeFrom(now, cut, { ...cut.after, ...m.dragSeries(cut.after, cut.after.start, cut.after.start + 2 * HOUR) });
  const all = saved().flatMap((x) => times(x)).sort();
  assert.equal(all.length, 12); assert.ok(all.includes('2027-02-16 09:00')); assert.ok(!all.includes('2027-02-15 12:00'), 'the time it left stays empty');
  await undo(); assert.deepEqual(S, was); assert.ok(S['sessions/' + one.id]);
});

test('two weekdays: changed in the form from a Wednesday on, only the Wednesdays move', async () => {
  const s = ses({ repeat: { freq: 'week', every: 1, days: [1, 3], end: 'count', count: 8 } }); store(s, { wed: '2027-01-13T10:00', mon: '2027-01-18T10:00' });
  const cut = m.cutAt(s, 3);
  const { undo } = await m.changeFrom(s, cut, { ...cut.after, mins: 90, ...m.editSeries(cut.after, at('2027-01-13T10:00'), at('2027-01-14T10:00'), { ...cut.after.repeat, days: m.followDay([1, 3], '2027-01-13', '2027-01-14') }, tz) });
  assert.deepEqual(saved().flatMap((x) => times(x)), ['2027-01-04 10:00', '2027-01-06 10:00', '2027-01-11 10:00', '2027-01-14 10:00', '2027-01-18 10:00', '2027-01-21 10:00', '2027-01-25 10:00', '2027-01-28 10:00']);
  assert.deepEqual([dated('wed'), dated('mon')], ['2027-01-14 10:00', '2027-01-18 10:00']);
  await undo();
});

test('the lesson a series names goes with its own time, and so does a name taken from it', () => {
  const s = ses({ itemId: 'own', title: 'Old photos' }), own = (when) => ({ title: 'Old photos', schedule: { at: at(when) } });
  const early = m.cutAt(s, 3, own('2027-01-11T10:00'), 'B1');
  assert.deepEqual([early.before.itemId, early.before.title, early.after.itemId, early.after.title], ['own', 'Old photos', null, 'B1']);
  const late = m.cutAt(s, 3, own('2027-02-01T10:00'), 'B1');
  assert.deepEqual([late.before.itemId, late.before.title, late.after.itemId, late.after.title], [null, 'B1', 'own', 'Old photos']);
  // Monday and Wednesday, cut at the Wednesday the lesson is for: that week's Monday never shows it.
  const two = ses({ itemId: 'own', repeat: { freq: 'week', every: 1, days: [1, 3], end: 'never' } }), cut = m.cutAt(two, 1, own('2027-01-06T10:00'));
  assert.equal(m.lessonOf({ s: cut.before, start: two.start }, [{ id: 'own', type: 'lesson', order: 0, schedule: { at: at('2027-01-06T10:00') } }]), undefined);
});

test('a write that fails changes nothing at all', async () => {
  const s = ses(), was = store(s, { four: '2027-01-25T10:00' }), cut = m.cutAt(s, 3);
  globalThis.__refuse = () => true;
  try { await assert.rejects(m.changeFrom(s, cut, { ...cut.after, mins: 90 })); } finally { delete globalThis.__refuse; }
  assert.deepEqual(S, was);
});

test('what is over already is counted, and the ends of a series are known', async () => {
  const s = ses({ skip: [1] });
  await on('2027-01-25T11:30', () => { assert.equal(m.timesOver(s), 3); assert.equal(m.timesOver(s, 3), 1); assert.equal(m.timesOver(s, 4), 0); });
  await on('2027-01-25T10:30', () => assert.equal(m.timesOver(s), 2, 'one that is on isn’t over'));
  const place = (week, o = {}) => m.placeIn({ s: { ...s, ...o }, week });
  assert.deepEqual(place(0), { first: true, last: false }); assert.deepEqual(place(3), { first: false, last: false }); assert.deepEqual(place(11), { first: false, last: true });
  assert.deepEqual(place(1, { skip: [0, 11] }), { first: true, last: false }); assert.deepEqual(place(10, { skip: [0, 11] }), { first: false, last: true });
});

test('a clash is said, touching isn’t one, and a later week says its day', () => {
  const other = { ...ses({ id: 'o', start: at('2027-01-18T10:30'), repeat: null }) }, now = at('2027-01-01T09:00');
  const hit = (o) => m.clashOf({ mins: 60, tz, repeat: null, ...o }, [other], now)?.start;
  assert.equal(hit({ start: at('2027-01-18T11:00') }), at('2027-01-18T11:00'));
  assert.equal(hit({ start: at('2027-01-18T09:30') }), undefined);
  assert.equal(hit({ start: at('2027-01-18T11:30') }), undefined);
  assert.equal(hit({ start: at('2027-01-04T10:00'), repeat: { freq: 'week', every: 1, days: [1], end: 'never' } }), at('2027-01-18T10:00'));
});
