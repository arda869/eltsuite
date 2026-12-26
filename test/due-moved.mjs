// Due dates against a disposable Firestore, with the server's own code: the last minute, a date moved later, earlier and
// taken away, and an exam handed in before its date was moved. Only `late` changes, never when work came in or its marks.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { assessTaskForLearner, runExamForLearner, settleExam } from '../functions/learning/assessment.js';
import { checkSubTaskForLearner } from '../functions/learning/check-subtask.js';
import { clearLate } from '../functions/learning/due-moved.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app'), { getFirestore } = need('firebase-admin/firestore');
const app = initializeApp({ projectId: 'demo-due-moved' }, 'due-moved'), db = getFirestore(app);
const MIN = 60_000, DAY = 864e5, due = Date.UTC(2027, 5, 4, 22, 59), END = due + MIN;
const at = (p) => db.doc(`classes/c/${p}`), read = async (p) => (await at(p).get()).data(), auth = { uid: 'mia', token: {} };
const gap = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'g' } }] }] };
const parts = { type: 'doc', content: [{ type: 'subTask', attrs: { id: 'p' }, content: gap.content }] };
const item = async (id, more = {}, content = gap) => { await at(`items/${id}`).set({ type: 'practice', due, hidden: false, locked: false, ...more }); await at(`items/${id}/tasks/${id}t`).set({ kind: 'task', content, hidden: false, locked: false }); await at(`items/${id}/tasks/${id}t/private/key`).set({ g: { kind: 'gap', answers: ['a'] } }); };
const answered = (id) => at(`answers/${id}t_mia`).set({ learnerUid: 'mia', learnerId: 'M', itemId: id, taskId: `${id}t`, responses: { g: 'a' }, checked: false, marks: { x: { score: 4, comment: 'Good' } } });
const check = async (id, now) => { await answered(id); await assessTaskForLearner(db, auth, { classId: 'c', itemId: id, taskId: `${id}t` }, now); return (await read(`answers/${id}t_mia`)).late; };
/** The teacher moves the date; then the server hears of it, as the trigger does. */
const move = async (id, to, when) => { const was = (await read(`items/${id}`)).due ?? null; await at(`items/${id}`).update({ due: to }); return clearLate(db, 'c', id, was, to, when); };
const late = async (id) => (await read(`answers/${id}t_mia`)).late;
try {
  await db.doc('classes/c').set({ teacherId: 't' }); await at('members/mia').set({ learnerId: 'M', displayName: 'Mia' });

  for (const [now, want] of [[due, false], [END - 1, false], [END, true]]) { await item('min'); assert.equal(await check('min', now), want, `checked ${now - due} ms after`); }
  await item('part', {}, parts);
  for (const [now, want] of [[END - 1, false], [END, true]]) { await answered('part'); await checkSubTaskForLearner(db, auth, { classId: 'c', itemId: 'part', taskId: 'partt', partId: 'p', action: 'check' }, now); assert.equal(await late('part'), want, 'a task checked in parts'); }

  await item('a'); assert.equal(await check('a', END + 5 * MIN), true);
  await item('b'); await check('b', END + 5 * MIN);
  const before = await read('answers/at_mia');
  assert.equal(await move('a', due + 2 * MIN, END + DAY), 0, 'the new date is missed too'); assert.equal(await late('a'), true);
  assert.equal(await move('a', due + DAY, END + DAY), 1); assert.equal(await late('a'), false);
  assert.deepEqual(await read('answers/at_mia'), { ...before, late: false }, 'nothing else changes: not when it came in, its marks or its time');
  assert.equal(await late('b'), true, 'another lesson’s work is left alone');
  await move('a', due - DAY, END + DAY); assert.equal(await late('a'), false, 'on time once, on time for good');
  await move('b', null, END + DAY); assert.equal(await late('b'), false, 'the date is taken away');

  await item('last'); await answered('last'); await at('answers/lastt_mia').update({ checked: true, late: true, submittedAt: due + 5000 });
  await move('last', due - DAY, END + DAY); assert.equal(await late('last'), false, 'marked late in the last minute, by the old rule');
  await item('new'); await check('new', END + 5 * MIN);
  assert.equal(await clearLate(db, 'c', 'new', due - DAY, due + DAY, due - DAY), 0, 'work that came in after the date was moved was measured by it');
  assert.equal(await late('new'), true);

  // Exams: what was decided as it was handed in holds until the results are shared.
  const exam = async (id, handIn, moves) => {
    await item(id, { type: 'exam', exam: { minutes: null }, examReleased: false }); await runExamForLearner(db, auth, { classId: 'c', scope: `i_${id}`, action: 'start' }, due - DAY); await answered(id);
    await runExamForLearner(db, auth, { classId: 'c', scope: `i_${id}`, action: 'submit' }, handIn);
    for (const to of moves) await move(id, to, END + DAY);
    await at(`items/${id}`).update({ examReleased: true }); await settleExam(db, { uid: 't', token: {} }, { classId: 'c', scope: `i_${id}`, again: true }, END + DAY);
    const a = await read(`answers/${id}t_mia`); assert.equal(a.submittedAt, handIn); return a.late;
  };
  assert.equal(await exam('e1', END - 1, []), false, 'handed in within the minute');
  assert.equal(await exam('e2', END, []), true);
  assert.equal(await exam('e3', due - 5, [due - DAY / 2]), false, 'moved earlier after it was handed in');
  assert.equal(await exam('e4', END + 5, [due + DAY]), false, 'moved later');
  assert.equal(await exam('e5', END + 5, [due + DAY, due]), false, 'moved later, then back');
  console.log('PASS the last minute counts, and moving a due date changes only what is late.');
} finally { await deleteApp(app); }
