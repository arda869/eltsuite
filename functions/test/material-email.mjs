// Emailing a lesson or a file: who may, what goes, how many, and that nothing goes twice. Run in the Firestore emulator.
// The “mail server” here is a list. Nothing is sent.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { likeTheRealDatabase } from '../../test/emulator-collision.mjs';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('A disposable Firestore emulator is required.');
const require = createRequire(new URL('../package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const nodemailer = require('nodemailer');
const projectId = 'demo-material-email';
initializeApp({ projectId });
const db = getFirestore();
const { emailMaterialFor, fromOf, checkFiles, MOST_BYTES } = await import('../notifications/material-email-logic.js');

const rules = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') } });
await rules.clearFirestore();
const put = (path, v) => db.doc(path).set(v);
const emails = { arda: 'arda@example.com', lena: 'Lena@example.com', kofi: 'kofi@example.com', yuki: 'yuki@example.com', stranger: 'stranger@example.com' };
const auth = { getUser: async (uid) => { if (!emails[uid]) throw new Error('none'); return { email: emails[uid] }; } };
for (const uid of Object.keys(emails)) await put(`users/${uid}`, { role: 'teacher', displayName: uid === 'arda' ? 'Arda Nur' : uid, email: emails[uid] });
await put('orgs/o1', { name: 'Harbour School', teachers: { arda: { name: 'Arda', email: 'arda@example.com' }, lena: { name: 'Lena', email: 'lena@example.com' }, kofi: { name: 'Kofi', email: 'kofi@example.com' } } });
for (const uid of ['arda', 'lena', 'kofi']) await put(`accounts/${uid}`, { org: 'o1' });
await put('users/yuki/colleagues/arda', { name: 'Arda' });
await put('classes/c1', { teacherId: 'arda', name: 'B1', status: 'active' });
await put('classes/c2', { teacherId: 'stranger', name: 'C1', status: 'active' });
for (const [id, c, mail] of [['mia', 'c1', 'mia@example.com'], ['leo', 'c1', ''], ['zoe', 'c2', 'Zoe@example.com']]) {
  await put(`classes/${c}/learners/${id}`, { displayName: id, authUid: 'u-' + id });
  await put(`users/u-${id}`, { role: 'learner', classId: c, learnerId: id, displayName: id, ...(mail ? { contactEmail: mail.toLowerCase() } : {}) });
}
await put('sharedDocs/plan', { owner: 'arda', kind: 'doc', title: 'Term plan', memberIds: ['lena', 'u-mia'], members: {} });
await put('sharedDocs/open', { owner: 'arda', kind: 'doc', title: 'Open plan', memberIds: [], link: { mode: 'anyone', token: 't'.repeat(40), orgId: 'o1' } });
await put('sharedDocs/school', { owner: 'arda', kind: 'doc', title: 'School plan', memberIds: [], link: { mode: 'org', token: 's'.repeat(40), orgId: 'o1' } });
await put('sharedDocs/hers', { owner: 'lena', kind: 'doc', title: 'Lena’s', memberIds: ['arda'], members: { arda: { role: 'edit' } } });
await put('sharedDocs/gone', { owner: 'arda', kind: 'doc', title: 'Gone', memberIds: ['lena'], deletedAt: 5 });
await put('shares/s1', { owner: 'arda', kind: 'lesson', title: 'Travel', mode: 'people', people: ['lena'] });
await put('shares/s2', { owner: 'arda', kind: 'media', title: 'Song', mode: 'link', people: [], archive: { kind: 'audio' } });
await put('classes/c1/items/i1', { title: 'Lesson one', editors: { lena: 'Lena' } });
await put('classes/c2/items/i2', { title: 'Not mine' });
await put('users/arda/archive/a1', { kind: 'image', name: 'Poster' });

const token = { email: 'Arda@example.com', email_verified: true };
const b64 = (s) => Buffer.from(s, 'latin1').toString('base64');
const pdf = { name: 'Term plan.pdf', data: b64('%PDF-1.7 pages') };
let n = 0, box = [];
const id = () => `email-id-number-${++n}`;
const call = (data, more = {}) => emailMaterialFor({ db, auth, caller: { uid: 'arda', token }, from: 'ELT Suite <hello@eltsuite.com>', learn: 'https://learn.eltsuite.com', send: async (m) => void box.push(m), ...more, data: { id: id(), subject: 'Term plan', message: '', as: 'link', material: { type: 'doc', id: 'plan' }, to: [{ key: 'lena', name: 'Lena' }], ...data } });
const refused = async (data, code, words, more) => { const was = box.length; await assert.rejects(() => call(data, more), (e) => { assert.equal(e.code, code, e.message); assert.match(e.message, words); return true; }); assert.equal(box.length, was, 'nothing goes when it is refused'); };
const logged = console.error; console.error = () => {};
const pass = (t) => console.log('ok  ' + t);

// A link, to a colleague and a learner.
assert.deepEqual((await call({ message: 'Have a look.\nThanks <b>all</b>', to: [{ key: 'lena', name: 'Lena' }, { key: 'mia', name: 'Mia', classId: 'c1' }] })).results, ['sent', 'sent']);
const [toLena, toMia] = ['lena@example.com', 'mia@example.com'].map((a) => box.find((m) => m.to.address === a));
assert.equal(toLena.from.address, 'hello@eltsuite.com'); assert.equal(toLena.from.name, 'Arda Nur via ELT Suite');
assert.deepEqual(toLena.replyTo, { name: 'Arda Nur', address: 'arda@example.com' });
assert.ok(toLena.html.includes('https://eltsuite.com/doc/plan"')); assert.ok(toMia.html.includes('https://learn.eltsuite.com/doc/plan"'));
assert.ok(toLena.html.includes('Thanks &lt;b&gt;all&lt;/b&gt;') && !toLena.html.includes('<b>all')); assert.ok(toLena.html.includes('look.<br>Thanks'));
assert.equal((toLena.html.match(/class="btn"/g) ?? []).length, 1); assert.ok(!toLena.html.includes('mia@example.com'), 'nobody sees who else got it');
assert.ok(!toLena.attachments); assert.ok(toLena.text.includes('Open the document: https://eltsuite.com/doc/plan'));
pass('A link goes to a colleague and a learner, each on their own, with a reply to the teacher');

// A copy, to an address outside.
box = [];
assert.deepEqual((await call({ as: 'copy', files: [pdf], to: [{ email: 'Friend@Other.org' }] })).results, ['sent']);
assert.equal(box[0].to.address, 'friend@other.org'); assert.equal(box[0].attachments[0].contentType, 'application/pdf'); assert.equal(box[0].attachments[0].filename, 'Term plan.pdf');
assert.ok(!box[0].html.includes('class="btn"') && box[0].html.includes('The file is attached'));
pass('A copy goes to an address outside, with no link in it');

// The subject and the names can't add a header, checked on the email nodemailer makes.
box = [];
await put('users/arda', { role: 'teacher', displayName: 'Arda "Nur"\r\nBcc: spy@bad.com <x@bad.com>', email: emails.arda });
await call({ subject: 'Hello\r\nBcc: spy@bad.com\u2028X', message: 'a\u0000b' });
const made = (await nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail(box[0]));
const head = made.message.toString().split('\r\n\r\n')[0];
assert.ok(!/^(bcc|cc):/im.test(head), head); assert.deepEqual(made.envelope, { from: 'hello@eltsuite.com', to: ['lena@example.com'] });
await put('users/arda', { role: 'teacher', displayName: 'Arda Nur', email: emails.arda });
assert.deepEqual(fromOf('ELT Suite <hello@eltsuite.com>', 'Ann <ann@x.org>, "Bob"'), { name: 'Ann ann x.org Bob via ELT Suite', address: 'hello@eltsuite.com' });
pass('A subject or a name can’t add a header or a person');

// Who may.
await refused({}, 'unauthenticated', /Sign in/, { caller: null });
await refused({}, 'failed-precondition', /Confirm your email address/, { caller: { uid: 'arda', token: { ...token, email_verified: false } } });
await refused({}, 'permission-denied', /signed in as someone else/, { caller: { uid: 'arda', token: { ...token, proxyBy: 'boss' } } });
await refused({}, 'permission-denied', /Only teachers/, { caller: { uid: 'u-mia', token: { email: 'mia@example.com', email_verified: true } } });
await put('accounts/arda', { org: 'o1', suspended: true }); await refused({}, 'permission-denied', /paused/); await put('accounts/arda', { org: 'o1' });
for (const material of [{ type: 'doc', id: 'hers' }, { type: 'doc', id: 'gone' }, { type: 'doc', id: 'nothing' }, { type: 'lesson', classId: 'c2', itemId: 'i2' }, { type: 'media', id: 'nothing' }, { type: 'share', id: 'nothing' }]) await refused({ material, as: 'copy', files: [pdf] }, 'permission-denied', /yours to share/);
await refused({ material: { type: 'doc', id: '../users/arda' } }, 'invalid-argument', /Choose what/);
pass('Only a teacher with a checked address, and only their own things');

// To whom.
await refused({ to: [{ key: 'stranger', name: 'Sam' }] }, 'permission-denied', /^Sam isn’t one of your learners or colleagues/);
await refused({ to: [{ key: 'zoe', name: 'Zoe', classId: 'c2' }] }, 'permission-denied', /Zoe isn’t/);
await refused({ to: [{ email: 'zoe@example.com' }], as: 'copy', files: [pdf] }, 'permission-denied', /can’t email zoe@example.com/);
await refused({ to: [{ key: 'leo', name: 'Leo', classId: 'c1' }], as: 'copy', files: [pdf] }, 'failed-precondition', /Leo hasn’t added an email/);
for (const email of ['x', 'a@b', 'a@b.com, c@d.com', 'a@b.com\r\nBcc: c@d.com', '"a b"@c.com', 'x.y@learners.lesson-lit.firebaseapp.com']) await refused({ to: [{ email }], as: 'copy', files: [pdf] }, 'invalid-argument', /look like an email|email address doesn’t look right/);
await refused({ to: [] }, 'invalid-argument', /Add at least one person/); await refused({ to: Array.from({ length: 21 }, (_, i) => ({ email: `p${i}@x.org` })) }, 'invalid-argument', /up to 20/);
await db.doc('classes/c1').update({ accounts: { email: 'off' } }); await refused({ to: [{ key: 'mia', name: 'Mia', classId: 'c1' }] }, 'failed-precondition', /Email is off/); await db.doc('classes/c1').update({ accounts: { email: 'optional' } });
pass('Learners and colleagues by the rule messages have; a learner without an email is said plainly');

// A link only goes to people it opens for.
await refused({ to: [{ email: 'friend@other.org' }] }, 'failed-precondition', /friend@other.org can’t open the link. Send a copy/);
await refused({ to: [{ key: 'kofi', name: 'Kofi' }] }, 'failed-precondition', /Kofi can’t open/);
await refused({ material: { type: 'doc', id: 'school' }, to: [{ key: 'yuki', name: 'Yuki' }] }, 'failed-precondition', /Yuki/);
await refused({ material: { type: 'share', id: 's2' }, to: [{ key: 'mia', name: 'Mia', classId: 'c1' }] }, 'failed-precondition', /Mia/);
await refused({ material: { type: 'media', id: 'a1' } }, 'invalid-argument', /only send a copy/); await refused({ material: { type: 'share', id: 's1' }, as: 'copy', files: [pdf] }, 'invalid-argument', /only send a link/);
box = [];
for (const [material, to, path] of [[{ type: 'doc', id: 'open' }, { email: 'friend@other.org' }, '/doc/open?share='], [{ type: 'doc', id: 'school' }, { key: 'kofi' }, '/doc/school?share='], [{ type: 'share', id: 's1' }, { key: 'lena' }, '/s/s1'], [{ type: 'share', id: 's2' }, { email: 'friend@other.org' }, '/s/s2'], [{ type: 'lesson', classId: 'c1', itemId: 'i1' }, { key: 'lena' }, '/class/c1/lesson/i1']]) {
  assert.deepEqual((await call({ material, to: [to] })).results, ['sent']); assert.ok(box.at(-1).html.includes('https://eltsuite.com' + path), path);
}
await db.doc('orgs/o1').update({ outside: 'org' });
await refused({ to: [{ email: 'friend@other.org' }], as: 'copy', files: [pdf] }, 'permission-denied', /Harbour School only allows/); await refused({ to: [{ key: 'yuki', name: 'Yuki' }], as: 'copy', files: [pdf] }, 'permission-denied', /Harbour School only allows/);
await db.doc('orgs/o1').update({ outside: 'anyone', policy: { docLinks: 'org' } });
await refused({ to: [{ email: 'friend@other.org' }], as: 'copy', files: [pdf] }, 'permission-denied', /this document/); await refused({ material: { type: 'doc', id: 'open' }, to: [{ email: 'friend@other.org' }] }, 'permission-denied', /this document/);
await db.doc('orgs/o1').update({ policy: {} });
pass('A link goes only to people it opens for, and an organisation’s rules on sharing outside hold');

// Files.
const bad = (files, words) => assert.throws(() => checkFiles(files), (e) => e.code === 'invalid-argument' && words.test(e.message));
bad([], /no file/); bad([{ name: 'run.exe', data: b64('MZ') }], /kind of file/); bad([{ name: 'page.html', data: b64('<html>') }], /kind of file/); bad([{ name: 'plan.pdf', data: b64('MZ not a pdf') }], /kind of file/); bad([{ name: '__proto__', data: b64('x') }], /kind of file/);
bad([{ name: 'plan.docx', data: b64('PK\x03\x04[Content_Types].xml word/ word/vbaProject.bin') }], /kind of file/); bad([{ name: 'plan.pdf', data: 'not base64!' }], /whole/);
bad([{ name: 'a.pdf', data: Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(MOST_BYTES)]).toString('base64') }], /too large/);
assert.ok(!/[\\/:]/.test(checkFiles([{ name: '..\\..\\a/b:c.PDF', data: pdf.data }])[0].filename));
assert.equal(checkFiles([{ name: 'plan.docx', data: b64('PK\x03\x04[Content_Types].xml word/document.xml') }]).length, 1);
pass('Only the kinds we download, checked by what is in them, and 10 MB in all');

// Never twice.
box = []; let same = id();
await call({ id: same }); await call({ id: same }); await Promise.all([likeTheRealDatabase(() => call({ id: same })), likeTheRealDatabase(() => call({ id: same }))]); assert.equal(box.length, 1);
same = id(); box = []; await Promise.all([likeTheRealDatabase(() => call({ id: same })), likeTheRealDatabase(() => call({ id: same })), likeTheRealDatabase(() => call({ id: same }))]); assert.equal(box.length, 1, 'three presses at once send one');
box = []; assert.deepEqual((await call({ to: [{ key: 'lena' }, { email: 'lena@example.com' }] })).results, ['sent', 'sent']); assert.equal(box.length, 1, 'one person named twice gets one');
const day = `materialEmailDays/arda_${new Date().toISOString().slice(0, 10)}`, count = async () => (await db.doc(day).get()).get('count');
let was = await count(); same = id(); box = [];
const broken = (e) => ({ send: async (m) => { if (m.to.address === 'lena@example.com') throw Object.assign(new Error('x'), e); box.push(m); } });
const two = [{ key: 'lena', name: 'Lena' }, { key: 'mia', name: 'Mia', classId: 'c1' }];
assert.deepEqual((await call({ id: same, to: two }, broken({ code: 'EENVELOPE' }))).results, ['failed', 'sent']); assert.equal(await count(), was + 1, 'one that didn’t go isn’t counted');
assert.deepEqual((await call({ id: same, to: two })).results, ['sent', 'sent']); assert.deepEqual(box.map((m) => m.to.address), ['mia@example.com', 'lena@example.com'], 'trying again sends only what didn’t go');
same = id(); box = []; assert.deepEqual((await call({ id: same }, broken({ code: 'ETIMEDOUT', command: 'DATA' }))).results, ['unsure']); assert.deepEqual((await call({ id: same })).results, ['unsure']); assert.equal(box.length, 0, 'one that may have gone is never sent again');
pass('Nothing goes twice: pressed again, pressed at once, named twice, or after a fault that may have let it through');

// A hundred a day, and what is kept.
await db.doc(day).set({ count: 98 }); await refused({ to: [{ email: 'a@x.org' }, { email: 'b@x.org' }, { email: 'c@x.org' }], as: 'copy', files: [pdf] }, 'resource-exhausted', /have 2 left/);
await call({ to: [{ email: 'a@x.org' }, { email: 'b@x.org' }], as: 'copy', files: [pdf] }); await refused({}, 'resource-exhausted', /Try again tomorrow/);
await call({}, { now: Date.now() + 864e5 });
for (const c of ['materialEmails', 'materialEmailDays']) for (const d of (await db.collection(c).get()).docs) { const x = JSON.stringify(d.data()); assert.ok(!/@|Term plan/.test(x), x); }
for (const who of [rules.authenticatedContext('arda', token), rules.unauthenticatedContext()]) for (const path of [day, `materialEmails/arda_${same}`]) { await assertFails(who.firestore().doc(path).get()); await assertFails(who.firestore().doc(path).set({ count: 0 })); }
pass('A hundred addresses a day; only a count and what has gone are kept, and no browser can read or change them');
console.error = logged;
await rules.cleanup();
console.log('Emailing materials: all checks passed. No email was sent.');
process.exit(0);
