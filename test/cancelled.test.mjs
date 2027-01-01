// Cancelled lessons and days without lessons: nothing takes a cancelled time for a lesson, it is still known as cancelled,
// it follows its date when the series changes, and putting it back gives back exactly what was there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { m, S } from './sessions-store.mjs';

const tz = 'Europe/London', HOUR = 3600e3;
const at = (s) => +new Date(s), stamp = (t) => new Date(t).toLocaleString('sv').slice(0, 16);
const A = at('2027-01-01'), B = at('2027-06-01');
const ses = (o = {}) => ({ id: 's', owner: 'u', ownerName: 'U', kind: 'class', title: 'B1', classId: 'c', itemId: null, start: at('2027-01-04T10:00'), mins: 60, tz, weeks: 1, repeat: { freq: 'week', every: 1, days: [1], end: 'count', count: 8 }, skip: [], online: true, live: null, ...o });
const one = (o = {}) => ses({ repeat: null, ...o });
const store = (list, lessons = {}) => {
  for (const k of Object.keys(S)) delete S[k];
  for (const { id, ...rest } of list) S[`sessions/${id}`] = structuredClone(rest);
  Object.entries(lessons).forEach(([id, when], n) => { S[`classes/c/items/${id}`] = { type: 'lesson', title: id, order: n, schedule: when ? { at: at(when), ...(id === 'call' ? { url: 'https://x.test' } : {}) } : null }; });
  return structuredClone(S);
};
const saved = () => Object.entries(S).filter(([k]) => k.startsWith('sessions/')).map(([k, v]) => ({ ...structuredClone(v), id: k.slice(9) }));
const get = (id = 's') => saved().find((s) => s.id === id);
const date = (id) => S[`classes/c/items/${id}`].schedule;
const live = (l = saved()) => m.occurrences(l, A, B).map((o) => stamp(o.start));
const off = (l = saved()) => m.cancelledIn(l, A, B).map((o) => stamp(o.start) + (o.off.name ? ` ${o.off.name}` : ''));
const on = async (when, run) => { const then = Date.now; Date.now = () => at(when); try { return await run(); } finally { Date.now = then; } };

test('one of a series: cancelled everywhere, shown as cancelled, and back exactly as it was', async () => {
  const before = store([ses()], { call: '2027-01-18T10:00', next: null });
  const undo = await m.cancelTimes([{ s: get(), weeks: [2] }]);
  assert.equal(live().length, 7); assert.deepEqual(off(), ['2027-01-18 10:00']);
  assert.deepEqual(get().skip, [2], 'a page that is still open from before leaves it out too');
  assert.equal(date('call'), null, 'its lesson has no time now');
  assert.deepEqual(m.comingUp(saved(), { c: [{ id: 'call', type: 'lesson', order: 0, schedule: null }] }, at('2027-01-17')).map((x) => stamp(x.at))[0], '2027-01-25 10:00');
  assert.equal(m.clashOf({ start: at('2027-01-18T10:00'), mins: 60, tz }, saved(), A), undefined);
  const cancelled = structuredClone(S);
  await m.putBack([{ s: get(), weeks: [2] }]);
  assert.deepEqual(S, before);
  Object.assign(S, structuredClone(cancelled)); await undo();
  assert.deepEqual(S, before, 'Undo does the same');
});

test('a lesson that has another date by now keeps it', async () => {
  store([ses()], { a: '2027-01-18T10:00' });
  await m.cancelTimes([{ s: get(), weeks: [2] }]);
  S['classes/c/items/a'].schedule = { at: at('2027-01-25T10:00') };
  await m.putBack([{ s: get(), weeks: [2] }]);
  assert.equal(stamp(date('a').at), '2027-01-25 10:00'); assert.equal(live().length, 8);
});

test('the lesson the series names goes with its own time only', async () => {
  const before = store([ses({ itemId: 'a', title: 'a' })], { a: '2027-01-18T10:00' });
  await m.cancelTimes([{ s: get(), weeks: [1] }]); assert.equal(stamp(date('a').at), '2027-01-18 10:00');
  await m.cancelTimes([{ s: get(), weeks: [2] }]); assert.equal(date('a'), null);
  await m.putBack([{ s: get(), weeks: [1, 2] }]); assert.deepEqual(S, before);
});

test('a single one: nobody takes it for a lesson, and it has its lesson again after', async () => {
  const before = store([one({ itemId: 'a', title: 'a' })], { a: '2027-01-04T10:00' });
  await m.cancelTimes([{ s: get(), weeks: [0] }]);
  const items = [{ id: 'a', type: 'lesson', title: 'a', order: 0, schedule: date('a') }];
  assert.deepEqual([live(), off(), get().itemId, date('a')], [[], ['2027-01-04 10:00'], null, null]);
  assert.equal(m.timeOf(items[0], saved()), undefined); assert.deepEqual(m.loneLessons(saved(), items, 'c', A, B), []); assert.deepEqual(m.comingUp(saved(), { c: items }, A), []);
  assert.equal(m.eventFor(get()), null, 'it goes out of another calendar');
  await m.putBack([{ s: get(), weeks: [0] }]); assert.deepEqual(S, before); assert.ok(m.eventFor(get()));
});

test('this one and the ones after, also without an end: other calendars see a series that ends', async () => {
  store([ses({ repeat: { freq: 'week', every: 1, days: [1], end: 'never' } })]);
  await m.cancelTimes([{ s: get(), weeks: m.weeksFrom(get(), 3) }]);
  assert.deepEqual(live(), ['2027-01-04 10:00', '2027-01-11 10:00', '2027-01-18 10:00']); assert.equal(off().length, 19);
  const e = m.eventFor(get()).recurrence; assert.match(e[0], /COUNT=3$/); assert.equal(e.length, 1);
  // One in the middle stays cancelled there, as a date that is left out.
  await m.putBack([{ s: get(), weeks: [5] }]);
  const f = m.eventFor(get()).recurrence; assert.match(f[0], /COUNT=6$/); assert.match(f[1], /20270125T100000,20270201T100000$/);
  // An older series with its last time taken out is as it was: nobody gets an email about it.
  assert.match(m.eventFor(ses({ skip: [7] })).recurrence[0], /COUNT=8$/);
});

test('removing a cancelled one: it isn’t shown, and not taught either', async () => {
  store([ses()]);
  await m.cancelTimes([{ s: get(), weeks: [2, 3] }]); const undo = await m.forgetOff(get(), 2);
  assert.equal(live().length, 6); assert.deepEqual(off(), ['2027-01-25 10:00']);
  await undo(); assert.equal(off().length, 2);
  store([one()]); await m.cancelTimes([{ s: get(), weeks: [0] }]); await m.forgetOff(get(), 0); assert.equal(get(), undefined);
});

test('a change to the series takes the cancelled ones along by their date', async () => {
  store([ses({ repeat: { freq: 'week', every: 1, days: [1, 3], end: 'count', count: 12 }, skip: [1] })], { a: '2027-01-20T10:00' });
  await m.cancelTimes([{ s: get(), weeks: [5] }], { name: 'Snow' }); // Wednesday 20 January
  const s = get();
  const later = m.dragSeries(s, at('2027-01-11T10:00'), at('2027-01-12T11:00'));
  assert.deepEqual(off([{ ...s, ...later }]), ['2027-01-21 11:00 Snow']); assert.equal(live([{ ...s, ...later }]).length, 10);
  // Mondays only, from the form: that Wednesday isn't there any more.
  const mondays = m.editSeries(s, at('2027-01-11T10:00'), at('2027-01-11T10:00'), { freq: 'week', every: 1, days: [1], end: 'count', count: 6 }, tz);
  assert.deepEqual([mondays.off, mondays.skip], [[], []]);
  assert.deepEqual(m.editSeries(s, at('2027-01-11T10:00'), at('2027-01-11T10:00'), null, tz).off, []);
  // In two: each part has its own, and its lesson is found there.
  await on('2027-01-02', async () => {
    const cut = m.cutAt(get(), 4); await m.changeFrom(get(), cut, { ...cut.after, mins: 90 });
  });
  const part = saved().find((x) => x.id !== 's');
  assert.deepEqual([get().off, part.off], [[], [{ name: 'Snow', weeks: [1], items: { 1: { id: 'a' } } }]]);
  await m.putBack([{ s: part, weeks: [1] }]); assert.equal(stamp(date('a').at), '2027-01-20 10:00');
});

const spring = { name: 'Spring holiday', from: '2027-01-18', to: '2027-01-25', classes: 'all' };
const days = () => Object.entries(S).filter(([k]) => k.startsWith('users/u/holidays/')).map(([k, v]) => ({ ...v, id: k.split('/').pop() }));
test('days without lessons: the class sessions in them, never a meeting; removed, everything is as it was', () => on('2027-01-02', async () => {
  const before = store([
    ses(), one({ id: 'other', classId: 'd', start: at('2027-01-20T18:00') }), one({ id: 'meet', kind: 'meeting', classId: null, attendees: ['x'], start: at('2027-01-20T12:00') }),
    one({ id: 'edge', start: at('2027-01-25T23:30') }), one({ id: 'after', start: at('2027-01-26T00:30') }), one({ id: 'ny', tz: 'America/New_York', start: at('2027-01-26T02:00') }),
  ], { a: '2027-01-18T10:00' });
  assert.deepEqual(m.coveredBy({ ...spring, classes: ['d'] }, saved()).map((t) => t.s.id), ['other']);
  const { undo, times } = await m.addHoliday('u', spring, saved());
  assert.equal(times.reduce((n, t) => n + t.weeks.length, 0), 5);
  assert.deepEqual(off(), ['2027-01-18 10:00', '2027-01-20 18:00', '2027-01-25 10:00', '2027-01-25 23:30', '2027-01-26 02:00'].map((x) => `${x} Spring holiday`), 'each on its own clock');
  assert.ok(live().includes('2027-01-20 12:00')); assert.ok(live().includes('2027-01-26 00:30'));
  assert.equal(m.namesOn(days(), at('2027-01-25T09:00')), 'Spring holiday'); assert.equal(m.namesOn(days(), at('2027-01-26T09:00')), '');
  await undo(); assert.deepEqual(S, before);
  await m.addHoliday('u', spring, saved()); await m.removeHoliday('u', days()[0], saved(), days()); assert.deepEqual(S, before);
}));

test('days that overlap, one put back by hand, one cancelled before, and a session deleted meanwhile', () => on('2027-01-02', async () => {
  store([ses(), one({ id: 'gone', start: at('2027-01-20T18:00') })]);
  await m.cancelTimes([{ s: get(), weeks: [3] }]); // 25 January, by hand
  await m.addHoliday('u', spring, saved()); await m.addHoliday('u', { ...spring, name: 'Exams', from: '2027-01-18', to: '2027-01-19' }, saved());
  delete S['sessions/gone'];
  const [a] = days().filter((h) => h.name === 'Spring holiday');
  await m.removeHoliday('u', a, saved(), days());
  assert.deepEqual(off(), ['2027-01-18 10:00 Exams', '2027-01-25 10:00'], 'the other days still cover it');
  await m.putBack([{ s: get(), weeks: [2] }]); await m.removeHoliday('u', days()[0], saved(), days());
  assert.deepEqual([off(), days()], [['2027-01-25 10:00'], []]);
}));

test('only what is still to come is cancelled, and a new session on those days is said in one line', () => on('2027-01-20T12:00', async () => {
  store([ses()]);
  assert.deepEqual(m.coveredBy(spring, saved()).map((t) => t.weeks), [[3]]);
  const list = [{ ...spring, id: 'h', at: 1 }];
  assert.equal(m.inHolidays(list, 'c', { start: at('2027-01-21T10:00'), mins: 60, tz }), '“Spring holiday” is from 18 to 25 January. Your class is still added on those days.');
  assert.equal(m.inHolidays(list, 'c', { start: at('2027-01-27T10:00'), mins: 60, tz }), undefined); assert.equal(m.inHolidays(list, null, { start: at('2027-01-21T10:00'), mins: 60, tz }), undefined);
  assert.equal(m.daysText({ from: '2027-12-20', to: '2028-01-03' }), '20 December 2027 to 3 January 2028'); assert.equal(m.daysText({ from: '2027-04-05', to: '2027-04-05' }), '5 April');
}));

const edit = async (next, name = 'Spring holiday') => { const h = days().find((x) => x.name === name), { id: _id, at: _at, ...was } = h; return { text: m.changeText(m.changesOf(h, { ...was, ...next }, saved(), days())), ...(await m.changeHoliday('u', h, { ...was, ...next }, saved(), days())) }; };
test('days changed: what leaves them comes back with its lesson, what is now in them is cancelled, and one Undo', () => on('2027-01-02', async () => {
  store([ses(), one({ id: 'other', classId: 'd', start: at('2027-01-20T18:00') })], { a: '2027-01-18T10:00', b: '2027-02-01T10:00', c: '2027-02-15T10:00' });
  await m.cancelTimes([{ s: get(), weeks: [6] }]); // 15 February, by hand
  await m.addHoliday('u', spring, saved()); const before = structuredClone(S);
  const r = await edit({ name: 'Half-term', from: '2027-01-25', to: '2027-02-15' });
  assert.equal(r.text, 'Two lessons come back. Two more are cancelled.'); assert.deepEqual([m.countOf(r.back), m.countOf(r.off)], [2, 2]);
  assert.deepEqual(off(), ['2027-01-25 10:00 Half-term', '2027-02-01 10:00 Half-term', '2027-02-08 10:00 Half-term', '2027-02-15 10:00']);
  assert.deepEqual([stamp(date('a').at), date('b'), date('c')], ['2027-01-18 10:00', null, null]); assert.ok(live().includes('2027-01-20 18:00'));
  const [h] = days(); assert.deepEqual([h.name, h.from, h.to, h.at], ['Half-term', '2027-01-25', '2027-02-15', before[`users/u/holidays/${h.id}`].at]);
  const after = structuredClone(S); await r.undo(); assert.deepEqual(S, before);
  // Taken out after the change, only the one cancelled by hand is left.
  for (const k of Object.keys(S)) delete S[k]; Object.assign(S, after); await m.removeHoliday('u', days()[0], saved(), days()); assert.deepEqual(off(), ['2027-02-15 10:00']); assert.equal(stamp(date('b').at), '2027-02-01 10:00');
}));

test('other classes, another name, and a lesson on the days that the teacher has put back', () => on('2027-01-02', async () => {
  store([ses(), one({ id: 'other', classId: 'd', start: at('2027-01-20T18:00') })]); await m.addHoliday('u', spring, saved());
  await m.putBack([{ s: get(), weeks: [2] }]);
  assert.equal((await edit({ name: 'Ski week' })).text, 'No lessons change.'); assert.deepEqual(off(), ['2027-01-20 18:00 Ski week', '2027-01-25 10:00 Ski week'], 'the lesson put back stays on');
  const r = await edit({ classes: ['c'] }, 'Ski week'); assert.equal(r.text, 'One lesson comes back.'); assert.deepEqual(off(), ['2027-01-25 10:00 Ski week']);
  assert.equal((await edit({ classes: 'all', to: '2027-02-01' }, 'Ski week')).text, 'Two more lessons are cancelled.'); assert.equal(get('other').off[0].name, 'Ski week');
  // Other days that cover a lesson keep it cancelled, under their name.
  await m.addHoliday('u', { ...spring, name: 'Exams', from: '2027-01-25', to: '2027-01-25' }, saved());
  assert.equal((await edit({ from: '2027-02-01', to: '2027-02-01' }, 'Ski week')).text, 'One lesson comes back.'); assert.deepEqual(off(), ['2027-01-25 10:00 Exams', '2027-02-01 10:00 Ski week']);
}));

test('a change never touches what is past, and is saved whole or not at all', async () => {
  await on('2027-01-02', async () => { store([ses()]); await m.addHoliday('u', spring, saved()); });
  await on('2027-01-20', async () => {
    const held = structuredClone(S); globalThis.__refuse = () => true;
    await assert.rejects(edit({ from: '2027-02-01', to: '2027-02-01' })); assert.deepEqual(S, held); globalThis.__refuse = undefined;
    const r = await edit({ from: '2027-01-04', to: '2027-01-25', name: 'Break' }); assert.equal(r.text, 'No lessons change.'); assert.ok(live().includes('2027-01-11 10:00'), 'a lesson already taught was cancelled');
    const s = await edit({ from: '2027-02-01', to: '2027-02-01' }, 'Break'); assert.equal(s.text, 'One lesson comes back. One more is cancelled. Lessons before now stay as they are.');
    assert.deepEqual(off(), ['2027-01-18 10:00 Break', '2027-02-01 10:00 Break']);
    await m.removeHoliday('u', days()[0], saved(), days()); assert.deepEqual(off(), ['2027-01-18 10:00 Break'], 'the past one stands by itself');
    // The days were taken out on another page: nothing is written.
    await m.addHoliday('u', { ...spring, from: '2027-02-08', to: '2027-02-08' }, saved()); const gone = days()[0], all = saved(); delete S[`users/u/holidays/${gone.id}`]; await assert.rejects(m.changeHoliday('u', gone, { ...spring, from: '2027-02-15', to: '2027-02-15' }, all, [gone]));
  });
});
