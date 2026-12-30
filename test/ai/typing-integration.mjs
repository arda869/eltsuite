// Predictive typing with AI against the Auth and Firestore emulators, with a stand-in for the provider: the teacher's own
// switch, who may, the day's limit, and money held and settled a batch at a time. No provider is called.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../functions/package.json', import.meta.url));
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) throw Error('Both isolated emulators are required.');
const { initializeApp, getApps } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore'), { getAuth } = require('firebase-admin/auth');
if (!getApps().length) initializeApp({ projectId: 'demo-ai-allowances' });
const db = getFirestore(), auth = getAuth();
const { suggestTyping, closeIdleTyping, BATCH, DAILY } = await import('../../functions/ai/typing.js');
const { withCosts } = await import('../../functions/costs/callable.js');
const { weekId } = await import('../../functions/ai/weekly.js');
const { estimateMicroUsd } = await import('../../functions/ai/weekly-estimates.js');
const month = new Date().toISOString().slice(0, 7), day = new Date().toISOString().slice(0, 10);

const make = async (uid, { role = 'teacher', typing = { ai: true }, yes = true, account } = {}) => {
  const email = uid + '@example.test'; try { await auth.deleteUser(uid); } catch { /* new */ } await auth.createUser({ uid, email, emailVerified: true });
  for (const p of ['typingBatches/', 'aiFeatureUsage/', 'aiWeeks/', 'aiAllowances/', 'aiAgreements/', 'accounts/']) await db.recursiveDelete(db.doc(p + uid));
  await db.doc('users/' + uid).set({ role, typing }); if (yes) await db.doc('aiAgreements/' + uid).set({ answer: 'yes' }); if (account) await db.doc('accounts/' + uid).set(account);
  return { uid, token: { email, email_verified: true } };
};
let sent = [], reply = 'your last holiday.', usage = { inputTokens: 500, outputTokens: 20 };
const generateImpl = async (r) => { sent.push(r); if (reply instanceof Error) throw reply; return { value: { next: reply }, usage }; };
const TEXT = 'Work in pairs and talk about ';
const ask = (who, data = {}, now) => withCosts({ uid: who?.uid }, () => suggestTyping({ auth: who, data: { text: TEXT, kind: 'instruction', ...data } }, { db, generateImpl, ...(now ? { now } : {}) }));
const nothing = async (who, code, data) => { const n = sent.length; await assert.rejects(ask(who, data), { code }); assert.equal(sent.length, n, 'nothing was sent'); };
const batch = async (uid) => (await db.doc('typingBatches/' + uid).get()).data(), holds = async (uid) => (await db.collection('aiWeekHolds').where('uid', '==', uid).get()).docs.map((d) => d.data());
const attempts = async (uid) => (await db.collection('aiCostAttempts').where('actorUid', '==', uid).get()).docs.map((d) => d.data());
const week = async (uid) => (await db.doc(`aiWeeks/${uid}/weeks/${weekId()}`).get()).data() ?? {}, shared = async () => (await db.doc('aiBudgets/' + month).get()).get('committedMicroUsd') ?? 0;
for (const uid of ['ty_a', 'ty_b', 'ty_d', 'ty_g']) for (const c of ['aiWeekHolds', 'aiCostAttempts']) for (const d of (await db.collection(c).where(c === 'aiWeekHolds' ? 'uid' : 'actorUid', '==', uid).get()).docs) await d.ref.delete();

// ---- who may
await nothing(null, 'unauthenticated');
await nothing({ uid: 'ty_a', token: { proxyBy: 'x' } }, 'unauthenticated');
await nothing(await make('ty_l', { role: 'learner' }), 'permission-denied');
await nothing(await make('ty_off', { typing: {} }), 'permission-denied');
await nothing(await make('ty_off', { typing: { ai: false } }), 'permission-denied');
await nothing(await make('ty_off', { typing: { ai: true, on: false } }), 'permission-denied');
await nothing(await make('ty_none', { yes: false }), 'failed-precondition');
await nothing(await make('ty_gone', { account: { suspended: true } }), 'permission-denied');
const released = db.doc('aiFeatureReleases/settings'); const was = (await released.get()).data();
const a = await make('ty_a'); await released.set({ states: { typing: 'off' } }); await nothing(a, 'permission-denied'); assert.deepEqual(await ask(a, { check: true }), { can: 'off' }); if (was) await released.set(was); else await released.delete();
await db.doc('aiAllowances/ty_a').set({ limits: { typing: 0 } }); await nothing(a, 'resource-exhausted'); assert.deepEqual(await ask(a, { check: true }), { can: 'off' }); await db.doc('aiAllowances/ty_a').delete();
assert.equal(sent.length, 0); assert.equal((await batch('ty_a'))?.open ?? null, null);

// ---- what is sent, with the week off
await db.doc('aiWeeklySettings/control').set({ on: false });
assert.deepEqual(await ask(a, { level: 'B1', topic: 'Holidays', classId: 'c1' }), { next: 'your last holiday.' });
assert.deepEqual(sent[0].input, { text: TEXT, writing: 'an instruction to learners', level: 'B1', topic: 'Holidays' }); assert.equal(sent[0].name, 'typing_suggestion'); assert.ok(sent[0].maxOutputTokens <= 100);
assert.deepEqual(await ask(a, { text: 'Too short ' }), { next: null }); assert.equal(sent.length, 1);
assert.deepEqual(await ask(a, { check: true }), { can: 'yes' });
reply = ''; assert.deepEqual(await ask(a), { next: null }, 'not sure, so nothing');
reply = Error(TEXT); const heard = [], logs = ['log', 'warn', 'error', 'info'].map((k) => [k, console[k]]); for (const [k] of logs) console[k] = (...x) => heard.push(x.join(' '));
const failed = await ask(a); for (const [k, f] of logs) console[k] = f;
assert.deepEqual(failed, { next: null }, 'a fault is quiet'); assert.deepEqual(heard, [], 'and nothing is written down'); reply = 'your last holiday.';
let b = await batch('ty_a'); assert.equal(b.count, 3); assert.equal(b.open.used, 3); assert.equal(b.open.input, 500 + 500 + 600); assert.equal((await holds('ty_a')).length, 0);
for (const c of ['typingBatches', 'aiCostAttempts', 'aiCostGenerations', 'aiFeatureUsage']) for (const d of (await db.collection(c).get()).docs) assert.ok(!JSON.stringify(d.data()).includes('Work in pairs'), 'the text is kept nowhere');

// ---- the day's limit
const d = await make('ty_d'); await db.doc('typingBatches/ty_d').set({ day, count: DAILY - 1, open: null });
await ask(d); await nothing(d, 'resource-exhausted');
await db.doc('typingBatches/ty_d').set({ day: '2020-01-01', count: DAILY, open: null }, { merge: true }); await ask(d); assert.equal((await batch('ty_d')).count, 1, 'a new day');

// ---- money, with the week on: one hold for a batch, settled at what it cost
const plans = Object.fromEntries(['free', 'teacher', 'ai', 'video', 'school'].map((p) => [p, 1_150_000]));
await db.doc('aiWeeklySettings/control').set({ on: true, plans, monthCapMicroUsd: 100_000_000, version: 1 });
const t = await make('ty_b'), before = await shared(), estimate = estimateMicroUsd('typing');
for (let i = 0; i < BATCH; i++) await ask(t);
let h = await holds('ty_b'); assert.equal(h.length, 1, 'one hold for them all'); assert.equal(h[0].status, 'held'); assert.equal(h[0].microUsd, estimate); assert.equal(h[0].job, 'typing');
assert.equal((await week('ty_b')).heldMicroUsd, estimate); assert.equal(await shared(), before + estimate, 'and once against the month'); assert.equal((await attempts('ty_b')).length, 1);
assert.equal((await db.doc(`aiFeatureUsage/ty_b/days/${day}`).get()).get('counts').typing, 1);
await ask(t); h = (await holds('ty_b')).sort((x, y) => x.createdAt - y.createdAt); assert.deepEqual(h.map((x) => x.status), ['settled', 'held'], 'the next batch settles the last');
const cost = BATCH * (500 * 0.1 + 20 * 0.5); assert.equal(h[0].chargedMicroUsd, cost); assert.equal((await week('ty_b')).usedMicroUsd, cost); assert.equal((await week('ty_b')).jobs.typing, cost);
assert.equal(await shared(), before + cost + estimate);
const done = (await attempts('ty_b')).find((x) => x.status === 'success'); assert.deepEqual(done.usage, { textInput: BATCH * 500, textOutput: BATCH * 20 }); assert.equal(done.costMicroUsd, cost); assert.equal(done.action, 'typing_suggestion');
// Stopped writing: the hourly job settles what is open, once.
assert.equal(await closeIdleTyping(db), 0, 'not while they are writing'); const late = Date.now() + 20 * 60000; assert.ok(await closeIdleTyping(db, late) >= 1); assert.equal(await closeIdleTyping(db, late), 0);
assert.equal((await week('ty_b')).heldMicroUsd, 0); assert.equal((await week('ty_b')).usedMicroUsd, cost + 60); assert.equal((await batch('ty_b')).open, null);
const share = await ask(t, { check: true }); assert.equal(share.can, 'yes'); assert.ok(share.hundred > 0 && share.hundred < 1, 'a hundred are under 1% of a week: ' + share.hundred);
// Many at once open one batch.
const g = await make('ty_g'); await Promise.all(Array.from({ length: 6 }, () => ask(g))); assert.equal((await batch('ty_g')).count, 6); assert.equal((await holds('ty_g')).length, 1);
// A batch where nothing came back takes nothing from the week.
await closeIdleTyping(db, late);

// ---- used up, or not in the plan: refused before anything is sent, and Settings can say so
await db.doc(`aiWeeks/ty_b/weeks/${weekId()}`).set({ usedMicroUsd: 1_150_000 }, { merge: true }); await nothing(t, 'resource-exhausted'); assert.equal((await batch('ty_b')).open, null);
await db.doc('aiWeeklySettings/control').set({ on: true, plans: { ...plans, free: 0, school: 0 }, monthCapMicroUsd: 100_000_000, version: 2 });
assert.deepEqual(await ask(await make('ty_free'), { check: true }), { can: 'plan' }); assert.deepEqual(await ask(await make('ty_org', { account: { org: 'o1' } }), { check: true }), { can: 'org' });
await nothing({ uid: 'ty_org', token: { email: 'ty_org@example.test', email_verified: true } }, 'resource-exhausted');
await db.doc('aiWeeklySettings/control').delete();
console.log('Typing suggestions: switch, permission, limit and money are right.');
process.exit(0);
