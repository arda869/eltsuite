// Who may play a learner's recording and read what was suggested about it. The learner plays their own; only the class's
// teachers read a suggestion or a symbol, and no browser writes one. Nothing unchecked can be put on a learner's answer by them.
// Run: npx firebase-tools@14 emulators:exec --only firestore --project demo-say "node test/pronunciation-rules.mjs"
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-say', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore(), put = (path, d) => setDoc(doc(db, path), d);
  for (const id of ['ana', 'co', 'ben']) await put(`users/${id}`, { role: 'teacher', displayName: id, email: `${id}@test.example` });
  for (const [cls, teacher] of [['c1', 'ana'], ['c2', 'ben']]) await put(`classes/${cls}`, { name: cls, teacherId: teacher, coTeachers: cls === 'c1' ? { co: { role: 'co' } } : {}, teacherIds: cls === 'c1' ? ['ana', 'co'] : ['ben'], classCode: cls });
  for (const [id, cls] of [['mia', 'c1'], ['leo', 'c1'], ['tom', 'c2']]) { await put(`users/${id}`, { role: 'learner', displayName: id, classId: cls, learnerId: 'l_' + id }); await put(`classes/${cls}/members/${id}`, { learnerId: 'l_' + id, displayName: id }); }
  await put('classes/c1/items/i1', { type: 'lesson', title: 'Lesson', hidden: false }); await put('classes/c1/items/i1/tasks/t1', { title: 'Say it' });
  await put('classes/c1/files/f1', { owner: 'mia', itemId: 'i1', use: 'say', name: 'try.wav', type: 'audio/wav', size: 10, parts: 1 }); await put('classes/c1/files/f1_p0', { owner: 'mia', itemId: 'i1', use: 'say', data: 'AAAA' });
  await put('classes/c1/sayChecks/t1_mia_p1', { taskId: 't1', learnerUid: 'mia', nodeId: 'p1', itemId: 'i1', tries: { f1: { status: 'ready' } }, written: { f1: 'ˈlɪv' } });
  await put('classes/c1/answers/t1_mia', { learnerUid: 'mia', learnerId: 'l_mia', itemId: 'i1', taskId: 't1', responses: { p1: { files: [{ id: 'f1' }] } }, checked: true, toMark: ['p1'], waiting: true });
});
const as = (id) => env.authenticatedContext(id, { email: `${id}@test.example`, email_verified: true }).firestore();
const [ana, co, ben, mia, leo, tom] = ['ana', 'co', 'ben', 'mia', 'leo', 'tom'].map(as), none = env.unauthenticatedContext().firestore();
let n = 0;
const ok = async (p, what) => { await assertSucceeds(p).catch((e) => { throw Error(what + ': ' + e.message); }); n += 1; };
const no = async (p, what) => { await assertFails(p).catch(() => { throw Error(what); }); n += 1; };
for (const f of ['f1', 'f1_p0']) {
  await ok(getDoc(doc(mia, 'classes/c1/files', f)), 'Mia plays her own'); await ok(getDoc(doc(ana, 'classes/c1/files', f)), 'her teacher plays it'); await ok(getDoc(doc(co, 'classes/c1/files', f)), 'the co-teacher plays it');
  await no(getDoc(doc(leo, 'classes/c1/files', f)), 'A classmate played it'); await no(getDoc(doc(ben, 'classes/c1/files', f)), 'Another teacher played it'); await no(getDoc(doc(tom, 'classes/c1/files', f)), 'A learner of another class played it'); await no(getDoc(doc(none, 'classes/c1/files', f)), 'Someone signed out played it');
}
const check = (db) => doc(db, 'classes/c1/sayChecks/t1_mia_p1');
await ok(getDoc(check(ana)), 'The teacher reads the suggestion'); await ok(getDocs(query(collection(co, 'classes/c1/sayChecks'), where('taskId', '==', 't1'))), 'and a co-teacher lists them');
for (const [who, db] of [['Mia', mia], ['Leo', leo], ['Ben', ben], ['Tom', tom], ['Nobody', none]]) await no(getDoc(check(db)), who + ' read the suggestion');
await no(getDocs(query(collection(mia, 'classes/c1/sayChecks'), where('learnerUid', '==', 'mia'))), 'Mia listed her own suggestions');
for (const [who, db] of [['Ana', ana], ['Mia', mia]]) await no(setDoc(check(db), { tries: {} }), who + ' wrote a suggestion');
await no(updateDoc(doc(mia, 'classes/c1/answers/t1_mia'), { 'marks.p1': { score: 2, max: 2, comment: '', given: true, say: [] } }), 'Mia wrote her own feedback');
await env.cleanup();
console.log(`Pronunciation rules: ${n} checks passed`);
