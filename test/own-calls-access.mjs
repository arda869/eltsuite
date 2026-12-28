// Calls on our own tool: the server's code (functions/calls) and both databases' rules, on disposable emulators.
// Who gets a pass and who doesn't, that one call never opens another, what each browser may write, turning off
// and removing, moving to Daily, counting, and Record together's relay. The relay is a stand-in; no key is used.
// npx firebase-tools@14 emulators:exec --only firestore,database --project demo-own-calls -c firebase.notebook.json "node test/own-calls-access.mjs"
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { get, ref, remove, serverTimestamp, set, update } from 'firebase/database';

const at = (v) => { const [host, port] = v.split(':'); return { host, port: Number(port) }; };
const projectId = 'demo-own-calls';
const env = await initializeTestEnvironment({ projectId, firestore: { ...at(process.env.FIRESTORE_EMULATOR_HOST), rules: await readFile('firestore.rules', 'utf8') }, database: { ...at(process.env.FIREBASE_DATABASE_EMULATOR_HOST), rules: await readFile('database.rules.json', 'utf8') } });
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore'), { getDatabase } = require('firebase-admin/database');
initializeApp({ projectId, databaseURL: `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST}?ns=${projectId}` });
const db = getFirestore(), rtdb = getDatabase();
const core = await import('../functions/calls/own-core.js'), { reserveCallRooms, takeDailyRooms } = await import('../functions/learning/call-rooms.js');
let n = 0; const ok = (what) => (n++, console.log('PASS', what));
const no = (p, code) => assert.rejects(p, (e) => String(e.code).includes(code) || assert.fail(`${e.code}: ${e.message}`));
const who = (uid) => ({ rt: env.authenticatedContext(uid).database(), fs: env.authenticatedContext(uid).firestore() });
let given = 0, back = [], down = false;
const turn = { servers: async (s) => { if (down) throw Object.assign(Error('refused'), { status: 403 }); return { ice: [{ urls: ['turn:t'], username: 'u' + ++given, credential: 'c' }], user: 'u' + given }; }, takeBack: async (u) => (back.push(u), true) };
const daily = async (by, what, learner) => (await takeDailyRooms(db, by, [what], learner))[0];
const it = (uid, data, now) => ({ db, rtdb, turn, daily, uid, data, ...(now ? { now } : {}) });
const start = async (uid, chat, connected = true) => (await reserveCallRooms(db, uid, ['chat:' + chat], connected))[0];
const R = (u, id, p) => ref(u.rt, `ownCalls/${id}/${p}`);
const seat = (sid) => ({ sid, at: serverTimestamp(), beat: serverTimestamp(), mic: true, cam: false, screen: false, micAt: serverTimestamp() });
const sig = (from, x = {}) => ({ from, s: 'a', to: 'b', n: 1, k: 'offer', d: '"v=0"', ...x });

try {
  await env.clearFirestore(); await env.clearDatabase();
  const W = {
    'users/tea': { role: 'teacher', displayName: 'Tea' }, 'users/tom': { role: 'teacher', displayName: 'Tom' }, 'users/out': { role: 'teacher' }, 'users/off': { role: 'teacher' }, 'users/u-mia': { role: 'learner', learnerId: 'mia', classId: 'c1' }, 'users/u-leo': { role: 'learner', learnerId: 'leo', classId: 'c1' },
    'accounts/tea': { org: 'o1' }, 'accounts/off': { suspended: true }, 'orgs/o1': { name: 'O', limits: { callMinutes: 100 }, usage: { callMinutes: 5 } },
    'chats/dm': { kind: 'dm', members: ['tea', 'mia'], names: { tea: 'Tea', mia: 'Mia' }, roles: { tea: 'teacher', mia: 'teacher' /* a page can say anything */ } },
    'chats/two': { kind: 'dm', members: ['tea', 'tom'], names: { tea: 'Tea', tom: 'Tom' }, roles: { tea: 'teacher', tom: 'teacher' } },
    'chats/kids': { kind: 'dm', members: ['mia', 'leo'], names: {}, roles: {} }, 'chats/bad': { kind: 'dm', members: ['tea', 'off'], names: {}, roles: {} },
    'chats/group': { kind: 'group', members: ['tea', 'tom', 'mia'], names: {}, roles: {} }, 'chats/self': { kind: 'dm', members: ['tea'], names: {}, roles: {} },
    'studios/s1': { host: 'tea', members: ['tea', 'tom'], state: 'waiting' }, 'studios/s2': { host: 'tom', members: ['tom'], state: 'waiting' },
  };
  for (const [k, v] of Object.entries(W)) await db.doc(k).set(v);
  for (let i = 0; i < 9; i++) await db.doc('callRooms/r-' + i).set({ name: 'r-' + i, url: 'https://daily.example/r-' + i, state: 'free', at: Date.now() });

  assert.match((await start('tea', 'dm')).url, /^https:/); await db.doc('admin/calls').set({ oneToOne: 'own' });
  assert.match((await start('tea', 'dm', false)).url, /^https:/); for (const c of ['group', 'self']) assert.match((await start('tea', c)).url, /^https:/);
  ok('Daily while the switch is off, while a key is missing, and for groups');

  const a = (await start('tea', 'dm')).name, rec = async (id) => (await db.doc('ownCalls/' + id).get()).data();
  assert.deepEqual([(await rec(a)).relay, (await rec(a)).host], [true, 'tea']);
  const two = (await start('tea', 'two')).name; assert.deepEqual([(await rec(two)).relay, (await rec(two)).host], [false, 'tea']);
  const kids = (await start('u-mia', 'kids')).name; assert.deepEqual([(await rec(kids)).relay, (await rec(kids)).host], [true, null]);
  await no(start('tom', 'dm'), 'permission-denied'); await no(start('off', 'bad'), 'permission-denied');
  await db.doc('orgs/o1').update({ 'usage.callMinutes': 100 }); await no(start('tea', 'dm'), 'resource-exhausted'); await db.doc('orgs/o1').update({ 'usage.callMinutes': 5 });
  ok('only people of the chat start one, who is a learner is read from accounts, and the organisation’s minutes hold');

  const p = await core.joinOwnCall(it('tea', { call: a })), m = await core.joinOwnCall(it('u-mia', { call: a }));
  assert.deepEqual([p.host, p.relay, p.role, m.host, m.role, m.key, m.name], [true, true, 'teacher', false, 'learner', 'mia', 'Mia']); assert.ok(p.ice[0].credential);
  for (const uid of ['tom', 'out', 'u-leo', undefined]) await no(core.joinOwnCall(it(uid, { call: a })), 'permission-denied');
  await no(core.joinOwnCall(it('tom', { call: a, code: 'nothing' })), 'permission-denied'); await no(core.joinOwnCall(it('off', { call: a })), 'permission-denied'); await no(core.joinOwnCall(it('tea', { call: '../x' })), 'invalid-argument');
  ok('a pass only for the two people of the call');

  const tea = who('tea'), mia = who('u-mia'), leo = who('u-leo'), nobody = { rt: env.unauthenticatedContext().database() };
  await assertSucceeds(set(R(tea, a, 'here/tea'), seat('a'))); await assertSucceeds(set(R(mia, a, 'here/u-mia'), { ...seat('b'), avatar: 'fox' }));
  await assertSucceeds(get(R(mia, a, 'here'))); await assertSucceeds(get(R(mia, a, 'who'))); await assertSucceeds(update(R(tea, a, 'here/tea'), { mic: false, beat: serverTimestamp() }));
  await assertSucceeds(set(R(tea, a, 'sig/u-mia/x1'), sig('tea'))); await assertSucceeds(get(R(mia, a, 'sig/u-mia'))); await assertSucceeds(remove(R(mia, a, 'sig/u-mia/x1')));
  await assertSucceeds(set(R(mia, a, 'use/u-mia/b'), { from: serverTimestamp(), to: serverTimestamp(), got: 0 })); await assertSucceeds(update(R(mia, a, 'use/u-mia/b'), { to: serverTimestamp(), got: 1000 }));
  await assertFails(update(R(mia, a, 'use/u-mia/b'), { from: 1 })); await assertFails(set(R(mia, a, 'use/tea/b'), { from: serverTimestamp(), to: serverTimestamp(), got: 0 }));
  await assertFails(set(R(mia, a, 'here/tea'), seat('x'))); await assertFails(update(R(mia, a, 'here/u-mia'), { micAt: Date.now() + 1e7 })); await assertFails(update(R(mia, a, 'here/u-mia'), { host: true }));
  await assertFails(set(R(mia, a, 'sig/tea/x'), sig('tea'))); await assertFails(set(R(mia, a, 'sig/tea/x'), sig('u-mia', { d: 'x'.repeat(60001) }))); await assertFails(get(R(tea, a, 'sig/u-mia')));
  await assertFails(set(R(mia, a, 'sig/tom/x'), sig('u-mia')));
  for (const q of ['who/u-mia/host', 'who/u-leo', 'off/tea/audio', 'moved', 'gone/tea']) await assertFails(set(R(mia, a, q), true));
  ok('each writes only their own seat, words and minutes; nobody makes themselves the host');
  for (const u of [leo, who('tom'), nobody]) { for (const q of ['here', 'who', 'off', 'moved', 'sig/tea', '']) await assertFails(get(R(u, a, q))); await assertFails(set(R(u, a, 'here/u-leo'), seat('z'))); await assertFails(set(R(u, a, 'sig/tea/z'), sig('u-leo'))); }
  await core.joinOwnCall(it('u-mia', { call: kids })); await assertFails(set(R(mia, two, 'here/u-mia'), seat('b'))); await assertFails(get(R(mia, two, 'here')));
  await assertFails(getDoc(doc(tea.fs, 'ownCalls', a))); await assertFails(setDoc(doc(tea.fs, 'ownCalls', 'x'), { state: 'on' })); await assertFails(getDoc(doc(tea.fs, 'ownCallUse', '2026-12'))); await assertFails(setDoc(doc(tea.fs, 'admin', 'calls'), { oneToOne: 'own' }));
  ok('a pass for one call opens no other, and people outside see nothing of it');

  for (const f of [core.turnOff, core.removeOne]) { await no(f(it('u-mia', { call: a, who: 'tea', what: 'audio' })), 'permission-denied'); await no(f(it('tom', { call: a, who: 'u-mia', what: 'audio' })), 'permission-denied'); }
  await no(core.turnOff(it('tea', { call: a, who: 'u-mia', what: 'all' })), 'invalid-argument'); await no(core.turnOff(it('tea', { call: a, who: 'u-leo', what: 'audio' })), 'invalid-argument');
  await core.turnOff(it('tea', { call: a, who: 'u-mia', what: 'audio' })); assert.ok((await get(R(mia, a, 'off/u-mia/audio'))).val() > 0); await assertFails(remove(R(mia, a, 'off/u-mia')));
  await core.removeOne(it('tea', { call: a, who: 'u-mia' })); assert.deepEqual(back, ['u2']);
  await assertFails(set(R(mia, a, 'here/u-mia'), seat('b'))); await assertFails(set(R(mia, a, 'sig/tea/y'), sig('u-mia'))); assert.equal((await get(R(mia, a, 'gone/u-mia'))).val(), true); await no(core.joinOwnCall(it('u-mia', { call: a })), 'permission-denied');
  ok('turning off and removing are the teacher’s, written by the server, and removed means out');

  assert.equal((await core.leaveOwnCall(it('tom', { call: two }))).over, true);
  await db.doc('chats/dm').update({ call: { url: 'own:' + a, room: a, ended: null } });
  assert.equal((await core.leaveOwnCall(it('tea', { call: a, sid: 'other-tab' }))).over, false); assert.equal((await core.leaveOwnCall(it('tea', { call: a, sid: 'a' }))).over, true);
  assert.equal((await rec(a)).state, 'over'); assert.ok(!JSON.stringify(await rec(a)).includes('Mia')); assert.equal((await rtdb.ref('ownCalls/' + a).get()).exists(), false); assert.ok((await db.doc('chats/dm').get()).get('call').ended);
  await no(core.joinOwnCall(it('tea', { call: a })), 'failed-precondition'); await assertFails(set(R(tea, a, 'here/tea'), seat('a')));
  assert.equal((await db.doc('callActiveReservations/tea').get()).get('rooms')[a], undefined);
  ok('the last to leave closes it: nothing live is left, its names go, and nobody comes back');

  const b = (await start('tea', 'dm')).name, code = 'abcdefghjk'; await db.doc('chats/dm').update({ call: { url: 'own:' + b, room: b, ended: null, code } }); await db.doc('callLinks/' + code).set({ url: 'own:' + b, by: 'tea' });
  await core.joinOwnCall(it('tea', { call: b })); await no(core.joinOwnCall(it('tom', { call: kids, code })), 'permission-denied');
  const [g1, g2] = await Promise.all([core.joinOwnCall(it(undefined, { call: b, code })), core.joinOwnCall(it('tom', { call: b, code }))]); assert.match(g1.moved, /^https:/); assert.equal(g1.moved, g2.moved, 'Two who come together get one room');
  assert.equal((await db.doc('chats/dm').get()).get('call').url, g1.moved); assert.equal((await db.doc('callLinks/' + code).get()).get('url'), g1.moved); assert.equal((await get(R(tea, b, 'moved'))).val(), g1.moved);
  assert.equal((await db.doc('callRooms/' + g1.moved.split('/').pop()).get()).get('by'), 'tea', 'Its host key is the starter’s'); assert.deepEqual(await core.joinOwnCall(it('u-mia', { call: b })), { moved: g1.moved });
  const c = (await start('tea', 'two')).name; down = true; assert.match((await core.joinOwnCall(it('tom', { call: c }))).moved, /^https:/); down = false;
  ok('a guest with the link, or a relay that says no, moves everyone to one Daily room');

  const t0 = Date.now(), d = (await start('tea', 'two')).name; await core.joinOwnCall(it('tea', { call: d }));
  await rtdb.ref(`ownCalls/${d}`).update({ 'here/tea': { ...seat('q'), at: t0, beat: t0, micAt: null }, 'use/tea/q': { from: t0, to: t0 + 600000, got: 3e6 }, 'use/tom/r': { from: t0, to: t0 + 300000, got: 1e6 } });
  const before = (await db.doc('ownCallUse/' + core.monthOf(t0)).get()).data();
  assert.equal((await core.tidyOwnCalls({ db, rtdb, now: t0 + 60000 })).closed, 0); assert.ok((await core.tidyOwnCalls({ db, rtdb, now: t0 + 900000 })).closed >= 1); assert.equal((await core.tidyOwnCalls({ db, rtdb, now: t0 + 900001 })).closed, 0, 'Counted once');
  const use = (await db.doc('ownCallUse/' + core.monthOf(t0 + 900000)).get()).data();
  assert.deepEqual([use.orgs.o1.length - (before.orgs.o1?.length ?? 0), use.orgs.o1.bytes - (before.orgs.o1?.bytes ?? 0)].map(Math.round), [10, 4e6]); assert.ok(use.minutes - before.minutes >= 15);
  assert.ok((await core.tidyOwnCalls({ db, rtdb, now: t0 + 31 * 864e5 })).deleted >= 4); assert.equal((await db.collection('ownCalls').get()).size, 0);
  ok('a call nobody closed is counted once for its organisation, and its note goes after 30 days');

  assert.equal((await core.relayForStudio(it('tea', { studio: 's1' }))).ice, null); await db.doc('admin/calls').set({ together: 'own' });
  const s = await core.relayForStudio(it('tea', { studio: 's1' })); assert.ok(s.ice.length && s.pass); await no(core.relayForStudio(it('tea', { studio: 's2' })), 'permission-denied'); await no(core.relayForStudio(it('u-mia', { studio: 's1' })), 'permission-denied');
  assert.equal((await core.relayForStudio({ ...it('tea', { studio: 's1' }), turn: null })).ice, null); down = true; assert.equal((await core.relayForStudio(it('tea', { studio: 's1' }))).ice, null); down = false;
  assert.equal((await core.relayUsed(it('tea', { pass: s.pass, bytes: 5e5 }))).counted, true); assert.equal((await core.relayUsed(it('tea', { pass: s.pass, bytes: 4e5 }))).counted, false); await no(core.relayUsed(it('tom', { pass: s.pass, bytes: 9e5 })), 'permission-denied');
  assert.equal((await db.doc('ownCallUse/' + core.monthOf(Date.now())).get()).data().kinds.together.bytes, 5e5);
  ok('Record together: the relay for its own people only, as before without it, and its data is counted');
  console.log(`${n} checks passed.`);
} catch (e) { console.error(e); process.exitCode = 1; } finally { await env.cleanup(); process.exit(); }
