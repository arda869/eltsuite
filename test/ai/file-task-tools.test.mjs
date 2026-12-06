import test from 'node:test';
import assert from 'node:assert/strict';
import { fileTaskDraftResult } from '../../functions/ai/file-task-tools.js';

const content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'I ' }, { type: 'gap', attrs: { id: 'g1', answers: [] } }, { type: 'text', text: ' yesterday.' }] }] };
const source = { id: 'task1', title: 'Complete the sentence', instructions: 'Use the past tense.', content, key: {}, notes: '', order: 0 };
const body = { blocks: [], definitions: [], structures: [], subTasks: [], visuals: [], input: 'Yesterday in the park.', questions: [{ format: 'choice', acceptedAnswers: [], prompt: 'Yesterday I ___ to the park.', options: ['went', 'go'], answer: 'went', explanation: 'Past time.' }] };
const activity = { stageId: 'tool', title: 'Past tense in the park', format: 'choice', mediaPlan: [], layout: 'stacked', imageLayout: 'row', teacherOnlyInput: '', roles: [], minutes: 10, instructions: 'Choose the correct word.', ...body, inlineElements: [], versions: [], teacherNotes: 'Ask learners to explain their choice.', support: '', challenge: '' };
const generated = { title: 'Yesterday', rationale: 'Past time practice.', differentiation: 'No class evidence.', recycling: 'No class evidence.', tasks: [activity] };

test('a new standalone task is native, reviewable, and keeps the key separate', () => {
  const result = fileTaskDraftResult('next', generated, [], 10);
  assert.equal(result.title, 'Past tense in the park');
  assert.equal(result.key.q0_0.correct, 0);
  assert.ok(result.notes.includes('Ask learners to explain'));
  assert.ok(!JSON.stringify(result.content).includes('Past time.'));
  assert.throws(() => fileTaskDraftResult('next', { ...generated, tasks: [{ ...activity, mediaPlan: [{ kind: 'image' }] }] }, [], 10), /media|Invalid/i);
});

test('editing can revise text while preserving the existing question structure', () => {
  const result = fileTaskDraftResult('edit', { summary: 'Clearer title', changes: [{ path: 'title', before: source.title, after: 'Past-tense gap' }], answers: [] }, [source], 10);
  assert.equal(result.title, 'Past-tense gap');
  assert.deepEqual(result.content, content);
  assert.throws(() => fileTaskDraftResult('edit', { summary: '', changes: [{ path: 'content/0', before: '', after: 'Replace all' }], answers: [] }, [source], 10));
});

test('answer key generation accepts only missing questions from this file', () => {
  const result = fileTaskDraftResult('answers', { entries: [{ taskId: 'task1', questionId: 'g1', answerJson: '{"answers":["went"]}', reason: 'Past time.' }], issues: [] }, [source], 10);
  assert.deepEqual(result.entries[0].key.answers, ['went']);
  assert.throws(() => fileTaskDraftResult('answers', { entries: [{ taskId: 'another', questionId: 'g1', answerJson: '{"answers":["went"]}', reason: '' }], issues: [] }, [source], 10));
});

test('differentiation produces a separate, fully reviewed task', () => {
  const result = fileTaskDraftResult('differentiate', generated, [source], 10);
  assert.ok(result.content.content.length);
  assert.equal(result.key.q0_0.correct, 0);
});

const { taskCreationSchema } = await import('../../functions/ai/activities.js');
const { checkFileTaskCompletion } = await import('../../functions/ai/file-task-tools.js');

test('a complete reading sequence preserves a substantial passage, 12 questions and seven parts', () => {
  const passage = Array.from({ length: 700 }, (_, i) => `word${i}`).join(' ') + '.';
  const { subTasks, ...part } = body;
  const full = { ...generated, tasks: [{ ...activity, format: 'reading', minutes: 60, instructions: '', input: '',
    blocks: [{ kind: 'reading', title: 'Urban wildlife', text: passage, items: [] }], questions: [],
    subTasks: Array.from({ length: 7 }, (_, i) => ({ ...part, input: '', instructions: `Part ${i + 1}: respond.`, inlineElements: [],
      questions: i === 3 ? Array.from({ length: 12 }, (_, j) => ({ ...body.questions[0], prompt: `Statement ${j + 1}: the park is open.`, options: ['True', 'False', 'Not Given'], answer: 'True' })) : [body.questions[0]] })),
    teacherNotes: 'Explain evidence. '.repeat(350) }] };
  const result = fileTaskDraftResult('next', full, [], null);
  assert.ok(JSON.stringify(result.content).includes(passage));
  assert.equal(result.content.content.filter(node => node.type === 'subTask').length, 7);
  assert.equal(Object.keys(result.key).length, 18);
  assert.match(result.notes, /Stage tool · 60 minutes/);
  assert.throws(() => fileTaskDraftResult('next', full, [], 10), /timings|minutes/i);
  const schema = taskCreationSchema(false);
  assert.equal(schema.properties.tasks.items.properties.subTasks.maxItems, 12);
  assert.throws(() => fileTaskDraftResult('next', { ...full, tasks: [{ ...full.tasks[0], minutes: 61 }] }, [], null), /duration/);
});

const completionArgs = { name: 'activities', schema: taskCreationSchema(false), instructions: 'Create the requested task.', input: { mode: 'next', teacherDirection: 'Create a reading lesson with questions and a final discussion.', selectedTask: null } };
const completionCall = extra => checkFileTaskCompletion({ value: generated, args: completionArgs, scope: [], minutes: 10, reserve: async () => {}, ...extra });

test('completeness review checks rendered materials, then repairs and reviews once', async () => {
  const calls = []; let reserves = 0;
  const returned = await completionCall({ reserve: async () => { reserves++; }, generate: async args => {
    calls.push(args);
    if (calls.length === 1) return { value: { complete: false, issues: ['The final discussion is missing.'] } };
    if (args.name === 'editorial_repair') return { value: generated };
    return { value: { complete: true, issues: [] } };
  } });
  assert.equal(returned, generated);
  assert.deepEqual(calls.map(call => call.name), ['review', 'editorial_repair', 'review']);
  assert.equal(reserves, 3);
  assert.deepEqual(calls[0].input.draft, fileTaskDraftResult('next', generated, [], 10));
  assert.equal(calls[0].input.teacherDirection, completionArgs.input.teacherDirection);
  assert.match(calls[1].input.repair.issues[0], /missing/);
  assert.ok(calls.every(call => call.timeoutMs > 0 && call.timeoutMs <= 120000));
});

test('an incomplete or contradictory review cannot be accepted after one repair', async () => {
  let calls = 0;
  await assert.rejects(completionCall({ generate: async args => {
    calls++;
    return { value: args.name === 'editorial_repair' ? generated : { complete: true, issues: ['Questions in the key are absent from the draft.'] } };
  } }), error => error.reason === 'editorial');
  assert.equal(calls, 3);
});

test('an explicitly requested passage-only draft is allowed when complete', async () => {
  const reading = { ...generated, tasks: [{ ...activity, format: 'reading', questions: [] }] };
  let calls = 0;
  const returned = await completionCall({ value: reading, args: { ...completionArgs, input: { ...completionArgs.input, teacherDirection: 'Write a short reading passage only. No questions.' } }, generate: async args => {
    calls++;
    assert.match(args.input.teacherDirection, /No questions/);
    return { value: { complete: true, issues: [] } };
  } });
  assert.equal(returned, reading);
  assert.equal(calls, 1);
});

test('completion deadline and malformed reviews fail closed without an unbounded retry', async () => {
  let calls = 0;
  await assert.rejects(completionCall({ deadline: Date.now() + 1000, generate: async () => { calls++; } }), error => error.reason === 'editorial');
  assert.equal(calls, 0);
  await assert.rejects(completionCall({ generate: async () => ({ value: { complete: true } }) }), /number of entries/);
});
