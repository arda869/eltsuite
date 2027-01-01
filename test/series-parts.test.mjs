// A repeating session in a week of several days: only the day that is dragged goes. And “Every time”: every lesson still to
// come goes, in the parts that were split off too, and the ones taught stay. What the window says is what happens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { m, S } from './sessions-store.mjs';

const tz = 'Europe/London', at = (s) => +new Date(s), stamp = (t) => new Date(t).toLocaleString('sv').slice(0, 16);
const ses = (o = {}) => ({ id: 's', owner: 'u', ownerName: 'U', kind: 'class', title: 'B1', classId: 'c', itemId: null, start: at('2027-01-04T10:00'), mins: 60, tz, weeks: 1, repeat: { freq: 'week', every: 1, days: [1, 3], end: 'count', count: 12 }, skip: [], online: true, live: null, ...o });
const store = (s, lessons = {}) => {
  for (const k of Object.keys(S)) delete S[k];
  const { id, ...rest } = s; S['sessions/' + id] = structuredClone(rest);
  Object.entries(lessons).forEach(([l, when], n) => { S[`classes/c/items/${l}`] = { type: 'lesson', title: l, order: n, schedule: { at: at(when) } }; });
  return structuredClone(S);
};
const saved = () => Object.entries(S).filter(([k, v]) => k.startsWith('sessions/') && !v.cancelled).map(([k, v]) => ({ ...v, id: k.slice(9) }));
const all = (list = saved()) => m.occurrences(list, 0, at('2028-01-01')).map((o) => stamp(o.start));
const dated = (id) => { const x = S[`classes/c/items/${id}`].schedule; return x && stamp(x.at); };
const on = async (when, run) => { const then = Date.now; Date.now = () => at(when); try { return await run(); } finally { Date.now = then; } };
const shifted = (list, from, days, h = 0) => list.map((t) => { const d = new Date(t.replace(' ', 'T')); return d.getDay() === from ? stamp(+d + days * 864e5 + h * 3600e3) : t; }).sort();

test('Monday dragged to Tuesday: the Wednesdays stay, in one rule, with what was taken out, cancelled and planned', async () => {
  const s = ses({ skip: [1, 4, 5], off: [{ weeks: [4, 5], name: 'Snow' }] }), was = store(s, { mon: '2027-01-25T10:00', wed: '2027-01-27T10:00' }), before = all();
  const undo = await m.dragFrom(s, s.start, s.start + 864e5, 60);
  assert.equal(saved().length, 1); assert.deepEqual(all(), shifted(before, 1, 1));
  assert.deepEqual(saved()[0].repeat.days, [2, 3]);
  assert.deepEqual(m.cancelledIn(saved(), 0, at('2028-01-01')).map((o) => stamp(o.start)), ['2027-01-19 10:00', '2027-01-20 10:00'], 'what was cancelled goes with its day');
  assert.deepEqual([dated('mon'), dated('wed')], ['2027-01-26 10:00', '2027-01-27 10:00']);
  assert.deepEqual(undo.dated, [{ title: 'mon', at: at('2027-01-26T10:00') }]); assert.match(m.datedText(undo), /^ “mon” is now on .*26 January.*10:00\.$/);
  await undo(); assert.deepEqual(S, was);
});

test('another hour, or the same day as another: that day has a series of its own, and nobody else’s time moves', async () => {
  for (const [name, o, to, mins] of [
    ['another hour', {}, '2027-01-18T12:00', 60], ['onto the Wednesday', {}, '2027-01-20T14:00', 60], ['past the Wednesday', {}, '2027-01-22T10:00', 60], ['to the week before', {}, '2027-01-16T10:00', 60],
    ['no end', { repeat: { freq: 'week', every: 1, days: [1, 3], end: 'never' } }, '2027-01-19T12:00', 60], ['until a day', { repeat: { freq: 'week', every: 1, days: [1, 3], end: 'until', until: '2027-02-15' } }, '2027-01-19T12:00', 60],
    ['every other week', { repeat: { freq: 'week', every: 2, days: [1, 3], end: 'count', count: 9 } }, '2027-01-19T10:00', 60], ['only longer', {}, '2027-01-18T10:00', 90],
  ]) {
    const s = ses(o), was = store(s), before = all(), a = at('2027-01-18T10:00'), week = m.occurrences([s], a, a)[0].week, cut = m.cutAt(s, week);
    const undo = await m.dragFrom(s, a, at(to), mins, cut), by = (at(to) - a) / 3600e3;
    const want = before.map((t) => (t >= '2027-01-18' && new Date(t.replace(' ', 'T')).getDay() === 1 ? stamp(at(t.replace(' ', 'T')) + by * 3600e3) : t)).sort();
    const got = all().sort(), n = s.repeat.end === 'never' ? 90 : undefined; assert.deepEqual(got.slice(0, n), want.slice(0, n), name);
    if (mins === 90) assert.ok(m.occurrences(saved(), 0, at('2028-01-01')).every((x) => (x.end - x.start) / 60000 === (x.start >= a && new Date(x.start).getDay() === 1 ? 90 : 60)), name);
    assert.ok(saved().filter((x) => x.id !== 's').every((x) => x.from === 's'), name);
    await undo(); assert.deepEqual(S, was, name);
  }
});

test('a meeting’s guests are invited to both parts, the lesson a series names goes with its own day', async () => {
  const s = ses({ itemId: 'own', title: 'own', guests: [{ email: 'sam@example.org', name: 'Sam', h: 'old', sent: 5 }] }); store(s, { own: '2027-01-11T10:00' });
  await m.dragFrom(s, s.start, at('2027-01-05T12:00'), 60, undefined, { title: 'own', schedule: { at: at('2027-01-11T10:00') } }, 'B1');
  const old = saved().find((x) => x.id === 's'), day = saved().find((x) => x.id !== 's');
  assert.deepEqual([old.title, old.itemId, day.title, day.itemId], ['B1', null, 'own', 'own']); assert.equal(dated('own'), '2027-01-12 12:00');
  assert.deepEqual(old.guests[0].h, 'old', 'they keep their invitation'); assert.deepEqual(day.guests, [{ email: 'sam@example.org', name: 'Sam' }]);
});

test('Every time: what is still to come goes, split off or moved by hand, and what was taught stays', async () => {
  const s = ses(); store(s, { taught: '2027-01-06T10:00', later: '2027-02-03T10:00' }); S['sessions/other'] = { ...structuredClone(S['sessions/s']), start: at('2027-01-08T10:00'), repeat: null };
  await on('2027-01-12T09:00', async () => {
    await m.dragFrom(s, at('2027-01-25T10:00'), at('2027-01-26T12:00'), 60, m.cutAt(s, 6));
    const part = saved().find((x) => x.from === 's'); const { id: _i, ...copy } = part; await m.replaceOccurrence(part, 1, { ...copy, repeat: null, start: at('2027-01-30T09:00') });
    const before = structuredClone(S), list = saved(), parts = m.partsOf(saved().find((x) => x.repeat && x.from === 's'), list);
    assert.ok(parts.length >= 3 && !parts.some((x) => x.id === 'other'), 'another series of the class isn’t one of them');
    const coming = m.occurrences(parts, Date.now(), at('2028-01-01')).length, o = m.occurrences(parts, at('2027-01-26T12:00'), at('2027-01-26T12:00'))[0];
    assert.match(m.scopeWords('Remove', o, 'Tue 26 Jan', list).all, new RegExp(`^All ${coming} lessons still to come, on .*\\. The ones you’ve taught stay\\.$`));
    const undo = await m.endSessions(parts, () => undefined, 'B1');
    assert.deepEqual(all(), ['2027-01-04 10:00', '2027-01-06 10:00', '2027-01-08 10:00', '2027-01-11 10:00']);
    assert.deepEqual([dated('taught'), dated('later')], ['2027-01-06 10:00', null]); assert.equal(m.datedText(undo), ' “later” has no date now.');
    await undo(); assert.deepEqual(S, before);
  });
});

test('each choice says its days and how many', () => {
  const s = ses(), [o] = m.occurrences([s], at('2027-01-18T10:00'), at('2027-01-18T10:00')), now = at('2027-01-12T09:00'), say = (verb, to, x = s) => m.scopeWords(verb, { ...o, s: x }, 'Mon 18 Jan', [x], to, now);
  assert.deepEqual(say('Move', { start: at('2027-01-19T10:00'), mins: 60 }), { later: 'From Mon 18 Jan on, Mondays become Tuesdays: 4 lessons. Wednesdays stay as they are.', all: 'All Mondays become Tuesdays: 6 lessons. Wednesdays stay as they are. This also moves the 2 lessons already taught.' });
  assert.match(say('Move', { start: at('2027-01-18T12:00'), mins: 60 }).later, /^From Mon 18 Jan on, Mondays start at 12:00: 4 lessons\./);
  assert.match(say('Change', { start: o.start, mins: 90 }).later, /Mondays are 90 minutes: 4 lessons\. Wednesdays stay/);
  assert.deepEqual(say('Remove'), { later: 'From Mon 18 Jan on: 8 lessons, on Mondays and Wednesdays. The ones before stay.', all: 'All 9 lessons still to come, on Mondays and Wednesdays. The ones you’ve taught stay.' });
  const one = ses({ repeat: { freq: 'week', every: 1, days: [1], end: 'never' } });
  assert.deepEqual(m.scopeWords('Remove', { ...o, s: one, week: 2 }, 'Mon 18 Jan', [one], undefined, now), { later: 'From Mon 18 Jan on: every lesson. The ones before stay.', all: 'Every lesson still to come, on Mondays. The ones you’ve taught stay.' });
});

test('class times changed: a lesson moved by hand goes with the old times, its lesson takes the nearest new one, and days off stay off', async () => {
  const s = ses({ start: at('2027-01-05T18:00'), repeat: { freq: 'week', every: 1, days: [2, 4], end: 'never' } }); // Tuesdays and Thursdays
  store(s, { taught: '2027-01-07T18:00', hand: '2027-01-26T18:00', thu: '2027-01-28T18:00' });
  await on('2027-01-15T09:00', async () => {
    const { id: _i, ...copy } = s, tue = m.occurrences([s], at('2027-01-26T18:00'), at('2027-01-26T18:00'))[0];
    await m.replaceOccurrence(s, tue.week, { ...copy, itemId: 'hand', repeat: null, start: at('2027-01-27T17:45') });
    const now = saved().find((x) => x.id === 's'), list = saved(), moved = m.movedByHand(now, list), was = structuredClone(S);
    assert.deepEqual(moved.map((x) => stamp(x.start)), ['2027-01-27 17:45']); assert.equal(dated('hand'), '2027-01-27 17:45');
    const fresh = [{ start: at('2027-01-18T19:00'), mins: 60, tz, repeat: { freq: 'week', every: 1, days: [1, 3], end: 'never' } }];
    const holiday = { id: 'h', name: 'Bank holiday', from: '2027-01-18', to: '2027-01-18', classes: 'all', at: 1 };
    const undo = await m.newTimes(now, Date.now(), fresh, { online: true }, moved, undefined, 'B1', (x) => m.withHolidays(x, [holiday]));
    assert.deepEqual(all().slice(0, 10), ['2027-01-05 18:00', '2027-01-07 18:00', '2027-01-12 18:00', '2027-01-14 18:00', '2027-01-20 19:00', '2027-01-25 19:00', '2027-01-27 19:00', '2027-02-01 19:00', '2027-02-03 19:00', '2027-02-08 19:00']);
    assert.deepEqual(m.cancelledIn(saved(), 0, at('2027-03-01')).map((o) => [stamp(o.start), o.off.name, o.off.holiday]), [['2027-01-18 19:00', 'Bank holiday', 'h']]);
    assert.equal(dated('taught'), '2027-01-07 18:00'); assert.deepEqual([dated('hand'), dated('thu')].sort(), ['2027-01-25 19:00', '2027-01-27 19:00'], 'each in that week, one each');
    assert.equal(undo.dated.length, 2);
    await undo(); assert.deepEqual(S, was);
    // Two hours: two series; and none of the old ones is taught yet.
    const two = [{ ...fresh[0], repeat: { ...fresh[0].repeat, days: [1] } }, { start: at('2027-01-21T09:00'), mins: 60, tz, repeat: { ...fresh[0].repeat, days: [4] } }];
    const u2 = await m.newTimes({ ...now, guests: [{ email: 'a@example.org', h: 'x' }] }, at('2027-01-21T00:00'), two, {}, [], undefined, 'B1');
    assert.equal(saved().filter((x) => x.repeat).length, 3); assert.ok(all().includes('2027-01-19 18:00') && !all().includes('2027-01-21 18:00') && all().includes('2027-01-21 09:00'));
    await u2();
  });
  // The times haven't begun: the same session changes, so whoever was invited gets a change and no second invitation.
  const late = ses({ start: at('2027-03-01T10:00') }), was = store(late); await on('2027-01-15T09:00', async () => {
    const undo = await m.newTimes(late, Date.now(), [{ start: at('2027-03-02T10:00'), mins: 60, tz, repeat: { freq: 'week', every: 1, days: [2], end: 'never' } }], {}, []);
    assert.deepEqual(saved().map((x) => x.id), ['s']); await undo(); assert.deepEqual(S, was);
  });
});
