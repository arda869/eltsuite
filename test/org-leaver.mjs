// A teacher leaves an organisation and its classes (functions/orgs/leave-core.js), against the real rules with disposable
// Firestore and Realtime Database emulators.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { get, ref } from 'firebase/database';
import { finishLeaving, noteOf, organisationTeacherService } from '../functions/orgs/leave-core.js';
import { NO_TEACHER } from '../functions/orgs/no-teacher.js';
import { closeRoomTo } from '../functions/learning/class-room.js';
import { syncClassAccess } from '../functions/learning/class-access.js';
import { syncNotebookAccess } from '../functions/collab/notebook.js';
import { refreshClassDocumentAccess } from '../functions/collab/access.js';

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_DATABASE_EMULATOR_HOST) throw Error('Disposable Firestore and Realtime Database emulators are required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app');
const { getFirestore, Timestamp } = need('firebase-admin/firestore');
const { getDatabase } = need('firebase-admin/database');
const projectId = 'demo-org-leaver';
const [host, port] = process.env.FIREBASE_DATABASE_EMULATOR_HOST.split(':');
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') }, database: { rules: readFileSync('database.rules.json', 'utf8'), host, port: Number(port) } });
const app = initializeApp({ projectId, databaseURL: `http://${host}:${port}?ns=${projectId}` }, 'org-leaver'), db = getFirestore(app), rtdb = getDatabase(app);
const mail = (uid) => `${uid}@example.com`, tok = (uid) => ({ uid, token: { email: mail(uid), email_verified: true } });
const as = (uid) => env.authenticatedContext(uid, { email: mail(uid) }).firestore(), live = (uid) => env.authenticatedContext(uid, { email: mail(uid) }).database();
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
    assert.deepEqual(p.others.map((o) => o.uid), ['ana', 'ben', 'head']); assert.equal(p.own, 1); assert.equal(p.folders, 1); assert.equal(p.alone, false);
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
