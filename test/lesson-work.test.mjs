// When work is “Handed in”: every task with something to answer that this learner has is done.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const stub = { name: 'stub', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]lib[\\/]firebase\.ts$/ }, () => ({ contents: 'export const db={},app={},rtdb={},auth={},storage={};' })); } };
const out = await build({ stdin: { contents: "export { itemResult, itemProgress, timeInClass, statusText, learnerStatusText } from './src/lib/reports.ts'; export * from './src/lib/lessonWork.ts'; export { shownItems } from './src/lib/lessonOpen.ts'; export { answerNeeds } from './src/lib/needs.ts'; export { learnerCount, lessonMark } from './src/lib/learnerCount.ts'; export { examSays, partLabel, partResult } from './src/lib/lessonEnd.ts'; export { parentLinkSays } from './src/lib/recap.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stub], logLevel: 'error', banner: { js: "import { createRequire } from 'module'; const require = createRequire('" + import.meta.url + "');" } });
const { itemResult, itemProgress, timeInClass, statusText, learnerStatusText, parentLinkSays, lessonWork, sameWork, forOthers, shownItems, tasksDone, tasksSay, examSays, partLabel, partResult, learnerCount, lessonMark, answerNeeds } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

const doc = (...content) => ({ type: 'doc', content: [{ type: 'paragraph', content }] });
const read = doc({ type: 'text', text: 'Read this.' }), gap = (id) => doc({ type: 'gap', attrs: { id, answers: ['a'] } }), reflect = (id) => ({ type: 'doc', content: [{ type: 'reflect', attrs: { id } }] });
const lesson = (...tasks) => { const n = tasks.filter((t) => t.kind !== 'section' && !t.hidden && !(t.family && t.family !== t.id)).length; return { id: 'i', type: 'practice', taskCount: n, work: lessonWork('i', n, tasks) }; };
const mia = (taskId, o = {}) => ({ learnerUid: 'mia', learnerId: 'M', itemId: 'i', taskId, responses: { g: 'a' }, checked: true, score: 1, total: 1, submittedAt: 5, ...o });

test('a task with nothing to answer is not waited for', () => {
  const r = itemResult(lesson({ id: 'a', content: read }, { id: 'b', content: gap('g') }), [mia('b')], 'M');
  assert.deepEqual([r.status, r.tasksDone, r.tasksTotal], ['submitted', 1, 1]);
  assert.equal(itemResult(lesson({ id: 'b', content: gap('g') }, { id: 'c', content: gap('h') }), [mia('b')], 'M').status, 'in-progress', 'a real one is');
});
test('work sent in before its questions were taken out is never 1 of 0 tasks', () => {
  const r = itemResult(lesson({ id: 'b', content: read }), [mia('b')], 'M');
  assert.deepEqual([r.status, r.tasksDone, r.tasksTotal], ['submitted', 1, 1]);
});
test('a task for other learners is not waited for', () => {
  const item = lesson({ id: 'a', content: gap('g') }, { id: 'b', content: gap('h'), restricted: true, allowed: ['L'] });
  assert.deepEqual([itemResult(item, [mia('a')], 'M').status, itemResult(item, [mia('a')], 'M').tasksTotal], ['submitted', 1]);
  assert.equal(itemResult(item, [mia('a', { learnerUid: 'leo', learnerId: 'L' })], 'L').status, 'in-progress');
  assert.deepEqual(itemProgress(item, new Map([['M', [mia('a')]]]), ['M', 'L']), { done: 1, started: 0, of: 2 });
});
test('the versions of a task are one task to do', () => {
  const item = lesson({ id: 'a', family: 'a', content: gap('g'), restricted: true, allowed: ['L'] }, { id: 'a2', family: 'a', content: gap('h'), restricted: true, allowed: ['M'] });
  const r = itemResult(item, [mia('a2')], 'M'); assert.deepEqual([r.status, r.tasksTotal], ['submitted', 1]);
});
test('a task that saves by itself is done when it is answered', () => {
  const item = lesson({ id: 'a', content: gap('g') }, { id: 'b', content: gap('h'), afterCheck: 'none' });
  assert.equal(itemResult(item, [mia('a')], 'M').status, 'in-progress');
  assert.equal(itemResult(item, [mia('a'), mia('b', { checked: false, responses: { h: 'x' } })], 'M').status, 'submitted');
  assert.deepEqual(lesson({ id: 'r', content: reflect('q') }).work.units, [{ t: ['r'], own: 1 }]);
});
test('a learner’s count is said one way, without tasks that are closed or only on paper', () => {
  const units = lesson({ id: 'a', content: gap('g') }, { id: 'b', content: gap('h'), afterCheck: 'none' }, { id: 'c', content: gap('k') }, { id: 'p', content: gap('p'), print: { show: 'paper' } }, { id: 'r', content: read }).work.units;
  const answers = [mia('a'), mia('b', { checked: false, responses: { h: 'x' } })];
  assert.deepEqual(tasksDone(units, answers, 'M'), { done: 2, of: 3 }, 'one that saves by itself counts');
  assert.deepEqual(tasksDone(units, answers, 'M', ['c']), { done: 2, of: 2 });
  assert.deepEqual([[4, 5], [1, 5], [5, 5], [0, 1], [1, 1], [2, 2], [1, 2]].map(([done, of]) => tasksSay({ done, of })), ['4 of 5 tasks are done', '1 of 5 tasks is done', 'All 5 tasks are done', 'Your task isn’t done yet', 'Your task is done', 'Both tasks are done', '1 of 2 tasks is done']);
  assert.deepEqual([[0, 5, 6], [1, 5, 6], [5, 5, 6], [0, 1, 2], [1, 1, 2], [5, 5, 5]].map(([done, of, all]) => tasksSay({ done, of, all })), ['0 of 5 tasks with answers are done', '1 of 5 tasks with answers is done', 'All 5 tasks with answers are done', 'The task with answers isn’t done yet', 'The task with answers is done', 'All 5 tasks are done'], 'beside a list with a text to read');
});
test('a lesson in a learner’s lists says New, how much is done, or Done', () => {
  const item = lesson({ id: 'a', content: gap('g') }, { id: 'b', content: read }, { id: 'c', content: gap('h') }), says = (i, answers, read) => { const n = learnerCount(i, answers, 'M', read), m = lessonMark(itemResult(i, answers, 'M'), n); return [m.state, m.text]; };
  assert.deepEqual(says(item, []), ['new', 'New']);
  assert.deepEqual(says(item, [mia('a')]), ['part', '1 of 2 done']);
  assert.deepEqual(says(item, [mia('a', { checked: false })]), ['part', '0 of 2 done'], 'begun, and nothing checked yet');
  assert.deepEqual(says(item, [mia('a'), mia('c')]), ['done', 'Done']);
  assert.deepEqual(says({ ...item, lockedTaskOutlines: [{ id: 'c', title: '', order: 2 }] }, [mia('a')]), ['done', 'Done'], 'a closed task is not waited for');
  assert.deepEqual(says(lesson({ id: 'b', content: read }), []), ['', ''], 'nothing to do in it');
  // An older lesson doesn't say what is in it: its tasks are read, or it is counted by their number until they are.
  const old = { ...item, work: undefined }; assert.deepEqual(says(old, [mia('a')], item.work.units), ['part', '1 of 2 done']); assert.deepEqual(says(old, [mia('a')]), ['part', '1 of 3 done']);
});
test('a lesson that doesn’t say, or a copy that says it of the first one, is counted as before', () => {
  const item = lesson({ id: 'a', content: read }, { id: 'b', content: gap('g') });
  for (const old of [{ ...item, work: undefined }, { ...item, work: { ...item.work, of: 'first' } }, { ...item, taskCount: 3 }]) assert.equal(itemResult(old, [mia('b')], 'M').status, 'in-progress');
  assert.equal(itemResult({ ...item, work: undefined }, [mia('a'), mia('b')], 'M').status, 'submitted');
});
test('it is not worked out before the content has come, and is saved only when it changed', () => {
  assert.equal(lessonWork('i', 1, [{ id: 'a', restricted: true, allowed: ['M'], content: null }]), null);
  const w = lesson({ id: 'a', content: gap('g') }).work; assert.ok(sameWork(w, { units: [{ t: ['a'] }], n: 1, of: 'i' })); assert.ok(!sameWork(w, undefined));
});
test('a learner’s time in class is the same in every report, with a lesson deleted since', () => {
  const a = (itemId, minutes, o = {}) => ({ id: itemId, itemId, uid: 'mia', learnerId: 'M', minutes, ...o }), t = timeInClass([a('i', 30.4), a('gone', 42.6), a('j', 3, { corrected: 5 }), { ...a('i', 9), uid: 'leo' }], 'mia');
  assert.deepEqual([t.lessons, t.minutes, t.outside(['i', 'j'])], [3, 78, 43]);
  assert.equal(30 + 5 + t.outside(['i', 'j']), t.minutes, 'the columns add up to the total');
});
test('a parent’s link says when it opens', () => {
  assert.match(parentLinkSays(false, 'Ana'), /after you share this recap with Ana/); assert.match(parentLinkSays(true, 'Ana'), /Anyone who has it can read/);
});
test('an exam with writing left to mark has no result yet, and one opened again is being written', () => {
  const exam = (examReleased) => ({ id: 'i', type: 'exam', taskCount: 2, examReleased });
  const inHand = (o = { examSubmittedMs: 5 }) => ({ learnerUid: 'mia', learnerId: 'M', itemId: 'i', taskId: '__exam__', responses: {}, checked: false, ...o });
  const w = (marks) => mia('b', { score: 0, total: 0, toMark: ['w'], marks }), given = { w: { score: 8, max: 10, comment: '' } };
  const said = (item, answers) => { const r = itemResult(item, answers, 'M'); return [r.status, r.pct, statusText(r), learnerStatusText(item, r)]; };
  assert.deepEqual(said(exam(false), [inHand(), mia('a'), w()]), ['submitted', null, 'Marking not finished · 1 to mark', 'Handed in']);
  assert.deepEqual(said(exam(true), [inHand(), mia('a'), w()]), ['submitted', null, 'Marking not finished · 1 to mark', 'Part of it is still being marked']);
  assert.deepEqual(said(exam(true), [inHand(), mia('a'), w(given)]), ['marked', 82, 'Marked', 'Results ready']);
  assert.deepEqual(said(exam(false), [inHand(), mia('a'), w(given)]), ['marked', 82, 'Marked', 'Handed in'], 'the learner isn’t told it is marked before the results');
  assert.deepEqual(said(exam(true), [inHand({ examSubmittedMs: 9, examHeld: true }), mia('a', { checked: false }), w()].slice(0, 2)), ['submitted', null, 'Handed in', 'Handed in'], 'handed in again, and not released yet');
  assert.deepEqual(said(exam(true), [inHand({ examOpenAgain: 7 }), mia('a', { checked: false })]), ['in-progress', null, 'Opened again', 'Open again']);
});

test('a game is done when it was played to its end, and never waits for Check', async () => {
  const b = await build({ stdin: { contents: "export { savesItself, taskEnd, endLabel } from './src/lib/lessonEnd.ts'; export { answeredOf } from './src/lib/questionNames.ts'", resolveDir: '.', loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stub], external: ['react'] });
  const E = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64'));
  const game = { type: 'doc', content: [{ type: 'miniGame', attrs: { id: 'm', mini: { game: 'popup', items: ['a', 'b', 'c', 'd'].map((w) => ({ w, c: w + '?' })) } } }] }, both = { type: 'doc', content: [...game.content, ...gap('g').content] };
  const play = (o) => ({ m: { mini: { k: 'x', go: 1, a: { 0: { r: 1 } }, s: 1, e: 1, ...o } } });
  assert.deepEqual(lesson({ id: 't', content: game }).work.units, [{ t: ['t'], own: 1 }]);
  const item = lesson({ id: 't', content: game }), is = (o) => itemResult(item, [mia('t', { checked: false, score: 0, total: 0, responses: play(o) })], 'M').status;
  assert.equal(is({}), 'in-progress', 'begun is not done'); assert.equal(is({ d: 1 }), 'submitted'); assert.equal(is({ bs: 40 }), 'submitted', 'playing it again takes nothing back');
  assert.equal(lesson({ id: 't', content: both }).work.units[0].own, undefined, 'a gap beside it is still checked');
  assert.deepEqual([E.answeredOf(both, play({ d: 1 })), E.answeredOf(both, { g: 'a' })], [{ answered: 0, of: 1 }, { answered: 1, of: 1 }], 'the game counts as a question');
});
test('an exam’s results count only what is marked, and say what isn’t', () => {
  const part = (toMark, marks, o = {}) => partResult({ content: gap('g') }, mia('a', { responses: { g: 'a' }, toMark, marks, ...o }), () => ({ score: 7.5, total: 10, blank: 0, byHand: true }));
  const right = { score: 3, total: 5, byHand: false, waits: [], answered: true }, writing = { score: 0, total: 0, byHand: false, waits: ['writing'], answered: true };
  assert.deepEqual(examSays([right, writing]), { score: 3, total: 5, text: '3 of 5 answers are right. Your teacher is still marking your writing.' });
  assert.equal(examSays([writing]).text, 'Your teacher is still marking your writing.');
  assert.equal(examSays([right, part([], {})]).text, 'You have 10.5 of 15 points.');
  assert.deepEqual([partLabel(right), partLabel(writing), partLabel({ ...right, waits: ['writing'] })], ['3 of 5', 'Not marked yet', '3 of 5 so far']);
  assert.equal(partResult({ content: read }, undefined, () => { throw Error('nothing to count'); }), null);
});
test('a PDF each learner writes on is handed in only with Hand in, not when every box has an answer', () => {
  const pdf = { ...lesson({ id: 't', content: gap('g'), afterCheck: 'none' }), givenPdf: { file: 'f', task: 't', say: '', by: 'x', at: 1 } }, full = mia('t', { checked: false, toMark: ['g'], waiting: true });
  assert.equal(pdf.work.units[0].own, 1, 'with No checking, a task like any other is done when it is saved');
  assert.equal(itemResult({ ...pdf, givenPdf: undefined }, [full], 'M').status, 'submitted');
  assert.equal(itemResult(pdf, [full], 'M').status, 'in-progress'); assert.equal(answerNeeds(full, pdf).mark, false, 'nothing waits for the teacher yet');
  const sent = { ...full, checked: true }; assert.equal(itemResult(pdf, [sent], 'M').status, 'submitted'); assert.equal(answerNeeds(sent, pdf).mark, true);
});

test('a lesson set for some learners only is not offered to the others', () => {
  const some = (id, allowed, content = gap(id), o = {}) => ({ id, content, restricted: true, allowed, ...o }), theirs = (i) => ['M', 'L'].filter((l) => !forOthers(i, l)), test_ = (i) => ({ ...i, type: 'exam' });
  const one = lesson(some('a', ['L']), some('b', ['L']));
  assert.deepEqual(one.work.only, ['L']); assert.deepEqual([theirs(one), theirs(test_(one)), theirs({ ...one, type: 'lesson' })], [['L'], ['L'], ['L']]);
  assert.deepEqual(theirs(lesson(some('a', ['L']), { id: 't', content: read })), ['M', 'L'], 'a text for everyone is theirs to read');
  assert.deepEqual(theirs(lesson(some('a', ['L']), some('t', ['M'], read))), ['M', 'L'], 'a text for this learner too');
  assert.deepEqual(theirs(lesson(some('a', ['L']), { id: 'h', content: gap('h'), hidden: true }, { id: 'p', content: gap('p'), print: { show: 'paper' } }, { id: 's', kind: 'section' })), ['L'], 'what isn’t on a learner’s screen doesn’t count');
  assert.deepEqual(theirs(lesson(some('a', []))), [], 'nobody is chosen yet'); assert.equal(forOthers(one, undefined), false); assert.equal(forOthers({ ...one, taskCount: 9 }, 'M'), false, 'the lesson has changed since: nobody is left out');
  // A test kept before the lesson said this.
  const { only: _, ...work } = one.work; void _; assert.deepEqual([theirs({ ...test_(one), work }), theirs({ ...one, work })], [['L'], ['M', 'L']]);
  assert.equal(sameWork({ ...one.work, only: ['L', 'M'] }, one.work), false, 'choosing somebody else is a change');
  const row = { ...test_(one), title: 'Unit 1', topicId: null };
  assert.equal(shownItems([row], [], 'M').length, 0); assert.equal(shownItems([row], [], 'L').length, 1); assert.equal(shownItems([row], [], 'M', [{ itemId: 'i' }]).length, 1, 'work they have begun stays'); assert.equal(shownItems([row], []).length, 1);
  assert.deepEqual(itemProgress(one, new Map(), ['M', 'L']), { done: 0, started: 0, of: 1 }); assert.equal(statusText(itemResult(one, [], 'M'), one), 'For other learners'); assert.equal(itemResult(one, [], 'L').other, undefined);
});
