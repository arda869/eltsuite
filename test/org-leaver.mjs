// A teacher leaves an organisation and its classes (functions/orgs/leave-core.js), against the real rules with disposable
// Firestore and Realtime Database emulators.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { get, ref } from 'firebase/database';
import { finishLeaving, noteOf, organisationTeacherService } from '../functions/orgs/leave-core.js';
import { NO_TEACHER } from '../functions/orgs/no-teacher.js';
import { closeRoomTo } from '../functions/learning/class-room.js';
import { syncClassAccess } from '../functions/learning/class-access.js';
import { syncNotebookAccess } from '../functions/collab/notebook.js';
import { refreshClassDocumentAccess } from '../functions/collab/access.js';
import { CLASS_CHAT, shutState } from '../functions/messaging/class-rules.js';
import { chatsFollowClass, teachersIn } from '../functions/messaging/class-shut.js';
import { classChatFor, openClassChatsFor } from '../functions/messaging/class-chat.js';
import { answerReportFor, mailReports, reportsAfterChange, sendReportFor } from '../functions/safety/reports.js';
import { payerOf } from '../functions/ai/weekly.js';
import { resolveOwner } from '../functions/costs/ledger.js';
import { mayStartVideo, tidyWeekLimit } from '../functions/calls/week-limit.js';

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_DATABASE_EMULATOR_HOST) throw Error('Disposable Firestore and Realtime Database emulators are required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app');
const { getFirestore, FieldValue, Timestamp } = need('firebase-admin/firestore');
const { getDatabase } = need('firebase-admin/database');
const projectId = 'demo-org-leaver';
const [host, port] = process.env.FIREBASE_DATABASE_EMULATOR_HOST.split(':');
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') }, database: { rules: readFileSync('database.rules.json', 'utf8'), host, port: Number(port) } });
const app = initializeApp({ projectId, databaseURL: `http://${host}:${port}?ns=${projectId}` }, 'org-leaver'), db = getFirestore(app), rtdb = getDatabase(app);
const mail = (uid) => (uid.startsWith('u-') ? `${uid}@learners.lesson-lit.firebaseapp.com` : `${uid}@example.com`), tok = (uid) => ({ uid, token: { email: mail(uid), email_verified: true } });
const as = (uid) => env.authenticatedContext(uid, { email: mail(uid), email_verified: true }).firestore(), live = (uid) => env.authenticatedContext(uid, { email: mail(uid), email_verified: true }).database();
const put = (path, data) => db.doc(path).set(data), read = async (path) => (await db.doc(path).get()).data(), val = async (path) => (await rtdb.ref(path).get()).val();
const says = (code) => (e) => { assert.equal(e.code, code, e.message); return true; };

let daily = [];
const api = async (path, body, method) => { daily.push([method ?? (body ? 'POST' : 'GET'), path]); return { ok: true, status: 200, j: path === '/rooms' ? { url: `https://video.test/${body.name}` } : path === '/meeting-tokens' ? { token: 'key' } : { data: [] } }; };
let stopAt = null; // a class whose follow-up stops the run
const at = (withApi = true) => ({ db, rtdb, tools: {
  access: async (id) => { if (stopAt === id) throw Error('Stopped half way.'); await syncClassAccess(db, rtdb, id); await syncNotebookAccess(db, rtdb, id, Date.now()); await refreshClassDocumentAccess(db, rtdb, id, Date.now()); },
  call: async ({ classId, name }) => closeRoomTo({ db, api: withApi ? api : null, classId, name }),
} });
const ask = (who, data, where = at()) => organisationTeacherService(where, tok(who), { org: 'hill', ...data });
const teacher = (name) => ({ name, email: mail(name.split(' ')[0].toLowerCase()) });
const cls = (name, teacherId, more = {}) => ({ name, level: 'B1', teacherId, teacherName: teacherId, classCode: name.slice(0, 3).toUpperCase(), status: 'active', learnerCount: 1, org: 'hill', coTeachers: {}, teacherIds: [], ...more });
const co = (uid, role = 'co') => ({ [uid]: { role, email: mail(uid), name: uid } });

async function start(teachers = { sam: teacher('Sam Lee'), ana: teacher('Ana Ruiz'), ben: teacher('Ben Cole'), head: teacher('Head One') }) {
  await env.clearFirestore(); await rtdb.ref().set(null); daily = []; stopAt = null;
  for (const uid of ['sam', 'ana', 'ben', 'head', 'kay', 'out', 'sue']) { await put(`users/${uid}`, { role: 'teacher', displayName: uid }); await put(`accounts/${uid}`, { org: teachers[uid] ? 'hill' : null, plan: 'school', limitGb: 50 }); }
  await put('superAdmins/sue@example.com', { by: 'owner' });
  await put('orgs/hill', { name: 'Hill School', adminEmails: [mail('head'), mail('kay')], teachers });
  await put('orgs/dale', { name: 'Dale School', adminEmails: [], teachers: {}, plan: 'school', limitGb: 60 });
  // Alone in a class; with a co-teacher; as a co-teacher; watching; in the bin; of another organisation; their own.
  await put('classes/solo', cls('Solo', 'sam', { video: { url: 'https://video.test/old', room: 'c-solo' } }));
  await put('classes/pair', cls('Pair', 'sam', { coTeachers: { ...co('ana'), ...co('out') }, teacherIds: ['out', 'ana'], lessonEditorIds: ['sam'] }));
  await put('classes/help', cls('Help', 'ana', { coTeachers: co('sam'), teacherIds: ['sam'] }));
  await put('classes/seen', cls('Seen', 'ben', { coTeachers: co('sam', 'viewer'), teacherIds: ['sam'], invites: {}, inviteEmails: [] }));
  await put('classes/ask', cls('Asked', 'ben', { invites: { 'sam@example,com': { role: 'co' } }, inviteEmails: [mail('sam')] }));
  await put('classes/bin', cls('Bin', 'sam', { status: 'archived' }));
  await put('classes/mine', cls('Mine', 'sam', { org: null }));
  for (const id of ['solo', 'pair', 'help', 'mine']) {
    const c = await read(`classes/${id}`);
    await put(`classCodes/${c.classCode}`, { classId: id, teacherId: c.teacherId, roster: [] });
    await put(`classes/${id}/members/l-${id}`, { learnerId: 'k1', displayName: 'Lina' });
    await put(`classes/${id}/items/one`, { title: 'Lesson', hidden: false, editors: { sam: { name: 'Sam' }, out: { name: 'Out' } } });
    await put(`classes/${id}/items/one/tasks/t1`, { title: 'Task' });
    await put(`classes/${id}/collabs/doc-${id}`, { scope: 'class', modes: ['edit'] });
    await put(`sessions/s-${id}`, { classId: id, owner: 'sam', attendees: ['sam', 'ana'], title: 'Lesson' });
    await put(`miniShares/m-${id}`, { classId: id, owner: 'sam', code: id }); await put(`miniPlays/p-${id}`, { share: `m-${id}`, owner: 'sam' });
    await put(`callLogs/c-${id}`, { classId: id, readers: ['sam'] }); await put(`quizRuns/q-${id}`, { classId: id, owner: 'sam' });
    await at().tools.access(id);
  }
  // One class's document is used in another class of Sam's too. The two classes get different teachers.
  await put('classes/pair/collabs/doc-solo', { scope: 'class', modes: ['edit'] }); await at().tools.access('pair');
  await put('sharedFolders/lib', { org: 'hill', owner: 'head', name: 'Library', members: { sam: { role: 'edit' }, ana: { role: 'view' } }, memberIds: ['sam', 'ana'] });
  await put('sharedFolders/hers', { org: 'hill', owner: 'sam', name: 'Sam’s', members: { ana: { role: 'view' } }, memberIds: ['ana'] });
  await put('sharedDocs/f1', { owner: 'head', folder: 'lib', title: 'File', members: { sam: { role: 'edit' } }, memberIds: ['sam'] });
  await put('orgInvites/again', { org: 'hill', email: mail('sam'), status: 'pending' }); await put('inviteCodes/SAME', { org: 'hill', email: mail('sam'), uses: 0, maxUses: 1 });
}
const works = async () => Object.fromEntries((await Promise.all(['solo', 'pair', 'help', 'mine'].map(async (id) => [id, [(await db.collection(`classes/${id}/items/one/tasks`).get()).size, (await db.collection(`classes/${id}/members`).get()).size]]))));
/** Nothing in an organisation's class opens for them any more: in the rules, not only on the page. */
async function shutOut(uid, ids) {
  for (const id of ids) {
    await assertFails(getDoc(doc(as(uid), `classes/${id}`)));
    await assertFails(getDoc(doc(as(uid), `classes/${id}/items/one/tasks/t1`)));
    await assertFails(updateDoc(doc(as(uid), `classes/${id}`), { name: 'New' }));
    await assertFails(setDoc(doc(as(uid), `classes/${id}/live/state`), { teaching: true }));
  }
}

let n = 0;
const test = async (name, what) => { await start(); await what(); n += 1; console.log('ok', name); };

try {
  await test('what leaving means is told before anything changes', async () => {
    const p = await ask('head', { action: 'plan', uid: 'sam' });
    assert.deepEqual(p.classes.map((c) => [c.name, c.owns, c.helpers.map((h) => h.uid)]), [['Bin', true, []], ['Help', false, []], ['Pair', true, ['ana']], ['Seen', false, []], ['Solo', true, []]]);
    assert.deepEqual(p.others.map((o) => o.uid), ['ana', 'ben', 'head']); assert.equal(p.own, 1); assert.deepEqual(p.folders, ['Sam’s']); assert.equal(p.alone, false);
    await assert.rejects(ask('ben', { action: 'plan', uid: 'sam' }), says('permission-denied'));
    await assert.rejects(ask('ben', { action: 'leave', uid: 'sam', give: {} }), says('permission-denied'));
    await assert.rejects(ask('head', { action: 'leave', uid: 'sam', to: 'dale', give: { solo: 'ben', bin: 'ben' } }), says('permission-denied'));
    await assert.rejects(ask('head', { action: 'leave', uid: 'head' }), says('failed-precondition'), 'an admin is removed by ELT Suite');
    await assert.rejects(organisationTeacherService(at(), { uid: 'head', token: { email: mail('head'), proxyBy: 'x' } }, { org: 'hill', action: 'leave', uid: 'sam' }), says('permission-denied'));
  });

  await test('a class with nobody else needs somebody chosen first', async () => {
    await assert.rejects(ask('head', { action: 'leave', uid: 'sam', give: { solo: 'ben' } }), (e) => { assert.equal(e.code, 'failed-precondition'); assert.deepEqual(e.details.classes, ['bin']); return true; });
    await assert.rejects(ask('head', { action: 'leave', uid: 'sam', give: { solo: 'ben', bin: 'out' } }), says('failed-precondition'), 'nor somebody from outside');
    assert.ok((await read('orgs/hill')).teachers.sam, 'nothing has changed'); assert.equal((await read('classes/solo')).teacherId, 'sam');
  });

  await test('several classes: each goes on, and nothing in them is lost', async () => {
    const before = await works();
    await assertSucceeds(getDoc(doc(as('sam'), 'classes/solo'))); await assertSucceeds(get(ref(live('sam'), 'collab/doc-solo'))); await assertSucceeds(get(ref(live('l-pair'), 'collab/doc-solo')));
    await put('classes/solo/live/state', { teaching: true, teacherUid: 'sam', itemId: 'one', updatedAt: Timestamp.now() });
    await put('classes/help/live/state', { teaching: true, teacherUid: 'ana', itemId: 'one', updatedAt: Timestamp.now() });
    const r = await ask('head', { action: 'leave', uid: 'sam', give: { solo: 'ben', bin: 'ben' } });
    assert.deepEqual(r, { done: true, classes: 6, needs: [] });
    const [org, account, solo, pair, help, seen, asked, mine] = await Promise.all(['orgs/hill', 'accounts/sam', 'classes/solo', 'classes/pair', 'classes/help', 'classes/seen', 'classes/ask', 'classes/mine'].map(read));
    // Sam is told once, and only Sam can read the notice or put it away.
    assert.deepEqual(await read('reportNews/left_hill_sam').then((n) => [n.to, n.kind, n.school]), ['sam', 'left', (await read('orgs/hill')).name]);
    await assertFails(getDoc(doc(as('ben'), 'reportNews/left_hill_sam'))); await assertSucceeds(getDoc(doc(as('sam'), 'reportNews/left_hill_sam')));
    assert.equal(org.teachers.sam, undefined); assert.equal(account.org, null); assert.equal(account.plan, 'free'); assert.equal(account.limitGb, undefined);
    assert.equal(solo.teacherId, 'ben'); assert.equal(solo.teacherName, 'Ben Cole'); assert.equal(pair.teacherId, 'ana', 'the co-teacher from the organisation, not the one from outside');
    assert.deepEqual(Object.keys(pair.coTeachers), ['out']); assert.deepEqual(pair.teacherIds, ['out']); assert.deepEqual(pair.lessonEditorIds, []);
    assert.equal(help.teacherId, 'ana'); assert.deepEqual(help.coTeachers, {}); assert.deepEqual(help.teacherIds, []); assert.deepEqual(seen.coTeachers, {});
    assert.deepEqual(asked.invites, {}); assert.deepEqual(asked.inviteEmails, []);
    assert.equal(mine.teacherId, 'sam', 'their own class stays theirs'); assert.equal((await read('classCodes/SOL')).teacherId, 'ben');
    assert.deepEqual(await works(), before, 'lessons, tasks and learners are all there');
    assert.equal((await read('classes/solo/live/state')).teaching, false, 'the lesson they were teaching ends'); assert.equal((await read('classes/help/live/state')).teaching, true, 'a colleague’s doesn’t');
    // the rules, for the one who left and for the ones who stay
    await shutOut('sam', ['solo', 'pair', 'help', 'seen']); await assertFails(getDoc(doc(as('sam'), 'classes/ask')));
    await assertSucceeds(updateDoc(doc(as('sam'), 'classes/mine'), { name: 'Still mine' })); await assertSucceeds(updateDoc(doc(as('ben'), 'classes/solo'), { name: 'Solo 2' }));
    await assertSucceeds(getDoc(doc(as('l-solo'), 'classes/solo')));
    // live tools and shared documents
    assert.equal(await val('classOwners/solo'), 'ben'); assert.equal(await val('classTeachers/help/sam'), null);
    for (const id of ['solo', 'pair', 'help']) await assertFails(get(ref(live('sam'), `collab/doc-${id}`)));
    for (const [who, key] of [['ben', 'doc-solo'], ['l-solo', 'doc-solo'], ['l-pair', 'doc-solo'], ['ana', 'doc-solo'], ['l-help', 'doc-help'], ['ana', 'doc-pair'], ['l-pair', 'doc-pair'], ['l-mine', 'doc-mine'], ['sam', 'doc-mine']]) await assertSucceeds(get(ref(live(who), `collab/${key}`))).catch((e) => assert.fail(`${who} can’t open ${key}: ${e.message}`));
    // what goes with the class
    assert.equal((await read('sessions/s-solo')).owner, 'ben'); assert.deepEqual((await read('sessions/s-help')).attendees, ['ana']); assert.equal((await read('sessions/s-help')).owner, 'ana'); assert.equal((await read('sessions/s-mine')).owner, 'sam');
    assert.equal((await read('miniShares/m-solo')).owner, 'ben'); assert.equal((await read('miniPlays/p-solo')).owner, 'ben'); assert.equal((await read('miniPlays/p-mine')).owner, 'sam');
    assert.deepEqual((await read('callLogs/c-solo')).readers, ['ben']); assert.deepEqual((await read('callLogs/c-help')).readers, []); assert.equal((await read('quizRuns/q-pair')).owner, 'ana');
    assert.deepEqual((await read('classes/solo/items/one')).editors, { out: { name: 'Out' } });
    const room = (await read('classes/solo')).video; assert.notEqual(room.room, 'c-solo'); assert.equal(room.url, `https://video.test/${room.room}`); assert.ok(daily.some(([m, p]) => m === 'DELETE' && p === '/rooms/c-solo'), 'the old video room is gone');
    // the library, and the ways back in
    assert.deepEqual((await read('sharedFolders/lib')).memberIds, ['ana']); assert.deepEqual((await read('sharedDocs/f1')).memberIds, []); assert.equal((await read('sharedFolders/hers')).owner, 'sam');
    await assertFails(getDoc(doc(as('sam'), 'sharedDocs/f1'))); assert.equal(await read('orgInvites/again'), undefined); assert.equal((await read('inviteCodes/SAME')).off, true);
    assert.equal((await read(noteOf('hill', 'sam'))).email, undefined); assert.equal((await db.collection('orgs/hill/log').get()).size, 1);
  });

  await test('one class, with a co-teacher', async () => {
    for (const id of ['solo', 'bin', 'help', 'seen', 'ask']) await db.recursiveDelete(db.doc(`classes/${id}`));
    assert.deepEqual(await ask('head', { action: 'leave', uid: 'sam' }), { done: true, classes: 1, needs: [] });
    assert.equal((await read('classes/pair')).teacherId, 'ana'); await shutOut('sam', ['pair']);
  });

  await test('nobody else in the organisation: the class waits, with its work, and the admins give it a teacher later', async () => {
    await start({ sam: teacher('Sam Lee') });
    await db.doc('classes/pair').update({ coTeachers: co('out'), teacherIds: ['out'] });
    const p = await ask('kay', { action: 'plan', uid: 'sam' }); assert.equal(p.alone, true); assert.deepEqual(p.others, []);
    await put('classes/pair/live/state', { teaching: true, teacherUid: 'out', itemId: 'one', updatedAt: Timestamp.now() });
    const r = await ask('kay', { action: 'leave', uid: 'sam' });
    assert.equal(r.done, true); assert.deepEqual(r.needs.sort(), ['Bin', 'Pair', 'Solo']);
    const solo = await read('classes/solo'); assert.equal(solo.teacherId, NO_TEACHER); assert.equal(solo.teacherName, undefined); assert.equal(solo.status, 'active');
    assert.equal((await read('classes/pair')).coTeachers.out.role, 'co', 'somebody from outside goes on helping'); assert.equal((await read('classes/pair/live/state')).teaching, true);
    await shutOut('sam', ['solo', 'pair']);
    await assertSucceeds(getDocs(query(collection(as('kay'), 'classes'), where('org', '==', 'hill')))); await assertSucceeds(getDoc(doc(as('l-solo'), 'classes/solo/items/one'))); await assertSucceeds(get(ref(live('l-solo'), 'collab/doc-solo')));
    await db.doc('orgs/hill').update({ 'teachers.ben': teacher('Ben Cole') });
    await assert.rejects(ask('ben', { action: 'give', classId: 'solo', to: 'ben' }), says('permission-denied'), 'an admin decides');
    await assert.rejects(ask('kay', { action: 'give', classId: 'solo', to: 'out' }), says('failed-precondition')); await assert.rejects(ask('kay', { action: 'give', classId: 'mine', to: 'ben' }), says('permission-denied'));
    // two admins at once
    const both = await Promise.allSettled([ask('kay', { action: 'give', classId: 'solo', to: 'ben' }), ask('head', { action: 'give', classId: 'solo', to: 'ben' })]);
    assert.ok(both.some((x) => x.status === 'fulfilled' && x.value.done), JSON.stringify(both.map((x) => x.reason?.message ?? x.value)));
    assert.equal((await read('classes/solo')).teacherId, 'ben'); assert.equal((await read('classCodes/SOL')).teacherId, 'ben'); assert.equal((await read('sessions/s-solo')).owner, 'ben'); assert.equal((await read('miniShares/m-solo')).owner, 'ben');
    for (const who of ['ben', 'l-solo']) await assertSucceeds(get(ref(live(who), 'collab/doc-solo')));
    await assert.rejects(ask('kay', { action: 'give', classId: 'solo', to: 'ben' }), says('failed-precondition'));
  });

  await test('stopped half way, it is finished by the next go, and the classes were shut first', async () => {
    stopAt = 'pair';
    const r = await ask('head', { action: 'leave', uid: 'sam', give: { solo: 'ben', bin: 'ben' } });
    assert.equal(r.done, false); assert.equal((await read('orgs/hill')).teachers.sam, undefined);
    await shutOut('sam', ['solo', 'pair', 'help', 'seen']); assert.equal((await read(noteOf('hill', 'sam'))).state, 'going');
    await finishLeaving(at(), noteOf('hill', 'sam')).then(() => assert.fail('it still stops'), () => {});
    stopAt = null; // organisationLeaver, or an admin pressing again
    assert.equal((await ask('kay', { action: 'leave', uid: 'sam', give: { solo: 'ana' } })).done, true);
    assert.equal((await read('classes/solo')).teacherId, 'ben', 'the first choice stands'); assert.equal((await read('miniShares/m-pair')).owner, 'ana');
    await assertSucceeds(get(ref(live('l-pair'), 'collab/doc-pair'))); await assertFails(get(ref(live('sam'), 'collab/doc-pair')));
    assert.equal((await ask('kay', { action: 'leave', uid: 'sam' })).done, true, 'asking once more changes nothing'); assert.equal((await db.collection('orgs/hill/log').get()).size, 1);
    // stopped straight after the first write: nothing but the note says what to do
    await start(); await db.doc('orgs/hill').update({ teachers: { ana: teacher('Ana Ruiz'), ben: teacher('Ben Cole') } });
    await put(noteOf('hill', 'sam'), { org: 'hill', uid: 'sam', name: 'Sam Lee', email: mail('sam'), run: 1, give: { solo: 'ben', bin: 'ana' }, also: [], classes: {}, state: 'going' });
    await finishLeaving(at(), noteOf('hill', 'sam')); assert.equal((await read('classes/bin')).teacherId, 'ana'); await shutOut('sam', ['solo', 'pair', 'help', 'seen']);
  });

  await test('two admins at once: one set of choices, each class once', async () => {
    const both = await Promise.all([ask('head', { action: 'leave', uid: 'sam', give: { solo: 'ben', bin: 'ben' } }), ask('kay', { action: 'leave', uid: 'sam', give: { solo: 'ana', bin: 'ana' } })]);
    assert.ok(both.some((x) => x.done)); await finishLeaving(at(), noteOf('hill', 'sam'));
    const [solo, bin] = [await read('classes/solo'), await read('classes/bin')]; assert.ok(['ana', 'ben'].includes(solo.teacherId)); assert.equal(bin.teacherId, solo.teacherId);
    assert.equal((await read('classCodes/SOL')).teacherId, solo.teacherId); assert.equal((await db.collection('orgs/hill/log').get()).size, 1); assert.equal((await read(noteOf('hill', 'sam'))).state, 'done');
    // two teachers removed at the same moment, each chosen for the other's class: neither class goes back to somebody who left
    await start(); await put('classes/anas', cls('Anas', 'ana'));
    await Promise.allSettled([ask('head', { action: 'leave', uid: 'sam', give: { solo: 'ana', bin: 'ana' } }), ask('kay', { action: 'leave', uid: 'ana', give: { anas: 'sam', help: 'sam' } })]);
    for (const uid of ['sam', 'ana']) await finishLeaving(at(), noteOf('hill', uid));
    const left = ['sam', 'ana'].filter((k) => k), org = await read('orgs/hill');
    for (const d of (await db.collection('classes').where('org', '==', 'hill').get()).docs) assert.ok(org.teachers[d.get('teacherId')] || d.get('teacherId') === NO_TEACHER, `${d.id}: ${d.get('teacherId')}, ${left}`);
  });

  await test('a removal that waits too long for another write is started again, and goes through', async () => {
    // Somebody holds the organisation, so two other writes wait for it one after the other, holding the note between them.
    const org = db.doc('orgs/hill'), note = db.doc(noteOf('hill', 'sam')), wait = (ms) => new Promise((go) => setTimeout(go, ms));
    const holds = db.runTransaction(async (tx) => { await tx.get(org); await wait(4500); });
    const waits = (ms) => db.runTransaction(async (tx) => { await tx.get(org); await wait(ms); tx.update(org, { waited: ms }); tx.set(note, {}, { merge: true }); }, { maxAttempts: 1 }).catch(() => {});
    const others = [waits(200), waits(1600)]; await wait(700);
    assert.equal((await ask('head', { action: 'leave', uid: 'sam', give: { solo: 'ben', bin: 'ben' } })).done, true); await Promise.all([holds, ...others]);
    assert.equal((await read('orgs/hill')).teachers.sam, undefined); assert.equal((await read('classes/solo')).teacherId, 'ben'); assert.equal((await read(noteOf('hill', 'sam'))).state, 'done');
  });

  await test('a super admin moves a teacher; a teacher goes by answering an invitation, and the admins are told', async () => {
    await ask('sue', { action: 'leave', uid: 'sam', to: 'dale', give: { solo: 'ben', bin: 'ben' } });
    assert.deepEqual((await read('orgs/dale')).teachers.sam, { name: 'Sam Lee', email: mail('sam') }); assert.equal((await read('accounts/sam')).org, 'dale'); assert.equal((await read('accounts/sam')).limitGb, 60); await shutOut('sam', ['solo', 'help']);
    await start(); await put('orgInvites/i1', { org: 'dale', email: mail('sam'), status: 'pending', title: 'Teacher' });
    await assert.rejects(ask('sam', { action: 'leave', uid: 'sam' }), says('permission-denied')); await assert.rejects(ask('sam', { action: 'leave', uid: 'sam', to: 'dale' }), says('permission-denied'));
    const seen = await ask('sam', { action: 'plan', uid: 'sam' }); assert.equal(seen.classes.length, 5); assert.deepEqual(seen.others, [], 'a teacher isn’t shown everybody');
    const r = await ask('sam', { action: 'leave', uid: 'sam', to: 'dale', invite: 'i1' });
    assert.deepEqual(r.needs.sort(), ['Bin', 'Solo']); assert.equal((await read('classes/pair')).teacherId, 'ana'); assert.equal((await read('orgInvites/i1')).status, 'accepted'); assert.equal((await read('orgs/dale')).teachers.sam.invite, 'i1');
    assert.equal((await read(noteOf('hill', 'sam'))).tell, 'waiting'); await shutOut('sam', ['solo', 'pair', 'help', 'seen']);
    await start(); await db.doc('orgs/hill').update({ adminEmails: [mail('head')] }); await put('orgInvites/i2', { org: 'dale', email: mail('head'), status: 'pending' });
    await assert.rejects(ask('head', { action: 'leave', uid: 'head', to: 'dale', invite: 'i2' }), says('failed-precondition'), 'an organisation keeps an admin');
  });

  // What the class's own triggers do when it changes (classChatFollows and reportReaders).
  const follows = async (id, was) => {
    const c = await read(`classes/${id}`);
    if (shutState(was) !== shutState(c) || String(teachersIn(was).sort()) !== String(teachersIn(c).sort())) await chatsFollowClass(db, id, FieldValue.delete(), teachersIn(was));
    await classChatFor(db, id); await reportsAfterChange(db, id, was, c);
  };
  const chatOf = async (id) => (await db.collection('chats').where('classId', '==', id).where('createdBy', '==', CLASS_CHAT).get()).docs;
  const learners = async (id) => { for (const [k, name] of [['mia', 'Mia'], ['leo', 'Leo']]) { await put(`classes/${id}/learners/${k}`, { displayName: name, name }); await put(`users/u-${k}`, { role: 'learner', learnerId: k, classId: id, displayName: name }); await put(`classes/${id}/members/u-${k}`, { learnerId: k, displayName: name }); } };
  const say = (who, chat, id) => { const f = as(who), key = who.replace(/^u-/, ''), role = who.startsWith('u-') ? 'learner' : 'teacher', now = Date.now(), b = writeBatch(f); b.set(doc(f, `chats/${chat}/msgs/${id}`), { by: key, name: key, role, at: now, text: 'Hello', content: null, blocks: 0, mentions: [] }); b.update(doc(f, `chats/${chat}`), { lastAt: now, last: { id, text: 'Hello', name: key, by: key, mentions: [] }, [`seen.${key}`]: now }); return b.commit(); };

  await test('the class chat: the leaver is out, the new teacher is in, and the messages stay', async () => {
    await learners('solo'); const id = await classChatFor(db, 'solo', { make: true }), was = await read('classes/solo');
    await put('chats/dm', { kind: 'dm', classId: 'solo', createdBy: 'sam', members: ['sam', 'mia'], names: { sam: 'Sam', mia: 'Mia' }, roles: { sam: 'teacher', mia: 'learner' }, lastAt: 1 });
    await assertSucceeds(say('sam', id, 'm1')); await assertSucceeds(say('u-mia', id, 'm2'));
    await ask('head', { action: 'leave', uid: 'sam', give: { solo: 'ben', bin: 'ben' } }); await follows('solo', was);
    assert.deepEqual((await read(`chats/${id}`)).members.sort(), ['ben', 'leo', 'mia']); assert.equal((await db.collection(`chats/${id}/msgs`).get()).size, 2);
    await assertFails(getDoc(doc(as('sam'), `chats/${id}`))); await assertFails(getDoc(doc(as('sam'), `chats/${id}/msgs/m1`))); await assertFails(say('sam', id, 'm3'));
    await assertSucceeds(getDoc(doc(as('ben'), `chats/${id}/msgs/m1`))); await assertSucceeds(say('ben', id, 'm4')); await assertSucceeds(say('u-leo', id, 'm5'));
    const dm = await read('chats/dm'); assert.deepEqual(dm.members, ['mia']); assert.equal(dm.shut.why, 'left'); await assertFails(getDoc(doc(as('sam'), 'chats/dm')));
  });

  await test('a class with no teacher: its chat goes on for the learners, the admins read its reports, and nobody’s allowance is used', async () => {
    await start({ sam: teacher('Sam Lee') }); await learners('solo');
    const id = await classChatFor(db, 'solo', { make: true }), was = await read('classes/solo'), auth = (who) => ({ uid: who, token: { email: mail(who), email_verified: true } });
    await say('sam', id, 'm1'); await say('u-leo', id, 'm2');
    await sendReportFor(db, auth('u-mia'), { kind: 'message', chatId: id, msgId: 'm2', reason: 'rude' });
    const first = (await db.collection('reports').get()).docs[0]; assert.deepEqual(first.get('teachers'), ['sam']);
    await ask('kay', { action: 'leave', uid: 'sam' }); await follows('solo', was);
    assert.deepEqual((await read(`chats/${id}`)).members.sort(), ['leo', 'mia']); assert.equal((await read(`chats/${id}`)).shut, undefined);
    await assertFails(getDoc(doc(as('sam'), `chats/${id}/msgs/m1`))); await assertSucceeds(getDoc(doc(as('u-mia'), `chats/${id}/msgs/m1`))); await assertSucceeds(say('u-mia', id, 'm3'));
    assert.deepEqual((await openClassChatsFor(db, auth('u-mia'), { classIds: ['solo'] })).chats, { solo: id });
    // no new chat is made while nobody teaches the class
    await db.doc(`users/u-leo`).update({ classId: 'bin' }); await db.doc('classes/bin').update({ status: 'active' }); await put('classes/bin/learners/leo', { displayName: 'Leo' });
    assert.deepEqual((await openClassChatsFor(db, auth('u-leo'), { classIds: ['bin'] })).chats, {}); assert.equal((await chatOf('bin')).length, 0); await db.doc(`users/u-leo`).update({ classId: 'solo' });

    // ---- reports: an open one, one about a learner, and one about the teacher who left
    assert.deepEqual((await first.ref.get()).get('teachers'), []); await assertFails(getDoc(doc(as('sam'), first.ref.path))); await assertSucceeds(getDoc(doc(as('kay'), first.ref.path)));
    await say('u-leo', id, 'm4'); const sent = await sendReportFor(db, auth('u-mia'), { kind: 'message', chatId: id, msgId: 'm4', reason: 'unkind' }); assert.equal(sent.to, 'Hill School');
    const about = async (k) => (await db.collection('reports').where('where.msgId', '==', k).get()).docs[0];
    let r = await about('m4'); assert.deepEqual([r.get('org'), r.get('suite'), r.get('teachers')], ['hill', false, []]);
    assert.equal((await sendReportFor(db, auth('u-mia'), { kind: 'message', chatId: id, msgId: 'm1', reason: 'unkind' })).to, 'Hill School and the ELT Suite team');
    r = await about('m1'); assert.deepEqual([r.get('org'), r.get('suite')], ['hill', true]); await assertSucceeds(getDoc(doc(as('kay'), r.ref.path))); await assertFails(getDoc(doc(as('sam'), r.ref.path)));
    await assert.rejects(answerReportFor(db, auth('sam'), { id: r.id, action: 'close' }), says('permission-denied')); await answerReportFor(db, auth('kay'), { id: r.id, action: 'down' });
    assert.equal((await db.collection('reportNews').where('to', '==', NO_TEACHER).get()).size, 0);
    const out = []; await mailReports(db, async (to, m) => out.push([to, m.link])); assert.ok(out.filter(([to, l]) => to === mail('kay') && /org-admin/.test(l)).length >= 2); assert.ok(out.some(([, l]) => /admin\?tab=reports/.test(l) && !/org-admin/.test(l)));

    // ---- AI and video: nobody's week is used, and nothing is kept for a teacher who isn't there
    await assert.rejects(payerOf(db, { uid: 'u-mia', classId: 'solo', feature: 'speakingPractice' }), says('failed-precondition'));
    assert.deepEqual(await payerOf(db, { uid: 'out', classId: 'pair', feature: 'lyrics' }), { uid: 'out', own: true }, 'a co-teacher from outside uses their own');
    assert.deepEqual(await resolveOwner(db, 'u-mia', 'solo'), { teacherUid: null, classId: 'solo', attribution: 'class_without_teacher' }); assert.equal((await resolveOwner(db, 'out', 'pair')).teacherUid, 'out');
    await put('admin/calls', { weekLimit: true }); await put(`accounts/${NO_TEACHER}`, { plan: 'video' }); await db.doc('classes/solo').update({ learnerCount: 3 });
    await mayStartVideo({ db, classId: 'solo', cls: await read('classes/solo'), learner: true });
    assert.deepEqual(await tidyWeekLimit({ db, classes: (await db.collection('classes').get()).docs, accounts: new Map(), busy: new Set(), setRoom: async () => true }), { stopped: 0, opened: 0 });

    // ---- a teacher takes it over: into the same chat
    await db.doc('orgs/hill').update({ 'teachers.ben': teacher('Ben Cole') }); const none = await read('classes/solo');
    await ask('kay', { action: 'give', classId: 'solo', to: 'ben' }); await follows('solo', none);
    assert.deepEqual((await read(`chats/${id}`)).members.sort(), ['ben', 'leo', 'mia']); await assertSucceeds(getDoc(doc(as('ben'), `chats/${id}/msgs/m1`))); assert.equal((await chatOf('solo')).length, 1);
    assert.deepEqual(await payerOf(db, { uid: 'u-mia', classId: 'solo', feature: 'speakingPractice' }), { uid: 'ben', own: false, learner: true });
  });

  await test('without the key of the video service, the class’s room is changed by the job, never in the middle of a lesson', async () => {
    await ask('head', { action: 'leave', uid: 'sam', give: { solo: 'ben', bin: 'ben' } }, at(false));
    assert.equal((await read('classes/solo')).video.renew, true); assert.equal((await read('classes/solo')).video.room, 'c-solo');
    await start(); await db.doc('classes/help').update({ video: { url: 'https://video.test/help', room: 'c-help' } }); await put('classes/help/live/state', { teaching: true, teacherUid: 'ana', updatedAt: Timestamp.now() });
    await ask('head', { action: 'leave', uid: 'sam', give: { solo: 'ben', bin: 'ben' } });
    assert.equal((await read('classes/help')).video.room, 'c-help'); assert.equal((await read('classes/help')).video.renew, true);
  });
  console.log(`${n} checks of a teacher leaving an organisation passed.`);
} finally { await deleteApp(app); await env.cleanup(); }
process.exit(0);
