// What a class shows as waiting for the teacher: work to mark and corrections (SOW-004, 3.08 and 3.09).
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerNeeds, classNeeds, filesWaiting, itemNeeds, onlySay, sayPage, needsLabels, waitingChange, waitingFlag } from '../src/lib/needs.ts';
import { cutBy, cutQuestion, joinGiven, nextSettling, releaseQuestion, withExamMarks } from '../src/lib/examResults.ts';
import { questionIds, toMarkIds } from '../functions/learning/question-core.js';
import { joinGiven as onServer } from '../functions/learning/exam-given.js';
import { resultOf, waitingFor } from '../functions/learning/assessment.js';

const lesson = { id: 'i1', type: 'lesson' };
const exam = { id: 'ex', type: 'exam', examReleased: false };
const answer = (over = {}) => ({ itemId: 'i1', taskId: 't1', learnerId: 'one', checked: true, toMark: ['w1'], ...over });

test('long answers to read are written, answered and graded questions', () => {
  const content = { type: 'doc', content: [
    { type: 'gap', attrs: { id: 'g1' } },
    { type: 'writing', attrs: { id: 'w1' } },
    { type: 'writing', attrs: { id: 'w2' } },
    { type: 'writing', attrs: { id: 'w3' } },
  ] };
  const key = { g1: { kind: 'gap', answers: ['go'] }, w1: { kind: 'writing', model: '' }, w2: { kind: 'writing', model: '' }, w3: { kind: 'writing', model: '', ungraded: true } };
  const responses = { g1: 'went', w1: 'I went to the park.', w2: '', w3: 'Free writing' };
  assert.deepEqual(toMarkIds(questionIds(content, responses), key, responses), ['w1']);
  const rich = { w1: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A rich answer' }] }] } };
  assert.deepEqual(toMarkIds(questionIds(content, rich), key, rich), ['w1']);
  assert.deepEqual(toMarkIds(questionIds(content, {}), key, {}), [], 'nothing written, nothing to mark');
});

test('files handed in wait to be marked as writing does, and one left out of an exam counts as nothing out of its marks', () => {
  const content = { type: 'doc', content: [{ type: 'upload', attrs: { id: 'u1' } }, { type: 'upload', attrs: { id: 'u2' } }] };
  const responses = { u1: { files: [{ id: 'f1', name: 'mind-map.png' }] }, u2: { files: [] } };
  assert.deepEqual(toMarkIds(questionIds(content, responses), {}, responses), ['u1']);
  const result = resultOf({ content, key: {}, sharedPicks: {} }, responses, {}, true);
  assert.deepEqual([result.toMark, result.blank, result.total], [['u1'], { u2: 5 }, 0]);
  const waits = answer({ toMark: result.toMark });
  assert.equal(waitingFor(result.toMark, {}, {}), true);
  assert.deepEqual(classNeeds([waits], [lesson]), { mark: 1, corrections: 0 });
  assert.deepEqual(classNeeds([{ ...waits, marks: { u1: { score: 4, comment: '' } } }], [lesson]), { mark: 0, corrections: 0 });
});

test('the stored flag follows marks and corrections, the same on the server and in the app', () => {
  const cases = [
    [['w1'], {}, {}, true],
    [['w1'], { w1: { score: 4, comment: '' } }, {}, false],
    [['w1'], { w1: { score: null, comment: 'Good start' } }, {}, true],
    [[], {}, { g1: { status: 'resubmitted', at: 1 } }, true],
    [[], {}, { g1: { status: 'open', at: 1 } }, false],
    [[], {}, { g1: { status: 'approved', at: 1 } }, false],
    [undefined, undefined, undefined, false],
  ];
  for (const [toMark, marks, corrections, want] of cases) {
    assert.equal(waitingFlag({ toMark, marks, corrections }), want);
    assert.equal(waitingFor(toMark, marks, corrections), want);
  }
});

test('an answer waits for marking only once checked, and a correction once sent back', () => {
  assert.deepEqual(answerNeeds(answer(), lesson), { mark: true, corrections: 0 });
  assert.deepEqual(answerNeeds(answer({ checked: false }), lesson), { mark: false, corrections: 0 }, 'still being written');
  assert.deepEqual(answerNeeds(answer({ marks: { w1: { score: 3, comment: '' } } }), lesson), { mark: false, corrections: 0 });
  assert.deepEqual(answerNeeds(answer({ toMark: [], corrections: { a: { status: 'resubmitted', at: 1 }, b: { status: 'resubmitted', at: 2 } } }), lesson), { mark: false, corrections: 2 });
  assert.deepEqual(answerNeeds(answer(), null), { mark: false, corrections: 0 }, 'a deleted lesson asks nothing');
  assert.deepEqual(answerNeeds(answer({ toMark: undefined }), lesson), { mark: false, corrections: 0 }, 'older answers are read as nothing to mark until reconciled');
});

test('a handed-in exam waits until its results are released', () => {
  const handIn = { itemId: 'ex', taskId: '__exam__', learnerId: 'one', checked: false, examSubmittedMs: 5 };
  assert.equal(answerNeeds(handIn, exam).mark, true);
  assert.equal(answerNeeds(handIn, { ...exam, examReleased: true }).mark, false);
  assert.equal(answerNeeds({ ...handIn, examSubmittedMs: undefined }, exam).mark, false);
});

test('a class adds up its waiting work, and a lesson names the first task to open', () => {
  const answers = [
    answer(),
    answer({ learnerId: 'two', taskId: 't2' }),
    answer({ learnerId: 'three', marks: { w1: { score: 5, comment: '' } } }),
    answer({ learnerId: 'four', toMark: [], corrections: { g: { status: 'resubmitted', at: 1 } } }),
    answer({ itemId: 'gone' }),
    { itemId: 'ex', taskId: '__exam__', learnerId: 'one', checked: false, examSubmittedMs: 5 },
  ];
  assert.deepEqual(classNeeds(answers, [lesson, exam]), { mark: 2, corrections: 1, exams: 1 }, 'a handed-in exam with nothing to mark is not an answer to mark');
  assert.deepEqual(classNeeds(answers, { i1: lesson }), { mark: 2, corrections: 1 }, 'items can come as a map');
  assert.deepEqual(itemNeeds(answers, lesson), { mark: 2, corrections: 1, taskId: 't1' });
  assert.deepEqual(itemNeeds(answers, exam), { mark: 0, corrections: 0, exams: 1, taskId: null });
  assert.deepEqual(classNeeds([], [lesson]), { mark: 0, corrections: 0 });
});

test('a handed-in exam with writing to mark is the writing, and it opens there', () => {
  const marker = (learnerId) => ({ itemId: 'ex', taskId: '__exam__', learnerId, checked: false, examSubmittedMs: 5 });
  const essay = (learnerId, over = {}) => answer({ itemId: 'ex', taskId: 'essay', learnerId, ...over });
  const answers = [marker('one'), essay('one'), marker('two'), essay('two', { marks: { w1: { score: 9, comment: '' } } })];
  assert.deepEqual(itemNeeds(answers, exam), { mark: 1, corrections: 0, exams: 1, taskId: 'essay' }, 'one piece each, not two for the first learner');
  assert.deepEqual(classNeeds(answers, [exam]), { mark: 1, corrections: 0, exams: 1 });
});

test('the scores of a handed-in exam are put on the answers, empty parts too', () => {
  const answers = [{ learnerUid: 'u', learnerId: 'l', itemId: 'ex', taskId: 't1', responses: { a: 'x' }, checked: false }, { learnerUid: 'v', learnerId: 'm', itemId: 'ex', taskId: 't1', responses: {}, checked: true, score: 4, total: 4 }];
  const marks = [{ scope: 'i_ex', learnerUid: 'u', learnerId: 'l', itemId: 'ex', submittedMs: 9, tasks: { t1: { score: 2, total: 4, toMark: ['w'] }, t2: { score: 0, total: 3 } } }, { scope: 'i_ex', learnerUid: 'v', learnerId: 'm', itemId: 'ex', submittedMs: 9, tasks: { t1: { score: 1, total: 4 } } }];
  const out = withExamMarks(answers, marks);
  assert.equal(out.length, 3);
  assert.deepEqual([out[0].checked, out[0].score, out[0].toMark, out[0].responses], [true, 2, ['w'], { a: 'x' }]);
  assert.equal(out[1].score, 4, 'an answer already checked keeps its own score');
  assert.deepEqual([out[2].taskId, out[2].learnerId, out[2].score, out[2].total, out[2].checked], ['t2', 'l', 0, 3, true]);
  assert.equal(withExamMarks(answers, []), answers);
  // Released, taken back, and the key put right since: the score on the answer is an old one.
  const back = withExamMarks([{ ...answers[1], blank: { w: 5 } }], [{ ...marks[1], released: false }]);
  assert.deepEqual([back[0].score, back[0].blank, back[0].examHeld, back[0].checked], [1, undefined, true, true], 'the marks beside the exam are the ones that count');
  assert.equal(withExamMarks([answers[1]], [{ ...marks[1], released: true }])[0].score, 4);
});

test('releasing the results says who is still in the test and what is not marked', () => {
  const q = (over) => releaseQuestion({ title: 'Unit 4 test', word: 'test', handedIn: 2, writing: [], unmarked: 0, ...over });
  assert.equal(q({}), 'Release the results of “Unit 4 test”? 2 learners have handed in. They can see their marks, your comments and the right answers at once. You can hide the results again, but learners may have seen them by then.');
  assert.match(q({ writing: ['Ana'], unmarked: 2 }), /Ana is still taking the test, and will see the right answers as soon as they hand in\. 2 pieces of work aren’t marked yet\./);
  assert.match(q({ writing: ['Ana', 'Leo'] }), /Ana and Leo are still taking the test/); assert.match(q({ writing: ['', 'Leo'] }), /2 learners are still/);
  assert.match(q({ handedIn: 0 }), /\? Nobody has handed in yet\. Learners will see the right answers as soon as they hand in\. You can/);
  assert.match(q({ handedIn: 1, unmarked: 1 }), /1 learner has handed in\. .* 1 piece of work isn’t marked yet\./);
});

test('an exam needs the server when it is handed in and not marked, or its time ran out', () => {
  const e = { scope: 'i_ex', minutes: 10, released: false }, run = (over) => ({ scope: 'i_ex', uid: 'u', learnerId: 'l', startMs: 0, submittedMs: null, ...over });
  const mark = { scope: 'i_ex', learnerUid: 'u', submittedMs: 5, released: false, apart: true, tasks: {} };
  assert.equal(nextSettling(e, [run({ submittedMs: 5 })], [], 100), 100, 'handed in before exams were marked by themselves');
  assert.equal(nextSettling(e, [run({ submittedMs: 5 })], [mark], 100), null);
  assert.equal(nextSettling({ ...e, released: true }, [run({ submittedMs: 5 })], [mark], 100), 100);
  assert.equal(nextSettling(e, [run({ submittedMs: 5 })], [{ ...mark, released: true }], 100), 100, 'its results were taken back');
  assert.equal(nextSettling(e, [run({ submittedMs: 5 })], [{ ...mark, apart: undefined }], 100), 100, 'its marks were given before they were kept apart');
  assert.equal(nextSettling(e, [run()], [], 100), 661000, 'after the end and the allowance for the last words');
  assert.equal(nextSettling(e, [run()], [], 900000), 900000);
  assert.equal(nextSettling({ ...e, minutes: null }, [run()], [], 900000), null);
  assert.equal(nextSettling(e, [run({ waits: 5 })], [], 900000), null, 'opened again, and not started yet');
});

test('what a teacher gives by hand on an exam is read from beside it and from the answer', () => {
  const marks = [{ scope: 'i_ex', learnerUid: 'u', learnerId: 'l', itemId: 'ex', submittedMs: 9, tasks: { t1: { score: 2, total: 4, toMark: ['w'] } }, given: { t1: { marks: { w: { score: 7, max: 10, comment: 'Clear' } } }, t2: { marks: { x: { score: 1, comment: '' } } } } }];
  const mine = { learnerUid: 'u', learnerId: 'l', itemId: 'ex', taskId: 't1', responses: {}, checked: false };
  const out = withExamMarks([mine, { ...mine, learnerUid: 'v' }], marks);
  assert.equal(out[0].marks.w.score, 7);
  assert.equal(out[1].marks, undefined, 'and only on that learner’s work');
  assert.equal(answerNeeds(out[0], exam).mark, false);
  const before = [mine]; withExamMarks(before, marks); assert.equal(mine.marks, undefined, 'the answers it was given stay as they are');
  // From a page opened before: the answer’s came later, and what it leaves empty is taken from the other.
  for (const join of [joinGiven, onServer]) {
    assert.deepEqual(join({ marks: { w: { score: 7, max: 10, comment: 'Clear' } } }, { marks: { w: { score: null, comment: 'Clearer' } } }).marks.w, { score: 7, max: 10, comment: 'Clearer' });
    assert.deepEqual(join({ marks: { w: { score: 7, max: 10, comment: 'Clear' } }, corrections: { w: { status: 'open' } } }, { marks: { w: { score: 8, max: 10, comment: '' } } }), { marks: { w: { score: 8, max: 10, comment: 'Clear' } }, corrections: { w: { status: 'open' } } });
  }
});

test('a shorter time limit names the learners it would hand in, by their own start', () => {
  const MIN = 60_000, now = 100 * MIN, run = (name, ago, submittedMs = null) => ({ name, startMs: now - ago * MIN, submittedMs });
  const runs = [run('Ada', 40), run('Ben', 20), run('Cem', 45, now - MIN), run('Dia', 70)];
  const names = (was, next) => cutBy(runs, was, next, now).map((r) => r.name);
  assert.deepEqual(names(60, 30), ['Ada'], 'not who is in, still in time, or over already');
  assert.deepEqual(names(null, 20), ['Ada', 'Ben', 'Dia']);
  assert.deepEqual([names(60, 90), names(60, null), names(60, 50)], [[], [], []]);
  assert.equal(cutQuestion([{ name: 'Ada' }], 30), 'Change the time limit to 30 minutes? Time will be up now for 1 learner: Ada. Their saved answers will be handed in, and they can’t write any more. You can’t undo this.');
  assert.match(cutQuestion([{ name: 'Ada' }, { name: 'Ben' }], 1), /to 1 minute\? Time will be up now for 2 learners: Ada and Ben\. Their saved answers will be handed in/);
  assert.match(cutQuestion(runs, 5), /^Change the time limit to 5 minutes\? Time will be up now for 4 learners\. /);
});

test('labels show only what waits', () => {
  assert.deepEqual(needsLabels({ mark: 0, corrections: 0, join: 0 }), []);
  assert.deepEqual(needsLabels({ mark: 2, corrections: 1, join: 3 }).map((l) => l.text), ['2 to mark', '1 correction', '3 requests to join']);
  assert.deepEqual(needsLabels({ corrections: 3, join: 1 }).map((l) => l.text), ['3 corrections', '1 request to join']);
});

test('the teacher’s page writes the flag only when it is out of step', () => {
  assert.equal(waitingChange(answer(), lesson), true, 'older answer without the flag');
  assert.equal(waitingChange(answer({ waiting: true }), lesson), null);
  assert.equal(waitingChange(answer({ waiting: true, marks: { w1: { score: 1, comment: '' } } }), lesson), false);
  assert.equal(waitingChange({ itemId: 'ex', taskId: '__exam__', learnerId: 'one', checked: false, examSubmittedMs: 5, waiting: true }, { ...exam, examReleased: true }), false);
  assert.equal(waitingChange(answer({ waiting: true }), null), null, 'leave answers to a removed lesson alone');
});

test('each piece of work with files waits once, until the newest one has been answered', () => {
  const say = (...files) => ({ s1: { files: files.map((id) => ({ id, secs: 4 })) } }), again = { s1: { status: 'resubmitted' } };
  const one = answer({ toMark: ['s1'], responses: say('a'), learnerUid: 'mia' });
  assert.deepEqual(filesWaiting(one).map((x) => [x.qid, x.say, x.again]), [['s1', true, false]]);
  assert.equal(onlySay(one), 's1');
  assert.equal(sayPage('c1', one, 's1'), '/language-feedback/recordings/c1/i1/t1/s1?of=mia');
  // Two tries are one piece of work, and an answered one is none.
  const two = answer({ toMark: ['s1'], responses: say('a', 'b'), marks: { s1: { score: null, given: true, say: [{ file: 'a' }] } }, corrections: again });
  assert.deepEqual(filesWaiting(two).map((x) => [x.files.length, x.again]), [[2, true]]);
  assert.deepEqual(filesWaiting({ ...two, marks: { s1: { score: null, given: true, say: [{ file: 'a' }, { file: 'b' }] } } }), []);
  const file = answer({ toMark: ['u1'], responses: { u1: { files: [{ id: 'f' }, { id: 'g' }] } } });
  assert.deepEqual(filesWaiting(file).map((x) => [x.qid, x.say, x.files.length]), [['u1', false, 2]]);
  assert.equal(onlySay(file), null);
  assert.deepEqual(filesWaiting({ ...file, marks: { u1: { score: 4 } } }), []);
  assert.equal(onlySay(answer({ toMark: ['s1', 'w1'], responses: say('a') })), null, 'writing beside it is marked in the marking window');
});

test('a learner’s PDF given back is marked: nothing waits, a mark or comment stays, and the learner is told each time', async () => {
  const { copyBackMarks, copyBackAt, COPY } = await import('../src/lib/needs.ts');
  const item = { id: 'i', type: 'practice', givenPdf: { task: 't' } }, a = { taskId: 't', itemId: 'i', learnerId: 'l', checked: true, toMark: ['w', 'v'], waiting: true, marks: { v: { score: 3, comment: 'Good' } } };
  assert.equal(answerNeeds(a, item).mark, true);
  const marks = copyBackMarks(a.marks, a.toMark, { by: 'Arda' }, 1000), back = { ...a, marks };
  assert.equal(answerNeeds(back, item).mark, false); assert.equal(waitingFlag(back), false);
  assert.deepEqual(marks.v, { score: 3, comment: 'Good' }); assert.equal(marks.w.score, null); assert.equal(copyBackAt(back), 1000); assert.equal(copyBackAt(a), 0);
  // With only gaps nothing waited, and it is still told.
  assert.equal(copyBackMarks({}, [], {}, 5)[COPY].given, true);
});
