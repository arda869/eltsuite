// Feedback AI wrote waits for a teacher. What a learner, another class and a viewer can read of it, what the server keeps
// where, and what a learner has once their teacher has sent it.
// Run: npx firebase-tools@14 emulators:exec --only firestore --project demo-feedback-checks "node test/feedback-checks.mjs"
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { giveFeedback, keepForTeacher } from '../functions/speaking/index.js';
import { draftWriting } from '../functions/writing/index.js';
import { clearChecks } from '../functions/learning/feedback-checks.js';

const need = createRequire(new URL('../functions/package.json', import.meta.url)), { initializeApp } = need('firebase-admin/app'), { getFirestore } = need('firebase-admin/firestore');
const projectId = 'demo-feedback-checks', admin = getFirestore(initializeApp({ projectId }, 'checks'));
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.clearFirestore();
let n = 0;
const ok = async (p, what) => { await assertSucceeds(p).catch((e) => { throw Error(what + ': ' + e.message); }); n++; }, no = async (p, what) => { await assertFails(p).catch(() => { throw Error(what); }); n++; }, is = (a, b, what) => { assert.deepEqual(a, b, what); n++; };

for (const id of ['ana', 'ben', 'cat', 'dan']) await admin.doc(`users/${id}`).set({ role: 'teacher', displayName: id });
for (const id of ["ana", "ben", "cat", "dan"]) await admin.doc(`aiAgreements/${id}`).set({ answer: "yes" });
for (const id of ['mia', 'leo']) { await admin.doc(`users/${id}`).set({ role: 'learner', displayName: id, classId: 'c1', learnerId: 'l-' + id }); await admin.doc(`classes/c1/members/${id}`).set({ learnerId: 'l-' + id, uid: id }); }
await admin.doc('classes/c1').set({ teacherId: 'ana', name: 'Demo class', status: 'active', coTeachers: { cat: { role: 'co' }, dan: { role: 'viewer' } } });
await admin.doc('classes/c2').set({ teacherId: 'ben', name: 'Other', status: 'active' });
const feedback = { kind: 'general', areas: [], guide: null };
const activity = admin.doc('classes/c1/speakingActivities/a1');
await activity.set({ title: 'At the café', enabled: true, feedback });
const turns = [{ role: 'learner', text: 'I want coffee. He gived me tea.', at: 1 }];
const value = { ...feedback, well: 'You ask clearly.', quotes: ['I want coffee.'], fix: { said: 'gived', better: 'gave', why: '' }, next: 'Say please.', task: { parts: [], tip: '', length: { words: 7, min: 24, state: 'short' } }, mistakes: [{ label: 'Verb form', quote: 'gived', fix: 'gave' }] };
const older = { focusFeedback: 'You ask well.', evidence: ['I want coffee.'], communication: 'Clear.', nextStep: 'Say please.', retryPrompt: 'Could I…', mistakes: [{ kind: 'Verb form', quote: 'gived', fix: 'gave' }, { kind: 'Articles', quote: 'the moon', fix: 'moon' }] };
const talk = async (id, uid, v) => { const ref = activity.collection('sessions').doc(id); await ref.set({ uid, name: uid, status: 'ended', turns, config: { title: 'At the café', level: 'B1' } }); await keepForTeacher(admin, { classId: 'c1', activityId: 'a1', itemId: 'i1', session: await ref.get(), turns, value: v }); };
await talk('s1', 'mia', value); await talk('s2', 'leo', older); await talk('s3', 'mia', value);
// One given before a teacher had to check, which its learner has already seen.
await activity.collection('sessions').doc('s0').set({ uid: 'mia', name: 'mia', status: 'complete', turns, feedback: { ...value } });

const as = (id) => env.authenticatedContext(id).firestore(), session = (db, id) => doc(db, 'classes/c1/speakingActivities/a1/sessions', id), check = (db, id) => doc(db, 'classes/c1/feedbackChecks', 'talk_' + id), checks = (db) => collection(db, 'classes/c1/feedbackChecks');
const mia = as('mia'), leo = as('leo'), ana = as('ana'), ben = as('ben'), cat = as('cat'), dan = as('dan'), nobody = env.unauthenticatedContext().firestore();

// Before it is checked
const mine = (await getDoc(session(mia, 's1'))).data();
is([mine.feedbackState, 'feedback' in mine, 'teacherCrit' in mine], ['waiting', false, false], 'The learner’s record has none of it');
is(JSON.stringify(mine).includes('You ask clearly'), false, 'nor any of its words');
await no(getDoc(check(mia, 's1')), 'A learner read their own unchecked feedback');
await no(getDoc(check(leo, 's1')), 'A learner read a classmate’s');
for (const [k, v] of [['uid', 'mia'], ['state', 'waiting'], ['taskKey', 'talk_a1']]) await no(getDocs(query(checks(mia), where(k, '==', v))), `A learner listed them by ${k}`);
await no(getDocs(checks(mia)), 'A learner listed them all');
await no(updateDoc(check(mia, 's1'), { state: 'given' }), 'A learner sent their own');
await no(setDoc(check(mia, 'new'), { uid: 'mia', state: 'given' }), 'A learner made one');
await no(updateDoc(session(mia, 's1'), { feedback: value }), 'A learner wrote feedback on their record');
await no(getDoc(session(leo, 's1')), 'A learner read a classmate’s conversation');
await no(getDocs(query(collection(mia, 'classes/c1/notices'), where('to', '==', 'teacher'))), 'A learner read what the teacher is told');
await no(getDoc(check(ben, 's1')), 'Another class’s teacher read one');
await no(getDoc(check(dan, 's1')), 'Someone who only looks at the class read one');
await no(getDoc(check(nobody, 's1')), 'Someone signed out read one');
await ok(getDoc(session(mia, 's0')), 'What a learner has been shown stays theirs');
is((await getDoc(session(mia, 's0'))).data().feedback.well, 'You ask clearly.', 'with its words');

// The teacher
await ok(getDocs(query(checks(ana), where('taskKey', '==', 'talk_a1'))), 'The teacher lists the task’s');
await ok(getDocs(query(checks(cat), where('state', '==', 'waiting'))), 'A co-teacher sees what waits');
await ok(updateDoc(check(ana, 's1'), { edit: { well: 'You ask very clearly.' }, opened: true }), 'and keeps changes beside the draft');
await no(updateDoc(check(ana, 's1'), { draft: { well: 'x' } }), 'The draft was changed');
await no(updateDoc(check(ana, 's1'), { uid: 'leo' }), 'It was moved to another learner');
await no(updateDoc(check(ana, 's1'), { state: 'other' }), 'It was given an unknown state');
await no(setDoc(check(ana, 'new'), { uid: 'mia', state: 'waiting' }), 'A browser made one');
const told = await admin.collection('classes/c1/notices').get();
is(told.docs.map((d) => [d.get('to'), d.get('link')]), [['teacher', '/ai-conversation/check/c1/a1']], 'The teacher is told once, when the first one waits');
is((await admin.doc('classes/c1/feedbackChecks/talk_s2').get()).get('mistakes'), [{ label: 'Verb form', quote: 'gived', fix: 'gave' }], 'Only mistakes that were said are kept');

// Sending: one with a change made there and then, one with the change kept before, and an older kind
is(await giveFeedback(admin, { classId: 'c1', activityId: 'a1', uid: 'ana', give: [{ sessionId: 's1' }, { sessionId: 's2', edit: { nextStep: 'Ask for the bill.' } }] }), { sent: ['s1', 's2'] }, 'Several go together');
const given = (await getDoc(session(mia, 's1'))).data();
is([given.feedback.well, given.feedbackState, given.checkedBy], ['You ask very clearly.', 'complete', 'ana'], 'The learner reads what the teacher sent');
is(['mistakes', 'task', 'checked'].filter((k) => k in given.feedback), [], 'and nothing meant for the teacher');
is((await getDoc(session(leo, 's2'))).data().feedback, { focusFeedback: 'You ask well.', evidence: ['I want coffee.'], communication: 'Clear.', nextStep: 'Ask for the bill.', retryPrompt: 'Could I…' }, 'An older conversation’s feedback too');
await no(getDoc(check(mia, 's1')), 'The draft stays the teacher’s after it is sent');
is('feedback' in (await getDoc(session(mia, 's3'))).data(), false, 'One that wasn’t sent still waits');
await assert.rejects(giveFeedback(admin, { classId: 'c1', activityId: 'other', uid: 'ana', give: [{ sessionId: 's3' }] })); n++;
await assert.rejects(giveFeedback(admin, { classId: 'c1', activityId: 'a1', uid: 'ana', give: [] })); n++;

// Writing: a draft is asked for by the class's teachers only, about a text that has been handed in, and stays with them
const lessonTask = admin.doc('classes/c1/items/i1/tasks/w1'), text = 'She work in a bank. I think it is a good job because she like people.';
await lessonTask.set({ kind: 'task', title: 'My family', instructions: 'Write about a job.', content: { type: 'doc', content: [{ type: 'writing', attrs: { id: 'q1', minWords: 10, getsBack: feedback } }, { type: 'writing', attrs: { id: 'q2', minWords: 10 } }] } });
await admin.doc('classes/c1/learners/l-leo').set({ displayName: 'Leo', authUid: 'leo' });
const answer = (id, extra) => admin.doc(`classes/c1/answers/w1_${id}`).set({ taskId: 'w1', itemId: 'i1', learnerUid: id, learnerId: 'l-' + id, checked: true, responses: { q1: text, q2: text }, ...extra });
await answer('leo'); await answer('mia', { checked: false });
let asked = null, charged = 0;
const reply = { well: 'You give a clear reason.', next: 'Look at the verb after “she”.', nextUse: '', task: { parts: [], tip: '' }, marks: [{ quote: 'work', code: 'Agr', fix: 'works', why: 'We add -s after “she”.' }, { quote: 'not in the text', code: 'Agr', fix: 'x', why: '' }], rest: [{ quote: 'like', code: 'Agr', fix: 'likes', why: '' }], forTeacher: 'Verbs after “she”.' };
const job = { ask: async (r) => { asked = r; return { value: reply }; }, charge: async (tx, d, c, feature) => { charged++; is(feature, 'writingFeedback', 'It counts under its own name'); } };
const want = { classId: 'c1', itemId: 'i1', taskId: 'w1', qid: 'q1', learnerUid: 'leo' };
for (const [who, d, what] of [[null, want, 'nobody'], ['leo', want, 'the learner'], ['ben', want, 'another class’s teacher'], ['dan', want, 'a viewer'], ['ana', { ...want, learnerUid: 'mia' }, 'before it is handed in'], ['ana', { ...want, qid: 'q2' }, 'a task with no choice of feedback'], ['ana', { ...want, learnerUid: 'a/b' }, 'an address that isn’t a name']]) { await assert.rejects(draftWriting(admin, who && { uid: who, token: {} }, d, job), what); n++; }
is([charged, asked], [0, null], 'None of those asked for anything');
const made = await draftWriting(admin, { uid: 'ana', token: {} }, want, job), kept = await admin.doc('classes/c1/feedbackChecks/' + made.id).get();
is([made.id, kept.get('state'), kept.get('draft.marks').map((m) => m.quote), kept.get('mistakes').map((m) => m.quote), charged], ['write_w1_leo_q1', 'waiting', ['work'], ['work', 'like'], 1], 'The draft keeps only what is in the text');
is(JSON.stringify(asked).includes('She work in a bank'), true, 'The job reads the text');
is(JSON.stringify((await getDoc(doc(leo, 'classes/c1/answers/w1_leo'))).data()).includes('clear reason'), false, 'Nothing goes to the learner’s answer');
await no(getDoc(doc(leo, 'classes/c1/feedbackChecks/' + made.id)), 'The learner read the draft');
await ok(updateDoc(doc(ana, 'classes/c1/feedbackChecks/' + made.id), { state: 'given', givenAt: Date.now() }), 'The teacher says it is sent');
await no(getDoc(doc(leo, 'classes/c1/feedbackChecks/' + made.id)), 'It stays the teacher’s after that');

await clearChecks(admin, 'c1', 'mia');
is((await admin.collection('classes/c1/feedbackChecks').get()).docs.map((d) => d.get('uid')), ['leo', 'leo'], 'A learner who is removed takes theirs with them');
await ok(deleteDoc(check(ana, 's2')), 'A teacher can delete one');
await env.cleanup();
console.log(`feedback-checks: ${n} passed`);
process.exit(0);
