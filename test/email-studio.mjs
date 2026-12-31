// Super Admin → Emails, against a disposable Firestore: only super admins, only through our server, never over somebody else's
// change, and a test goes only to the person who asks. No email is sent.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { authEmailMessage } from '../functions/accounts/auth-email-logic.js';
import { EMAIL } from '../functions/emails/catalogue.js';
import { runsOf } from '../functions/emails/render.js';
import { publishedEmail, publishedEmails } from '../functions/emails/store.js';
import { emailStudioCore, TESTS_A_DAY } from '../functions/emails/studio.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app'), { getFirestore } = need('firebase-admin/firestore');
const projectId = 'demo-email-studio', app = initializeApp({ projectId }, 'emails'), db = getFirestore(app);
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const auth = (uid, more = {}) => ({ uid, token: { email: `${uid}@school.example`, email_verified: true, name: uid, ...more } });
const T = Date.UTC(2027, 0, 11, 12), sent = [], send = async (m) => void sent.push(m), refused = (p, words) => assert.rejects(p, (e) => words.test(e.message), String(words));
const go = (data, who = auth('sam'), o = {}) => emailStudioCore(db, who, { key: 'reset', ...data }, { send, now: T, ...o });
const now = async () => (await db.doc('emailTemplates/reset').get()).data(), versions = async () => (await db.collection('emailTemplates/reset/versions').get()).docs.map((d) => d.data());
const mine = structuredClone(EMAIL.reset.original); mine.blocks[1].runs = runsOf('Hello {firstName|there}, choose a new password.');
const link = 'https://eltsuite.com/auth/x', mail = async () => authEmailMessage('reset', link, new Date(T), { name: 'Maya Lee', email: 'maya@example.com' }, await publishedEmail(db, 'reset'));
try {
  await db.doc('superAdmins/sam@school.example').set({ name: 'Sam' }); await db.doc('superAdmins/ann@school.example').set({ name: 'Ann' });
  // Super admins only, as themselves, with an address that is theirs.
  for (const who of [null, {}, auth('bea'), auth('sam', { email_verified: false }), auth('sam', { proxyBy: 'x' })]) for (const what of ['draft', 'publish', 'original', 'test']) await refused(go({ do: what, template: mine, rev: 0 }, who), /Only super admins/);
  for (const key of ['nothing', '../users/sam', '__proto__', 'constructor', 5]) await refused(go({ do: 'draft', key, template: mine, rev: 0 }), /Choose an email/);
  await refused(go({ do: 'delete', rev: 0 }), /Choose what to do/); assert.equal(await now(), undefined);
  // A draft changes nothing that is sent. It may be unfinished.
  const before = await mail(); assert.deepEqual(await go({ do: 'draft', template: { ...mine, blocks: [...mine.blocks, { id: 'x', type: 'button', runs: [], u: 'javascript:alert(1)' }] }, rev: 0 }), { rev: 1 });
  assert.equal((await now()).draft.blocks.at(-1).u, ''); assert.deepEqual(await mail(), before);
  // Never over somebody else's change.
  await refused(go({ do: 'draft', template: mine, rev: 0 }, auth('ann')), /Someone else/); await refused(go({ do: 'publish', template: mine, rev: 0 }, auth('ann')), /Someone else/); await refused(go({ do: 'draft', template: mine }), /Someone else/);
  const race = await Promise.allSettled(['ann', 'sam'].map((u) => go({ do: 'draft', template: mine, rev: 1 }, auth(u)))); assert.deepEqual(race.map((r) => r.status).sort(), ['fulfilled', 'rejected']); assert.equal((await now()).rev, 2);
  // What an email can't work without can't be published away, and nothing a template can't hold gets in.
  await refused(go({ do: 'publish', template: { ...mine, blocks: mine.blocks.slice(0, 2) }, rev: 2 }), /can’t work without “Link to choose a new password”/);
  await refused(go({ do: 'publish', template: { ...mine, blocks: [...mine.blocks, { id: 'x', type: 'html', html: '<script>' }] }, rev: 2 }), /block we don’t know/);
  // Published: this is what goes. The other emails are as they were.
  await go({ do: 'publish', template: mine, rev: 2 }); assert.match((await mail()).text, /Hello Maya, choose a new password\./); assert.deepEqual([(await now()).draft, (await now()).publishedBy, (await now()).publishedAt], [null, 'sam', T]);
  assert.deepEqual(await publishedEmails(db, ['reset', 'sign-in']), { reset: mine, 'sign-in': null });
  // The same words as published are no draft.
  await go({ do: 'draft', template: mine, rev: 3 }); assert.equal((await now()).draft, null);
  // Back to the original words. The version stays, to bring back.
  await go({ do: 'original', rev: 4 }); assert.deepEqual(await mail(), before); assert.deepEqual((await versions()).map((v) => [v.by, !!v.template, !!v.original]), [['sam', true, false], ['sam', false, true]]);
  await go({ do: 'publish', template: (await versions())[0].template, rev: 5 }, auth('ann')); assert.match((await mail()).text, /Hello Maya/);
  // A published template somebody broke in the database: the original goes.
  await db.doc('emailTemplates/reset').update({ published: { subject: 'x' } }); const quiet = console.error; console.error = () => {}; assert.deepEqual(await mail(), before); console.error = quiet;
  // A test goes to the person who asks and nobody else, so many a day.
  assert.deepEqual(await go({ do: 'test', template: mine, example: 1, to: 'maya@example.com' }), { sentTo: 'sam@school.example' }); assert.equal(sent[0].to, 'sam@school.example'); assert.match(sent[0].subject, /^Test: /); assert.match(sent[0].text, /Hello there,/);
  for (let i = 1; i < TESTS_A_DAY; i++) await go({ do: 'test', template: mine }); await refused(go({ do: 'test', template: mine }), /most for a day/); assert.equal(sent.length, TESTS_A_DAY); await go({ do: 'test', template: mine }, auth('sam'), { now: T + 864e5 }); await go({ do: 'test', template: mine }, auth('ann'));
  // The rules.
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@school.example`, email_verified: true }).firestore();
  await assertSucceeds(getDocs(collection(as('sam'), 'emailTemplates'))); await assertSucceeds(getDocs(collection(as('sam'), 'emailTemplates/reset/versions')));
  for (const f of [as('bea'), env.unauthenticatedContext().firestore()]) { await assertFails(getDoc(doc(f, 'emailTemplates/reset'))); await assertFails(getDocs(collection(f, 'emailTemplates'))); await assertFails(getDocs(collection(f, 'emailTemplates/reset/versions'))); }
  for (const p of ['emailTemplates/reset', 'emailTemplates/reset/versions/000001', 'emailTestUse/sam']) { await assertFails(setDoc(doc(as('sam'), p), { published: mine })); await assertFails(deleteDoc(doc(as('sam'), p))); }
  await assertFails(getDoc(doc(as('sam'), 'emailTestUse/sam')));
  console.log('Super Admin → Emails: access, drafts, versions, the original words and tests are right.');
} finally { await env.cleanup(); await deleteApp(app); }
