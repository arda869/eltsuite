// Super Admin → Use of video: what a month of calls came to, for each teacher, without anyone's name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gbAnHour, groupCount, joined, keepGroupCounts, monthRange, readCall, tidyGroupCounts, videoUse, videoUseReport, VIDEO_PRICES, VIDEO_WEEK } from '../functions/calls/use-core.js';

const H = 3600e3, T = Date.parse('2026-12-10T10:00:00Z'), near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what ?? ''} ${a} is not ${b}`);
const p = (role, ...spans) => ({ name: 'Secret Name', role, spans: spans.map(([a, b]) => ({ in: T + a * H, ...(b == null ? {} : { out: T + b * H }) })) });
const call = (people, x = {}) => ({ kind: 'class', room: 'c-1', startedAt: T, endedAt: T + H, savedAt: T + H, people, ...x });

test('the data a call sends follows the estimates, with a straight line between them', () => {
  for (const [n, gb] of VIDEO_PRICES.ownGbAnHour) near(gbAnHour(n), gb);
  assert.equal(gbAnHour(0), 0); near(gbAnHour(4.5), 2.25); near(gbAnHour(10), 5.65); near(gbAnHour(16), 8 + (3 * 4.7) / 6);
});
test('an hour in two rooms at once is one hour', () => assert.deepEqual(joined([[5, 9], [1, 3], [2, 4], [7, 7]]), [[1, 4], [5, 9]]));

test('a one-to-one lesson of an hour', () => {
  const { teachers: [r], other } = videoUse([call({ ana: p('teacher', [0, 1]), l1: p('learner', [0, 1]) })], [], T + 9 * H);
  assert.equal(r.uid, 'ana'); near(r.oneToOne, 1); assert.equal(r.group, 0); assert.equal(r.used, 0, 'One-to-one lessons use nothing'); assert.equal(r.calls, 1); assert.equal(r.people, 2);
  near(r.daily, 0.48); near(r.own, 0.06); assert.deepEqual(other, { calls: 0, daily: 0, own: 0 });
});
test('an hour counts by who is there: nobody, one learner, or two or more', () => {
  const { teachers: [r] } = videoUse([call({ ana: p('teacher', [0, 1]), l1: p('learner', [0.5, 1]), g: p('guest', [0.5, 0.75]) })], [], T + 9 * H);
  near(r.group, 0.25); near(r.oneToOne, 0.25); near(r.used, 0.25); assert.equal(r.people, 3); near(r.daily, 1.75 * 60 * 0.004); near(r.own, 0.05 * (0.25 * gbAnHour(3) + 0.25 * 1.2));
});
test('a call counts for the teacher who taught in it longest; calls with only teachers are kept apart', () => {
  const both = call({ ana: p('teacher', [0, 0.2]), ben: p('teacher', [0, 1]), l1: p('learner', [0, 1]) }), staff = call({ ana: p('teacher', [0, 1]), ben: p('teacher', [0, 1]) }, { room: 'r-9' });
  const { teachers, other } = videoUse([both, staff], [], T + 9 * H);
  assert.deepEqual(teachers.map((t) => t.uid), ['ben']); assert.equal(other.calls, 1); near(other.daily, 0.48);
});
test('a record that was never closed ends when it was last saved; one saved a moment ago is still on', () => {
  const open = call({ ana: p('teacher', [0, null]), l1: p('learner', [0, null]) }, { endedAt: null, savedAt: T + H / 2 });
  const ms = (c) => [...c.learners.values()].flat().reduce((t, [a, b]) => t + b - a, 0);
  near(ms(readCall(open, T + 5 * H)), H / 2); near(ms(readCall(open, T + H / 2 + 60000)), H / 2 + 60000);
  near(ms(readCall(call({ l1: p('learner', [0, 99]) }, { endedAt: T + 99 * H }), T + 100 * H)), 8 * H);
});
test('group rooms count from Daily’s numbers, once, even when the teacher looked in', () => {
  const meeting = (room) => ({ room, start_time: (T + 0.5 * H) / 1000, duration: 1800, participants: [{ user_name: 'Secret Name', duration: 1800 }, { user_name: 'Secret Name', duration: 1800 }] });
  const a = groupCount(meeting('r-a'), 'ana'), b = groupCount({ ...meeting('r-b'), participants: [...meeting('r-b').participants, { duration: 600 }] }, 'ana');
  assert.deepEqual(a, { room: 'r-a', by: 'ana', at: T + 0.5 * H, to: T + H, minutes: 60 }); assert.equal(groupCount({ room: 'r', start_time: 1 }, 'ana'), null); assert.equal(groupCount(meeting('r'), undefined), null);
  const main = call({ ana: p('teacher', [0, 0.5]), l1: p('learner', [0, 0.5]), l2: p('learner', [0, 0.5]), l3: p('learner', [0, 0.5]), l4: p('learner', [0, 0.5]) });
  const look = call({ ana: p('teacher', [0.5, 0.5 + 1 / 6]), l3: p('learner', [0.5, 1]), l4: p('learner', [0.5, 1]) }, { room: 'r-b', startedAt: T + 0.5 * H });
  const { teachers: [r] } = videoUse([main, look], [a, b], T + 9 * H);
  assert.equal(r.calls, 1); near(r.group, 0.5 + 1 / 6); assert.equal(r.oneToOne, 0); near(r.daily, (150 + 60 + 70) * 0.004);
});
test('a group lesson of an hour is one hour, whatever its size; two at once count once each; a call that started again is one lesson', () => {
  const size = (n, x) => call({ ana: p('teacher', [0, 1]), ...Object.fromEntries(Array.from({ length: n }, (_, i) => ['l' + i, p('learner', [0, 1])])) }, x), of = (...logs) => videoUse(logs, [], T + 9 * H).teachers[0];
  for (const n of [2, 6, 14]) near(of(size(n)).used, 1); near(of(size(2), size(3, { room: 'c-2' })).used, 2); near(of(size(2), size(2)).used, 1);
  // One person in two records of the same lesson is one learner.
  assert.equal(of(size(1), size(1)).group, 0); near(of(size(1), size(1)).oneToOne, 1);
});
test('one switch decides whether one-to-one lessons use the week', () => {
  const logs = [call({ ana: p('teacher', [0, 1]), l1: p('learner', [0, 1]) })];
  near(videoUse(logs, [], T + 9 * H, { hours: 5, oneToOne: true }).teachers[0].used, 1); near(videoUse(logs, [], T + 9 * H).teachers[0].used, 0); assert.deepEqual(VIDEO_WEEK, { hours: 5, oneToOne: false });
});

const fakeDb = (logs, docs = {}) => ({
  docs,
  collection: () => { const f = []; const q = { where: (k, op, v) => (f.push((d) => (op === '<' ? d[k] < v : d[k] >= v)), q), limit: () => q, get: async () => ({ docs: logs.filter((d) => f.every((x) => x(d))).map((d) => ({ data: () => d })) }) }; return q; },
  doc: (path) => ({ get: async () => ({ data: () => docs[path] }), set: async (d) => { docs[path] = { rooms: { ...docs[path]?.rooms, ...d.rooms } }; } }),
});
test('the report has the month, the last seven days beside it, and no names or learners', async () => {
  const early = call({ ana: p('teacher', [0, 1]), leo: p('learner', [0, 1]), kim: p('learner', [0, 1]) }), late = { ...call({ ana: { role: 'teacher', name: 'Secret Name', spans: [{ in: T + 240 * H, out: T + 242 * H }] }, ...Object.fromEntries(['leo', 'kim'].map((k) => [k, { role: 'learner', name: 'Secret Name', spans: [{ in: T + 240 * H, out: T + 242 * H }] }])) }), startedAt: T + 240 * H, endedAt: T + 242 * H };
  const db = fakeDb([early, late]); await keepGroupCounts(db, [null, { room: 'r-a', by: 'bo', at: T, to: T + H, minutes: 60 }]); await keepGroupCounts(db, [{ room: 'r-a', by: 'bo', at: T, to: T + H, minutes: 60 }]);
  assert.equal(Object.keys(db.docs['videoRoomUse/2026-12'].rooms).length, 1);
  const r = await videoUseReport(db, '2026-12', T + 245 * H);
  near(r.teachers.find((t) => t.uid === 'ana').group, 3); near(r.week.ana, 2); assert.equal(r.weekHours, 5); assert.equal(r.week.bo, undefined); assert.equal(r.more, false);
  assert.ok(!/Secret|leo|kim/.test(JSON.stringify(r)));
  assert.equal((await videoUseReport(db, '2026-11', T + 245 * H)).teachers.length, 0);
});
test('a month is a month', () => { assert.deepEqual(monthRange('2026-12'), [Date.UTC(2026, 11, 1), Date.UTC(2027, 0, 1)]); for (const m of ['', '2026-13', '2026-1', null, '2026-12-01']) assert.equal(monthRange(m), null); });
test('group rooms’ counts go after thirteen months', async () => {
  const gone = [], ids = ['2025-10', '2025-11', '2026-12'];
  await tidyGroupCounts({ collection: () => ({ listDocuments: async () => ids.map((id) => ({ id, delete: async () => gone.push(id) })) }) }, Date.parse('2026-12-28T00:00:00Z'));
  assert.deepEqual(gone, ['2025-10']);
});
