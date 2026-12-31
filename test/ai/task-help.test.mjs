import test from 'node:test';
import assert from 'node:assert/strict';
import { checkedTask, draftOf, finishedTask, HELP_MODES, taskHelp } from '../../functions/ai/task-help.js';
import { applyFixes, placeOf } from '../../functions/ai/task-fixes.js';
import { nearTasks, usesMedia } from '../../functions/ai/task-place.js';
import { checkSuggestions, directionOf, suggestionInput } from '../../functions/ai/suggest-core.js';
import { suggestTasks, HOLD_MICRO_USD } from '../../functions/ai/suggest.js';
import { answerId, costOf } from '../../functions/ai/quiet.js';
import { AI_FEATURES } from '../../functions/ai/features.js';
import { GATED_ACTIONS, JOB_MODEL, TEXT_MODELS } from '../../functions/ai/models.js';

const t = (text) => ({ type: 'text', text }), p = (...content) => ({ type: 'paragraph', content }), item = (...content) => ({ type: 'listItem', content }), doc = (...content) => ({ type: 'doc', content });
const gap = (id) => ({ type: 'gap', attrs: { id, answers: [] } });
const plain = (n) => n.type === 'text' ? n.text : n.type === 'gap' ? '_' : (n.content ?? []).map(plain).join('');
const half = { id: 'a', title: 'New task', instructions: 'Complete the sentences.', content: doc({ type: 'orderedList', content: [item(p(t('I '), gap('g1'), t(' home.'))), item(p())] }), key: { g1: { kind: 'gap', answers: ['went'] } }, notes: 'Mine' };
const more = (kind, prompt, data, instead = '') => ({ kind, instead, prompt, data });

test('a half-written task goes on in its own list, with every word and answer the teacher had', () => {
  const done = finishedTask(half, { texts: [{ path: 'title', after: 'At the weekend' }], add: [more('gap', '2. She ___ a cake.', { answers: ['made'] }), more('gap', 'They ___ to the sea.', { answers: ['went', 'drove'] })] }, 'x');
  assert.equal(done.title, 'At the weekend'); assert.equal(done.notes, 'Mine'); assert.equal(done.content.content.length, 1);
  assert.deepEqual(done.content.content[0].content.map(plain), ['I _ home.', 'She _ a cake.', 'They _ to the sea.']);
  assert.deepEqual(done.content.content[0].content[0], half.content.content[0].content[0]);
  assert.deepEqual(done.key.g1, half.key.g1); assert.equal(Object.keys(done.key).length, 3);
  assert.equal(half.title, 'New task', 'the task it was given stays as it was');
});
test('the teacher’s own words can’t be changed by finishing', () => {
  const begun = { ...half, title: 'Weekend', content: doc(p(t('Last week we wen'))) };
  assert.equal(plain(finishedTask(begun, { texts: [{ path: 'content/content/0/content/0/text', after: 'Last week we went home.' }], add: [] }).content), 'Last week we went home.');
  for (const bad of [{ texts: [{ path: 'content/content/0/content/0/text', after: 'Last month we went.' }], add: [] }, { texts: [{ path: 'title', after: 'Another name' }], add: [] }, { texts: [{ path: 'content/__proto__/x', after: 'x' }], add: [] }, { texts: [], add: [] }])
    assert.throws(() => finishedTask(begun, bad));
});
test('a half-written question comes back whole, in its place, only with all it had', () => {
  const ask = { ...half, content: doc(p(t('Where is she?')), p({ type: 'choice', attrs: { id: 'c1', display: 'inline', options: ['At home'], correct: -1 } })), key: {} };
  const e = (options, prompt = 'Where is she?') => ({ texts: [], add: [more('radio', prompt, { options, answer: options[0] }, 'c1')] });
  const done = finishedTask(ask, e(['At home', 'At work', 'At school']));
  const now = done.content.content[1].content[0].attrs;
  assert.equal(done.content.content.length, 2); assert.equal(now.id, 'c1'); assert.equal(now.display, 'inline', 'it looks as the teacher made it'); assert.deepEqual(now.options, ['At home', 'At work', 'At school']); assert.ok(done.key.c1);
  assert.throws(() => finishedTask(ask, e(['In bed', 'At work'])), /Keep everything/);
  assert.throws(() => finishedTask(ask, { texts: [], add: [more('truefalse', 'Where is she?', { answer: 'true' }, 'c1')] }));
});
test('a typed number with nothing after it is where the next question goes', () => {
  const typed = { ...half, content: doc(p(t('1. Do you cook?')), p(t('2.'))), key: {} };
  assert.deepEqual(finishedTask(typed, { texts: [], add: [more('text', '', { text: '2. Do you eat out?' })] }).content.content.map(plain), ['1. Do you cook?', '2. Do you eat out?']);
});
test('while it is written, the page shows what is whole and the words of the one being typed', () => {
  const { view } = taskHelp('finish', half);
  const of = (add, open) => view({ texts: [], add }, open).parts[0].content.content[0].content.map(plain);
  assert.deepEqual(of([], null).slice(0, 1), ['I _ home.']);
  assert.deepEqual(of([more('gap', 'She ___ a cake.', { answers: ['made'] }), { kind: 'gap', instead: '', prompt: 'They ___ to' }], ['add', 1, 'prompt']), ['I _ home.', 'She _ a cake.', 'They ']);
  assert.doesNotThrow(() => view({ texts: 3, add: [null, { kind: 'zebra' }] }, ['add', 1]));
});
test('corrections stand alone, on whole words, and can be left out', () => {
  assert.equal(placeOf('a cat at sea', 'at'), 6); assert.equal(placeOf('cats', 'cat'), -1);
  const ask = { ...half, instructions: 'Complte the sentences.', content: doc(p(t('She go to work'))) };
  const found = checkedTask(ask, { fixes: [{ path: 'instructions', find: 'Complte', put: 'Complete', why: 'Spelling!' }, { path: 'content/content/0/content/0/text', find: 'go', put: 'goes', why: 'Grammar' }, { path: 'instructions', find: 'zebra', put: 'x', why: 'No' }], remarks: [{ note: 'Students can’t answer 2!', change: 'Change 2.' }] });
  assert.equal(found.fixes.length, 2); assert.equal(found.fixes[0].why, 'Spelling.'); assert.equal(found.remarks[0].note, 'Learners can’t answer 2.');
  const without = draftOf(ask, { help: { mode: 'check', ...found } }, [1]);
  assert.equal(without.instructions, 'Complete the sentences.'); assert.equal(plain(without.content), 'She go to work');
  assert.throws(() => checkedTask(ask, { fixes: [{ path: 'nowhere', find: 'a', put: 'b', why: 'c' }], remarks: [] }));
  assert.deepEqual(checkedTask(ask, { fixes: [], remarks: [] }), { fixes: [], remarks: [] }, 'nothing found is an answer');
  assert.equal(applyFixes(ask, [{ path: 'content/9/x', find: 'a', put: 'b' }]).instructions, ask.instructions);
});
test('both run as editing the teacher’s task, behind the same gate', () => {
  for (const mode of HELP_MODES) assert.equal(taskHelp(mode, half).name, 'task_edit');
  assert.ok(GATED_ACTIONS.has('task_edit'));
});
test('a task made in its place reads three tasks before and two after', () => {
  const tasks = [...'abcdefg'].map((id) => ({ id, title: id, instructions: '', content: doc(), key: { secret: 1 } }));
  assert.deepEqual(nearTasks(tasks, 'e').map((x) => x.id + x.where[0]), ['bb', 'cb', 'db', 'fa', 'ga']);
  assert.ok(!JSON.stringify(nearTasks(tasks, 'e')).includes('secret'));
  assert.ok(usesMedia(doc({ type: 'media' }))); assert.ok(!usesMedia(half.content));
});

// ------------------------------------------------------------------ suggestions for an empty task
const near = { lesson: 'Airports', level: 'B1', ages: 'Adults', before: [{ title: 'At the gate', instruction: 'Read the text.', kinds: [], text: 'The flight was late.' }], after: [] };
const idea = (kind, line = 'Learners match six airport words.') => ({ kind, line, direction: 'Six words from the text.' });
test('nothing is asked about a first task whose lesson has no real name', () => {
  for (const lesson of ['', 'New lesson', 'Lesson 4', 'Untitled', '12/3', 'Untitled lesson']) assert.equal(suggestionInput({ lesson, before: [], after: [] }), null, lesson);
  assert.ok(suggestionInput({ lesson: 'Unit 3 food' })); assert.ok(suggestionInput({ ...near, lesson: '' }));
  assert.ok(!JSON.stringify(suggestionInput({ ...near, email: 'a@b.c', before: [{ ...near.before[0], learner: 'Zed' }] })).match(/a@b|Zed/));
});
test('two or three different suggestions, or none', () => {
  assert.equal(checkSuggestions({ suggestions: [idea('gaps')] }), null); assert.equal(checkSuggestions({ suggestions: [idea('gaps'), idea('gaps')] }), null); assert.equal(checkSuggestions(null), null);
  const { suggestions } = checkSuggestions({ suggestions: [idea('gaps', 'Students fill in six gaps!'), idea('matching'), idea('zebra'), idea('roleplay')] });
  assert.deepEqual(suggestions.map((s) => s.kind), ['gaps', 'matching', 'roleplay']); assert.equal(suggestions[0].line, 'Learners fill in six gaps.');
  assert.match(directionOf(suggestions[1]), /^Matching\. Learners match/);
});
test('they cost next to nothing, take nothing from the week and are never paid for twice', async () => {
  const model = TEXT_MODELS[JOB_MODEL.task_suggestions];
  assert.ok(3000 * model.input + 700 * model.output <= HOLD_MICRO_USD); assert.equal(costOf({ model: JOB_MODEL.task_suggestions, inputTokens: 1000, outputTokens: 200 }, 'task_suggestions'), 200);
  assert.ok(AI_FEATURES.some((f) => f.id === 'taskSuggestions'));
  const docs = { 'users/t': { role: 'teacher' } }, snap = (path) => ({ exists: path in docs, data: () => docs[path], get: (f) => docs[path]?.[f] });
  const db = { doc: (path) => ({ path, get: async () => snap(path) }), collection: (c) => ({ doc: (d) => ({ get: async () => snap(`${c}/${d}`) }) }) };
  const req = { auth: { uid: 't', token: {} }, data: near }, generateImpl = () => assert.fail('asked');
  assert.deepEqual(await suggestTasks(req, { db, generateImpl }), { suggestions: [] }, 'a teacher who hasn’t agreed gets none, and nothing is sent');
  await assert.rejects(suggestTasks({ data: near }, { db, generateImpl }), { code: 'unauthenticated' });
  docs['interactionAnswers/' + answerId('t', suggestionInput(near))] = { uid: 't', suggestions: [idea('gaps'), idea('matching')] };
  assert.equal((await suggestTasks(req, { db, generateImpl })).suggestions.length, 2);
});
