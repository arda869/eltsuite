// The owner's own emails, against a disposable Firestore: who gets them, when, never twice, stopped at once, and the link that ends
// them. `send` keeps what would have gone: no email is sent.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { MOST_A_DAY, wordsKey } from '../functions/emails/own-def.js';
import { newsStopRequest, stopNews } from '../functions/emails/news.js';
import { ownEmailsCore } from '../functions/emails/own.js';
import { ownEmailsRound } from '../functions/emails/round.js';
import { emailStudioCore } from '../functions/emails/studio.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app'), { getFirestore, Timestamp } = need('firebase-admin/firestore');
const projectId = 'demo-own-emails', app = initializeApp({ projectId }, 'own'), db = getFirestore(app);
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const H = 36e5, D = 864e5, T = Date.UTC(2027, 0, 11, 9), at = (t) => Timestamp.fromMillis(t), logins = new Map();
const auth = (uid, more = {}) => ({ uid, token: { email: `${uid}@school.example`, email_verified: true, name: uid, ...more } });
const accounts = { get: async (uid) => logins.get(uid) ?? null, list: async () => [...logins.values()] };
let sent = [], refuse = null;
const send = async (m) => { if (refuse?.(m)) throw Object.assign(Error('no'), { responseCode: 550 }); sent.push(m); };
const round = (now, o = {}) => ownEmailsRound(db, { logins: accounts, send, now, ...o }), to = () => { const l = sent.map((m) => m.to.split('@')[0]).sort(); sent = []; return l; };
const go = (data, now = T, who = auth('sam')) => ownEmailsCore(db, who, data, { logins: accounts, now }), refused = (p, words) => assert.rejects(p, (e) => words.test(e.message), String(words));
const teacher = async (uid, joined, { news = true, verified = true, account, ...more } = {}) => { logins.set(uid, { uid, email: `${uid}@school.example`, emailVerified: verified, disabled: false }); await db.doc(`users/${uid}`).set({ role: 'teacher', displayName: `${uid} Lee`, createdAt: at(joined), ...(news === null ? {} : { news: { on: news } }), ...more }); if (account) await db.doc(`accounts/${uid}`).set(account); };
const klass = (id, teacherId, made, more = {}) => db.doc(`classes/${id}`).set({ teacherId, name: id, status: 'active', learnerCount: 0, createdAt: at(made), ...more });
const all = (...of) => ({ q: 'all', of }), step = (id, n = 0, u = 'day', o = {}) => ({ id, n, u, still: true, ...o }), get = async (id) => (await db.doc(`ownEmails/${id}`).get()).data(), row = async (id, uid) => (await db.doc(`ownEmails/${id}/people/${uid}`).get()).data();
// An email with this plan and its words published.
const made = async (plan, now = T, name = 'Test') => {
  const { id } = await go({ do: 'make', name }, now); const full = { who: all(), when: { k: 'now' }, steps: [step('a')], ...plan };
  await go({ do: 'save', id, rev: 1, name, plan: full }, now);
  for (const s of full.steps) { const key = wordsKey(id, s.id), t = (await db.doc(`emailTemplates/${key}`).get()).data().draft; await emailStudioCore(db, auth('sam'), { do: 'publish', key, rev: 1, template: { ...t, subject: [{ s: `${name} ${s.id}` }] } }, { now }); }
  return id;
};
const start = async (id, now = T) => { const e = await get(id), c = await go({ do: 'count', id, plan: e.plan }, now); return go({ do: 'start', id, rev: e.rev, expect: c.get }, now); };
const clean = async () => { for (const c of ['ownEmails', 'emailTemplates', 'emailNews', 'emailNewsDays', 'users', 'accounts', 'classes', 'usage']) await db.recursiveDelete(db.collection(c)); logins.clear(); sent = []; };
const ok = (words) => console.log('ok ', words);
try {
  await db.doc('superAdmins/sam@school.example').set({});
  for (const who of [null, auth('bea'), auth('sam', { email_verified: false }), auth('sam', { proxyBy: 'x' })]) for (const what of ['open', 'choices', 'count', 'make', 'save', 'start', 'pause', 'delete']) await refused(go({ do: what, id: 'example1' }, T, who), /Only super admins/);
  await go({ do: 'open' }); let list = (await db.collection('ownEmails').get()).docs; assert.equal(list.length, 3); assert.ok(list.every((d) => d.data().state === 'off'));
  for (const d of (await db.collection('emailTemplates').get()).docs) assert.equal(d.data().published, null);
  await go({ do: 'delete', id: 'example3' }); await go({ do: 'open' }); assert.equal((await db.collection('ownEmails').get()).size, 2, 'a deleted example stays deleted'); assert.equal((await db.doc('emailTemplates/own-example3-a').get()).exists, false);
  await round(T); assert.deepEqual(to(), []);
  ok('Three examples, all switched off, their words not published');

  await clean();
  await teacher('ann', T - 90 * D); await teacher('ben', T - 5 * D); await teacher('cat', T - 5 * D, { news: null }); await teacher('dan', T - 5 * D, { news: false }); await teacher('eve', T - 5 * D, { verified: false }); await teacher('fay', T - 5 * D, { account: { suspended: true } }); await teacher('gus', T - 5 * D, { account: { deletionRequested: true, suspended: true } });
  await db.doc('users/kid').set({ role: 'learner', displayName: 'Kid', news: { on: true }, createdAt: at(T) }); logins.set('kid', { uid: 'kid', email: 'kid@school.example', emailVerified: true });
  let id = await made();
  const c = await go({ do: 'count', id, plan: (await get(id)).plan }); assert.deepEqual([c.teachers, c.match, c.get, c.why], [7, 7, 2, { gone: 0, paused: 2, unconfirmed: 1, news: 2, had: 0 }]); assert.deepEqual(c.some.map((x) => x.uid), ['ann', 'ben']);
  await refused(go({ do: 'start', id, rev: 2, expect: 5 }), /number has changed.*2 teachers get/); await refused(go({ do: 'start', id, rev: 1, expect: 2 }), /Someone else/);
  await go({ do: 'start', id, rev: 2, expect: 2 }); await refused(go({ do: 'start', id, rev: 3, expect: 2 }), /on already/);
  await refused(go({ do: 'save', id, rev: 3, name: 'x', plan: { who: all({ f: 'classes', op: 'is', n: 0 }), when: { k: 'now' }, steps: [step('a')] } }), /Stop this email before/); await refused(go({ do: 'delete', id }), /Stop this email before/);
  // Two runs at the same moment, and more after: once each.
  await Promise.all([round(T), round(T)]); await round(T + H); const mail = sent[0]; assert.deepEqual(to(), ['ann', 'ben']); assert.equal((await get(id)).state, 'done'); assert.equal((await get(id)).counts.sent, 2);
  assert.match(mail.headers['List-Unsubscribe'], /^<https:\/\/us-central1-lesson-lit\.cloudfunctions\.net\/emailNewsStop\?u=/); assert.equal(mail.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click'); assert.match(mail.text, /https:\/\/eltsuite\.com\/news\/stop\?u=/);
  ok('Only teachers who said yes, with an open account and a confirmed address. Two runs at once send once');
  await teacher('hal', T); let e = await get(id), again = await go({ do: 'count', id, plan: e.plan }, T + 3 * D); assert.equal(again.get, 1); assert.equal(again.why.had, 2);
  await start(id, T + 3 * D); await round(T + 3 * D); assert.deepEqual(to(), ['hal'], 'started again: only who hasn’t had it');
  ok('Started again, it goes only to those who haven’t had it');

  await refused(emailStudioCore(db, auth('sam'), { do: 'draft', key: wordsKey(id, 'zz'), rev: 0, template: {} }), /./);
  { const { id: x } = await go({ do: 'make', name: 'Two' }), p = (await get(x)).plan; await go({ do: 'save', id: x, rev: 1, name: 'Two', plan: { ...p, steps: [step('a'), step('b', 1)] } }); assert.ok((await db.doc(`emailTemplates/own-${x}-b`).get()).exists); await go({ do: 'save', id: x, rev: 2, name: 'Two', plan: { ...p, steps: [step('b')] } }); assert.deepEqual([(await db.doc(`emailTemplates/own-${x}-a`).get()).exists, (await db.doc(`emailTemplates/own-${x}-b`).get()).exists], [false, true]); }
  ok('An email taken out of a series takes its words with it');

  // ---- the link that ends them
  const q = new URL(/<(.+)>/.exec(mail.headers['List-Unsubscribe'])[1]).searchParams, link = { u: q.get('u'), k: q.get('k'), e: q.get('e') };
  assert.equal(await stopNews(db, { ...link, k: 'x' }), false); assert.equal(await stopNews(db, { u: '../x', k: link.k }), false); assert.equal((await db.doc(`users/${link.u}`).get()).data().news.on, true);
  const res = () => { const r = { code: 0, set: () => r, status: (n) => ((r.code = n), r), json: (b) => ((r.body = b), r), end: () => r }; return r; };
  let r = res(); await newsStopRequest(db, { method: 'GET', query: link }, r); assert.equal(r.code, 405); assert.equal((await db.doc(`users/${link.u}`).get()).data().news.on, true, 'opening it stops nothing: scanners open links');
  for (let i = 0; i < 2; i++) { r = res(); await newsStopRequest(db, { method: 'POST', query: link }, r); assert.deepEqual([r.code, r.body], [200, { stopped: true }]); }
  assert.deepEqual([(await db.doc(`users/${link.u}`).get()).data().news.from, (await get(id)).counts.stopped], ['link', 1]);
  ok('The link stops them, once counted, and only when it is pressed');

  // ---- something happens, a wait, a series, only if still true
  await clean(); await teacher('old', T - 9 * D); id = await made({ who: all({ f: 'classes', op: 'is', n: 0 }), when: { k: 'event', e: 'joined' }, steps: [step('a', 3), step('b', 7), step('c', 1, 'day', { still: false, only: all({ f: 'learners', op: 'least', n: 1 }) })] }); await start(id);
  await teacher('ivy', T + H); await teacher('jon', T + H); await teacher('kim', T + H, { news: null }); await round(T + 2 * H); await round(T + 2.5 * H); assert.deepEqual(to(), []); assert.equal(await row(id, 'old'), undefined, 'only from now on');
  await klass('c1', 'jon', T + D); await round(T + 3 * D + H); assert.deepEqual(to(), []); await round(T + 3 * D + 2 * H); assert.deepEqual(to(), ['ivy']); assert.deepEqual([(await row(id, 'jon')).end, (await row(id, 'kim')).end], ['who', 'news']);
  await klass('c2', 'ivy', T + 9 * D); await round(T + 11 * D); assert.deepEqual(to(), []); assert.equal((await row(id, 'ivy')).end, 'who'); assert.equal((await get(id)).state, 'on', 'it goes on waiting for the next teacher');
  ok('Joins, waits, and only if it is still true just before each email');
  await clean(); id = await made({ steps: [step('a'), step('b', 2, 'day', { only: all({ f: 'learners', op: 'least', n: 1 }) }), step('c', 1)] }); await teacher('lea', T); await start(id); await round(T); await round(T + 2 * D); assert.deepEqual(to(), ['lea']); await round(T + 3 * D); assert.deepEqual(to(), ['lea']); assert.deepEqual((await row(id, 'lea')).log.map((x) => x.how), ['sent', 'skipped', 'sent']); assert.equal((await get(id)).state, 'done');
  ok('An email with filters of its own is left out, and the series goes on');

  // ---- every event, only what is new
  await clean(); for (const u of ['new', 'has', 'none']) await teacher(u, T - 9 * D); await klass('h1', 'has', T - 8 * D); await db.doc('classes/h1/learners/l0').set({ createdAt: at(T - 8 * D) }); await db.doc('classes/h1/learningReports/live_0').set({ createdAt: at(T - 8 * D) });
  const ids = {}; for (const e of ['firstClass', 'newClass', 'firstLearner', 'firstLive', 'noClass', 'quiet']) { ids[e] = await made({ when: { k: 'event', e, n: 10 } }, T, e); await start(ids[e]); }
  await klass('n1', 'new', T + H); await klass('h2', 'has', T + H); await klass('demo', 'none', T + H, { demo: true }); await db.doc('classes/demo/learners/x').set({ createdAt: at(T + H) }); for (const k of ['n1', 'h2']) { await db.doc(`classes/${k}/learners/l`).set({ createdAt: at(T + H) }); await db.doc(`classes/${k}/learningReports/live_1`).set({ createdAt: at(T + H) }); } await db.doc('classes/demo/learningReports/readiness').set({ createdAt: at(T + H) });
  await db.doc('usage/new').set({ role: 'teacher', last: T - 9 * D }); await db.doc('usage/has').set({ role: 'teacher', last: T }); await db.doc('usage/none').set({ role: 'teacher', last: T - 30 * D });
  await round(T + 2 * H); await round(T + D + H); const who = async (e) => (await db.collection(`ownEmails/${ids[e]}/people`).get()).docs.map((d) => d.id).sort();
  assert.deepEqual(await who('firstClass'), ['new']); assert.deepEqual(await who('newClass'), ['has', 'new']); assert.deepEqual(await who('firstLearner'), ['new']); assert.deepEqual(await who('firstLive'), ['new']); assert.deepEqual(await who('noClass'), ['none']); assert.deepEqual(await who('quiet'), ['new']);
  ok('First class, new class, first learner, first live lesson, no class after days, quiet for days');
  // Several emails for one teacher: one in 24 hours.
  const day = {}; sent = []; for (let h = 26; h < 26 + 24 * 6; h += 6) { await round(T + h * H); for (const n of to()) (day[n] ??= []).push(h); } for (const l of Object.values(day)) for (let i = 1; i < l.length; i++) assert.ok(l[i] - l[i - 1] >= 24, l.join()); assert.ok(day.new.length >= 3);
  ok('One of these emails a day at most for one teacher');

  // ---- limits, pausing, stopping, what goes wrong
  await clean(); for (const u of ['m1', 'm2', 'm3']) await teacher(u, T); id = await made(); await start(id); await db.doc('emailNewsDays/2027-01-11').set({ n: MOST_A_DAY - 1 }); await round(T); assert.equal(to().length, 1); await round(T + H); assert.equal(to().length, 0); await round(T + D); assert.equal(to().length, 2);
  ok('No more in a day than the limit. The rest go the next day');
  await clean(); for (const u of ['m1', 'm2', 'm3']) await teacher(u, T); id = await made(); await start(id); const pauseAfterOne = async (m) => { sent.push(m); await go({ do: 'pause', id }); }; await round(T, { send: pauseAfterOne }); assert.equal(to().length, 1); await round(T + H); assert.equal(to().length, 0); await go({ do: 'resume', id }); await round(T + 2 * H); assert.equal(to().length, 2);
  ok('Paused in the middle, the next one doesn’t go. Continue sends the rest');
  await clean(); await teacher('m1', T); await teacher('m2', T); id = await made(); await start(id); await assert.rejects(round(T, { ready: async () => { throw Error('mail'); } })); assert.equal((await get(id)).counts.sent, 0); refuse = (m) => /^m1/.test(m.to); await round(T + H); refuse = null; await round(T + 2 * H); assert.deepEqual(to(), ['m2']); assert.deepEqual([(await get(id)).counts.sent, (await get(id)).counts.failed, (await row(id, 'm1')).log[0].how], [1, 1, 'failed']);
  ok('Nothing is lost while the mail service is down. A refused email is said, never sent twice');
  id = await made({ steps: [step('a')] }); await start(id, T + 9 * D); await go({ do: 'stop', id }); await round(T + 9 * D); assert.deepEqual(to(), []); await start(id, T + 9 * D); await db.doc(`emailTemplates/${wordsKey(id, 'a')}`).update({ published: { subject: [], preview: [], blocks: [{ type: 'html' }] } }); await round(T + 9 * D); assert.deepEqual(to(), []); e = await get(id); assert.equal(e.state, 'paused'); assert.match(e.problem, /paused/); await refused(go({ do: 'resume', id }), /Something is wrong with the email/);
  ok('Stopped, nothing goes. Broken words pause it and say so');
  id = await made({ when: { k: 'at', at: T + 20 * D } }); await start(id); await round(T + 19 * D); assert.deepEqual(to(), []); await round(T + 20 * D + 60e3); assert.deepEqual(to(), ['m1', 'm2']);
  ok('At a time of its own');

  // ---- rules
  const as = (uid) => env.authenticatedContext(uid, auth(uid).token).firestore();
  await db.doc('users/m1').set({ role: 'teacher', displayName: 'M' }, { merge: true });
  for (const path of [`ownEmails/${id}`, `ownEmails/${id}/people/m1`]) { await assertSucceeds(getDoc(doc(as('sam'), path))); await assertFails(getDoc(doc(as('m1'), path))); for (const u of ['sam', 'm1']) { await assertFails(setDoc(doc(as(u), path), { state: 'on' })); await assertFails(deleteDoc(doc(as(u), path))); } }
  await assertSucceeds(getDocs(collection(as('sam'), 'ownEmails'))); for (const path of ['emailNews/m1', 'emailNewsDays/2027-01-11', 'ownEmailMarks/examples']) for (const u of ['sam', 'm1']) { await assertFails(getDoc(doc(as(u), path))); await assertFails(setDoc(doc(as(u), path), { key: 'x' })); }
  await assertSucceeds(setDoc(doc(as('m1'), 'users/m1'), { news: { on: false, at: 1, from: 'settings' } }, { merge: true })); await assertFails(setDoc(doc(as('m2'), 'users/m1'), { news: { on: true } }, { merge: true }));
  const byUs = env.authenticatedContext('m1', { ...auth('m1').token, proxyBy: 'sam' }).firestore(); await assertFails(setDoc(doc(byUs, 'users/m1'), { news: { on: true, at: 2, from: 'settings' } }, { merge: true })); await assertSucceeds(setDoc(doc(byUs, 'users/m1'), { displayName: 'M' }, { merge: true }));
  ok('Super admins read; only our server writes; nobody reads the secret in a link; each teacher’s switch is their own');
  console.log('Your emails: all checks passed. No email was sent.');
} finally { await env.cleanup(); await deleteApp(app); }
