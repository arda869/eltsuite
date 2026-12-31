// What is a task and what is a part of one: the rule both makers are given, and joining and splitting by plain code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { IMPORTING_TASKS, MAKING_TASKS, TASK_AND_PARTS, canJoin, canSplit, joinInList, joinTasks, regroup, splitInList, splitTask } from '../../functions/ai/task-scope.js';
import { onePassContract } from '../../functions/ai/one-pass.js';
import { checkRebuild, nativeImportInstructions } from '../../functions/ai/material-contract.js';

const body = { blocks: [], definitions: [], structures: [], visuals: [], input: '', questions: [], inlineElements: [] };
const el = (kind, prompt, data) => ({ kind, prompt, reason: 'It fits.', feedback: '', example: false, needs: [], data });
const gap = n => el('gap', `Sentence ${n} has ___ in it.`, { answers: ['one'] });
const task = (stageId, over = {}) => ({ stageId, title: `Exercise ${stageId}`, format: 'reading', mediaPlan: [], layout: 'stacked', imageLayout: 'row', teacherOnlyInput: '', roles: [], minutes: 12, instructions: 'Do it.', ...structuredClone(body), subTasks: [], versions: [], teacherNotes: `Notes ${stageId}.`, support: '', challenge: '', ...over });
const part = (instructions, over = {}) => ({ instructions, ...structuredClone(body), ...over });
const reading = task('1', { instructions: '', blocks: [{ kind: 'reading', title: 'Parks', text: 'Parks are green.', items: [] }], subTasks: ['Read quickly.', 'Read again and complete.', 'Now practise the past simple.', 'Write about it.'].map((line, i) => part(line, { inlineElements: [gap(i)] })) });
const one = task('2', { instructions: 'Match them.', inlineElements: [el('match', '', { pairs: [{ left: 'a', right: 'x' }, { left: 'b', right: 'y' }], extras: [] })] });
const words = value => JSON.stringify(value, (key, v) => key === 'title' ? undefined : v).match(/Sentence \d|"left":"\w"|Read[^"]*|Now[^"]*|Write[^"]*|Match[^"]*|Parks are green/g);
const good = tasks => checkRebuild({ title: 'Unit', rationale: 'x', differentiation: 'x', recycling: 'x', warnings: [], tasks }, 'item', { training: false });

test('making and importing are given the same rule, in one place', () => {
  assert.ok(onePassContract().instructions.includes(TASK_AND_PARTS + MAKING_TASKS)); assert.ok(nativeImportInstructions.includes(TASK_AND_PARTS + IMPORTING_TASKS));
  assert.ok(!onePassContract({ version: true }).instructions.includes(TASK_AND_PARTS), 'a version of a task is one task');
  assert.match(TASK_AND_PARTS, /one aim/); assert.match(TASK_AND_PARTS, /even if the topic or the text stays the same/); assert.match(IMPORTING_TASKS, /Keep its own numbering/);
  assert.ok(TASK_AND_PARTS.split(/\s+/).length < 260, 'keep it short');
  assert.doesNotMatch(TASK_AND_PARTS + MAKING_TASKS + IMPORTING_TASKS, /\b(books?|authors?|publishers?|research|studies|according to)\b|https?:/i);
});
test('a new task starts at a part: the steps before it stay, the ones after it go along, and nothing is lost', () => {
  const [first, own] = splitTask(reading, 2);
  assert.deepEqual([first.subTasks.length, own.subTasks.length], [2, 2]); assert.equal(first.blocks[0].text, 'Parks are green.', 'the text stays with the questions about it');
  assert.equal(own.title, 'Now practise the past simple'); assert.deepEqual(words([first, own]).sort(), words(reading).sort()); assert.equal(first.minutes + own.minutes, 12);
  good([first, { ...own, stageId: '1-1' }]);
  const last = splitTask(reading, 3)[1]; assert.deepEqual([last.subTasks.length, last.instructions, last.inlineElements.length], [0, 'Write about it.', 1], 'one step is not a part');
  assert.ok(!canSplit(reading, 0)); assert.ok(!canSplit(one, 1)); assert.throws(() => splitTask(one, 0), /can’t start here/);
});
test('joining makes the second task’s steps the next parts, with every word and answer', () => {
  const both = joinTasks(reading, one);
  assert.equal(both.subTasks.length, 5); assert.equal(both.subTasks[4].instructions, 'Match them.'); assert.equal(both.blocks.length, 1); assert.equal(both.minutes, 24); assert.equal(both.teacherNotes, 'Notes 1.\n\nNotes 2.');
  assert.deepEqual(words(both).sort(), words([reading, one]).sort()); good([both]);
  const again = joinTasks(one, reading); assert.equal(again.subTasks.length, 5); assert.equal(again.subTasks[1].blocks[0].text, 'Parks are green.', 'its text goes with its first step'); good([again]);
  assert.equal(joinTasks(one, { ...one, stageId: '3' }).subTasks.length, 2);
  assert.ok(!canJoin({ ...reading, subTasks: Array(8).fill(reading.subTasks[0]) }, { ...reading, subTasks: Array(5).fill(reading.subTasks[0]) }), 'twelve parts at most');
});
test('an instruction for all the steps stays with them', () => {
  const led = { ...reading, instructions: 'Work with a partner.' };
  assert.equal(joinTasks(led, one).instructions, 'Work with a partner.'); assert.equal(joinTasks(one, led).subTasks[1].instructions, 'Work with a partner. Read quickly.');
  const [first] = splitTask({ ...led, blocks: [] }, 1); assert.deepEqual([first.instructions, first.subTasks.length], ['Work with a partner.', 1]);
});
test('split and joined again is the task it was', () => {
  const list = splitInList([reading, one], 0, 2); assert.deepEqual(list.map(t => t.stageId), ['1', '1-1', '2']); assert.deepEqual(splitInList(list, 1, 1).map(t => t.stageId), ['1', '1-1', '1-1-1', '2']);
  const back = joinInList(list, 1); assert.deepEqual(back[0].subTasks, reading.subTasks); assert.equal(back[0].minutes, 12); assert.equal(back.length, 2);
  assert.throws(() => joinInList(list, 0)); assert.throws(() => joinInList(list, 3));
});
test('the server does the same moves again to the tasks it checked', () => {
  assert.deepEqual(regroup([reading, one], [{ split: [0, 2] }, { join: 2 }]), joinInList(splitInList([reading, one], 0, 2), 2));
  assert.deepEqual(regroup([reading], []), [reading]);
  for (const bad of [null, [{}], [{ join: 5 }], [{ split: [4, 1] }], [null], Array(61).fill({ join: 1 })]) assert.throws(() => regroup([reading, one], bad));
});
