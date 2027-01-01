// “Who was there?” (src/lib/register.ts): which finished lessons ask for it, who can have been there, and what one save writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: (k) => void store.delete(k), clear: () => store.clear() };
globalThis.window ??= Object.assign(new EventTarget(), { localStorage, location: { search: '', hash: '', href: 'http://localhost/', origin: 'http://localhost', pathname: '/' } });
globalThis.location ??= window.location;
globalThis.sessionStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document ??= Object.assign(new EventTarget(), { documentElement: { dataset: {}, style: {} }, createElement: () => ({ style: {} }), visibilityState: 'visible' });
globalThis.BroadcastChannel = class { postMessage() {} addEventListener() {} close() {} };
const mock = (f) => new URL(`./mock/${f}`, import.meta.url).pathname;
const alias = { 'firebase/app': mock('app.ts'), 'firebase/auth': mock('auth.ts'), 'firebase/firestore': mock('firestore.ts'), 'firebase/database': mock('database.ts'), 'firebase/functions': mock('functions.ts'), 'firebase-functions/v2/https': mock('server-shims.ts'), 'firebase-functions/v2/firestore': mock('server-shims.ts'), 'firebase-admin/firestore': mock('server-shims.ts'), 'firebase-admin/database': mock('server-shims.ts'), 'firebase-admin/auth': mock('server-shims.ts') };
const out = await build({ stdin: { contents: `export * from './src/lib/register.ts'; export { timeInClass, minutesOf } from './src/lib/reports.ts'; export * as fs from './test/mock/firestore.ts';`, resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' }, alias, bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.css': 'empty', '.webp': 'empty', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' }, define: { 'import.meta.env': '{}', __BUILD__: '""' }, logLevel: 'error', packages: 'external' });
// Never the real Firebase: what runs here talks to the stand-in, or doesn't run.
assert.ok(!/from\s*["']firebase\//.test(out.outputFiles[0].text), 'the real Firebase is in the bundle');
const file = new URL('./.register.mjs', import.meta.url);
await writeFile(file, out.outputFiles[0].text);
let app; try { app = await import(file.href); } finally { await unlink(file); }
const { fs } = app, db = {}, C = 'c1', HOUR = 36e5, DAY = 24 * HOUR;

const day = (n, h = 10) => { const d = new Date(2027, 0, 4 + n, h); return d.getTime(); }, now = day(0, 15);
const session = (id, start, more = {}) => ({ id, owner: 't', ownerName: 'Arda', kind: 'class', title: 'B1 Evening', classId: C, start, mins: 90, online: false, ...more });
const lesson = (id, mode, at, more = {}) => ({ id, title: id, type: 'lesson', mode, order: 0, schedule: at ? { at } : null, ...more });
const ms = (t) => ({ toMillis: () => t });
const mia = { id: 'l-mia', authUid: 'mia', displayName: 'Mia' }, leo = { id: 'l-leo', authUid: 'leo', displayName: 'Leo', createdAt: ms(day(0, 23)) }, ana = { id: 'l-ana', authUid: 'ana', displayName: 'Ana', createdAt: ms(day(1, 9)) };
const time = (s, n = 0) => ({ s, start: s.start + n * 7 * DAY, end: s.start + n * 7 * DAY + s.mins * 60000, week: n });
const rows = async (col) => (await fs.getDocs(fs.collection(db, 'classes', C, col))).docs.map((d) => ({ ...d.data(), id: d.id }));

test('asked only for a class lesson that is over, face to face, and wasn’t cancelled', () => {
  const o = time(session('s', day(0))), paper = lesson('p', 'printouts'), can = (x, item) => app.canRecord(x, item, now);
  for (const item of [paper, lesson('d', 'devices'), undefined]) assert.equal(can(o, item), true);
  assert.equal(can({ ...o, end: now + 1 }, paper), false, 'still on');
  assert.equal(can({ ...o, off: { weeks: [0] } }, paper), false, 'cancelled');
  assert.equal(can(time(session('s', day(0), { kind: 'meeting', classId: null })), undefined), false);
  const online = time(session('s', day(0), { online: true }));
  assert.equal(can(online, lesson('o', 'online')), false); assert.equal(can(online, undefined), false); assert.equal(can(online, paper), true, 'a lesson on paper has no video');
});
test('a lesson taught live keeps its own record', () => {
  const item = lesson('d', 'devices', day(0)), live = [{ id: 'd_mia', itemId: 'd', uid: 'mia', learnerId: 'l-mia', minutes: 42, day: '2027-01-04', firstAt: day(0), lastAt: day(0, 11) }];
  assert.equal(app.recordOf(time(session('s', day(0))), item, [], live).live, true);
  assert.deepEqual(app.pastTimes(C, [session('s', day(0))], [item], [], live, day(-30), now), []);
});
test('who can have been there: nobody who joined after that day, and anyone written down who has left', () => {
  const names = (start, kept = []) => app.whoCould([mia, leo, ana], start, kept).map((p) => p.name);
  assert.deepEqual(names(day(0)), ['Leo', 'Mia'], 'Leo joined later the same day'); assert.deepEqual(names(day(1)), ['Ana', 'Leo', 'Mia']);
  assert.deepEqual(names(day(0), [{ id: 'x', uid: 'gone', learnerId: 'l-gone', name: 'Tom', itemId: 'p', minutes: 0, corrected: 90 }]), ['Leo', 'Mia', 'Tom']);
});
test('one save writes who was there into the one attendance, and Undo takes all of it back', async () => {
  const o = time(session('s', day(0))), item = lesson('beach', 'printouts', day(0)), kept = app.recordOf(o, item, [], []), people = app.whoCould([mia, leo, ana], o.start, []);
  const first = app.saveRegister(C, o, item, kept, people, new Set(['mia']), ' Pages 32 and 33 '); await first.done;
  let att = await rows('attendance'), regs = await rows('registers');
  assert.deepEqual(att.map(({ id, itemId, uid, learnerId, name, day: d, minutes, corrected }) => [id, itemId, uid, learnerId, name, d, minutes, corrected]), [['beach_mia', 'beach', 'mia', 'l-mia', 'Mia', '2027-01-04', 0, 90]]);
  assert.equal(regs.length, 1); assert.deepEqual([regs[0].itemId, regs[0].key, regs[0].did, regs[0].day], ['beach', 'beach', 'Pages 32 and 33', '2027-01-04']);
  assert.ok(!JSON.stringify(regs).includes('leo'), 'who was away isn’t written anywhere');
  assert.deepEqual([app.timeInClass(att, 'mia').lessons, app.timeInClass(att, 'mia').minutes, app.timeInClass(att, 'leo').lessons], [1, 90, 0]);
  // Changed later: only what is different is written, and minutes the teacher corrected stay.
  await fs.setDoc(fs.doc(db, 'classes', C, 'attendance', 'beach_mia'), { corrected: 45 }, { merge: true });
  att = await rows('attendance'); const again = app.recordOf(o, item, regs, att);
  const second = app.saveRegister(C, o, item, again, app.whoCould([mia, leo], o.start, again.rows), new Set(['mia', 'leo']), ''); await second.done;
  att = await rows('attendance'); assert.deepEqual(att.map((a) => [a.uid, a.corrected]).sort(), [['leo', 90], ['mia', 45]]); assert.equal((await rows('registers'))[0].did, '');
  await second.undo(); assert.deepEqual((await rows('attendance')).map((a) => [a.uid, a.corrected]), [['mia', 45]]); assert.equal((await rows('registers'))[0].did, 'Pages 32 and 33');
  // Cleared, and put back.
  const clear = app.clearRegister(C, app.recordOf(o, item, await rows('registers'), await rows('attendance'))); await clear.done;
  assert.deepEqual([await rows('attendance'), await rows('registers')], [[], []]); await clear.undo(); assert.equal((await rows('attendance')).length, 1); assert.equal((await rows('registers')).length, 1);
});
test('everybody away is written down too, and a time with no lesson or a lesson given twice has a record of its own', async () => {
  const o = time(session('weekly', day(0), { repeat: { freq: 'week', every: 1, end: 'never' } }), 2), kept = app.recordOf(o, undefined, [], []);
  assert.equal(kept.key, 'weekly_2'); await app.saveRegister(C, o, undefined, kept, app.whoCould([mia], o.start, []), new Set(), 'Nobody came').done;
  const regs = await rows('registers'), reg = regs.find((r) => r.id === 'weekly_2'); assert.equal(reg.itemId, ''); assert.equal(app.recordOf(o, undefined, regs, []).reg.did, 'Nobody came');
  const back = app.timeOfRegister(C, reg); assert.deepEqual([back.s.id, back.week, back.start, back.end], ['weekly', 2, o.start, o.end]);
  const twice = time(session('later', day(1))); assert.equal(app.recordOf(twice, lesson('beach', 'printouts'), regs, await rows('attendance')).key, 'later_0');
});
test('Reports lists finished times, the calendar’s and lessons with a date of their own, the latest first', () => {
  const items = [lesson('alone', 'printouts', day(-1)), lesson('soon', 'printouts', day(2)), lesson('beach', 'printouts', day(0))];
  const list = app.pastTimes(C, [session('s', day(0)), session('off', day(-2), { skip: [0], off: [{ weeks: [0] }] }), session('next', day(2))], items, [], [], day(-30), now);
  assert.deepEqual(list.map((p) => [p.item?.id, p.kept.key]), [['beach', 'beach'], ['alone', 'alone']]);
});
