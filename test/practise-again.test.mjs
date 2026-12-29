// “What to practise again” (src/lib/practiseAgain.ts): the questions most of a class got wrong, counted from saved answers;
// and what the server lets out of it to the AI (functions/ai/practice-points.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { checkNewSentences, MOST_POINTS, practicePoints, withoutPeople } from '../functions/ai/practice-points.js';

const bundle = await build({ stdin: { contents: "export * from './src/lib/practiseAgain.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'neutral', mainFields: ['module', 'main'], format: 'esm', write: false, logLevel: 'error' });
const { practiseAgain, toSend, firstTicked, MOST_POINTS: MOST } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const para = (...content) => ({ type: 'paragraph', content }), text = (t) => ({ type: 'text', text: t });
const task = { id: 't1', kind: 'task', title: 'Past simple', instructions: 'Complete the sentences.', content: { type: 'doc', content: [
  para(text('Yesterday I '), { type: 'gap', attrs: { id: 'g1' } }, text(' to the park.')),
  para(text('She '), { type: 'gap', attrs: { id: 'g2' } }, text(' a cake last night.')),
  { type: 'writing', attrs: { id: 'w1' } },
] }, key: { g1: { kind: 'gap', answers: ['went'] }, g2: { kind: 'gap', answers: ['made'] }, w1: { kind: 'writing' } } };
const uids = Array.from({ length: 12 }, (_, i) => 'u' + i), lesson = { id: 'i1', type: 'lesson' };
const said = (n, g1, g2, more = {}) => ({ id: `t1_u${n}`, itemId: 'i1', taskId: 't1', learnerUid: 'u' + n, learnerId: 'l' + n, checked: true, responses: { g1, g2, w1: 'My day' }, ...more });
const count = (answers, more = {}) => practiseAgain({ item: lesson, tasks: [task], answers, uids, ...more });

test('the questions most learners got wrong come first, with the right answer and the common wrong ones', () => {
  const { points, learners } = count([said(0, 'goed', 'made'), said(1, 'Goed ', 'maked'), said(2, 'go', 'made'), said(3, 'went', 'maked'), said(4, 'went', 'made')]);
  assert.equal(learners, 5);
  assert.deepEqual(points.map((p) => [p.question, p.answer, p.learners, p.of, p.wrong]), [
    ['Yesterday I ____ to the park.', 'went', 3, 5, [{ text: 'goed', n: 2, by: ['u0', 'u1'] }, { text: 'go', n: 1, by: ['u2'] }]],
    ['She ____ a cake last night.', 'made', 2, 5, [{ text: 'maked', n: 2, by: ['u1', 'u3'] }]],
  ]);
});
test('work not checked yet, trainee answers, other lessons and one learner’s mistake are left out', () => {
  const { points } = count([
    said(0, 'goed', 'maked'), said(1, 'goed', 'made'),
    said(2, 'goed', 'maked', { checked: false }), said(3, 'goed', 'maked', { itemId: 'i2' }),
    { ...said(4, 'goed', 'maked'), learnerUid: 'preview_teacher' },
  ]);
  assert.deepEqual(points.map((p) => [p.question, p.learners, p.of]), [['Yesterday I ____ to the park.', 2, 2]]);
  // In a class of two, one learner is half of it.
  assert.equal(count([said(0, 'goed', 'made')], { uids: ['u0', 'u1'] }).points.length, 1);
});
test('a question left empty is not a mistake', () => {
  assert.deepEqual(count([said(0, '', 'made'), said(1, '', 'made'), said(2, 'went', 'made')]).points, []);
});
test('an exam counts only when a learner’s exam is all marked', () => {
  const exam = { id: 'i1', type: 'exam', examReleased: false }, list = [said(0, 'goed', 'made'), said(1, 'goed', 'made'), said(2, 'goed', 'made')];
  assert.deepEqual(count(list, { item: exam, ready: () => false }), { points: [], learners: 0 });
  assert.equal(count(list, { item: exam, ready: (u) => u !== 'u2' }).points[0].learners, 2);
});
test('self-practice keeps a first wrong answer that was put right later', () => {
  const early = [0, 1].map((n) => ({ learnerUid: 'u' + n, itemId: 'i1', taskId: 't1', qid: 'g1', wrong: 'goed' }));
  const { points } = count([said(0, 'went', 'made'), said(1, 'went', 'made'), said(2, 'went', 'made')], { early });
  assert.deepEqual(points.map((p) => [p.learners, p.of, p.wrong]), [[2, 3, [{ text: 'goed', n: 2, by: ['u0', 'u1'] }]]]);
});
test('matching is counted row by row', () => {
  const match = { ...task, id: 't2', content: { type: 'doc', content: [{ type: 'match', attrs: { id: 'm', left: ['make', 'do'], right: ['a cake', 'homework'] } }] }, key: { m: { kind: 'match', map: [0, 1] } } };
  const { points } = practiseAgain({ item: lesson, tasks: [match], uids, answers: [0, 1, 2].map((n) => ({ ...said(n), taskId: 't2', responses: { m: n < 2 ? [0, 0] : [0, 1] } })) });
  assert.deepEqual(points.map((p) => [p.question, p.answer, p.learners, p.of, p.wrong]), [['do', 'homework', 2, 3, [{ text: 'a cake', n: 2, by: ['u0', 'u1'] }]]]);
});
test('the same question in two versions of a task is one question', () => {
  const b = { ...task, id: 't1b', family: 't1' };
  const { points } = practiseAgain({ item: lesson, tasks: [{ ...task, family: 't1' }, b], uids, answers: [said(0, 'goed', 'made'), { ...said(1, 'goed', 'made'), taskId: 't1b' }] });
  assert.deepEqual(points.map((p) => [p.learners, p.of]), [[2, 2]]);
});
test('mistakes from feedback that was sent are in the same list, without names', () => {
  const row = (uid, quote, fix) => ({ uid, name: 'Mia Chan', mistakes: [{ label: 'Articles', quote, fix }] });
  const { points } = count([], { feedback: [row('u0', 'I have cat', 'I have a cat'), row('u1', 'the life is good', 'life is good'), row('gone', 'a advice', 'advice')] });
  assert.deepEqual(points.map((p) => [p.from, p.question, p.learners, p.of, p.examples.length]), [['feedback', 'Articles', 2, 2, 2]]);
  assert.equal(JSON.stringify(points).includes('Mia'), false);
});
test('the top few are ticked at first, and the page and the server agree on the most', () => {
  const p = (id, learners) => ({ id, learners, of: 12 });
  assert.deepEqual(firstTicked([p('a', 9), p('b', 5), p('c', 2)]), ['a', 'b']);
  assert.deepEqual(firstTicked([p('a', 2), p('b', 2)]), ['a']);
  assert.equal(MOST, MOST_POINTS);
});

test('only the question, the right answer and the common wrong answers are sent', () => {
  const { points } = count([said(0, 'goed', 'made'), said(1, 'goed', 'made')]);
  assert.deepEqual(practicePoints(points.map(toSend), []), [{ kind: 'question', question: 'Yesterday I ____ to the park.', rightAnswer: 'went', commonWrongAnswers: ['goed'] }]);
  // Whatever else a page puts in is dropped.
  assert.deepEqual(Object.keys(practicePoints([{ from: 'question', question: 'Q', answer: 'A', wrong: [{ text: 'x' }], learners: 7, uid: 'u1', name: 'Mia' }], [])[0]), ['kind', 'question', 'rightAnswer', 'commonWrongAnswers']);
});
test('names, emails, links and numbers never go', () => {
  const names = ['Mia Chan', 'Ömer Yılmaz', 'Will Rose', 'Su Li'];
  const out = JSON.stringify(practicePoints([
    { from: 'question', question: 'Mia Chan lives with OMER in Paris.', answer: 'Will Rose does', wrong: [{ text: 'mia do' }, { text: 'ask ömer@school.example' }, { text: 'www.mia.example/a or +90 532 111 22 33' }] },
    { from: 'feedback', question: 'Tense', examples: [{ quote: 'Su go to Yılmaz house', fix: 'Su goes to Yılmaz’s house' }] },
  ], names));
  for (const gone of ['Mia', 'mia', 'Chan', 'OMER', 'mer', 'Yılmaz', 'Will Rose', '@', 'www', '532', '"Su ']) assert.equal(out.includes(gone), false, gone + ' was sent: ' + out);
  // Everyday words that are also names stay, so the grammar does too.
  assert.equal(withoutPeople(names)('Will you help? Yes, I will. She sued them.'), 'Will you help? Yes, I will. She sued them.');
  // One person is the same stand-in each time.
  const [a, b] = withoutPeople(names)('Mia likes it. Does Mia?').match(/Alex|Sam|Robin/g); assert.equal(a, b);
});
test('what a learner who turned AI off wrote is not sent, unless somebody else wrote it too', () => {
  const [q, f] = practicePoints([
    { from: 'question', question: 'Q', answer: 'A', wrong: [{ text: 'both', by: ['on', 'off'] }, { text: 'alone', by: ['off'] }] },
    { from: 'feedback', question: 'Articles', examples: [{ quote: 'private sentence', fix: 'x', by: ['off'] }, { quote: 'a advice', fix: 'advice', by: ['on'] }] },
  ], [], new Set(['off']));
  assert.deepEqual([q.commonWrongAnswers, f.examples.map((x) => x.wrote)], [['both'], ['a advice']]);
});
test('what is sent is short, and there is a most', () => {
  const long = practicePoints([{ question: 'a'.repeat(9000), answer: 'b'.repeat(9000), wrong: Array(50).fill({ text: 'c'.repeat(900) }) }], [])[0];
  assert.ok(long.question.length <= 240 && long.rightAnswer.length <= 240 && long.commonWrongAnswers.length === 3 && long.commonWrongAnswers[0].length <= 120);
  for (const bad of [undefined, [], [{}], 'text', Array(9).fill({ question: 'Q', answer: 'A' })]) assert.throws(() => practicePoints(bad, []), /Choose/);
});
test('a draft that repeats a question learners answered is sent back', () => {
  const points = practicePoints([{ question: 'Yesterday I ____ to the park.', answer: 'went', wrong: [{ text: 'goed' }] }], []);
  assert.throws(() => checkNewSentences({ questions: [{ prompt: 'Yesterday I ___ to the park.' }] }, points), /new sentences/);
  assert.throws(() => checkNewSentences({ input: 'Yesterday I went to the park.\nIt was fun.' }, points), /new sentences/);
  checkNewSentences({ questions: [{ prompt: 'Last week we ___ to a concert.' }] }, points);
});
