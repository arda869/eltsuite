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

  // Super Admin → Use of video: only a super admin asks, no browser reads the counts, and no learner is named.
  const { videoUseFor } = await import('../functions/calls/use.js'), { keepGroupCounts, tidyGroupCounts } = await import('../functions/calls/use-core.js');
  const day = Date.parse('2027-03-10T10:00:00Z'), hour = 3600e3, boss = { uid: 'boss', token: { email: 'boss@example.com', email_verified: true } };
  await db.doc('superAdmins/boss@example.com').set({ name: 'Boss' });
  await db.doc('callLogs/v1').set({ kind: 'class', room: 'c-v', startedAt: day, endedAt: day + hour, savedAt: day + hour, readers: ['tea'], people: { tea: { name: 'Tea', role: 'teacher', spans: [{ in: day, out: day + hour }] }, mia: { name: 'Mia', role: 'learner', spans: [{ in: day, out: day + hour }] } } });
  await keepGroupCounts(db, [{ room: 'r-g', by: 'tom', at: day, to: day + hour, minutes: 120 }]); await keepGroupCounts(db, [{ room: 'r-h', by: 'tom', at: day, to: day + hour, minutes: 60 }]);
  const seen = await videoUseFor(db, boss, { month: '2027-03' }, day + 2 * hour);
  assert.deepEqual(Object.fromEntries(seen.teachers.map((t) => [t.uid, t.oneToOne])), { tea: 1, tom: 0 }); assert.equal(seen.week.tea, 0); assert.equal(seen.weekHours, 5); assert.ok(!/mia/i.test(JSON.stringify(seen)));
  await no(videoUseFor(db, { uid: 'tea', token: { email: 'tea@example.com', email_verified: true } }, { month: '2027-03' }), 'permission-denied');
  await no(videoUseFor(db, { ...boss, token: { ...boss.token, email_verified: false } }, { month: '2027-03' }), 'permission-denied'); await no(videoUseFor(db, null, { month: '2027-03' }), 'permission-denied'); await no(videoUseFor(db, boss, { month: 'x' }), 'invalid-argument');
  const bossFs = env.authenticatedContext('boss', { email: 'boss@example.com', email_verified: true }).firestore();
  for (const f of [who('tea').fs, bossFs]) { await assertFails(getDoc(doc(f, 'videoRoomUse', '2027-03'))); await assertFails(setDoc(doc(f, 'videoRoomUse', '2027-03'), { rooms: {} })); }
  await assertFails(getDoc(doc(bossFs, 'callLogs', 'v1')));
  // Settings → Plan and usage: a teacher gets their own week, never anyone else's, and never a list or a name.
  const { teacherVideoUseFor } = await import('../functions/calls/use.js'), me = (uid) => ({ uid, token: { email: `${uid}@example.com`, email_verified: true } });
  for (const [uid, role] of [['tea', 'teacher'], ['tom', 'teacher'], ['mia', 'learner']]) await db.doc('users/' + uid).set({ role }, { merge: true });
  assert.deepEqual(await teacherVideoUseFor(db, me('tea'), {}, day + 2 * hour), { used: 0, oneToOne: 1, calls: 1, next: Date.parse('2027-03-15T00:00:00Z') });
  assert.equal((await teacherVideoUseFor(db, me('tom'), { uid: 'tom' }, day + 2 * hour)).oneToOne, 0); assert.equal((await teacherVideoUseFor(db, boss, { uid: 'tea' }, day + 2 * hour)).oneToOne, 1);
  assert.equal((await teacherVideoUseFor(db, me('tea'), null, Date.parse('2027-03-15T00:00:00Z'))).oneToOne, 0); // Monday: a new week
  await no(teacherVideoUseFor(db, me('tom'), { uid: 'tea' }), 'permission-denied'); await no(teacherVideoUseFor(db, me('mia'), {}), 'permission-denied'); await no(teacherVideoUseFor(db, null, {}), 'unauthenticated'); await no(teacherVideoUseFor(db, me('tea'), { uid: 'a/b' }), 'invalid-argument');
  ok('plan and usage: a teacher gets only their own week, and a learner none');

  // A plan, space, allowances and notes: only a super admin writes them; codes with a plan are theirs too.
  await db.doc('accounts/tea').set({ plan: 'free', usedBytes: 5, org: 'orgn' }); await db.doc('orgs/orgn').set({ name: 'N', adminEmails: ['orgadmin@example.com'], teachers: { tea: {} } });
  const teaFs = env.authenticatedContext('tea', { email: 'tea@example.com', email_verified: true }).firestore();
  for (const x of [{ plan: 'video' }, { plan: 'ai' }, { limitGb: 99 }, { apps: { schwa: true } }, { teacherTrainer: true }, { usedBytes: 0 }]) { await assertFails(setDoc(doc(teaFs, 'accounts', 'tea'), x, { merge: true })); await assertFails(setDoc(doc(teaFs, 'accounts', 'tom'), x, { merge: true })); }
  for (const f of [['aiPilot', 'tea'], ['aiAllowances', 'tea'], ['aiFeatureUsage', 'tea', 'days', '2027-03-10'], ['superAdmins', 'tea@example.com']]) await assertFails(setDoc(doc(teaFs, ...f), { on: true, enabled: true }));
  await assertSucceeds(getDoc(doc(teaFs, 'accounts', 'tea'))); await assertFails(getDoc(doc(teaFs, 'accounts', 'tom')));
  for (const plan of ['teacher', 'ai', 'video', 'free']) await assertSucceeds(setDoc(doc(bossFs, 'accounts', 'tea'), { plan, limitGb: 20 }, { merge: true }));
  const planCode = (by, x) => ({ by, uses: 0, usedBy: {}, maxUses: 1, on: true, at: 1, ...x });
  for (const plan of ['teacher', 'ai', 'video']) { await assertSucceeds(setDoc(doc(bossFs, 'inviteCodes', 'PLANCODE' + plan), planCode('boss', { plan }))); await assertFails(setDoc(doc(teaFs, 'inviteCodes', 'TEACODE1' + plan), planCode('tea', { plan }))); }
  await assertFails(setDoc(doc(bossFs, 'inviteCodes', 'PLANCODEschool'), planCode('boss', { plan: 'school' })));
  // A super admin's note: only super admins read or write it.
  const { serverTimestamp: when, deleteDoc } = await import('firebase/firestore'), said = (by, x) => ({ note: 'Met in Leeds', by, at: when(), ...x });
  await assertSucceeds(setDoc(doc(bossFs, 'teacherNotes', 'tea'), said('boss'))); await assertSucceeds(getDoc(doc(bossFs, 'teacherNotes', 'tea')));
  for (const x of [said('tea'), said('boss', { note: 'x'.repeat(5001) }), said('boss', { more: 1 })]) await assertFails(setDoc(doc(bossFs, 'teacherNotes', 'tea'), x));
  for (const f of [teaFs, who('mia').fs, env.authenticatedContext('orgadmin', { email: 'orgadmin@example.com', email_verified: true }).firestore(), env.unauthenticatedContext().firestore()]) { await assertFails(getDoc(doc(f, 'teacherNotes', 'tea'))); await assertFails(setDoc(doc(f, 'teacherNotes', 'tea'), said('tea'))); await assertFails(deleteDoc(doc(f, 'teacherNotes', 'tea'))); }
  ok('plans and notes: only a super admin sets a plan, space, apps or a code with a plan');

  await tidyGroupCounts(db, day + 500 * 24 * hour); assert.equal((await db.doc('videoRoomUse/2027-03').get()).exists, false);
  ok('use of video: only a super admin gets it, with numbers and no learners, and no browser reads the counts');

  // ---- a class
  const K = await import('../functions/calls/classCall.js');
  for (const [k, v] of Object.entries({
    'classes/c1': { teacherId: 'tea', coTeachers: { tom: { role: 'viewer' } }, name: 'B1', classCode: 'B1-AAA', learnerCount: 2, status: 'active', org: 'o1', video: { url: 'https://daily.example/c-1', room: 'c-1' } }, 'classes/c2': { teacherId: 'out', learnerCount: 1, status: 'active', video: { url: 'https://daily.example/c-2', room: 'c-2' } },
    'classes/big': { teacherId: 'tea', learnerCount: 15, status: 'active', video: { url: 'https://daily.example/c-3', room: 'c-3' } }, 'classCodes/B1-AAA': { classId: 'c1' }, 'classes/c1/members/u-mia': { learnerId: 'mia' }, 'classes/c1/members/u-leo': { learnerId: 'leo' }, 'users/u-ana': { role: 'learner', learnerId: 'ana' },
  })) await db.doc(k).set(v);
  const did = []; let sn = 0;
  const sfu = { open: async () => 'ses-' + ++sn, publish: async (s, o, t) => (did.push(['publish', s, ...t.map((x) => x.trackName)]), { answer: 'v=0 answer', names: t.map((x) => x.trackName) }), take: async (s, l) => (did.push(['take', s, ...l.map((x) => x.sessionId + ' ' + x.trackName)]), { offer: 'v=0 offer', tracks: l.map((x, i) => ({ ...x, mid: String(i) })) }), answer: async () => true, layer: async (s, l) => (did.push(['layer', s, l]), true), close: async (s, m) => (did.push(['close', s, ...m]), true) };
  const cit = (uid, data, more = {}) => ({ db, rtdb, sfu, turn, uid, data, ...more }), call = 'class-c1', own = async (id = 'c1') => (await db.doc('classes/' + id).get()).get('video').own ?? null, sdp = 'v=0'.padEnd(40, ' ');
  await no(K.chooseClass(cit('', { class: 'big', on: true })), 'failed-precondition'); await no(K.chooseClass(cit('', { code: 'nope', on: true })), 'not-found'); await no(K.chooseClass(cit('', { class: 'c1', on: true }, { sfu: null })), 'failed-precondition');
  assert.deepEqual(await K.joinClassCall(cit('tea', { call })), { moved: 'https://daily.example/c-1' }, 'Daily until it is chosen');
  assert.equal((await K.chooseClass(cit('', { code: 'b1-aaa', on: true }))).now, 'own'); assert.equal(await own(), 'own:class-c1');
  const [jt, jm] = await Promise.all([K.joinClassCall(cit('tea', { call })), K.joinClassCall(cit('u-mia', { call }))]);
  assert.equal(jt.call, jm.call, 'Two who come together get one call'); assert.deepEqual([jt.host, jm.host, jm.role], [true, false, 'learner']); assert.equal((await K.joinClassCall(cit('tom', { call }))).host, false, 'A teacher who only views the class isn’t its host');
  for (const u of ['out', 'u-ana', 'off']) await no(K.joinClassCall(cit(u, { call })), 'permission-denied'); await no(K.joinClassCall(cit(undefined, { call })), 'unauthenticated');
  ok('a class is chosen by a super admin, and its call is for its own teachers and learners only');

  const id = jt.call, mark = (u, sid) => set(R(who(u), id, 'here/' + u), seat(sid)); await K.joinClassCall(cit('u-leo', { call })); await mark('tea', 'a'); await mark('u-mia', 'b'); await mark('u-leo', 'c');
  const send = (uid, sid, kinds, more = {}) => K.sendTracks(cit(uid, { call: id, sid, fresh: true, offer: sdp, tracks: kinds.map((kind, i) => ({ kind, mid: String(i) })), ...more }));
  await send('u-mia', 'b', ['audio', 'video']); await send('tea', 'a', ['audio']);
  await no(send('u-mia', 'z', ['screen'], { fresh: false }), 'failed-precondition'); await no(send('out', 'z', ['audio']), 'permission-denied'); await no(send('u-mia', 'b', ['audio', 'audio']), 'invalid-argument');
  const r = await K.takeTracks(cit('u-leo', { call: id, sid: 'c', fresh: true, want: [{ uid: 'u-mia', kind: 'audio' }, { uid: 'u-mia', kind: 'video', layer: 1 }, { uid: 'tea', kind: 'video' }, { uid: 'nobody', kind: 'audio' }] }));
  assert.deepEqual(r.got.map((x) => x.uid + x.kind), ['u-miaaudio', 'u-miavideo']); assert.ok(!/ses-|audio-|video-/.test(JSON.stringify(r)), 'No name of Cloudflare’s reaches a page');
  for (const u of [mia, tea]) { await assertFails(get(R(u, id, 'sfu'))); await assertFails(set(R(u, id, 'on/u-leo/audio'), 'x')); await assertSucceeds(get(R(u, id, 'on'))); } await assertFails(get(R(who('out'), id, 'on')));
  // Another class's call: its people can't be asked for from here, and this pass opens nothing there.
  await db.doc('classes/c2/members/u-ana').set({ learnerId: 'ana' }); await K.chooseClass(cit('', { class: 'c2', on: true })); const j2 = await K.joinClassCall(cit('u-ana', { call: 'class-c2' }));
  await no(K.takeTracks(cit('u-ana', { call: id, sid: 'x', fresh: true, want: [] })), 'permission-denied'); assert.deepEqual((await K.takeTracks(cit('u-ana', { call: j2.call, sid: 'x', fresh: true, want: [{ uid: 'u-mia', kind: 'audio' }] }))).got, []);
  await no(K.sizeTracks(cit('u-leo', { call: id, sid: 'other', sizes: [] })), 'failed-precondition'); did.length = 0; await K.sizeTracks(cit('u-leo', { call: id, sid: 'c', sizes: [{ mid: '1', layer: 2 }, { mid: '9', layer: 2 }] })); assert.deepEqual(did[0][2], [{ mid: '1', layer: 2 }], 'Only one’s own lines');
  ok('sound and pictures are asked for by person, inside one call, and Cloudflare’s names stay on the server');

  for (const f of [K.classOff, K.classRemove]) for (const u of ['u-leo', 'tom']) await no(f(cit(u, { call: id, who: 'u-mia', what: 'audio' })), 'permission-denied');
  did.length = 0; await K.classOff(cit('tea', { call: id, who: ['u-mia', 'u-leo', 'tea'], what: 'audio' })); assert.deepEqual(did.map((x) => x[0]), ['close']); assert.equal((await get(R(mia, id, 'on/u-mia/audio'))).val(), null); assert.ok((await get(R(mia, id, 'off/u-mia/audio'))).val()); assert.equal((await get(R(mia, id, 'off/tea'))).val(), null);
  did.length = 0; await K.classRemove(cit('tea', { call: id, who: 'u-leo' })); assert.ok(did.some((x) => x[0] === 'close'), 'They are sent nothing more'); await no(K.joinClassCall(cit('u-leo', { call })), 'permission-denied'); await no(send('u-leo', 'c', ['audio']), 'permission-denied'); await assertFails(get(R(leo, id, 'here')));
  ok('a teacher’s off and out are done at Cloudflare by the server');

  // Groups: each has a call of its own, and a learner is let into theirs only.
  await db.doc('classes/c1/groupRooms/mia').set({ group: 'g1' }); await db.doc('classes/c1/groupRooms/ana').set({ group: 'g2' }); await db.doc('classes/c1/members/u-ana').set({ learnerId: 'ana' });
  await no(K.openGroups(db, { uid: 'tea', classId: 'c1', cls: {}, groups: ['a/b'] }), 'invalid-argument');
  const rooms = await K.openGroups(db, { uid: 'tea', classId: 'c1', cls: (await db.doc('classes/c1').get()).data(), groups: ['g1', 'g2'] }); assert.equal(rooms[0].url, 'own:class-c1/g1');
  const ga = await K.joinClassCall(cit('u-mia', { call: 'class-c1/g1' })), gb = await K.joinClassCall(cit('u-ana', { call: 'class-c1/g2' })); assert.equal(new Set([ga.call, gb.call, id]).size, 3);
  await no(K.joinClassCall(cit('u-mia', { call: 'class-c1/g2' })), 'permission-denied'); await no(K.joinClassCall(cit('u-leo', { call: 'class-c1/g1' })), 'permission-denied'); await no(K.joinClassCall(cit('tea', { call: 'class-c1/g9' })), 'failed-precondition');
  await no(send('u-mia', 'b', ['audio']), 'permission-denied'); await assertFails(get(R(mia, id, 'on'))); assert.equal((await K.joinClassCall(cit('tea', { call: 'class-c1/g2' }))).call, gb.call);
  await db.doc('classes/c1/groupRooms/mia').set({ group: 'g2' }); assert.equal((await K.joinClassCall(cit('u-mia', { call: 'class-c1/g2' }))).call, gb.call); await assertFails(get(R(mia, ga.call, 'here')));
  // A group whose call was closed while nobody was in it opens again.
  await core.finishOwnCall({ db, rtdb, id: gb.call }); assert.notEqual((await K.joinClassCall(cit('u-mia', { call: 'class-c1/g2' }))).call, gb.call); assert.equal((await K.joinClassCall(cit('u-mia', { call }))).call, id);
  // A teacher who writes our tool into their own class, without a super admin's choice, is on Daily.
  await db.doc('classes/big').update({ 'video.own': 'own:class-big' }); assert.deepEqual(await K.joinClassCall(cit('tea', { call: 'class-big' })), { moved: 'https://daily.example/c-3' });
  ok('groups: one’s own only, one room at a time, and only classes a super admin chose');

  await no(K.spareRoom(cit('u-mia', { call })), 'permission-denied'); assert.equal((await K.chooseClass(cit('', { class: 'c1', on: false }))).now, 'later', 'A call that is on keeps its tool'); assert.equal(await own(), 'own:class-c1'); await K.chooseClass(cit('', { class: 'c1', on: true }));
  await K.spareRoom(cit('tea', { call })); assert.equal((await get(R(mia, id, 'moved'))).val(), 'https://daily.example/c-1'); assert.equal(await own(), null); assert.deepEqual(await K.joinClassCall(cit('u-mia', { call })), { moved: 'https://daily.example/c-1' });
  const now = Date.now(); await core.tidyOwnCalls({ db, rtdb, now: now + 600000 }); await K.tidyClasses({ db, rtdb, connected: true, now: now + 600000 }); assert.equal(await own(), null); await K.tidyClasses({ db, rtdb, connected: true, now: now + 4 * 3600e3 }); assert.equal(await own(), 'own:class-c1');
  await db.doc('classes/c1').update({ 'video.paused': true }); await no(K.joinClassCall(cit('tea', { call })), 'resource-exhausted'); await db.doc('classes/c1').update({ 'video.paused': false, status: 'archived' });
  for (const status of ['archived', 'deleted']) { await db.doc('classes/c1').update({ status }); for (const who of ['tea', 'u-mia']) await no(K.joinClassCall(cit(who, { call })), 'failed-precondition'); await no(K.joinClassCall(cit('tea', { call: 'class-c1/g1' })), 'failed-precondition'); }
  await db.doc('classes/c1').update({ status: 'active' });
  const again = (await K.joinClassCall(cit('tea', { call }))).call; for (let i = 0; i < 15; i++) await rtdb.ref(`ownCalls/${again}/here/p${i}`).set({ sid: 'p' + i, beat: Date.now() }); assert.deepEqual(await K.joinClassCall(cit('u-mia', { call })), { moved: 'https://daily.example/c-1' }, 'The sixteenth takes everyone to Daily');
  ok('the spare room, the next lesson, a paused or closed class, and one person too many');
  // ---- the week's video is used
  const W2 = await import('../functions/calls/week-limit.js'), { weekStart } = await import('../functions/calls/use-core.js'), tw = weekStart(Date.now()) + 3 * 864e5, next = weekStart(tw) + 7 * 864e5, H = 3600e3, last = (p, code = 'resource-exhausted') => assert.rejects(p, (e) => (assert.equal(e.code, code), assert.equal(e.details?.weekUntil, next), true));
  for (const [k, v] of Object.entries({
    'users/vid': { role: 'teacher', displayName: 'Vid' }, 'accounts/vid': { plan: 'video' }, 'users/u-kai': { role: 'learner', learnerId: 'kai' }, 'classes/v1/members/u-kai': { learnerId: 'kai' },
    ...Object.fromEntries(['v1', 'v2', 'v3'].map((id) => [`classes/${id}`, { teacherId: 'vid', learnerCount: 3, status: 'active', video: { url: `https://daily.example/${id}`, room: id } }])),
    'callLogs/w1': { room: 'x', readers: ['vid'], startedAt: tw - 6 * H, endedAt: tw - 3 * H, savedAt: tw - 3 * H, people: Object.fromEntries([['vid', { role: 'teacher', spans: [{ in: tw - 6 * H, out: tw - 3 * H }] }], ...Array.from({ length: 2 }, (_, i) => ['l' + i, { role: 'learner', spans: [{ in: tw - 6 * H, out: tw - 3 * H }] }])]) },
  })) await db.doc(k).set(v);
  for (const c of ['v1', 'v2']) await K.chooseClass(cit('', { class: c, on: true }));
  const vj = (uid, c, now = tw) => K.joinClassCall(cit(uid, { call: 'class-' + c }, { now })), field = async (c) => (await db.doc('classes/' + c).get()).get('video').weekUntil ?? null, log = (n, long = 2) => db.doc('callLogs/w2').set({ room: 'y', readers: ['vid'], startedAt: tw - 2.5 * H, endedAt: tw - (2.5 - long) * H, savedAt: tw - (2.5 - long) * H, people: { vid: { role: 'teacher', spans: [{ in: tw - 2.5 * H, out: tw - (2.5 - long) * H }] }, ...Object.fromEntries(Array.from({ length: n }, (_, i) => ['m' + i, { role: 'learner', spans: [{ in: tw - 2.5 * H, out: tw - (2.5 - long) * H }] }])) } });
  await log(3); assert.equal(await W2.videoStopsUntil(db, 'vid', tw), next); const on1 = (await vj('vid', 'v1')).call; assert.ok(on1, 'Off: 5 hours used and the lesson still has video'); assert.equal(await field('v1'), null);
  await db.doc('admin/calls').set({ weekLimit: true }, { merge: true });
  assert.equal((await vj('u-kai', 'v1')).call, on1, 'A lesson that is on is never stopped, for its learners either'); await K.openGroups(db, { uid: 'vid', classId: 'v1', cls: (await db.doc('classes/v1').get()).data(), groups: ['g1'], now: tw }); assert.ok((await K.joinClassCall(cit('vid', { call: 'class-v1/g1' }, { now: tw }))).call);
  await last(vj('vid', 'v2')); assert.equal(await field('v2'), next); await core.finishOwnCall({ db, rtdb, id: on1, now: tw + 60000 }); await db.doc('ownRooms/v1').set({ call: null, overAt: tw + 60000 }, { merge: true });
  assert.ok((await vj('vid', 'v1', tw + 20 * 60000)).call, 'Everyone dropped out: the same lesson goes on'); const on2 = (await db.doc('ownRooms/v1').get()).get('call'); await core.finishOwnCall({ db, rtdb, id: on2, now: tw + 21 * 60000 });
  await assert.rejects(vj('u-kai', 'v1', tw + 2 * H), (e) => !/\d|week|Monday/.test(e.message) && e.details.weekUntil === next, 'Learners are told nothing about amounts'); await last(vj('vid', 'v1', tw + 2 * H));
  assert.ok((await vj('vid', 'v2', next + 1000)).call, 'Monday: video again'); await core.finishOwnCall({ db, rtdb, id: (await db.doc('ownRooms/v2').get()).get('call'), now: next + 2000 }); await db.doc('ownRooms/v2').delete();
  await log(3, 1.9); assert.ok((await vj('vid', 'v2')).call, 'Under 5 hours: there is some left'); await core.finishOwnCall({ db, rtdb, id: (await db.doc('ownRooms/v2').get()).get('call'), now: tw }); await db.doc('ownRooms/v2').delete(); await log(1); assert.equal(await W2.videoStopsUntil(db, 'vid', tw), null, 'One-to-one lessons use nothing'); await log(3);
  await db.doc('classes/v2').update({ learnerCount: 1 }); assert.ok((await vj('vid', 'v2')).call, 'A one-to-one lesson always has video'); await core.finishOwnCall({ db, rtdb, id: (await db.doc('ownRooms/v2').get()).get('call'), now: tw }); await db.doc('ownRooms/v2').delete(); await db.doc('classes/v2').update({ learnerCount: 3 });
  for (const [a, why] of [[{ plan: 'ai' }, 'another plan'], [{ plan: 'video', org: 'o1' }, 'an organisation']]) { await db.doc('accounts/vid').set(a); assert.equal(await W2.videoStopsUntil(db, 'vid', tw), null, why); } await db.doc('accounts/vid').set({ plan: 'video' });
  ok('the week’s video: only a new group lesson is stopped, only on the plan with video, and only while the switch is on');

  const sent = [], tidy = async (busy = [], good = true) => W2.tidyWeekLimit({ db, now: tw + 3 * H, busy: new Set(busy), setRoom: async (n, p) => (sent.push([n, p.nbf]), good), accounts: new Map([['vid', (await db.doc('accounts/vid').get()).data()]]), classes: (await db.collection('classes').where('teacherId', 'in', ['vid', 'out']).get()).docs });
  await db.doc('classes/v1').update({ 'video.weekUntil': null }); await db.doc('classes/v2').update({ 'video.weekUntil': null });
  await db.doc('ownRooms/v1').set({ call: null, overAt: tw + 2.9 * H }); await tidy(['v3']); assert.deepEqual([await field('v1'), await field('v2'), await field('v3')], [null, next, null], 'Rooms with a lesson in them stay open'); assert.deepEqual(sent.splice(0), [['v2', next / 1000]]);
  await db.doc('ownRooms/v1').delete(); await tidy([], false); assert.equal(await field('v3'), null, 'Daily said no: tried again next time'); sent.length = 0; assert.deepEqual(await tidy(), { stopped: 2, opened: 0 }); await tidy(); assert.equal(sent.length, 2, 'Asked once');
  await db.doc('classes/v3').update({ learnerCount: 1 }); assert.deepEqual(await tidy(), { stopped: 0, opened: 1 }, 'Now one-to-one: open'); await db.doc('classes/v3').update({ learnerCount: 3 }); await tidy();
  await db.doc('admin/calls').update({ weekLimit: false }); sent.length = 0; assert.deepEqual(await tidy(), { stopped: 0, opened: 3 }); assert.deepEqual(sent.map((x) => x[1]), [null, null, null]); assert.equal(await field('v3'), null);
  ok('the scheduled job closes Daily rooms until Monday, never one with someone in it, and opens them again');
  console.log(`${n} checks passed.`);
} catch (e) { console.error(e); process.exitCode = 1; } finally { await env.cleanup(); process.exit(); }
