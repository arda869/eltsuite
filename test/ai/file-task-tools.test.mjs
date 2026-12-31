import test from 'node:test';
import assert from 'node:assert/strict';
import { fileTaskDraftResult, fileTaskFailure, generateFileTaskWithinDeadline, fileTaskRequestFingerprint, existingFileTaskReply, checkFileTaskStructure, fileTaskHasExpired, fileTaskFailureSettlement } from '../../functions/ai/file-task-tools.js';
import { asProven } from './proven-fixture.mjs';
const asProvenAll = work => asProven({ activities: 'deepseek-v4-pro', review: 'deepseek-v4-pro', editorial_repair: 'deepseek-v4-pro' }, () => asProven({ activities: 'deepseek-flash', review: 'deepseek-flash', editorial_repair: 'deepseek-flash' }, work));

const { GenerationError } = await import('../../functions/ai/errors.js');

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

test('an exit explanation stays in the private key through save and learner conversion', async () => {
  const { mergeKey, splitKey } = await import('../../functions/ai/import-question-core.js');
  const answer = 'D: some lighting remains on all night. D–E: no comparative costs are given.';
  const result = fileTaskDraftResult('next', { ...generated, tasks: [{ ...activity, questions: [], inlineElements: [{
    kind: 'shortAnswer', prompt: 'Give the counterevidence or missing information.', reason: 'Check the reasoning.',
    feedback: 'Teacher review accepts equivalent explanations.', example: false, needs: [], data: { answers: [answer] },
  }] }] }, [], 10);
  assert.doesNotMatch(JSON.stringify(result.content), /some lighting remains on all night/);
  assert.ok(Object.values(result.key).some(entry => entry.answers?.includes(answer)));
  const learner = splitKey(mergeKey(result.content, result.key), true).content;
  assert.doesNotMatch(JSON.stringify(learner), /some lighting remains on all night/);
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

test('standalone failures show actionable safe reasons rather than hiding every error', () => {
  for (const reason of ['input_limit', 'credentials', 'billing', 'model_access', 'access', 'rate_limit', 'timeout', 'connection', 'output_limit', 'guidance_privacy', 'editorial']) {
    const original = new GenerationError(reason);
    const expected = original.message;
    original.message = 'PRIVATE-CANARY provider response with key and prompt';
    const failed = fileTaskFailure(original);
    assert.equal(failed.failureCode, reason);
    assert.ok(failed.error.endsWith(`[${reason}]`));
    if (reason !== 'editorial') assert.ok(failed.error.includes(expected));
    assert.match(failed.error, /lesson hasn’t changed/);
    assert.doesNotMatch(failed.error, /PRIVATE-CANARY/);
  }
});

test('unknown and forged failure reasons never disclose arbitrary exception text', () => {
  const tampered = new GenerationError('provider'); tampered.reason = 'PRIVATE-CANARY';
  for (const original of [new Error('PRIVATE-CANARY'), { reason: 'credentials', message: 'PRIVATE-CANARY' }, tampered, null]) {
    assert.deepEqual(fileTaskFailure(original), {
      failureCode: 'unknown',
      error: 'We couldn’t finish this draft. Your lesson hasn’t changed. Try again. [unknown]',
    });
  }
});

test('a full standalone request reaches direct DeepSeek within its unchanged allowance', async () => asProvenAll(async () => {
  const { fileTaskCreationContract } = await import('../../functions/ai/file-task-tools.js');
  const { generate } = await import('../../functions/ai/provider.js');
  const { modelInputLimit } = await import('../../functions/ai/budget.js');
  let calls = 0;
  const request = { ...fileTaskCreationContract(), name: 'activities', input: {
    lessonTitle: 'An IELTS reading lesson', teacherDirection: 'Create the requested IELTS task. '.repeat(90).slice(0, 2500),
    sourceTasks: [{ title: 'Existing context', input: 'An earlier vocabulary activity. '.repeat(60) }], selectedTask: null,
    mode: 'next', minutes: null, isFirstActivity: false, editableFields: [], missingAnswers: [],
  }, routingDb: { doc: () => ({ get: async () => ({ exists: true, data: () => ({ routes: { activities: 'deepseek-v4-pro' }, thinking: { activities: 'medium' } }) }) }) },
  deepseekSecretProvider: async () => 'synthetic-test-only', fetchImpl: async (url, init) => {
    calls++;
    assert.equal(url, 'https://api.deepseek.com/responses');
    assert.ok(Buffer.byteLength(init.body) + 1000 < modelInputLimit('deepseek-v4-pro'));
    assert.equal(JSON.parse(init.body).reasoning.effort, 'high');
    // Deliberately stop at the network boundary: no actual provider or key is used.
    return { ok: false, status: 429, json: async () => ({ error: { code: 'test' } }) };
  } };
  await assert.rejects(generate(request), error => error.reason === 'rate_limit');
  assert.equal(calls, 1);
  await assert.rejects(generate({ ...request, input: { ...request.input, sourceTasks: [{ input: 'x'.repeat(250000) }] } }), error => error.reason === 'input_limit');
  assert.equal(calls, 1, 'oversized input must still fail before a provider call');
}));

test('standalone calls respect remaining time and retain usage from replies too late to accept', async () => {
  let clock = 1000, calls = 0;
  const usages = [], usage = { inputTokens: 100, outputTokens: 200 };
  const invoke = (deadline, fn) => generateFileTaskWithinDeadline({ args: { timeoutMs: 300000 }, deadline, usages, now: () => clock, generate: async args => { calls++; return fn(args); } });
  await invoke(5000, args => { assert.equal(args.timeoutMs, 4000); return { value: 'ready', usage }; });
  assert.deepEqual(usages, [usage]);
  await assert.rejects(invoke(5000, args => { assert.equal(args.timeoutMs, 4000); clock = 5000; return { value: 'late', usage }; }), error => error.reason === 'timeout');
  assert.deepEqual(usages, [usage, usage], 'late replies still count their observed usage');
  await assert.rejects(invoke(5500, () => { throw Error('Must not call provider'); }), error => error.reason === 'timeout');
  assert.equal(calls, 2, 'an expired call starts no new provider attempt');
});

// My Files and class lessons share one pass (one-pass.test.mjs). These are what a real request does on the way.
async function onePass(input, minutes, replies, model = 'deepseek-v4-pro') {
  const { fileTaskCreationContract } = await import('../../functions/ai/file-task-tools.js');
  const { writeInOnePass } = await import('../../functions/ai/one-pass.js');
  const { generate } = await import('../../functions/ai/provider.js');
  const { modelInputLimit } = await import('../../functions/ai/budget.js');
  const calls = [], usages = [], diagnostics = [], deadline = Date.now() + 900000; let reserves = 0;
  const args = { ...fileTaskCreationContract(minutes, { direction: input.teacherDirection }), name: 'activities', input, timeoutMs: 600000,
    routingDb: { doc: () => ({ get: async () => ({ exists: true, data: () => ({ routes: { activities: model } }) }) }) },
    deepseekSecretProvider: async () => 'synthetic-test-only', openaiSecretProvider: async () => 'synthetic-test-only', apiKey: 'synthetic-test-only', fetchImpl: async (url, init) => {
      if (String(url).endsWith('/input_tokens')) return Response.json({ object: 'response.input_tokens', input_tokens: 2000 });
      const request = JSON.parse(init.body), bytes = Buffer.byteLength(init.body);
      calls.push({ name: request.text.format.name, bytes, request, input: JSON.parse(request.input) });
      assert.ok(bytes + 1000 <= modelInputLimit(model)); const value = replies[calls.length - 1];
      return Response.json({ status: 'completed', model: request.model, output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(typeof value === 'function' ? value(calls.at(-1)) : value) }] }], usage: { input_tokens: 10000, output_tokens: 2000, total_tokens: 12000 } });
    } };
  const done = await writeInOnePass({ generate: request => generateFileTaskWithinDeadline({ generate, args: request, deadline, usages, diagnostics }), args, reserve: async () => { reserves++; }, deadline, contract: { media: false, games: false, minutes } });
  return { ...done, calls, usages, diagnostics, reserves };
}
const lead = 'Create a complete sixty-minute reading task with a lead-in, guided practice, twelve judgements and a discussion. ';
const { subTasks: _none, ...partBody } = body;
const long = { ...generated, tasks: [{ ...activity, format: 'reading', minutes: 60, input: '', questions: [],
  blocks: [{ kind: 'reading', title: 'Urban wildlife', text: 'A city habitat needs evidence and careful interpretation. '.repeat(200), items: [] }],
  subTasks: Array.from({ length: 7 }, (_, i) => ({ ...partBody, input: '', instructions: `Part ${i + 1}: read and explain the evidence.`, inlineElements: [],
    questions: i === 3 ? Array.from({ length: 12 }, (_, j) => ({ ...body.questions[0], prompt: `Claim ${j + 1}: the recorded city trial confirms this prediction.`, options: ['True', 'False', 'Not Given'], answer: ['True', 'False', 'Not Given', 'False'][j % 4] })) : [body.questions[0]] })),
  teacherNotes: 'Compare the claim with the passage. '.repeat(300) }] };

test('a long task beside an existing lesson is one provider call, and a field nobody asked for doesn’t make it two', async t => asProvenAll(async () => {
  const { usageCost, RESERVATION_PER_CALL } = await import('../../functions/ai/budget.js');
  const prior = { id: 'existing-task', ...fileTaskDraftResult('next', long, [], null), order: 0 };
  const input = { lessonTitle: 'Existing lesson', sourceTasks: [prior], selectedTask: null, teacherDirection: lead, mode: 'next', minutes: null, isFirstActivity: false, editableFields: [], missingAnswers: [] };
  for (const model of ['deepseek-v4-pro', 'deepseek-flash']) {
    const done = await onePass(input, null, [{ ...long, extraUnsupportedField: true }], model);
    assert.deepEqual(done.calls.map(call => call.name), ['activities']); assert.equal(done.reserves, 0); assert.equal(done.usages.length, 1);
    assert.deepEqual(done.calls[0].input.sourceTasks, input.sourceTasks, 'existing material, keys and notes are read in full');
    assert.equal(done.value.tasks[0].subTasks.length, 7); assert.ok(done.usages.reduce((sum, usage) => sum + usageCost(usage), 0) <= RESERVATION_PER_CALL);
    t.diagnostic(`${model}: ${done.calls[0].bytes} bytes`);
  }
}));
test('one wrong question in a long task is asked for by itself', async () => asProvenAll(async () => {
  const wrong = structuredClone(long); wrong.tasks[0].subTasks[3].questions[5].answer = 'Perhaps';
  const done = await onePass({ sourceTasks: [], selectedTask: null, teacherDirection: lead, mode: 'next', minutes: null }, null, [wrong, ({ request }) => {
    assert.deepEqual(request.text.format.schema.required, ['piece_1']); assert.equal(request.max_output_tokens, 9000);
    return { piece_1: { ...wrong.tasks[0].subTasks[3].questions[5], answer: 'False' } };
  }]);
  assert.deepEqual(done.calls.map(call => call.name), ['activities', 'task_edit']); assert.equal(done.reserves, 1); assert.equal(done.usages.length, 2);
  // The long passage is cut to its first 7,000 characters for this, and nothing else of the task goes along.
  assert.ok(done.calls[1].bytes < 16000, String(done.calls[1].bytes)); assert.equal(done.value.tasks[0].subTasks[3].questions[5].answer, 'False');
}));
test('missing answers and explanations of open questions are filled in by code, without a second call', async () => asProvenAll(async () => {
  for (const missing of ['', '   ']) {
    const broken = { ...generated, tasks: [{ ...activity, questions: ['discussion', 'writing'].map(format => ({ format, acceptedAnswers: [], prompt: 'Which habitat would you protect, and why?', options: [], answer: missing, explanation: missing })) }] };
    const done = await onePass({ sourceTasks: [], selectedTask: null, teacherDirection: 'Include discussion and writing.', mode: 'next', minutes: 10 }, 10, [broken]);
    assert.equal(done.calls.length, 1); assert.ok(done.value.tasks[0].questions.every(question => question.answer.trim() && question.explanation.trim()));
    assert.match(done.calls[0].request.instructions, /Every item in questions needs both answer and explanation, never empty/);
    assert.deepEqual(done.diagnostics[0], { kind: 'schema', path: 'output.tasks[0].questions[0].answer', rule: 'text', expected: { type: 'string', minLength: 1, maxLength: 12000, minimumAfterTrim: true } });
    assert.doesNotMatch(JSON.stringify(done.diagnostics), /habitat/);
  }
}));
test('what the second reader used to look for is asked of the writer', async () => {
  const { fileTaskCreationContract } = await import('../../functions/ai/file-task-tools.js');
  const { instructions } = fileTaskCreationContract(60);
  for (const rule of [/mix the answers with no pattern and keep the statements in the order of the text/, /False means the text says otherwise; Not given means the text doesn't say/, /example true shows its answer at once/, /write no numbers before questions/,
    /timer is seconds for each speaker, so two turns have to fit/, /pairs false: one countdown for all of it/, /The same fact in other words is not a new question/, /do every question yourself as a learner would/]) assert.match(instructions, rule);
});
test('several tasks are one draft: the first as it always was, the others after it', () => {
  const two = fileTaskDraftResult('next', { ...generated, tasks: [activity, { ...activity, title: 'And today' }] }, [], null);
  assert.equal(two.title, 'Past tense in the park'); assert.deepEqual(two.more.map(task => task.title), ['And today']); assert.equal(two.more[0].key.q0_0.correct, 0);
  assert.throws(() => fileTaskDraftResult('next', { ...generated, tasks: Array(5).fill(activity) }, [], null), /smaller number/); assert.throws(() => fileTaskDraftResult('differentiate', { ...generated, tasks: [activity, activity] }, [source], null), /smaller number/);
});
test('a repair of a change that comes too late is not used', async t => {
  let clock = 0, calls = 0; t.mock.method(Date, 'now', () => clock);
  const usages = [], edit = { summary: 'Clearer.', changes: [{ path: 'title', before: source.title, after: 'A gap' }], answers: [] };
  const provider = async () => { calls++; clock = calls === 1 ? 200000 : 481000; return { value: calls === 1 ? { ...edit, changes: [{ path: 'nowhere', before: '', after: 'x' }] } : edit, usage: { inputTokens: 100, outputTokens: 100 } }; };
  await assert.rejects(checkFileTaskStructure({ generate: args => generateFileTaskWithinDeadline({ generate: provider, args, deadline: 480000, usages }), args: { name: 'task_edit', input: {}, instructions: '', timeoutMs: 180000 }, mode: 'edit', scope: [source], minutes: null, reserve: async () => {}, deadline: 480000 }), error => error.reason === 'timeout');
  assert.equal(calls, 2); assert.equal(usages.length, 2, 'late replies keep their cost');
});

test('duplicate draft requests resume their own status but cannot change the operation', async () => {
  const request = { fileId: 'lesson1', mode: 'next', direction: 'Create a reading task.', minutes: 60 };
  const fingerprint = fileTaskRequestFingerprint(request);
  const binding = { fileId: request.fileId, fingerprint, executionToken: 'first-invocation', requestId: 'request1' };
  const record = { action: 'fileTaskAiDraft', fileId: request.fileId, fingerprint, executionToken: binding.executionToken, status: 'running' };
  assert.equal(existingFileTaskReply(record, binding), null, 'a committed transaction retry continues its own worker');
  assert.deepEqual(existingFileTaskReply(record, { ...binding, executionToken: 'second-invocation' }), { status: 'running', requestId: 'request1' }, 'a duplicate delivery does not start another worker');
  const { encodeGenerationResult } = await import('../../functions/ai/storage.js');
  const result = fileTaskDraftResult('next', generated, [], 10);
  assert.deepEqual(existingFileTaskReply({ ...record, status: 'completed', ...encodeGenerationResult(result) }, binding), { status: 'completed', result, requestId: 'request1' });
  assert.deepEqual(existingFileTaskReply({ ...record, status: 'failed', error: 'Safe failure', failureCode: 'timeout' }, binding), { status: 'failed', error: 'Safe failure', failureCode: 'timeout' });
  for (const change of [{ direction: 'A different brief.' }, { minutes: 30 }, { mode: 'edit', taskId: 'task2' }, { fileId: 'another-lesson' }]) {
    assert.throws(() => existingFileTaskReply(record, { ...binding, fingerprint: fileTaskRequestFingerprint({ ...request, ...change }) }), /brief has changed/);
  }
  assert.throws(() => existingFileTaskReply({ ...record, action: 'activities' }, binding), /brief has changed/);
  assert.throws(() => existingFileTaskReply({ ...record, fileId: 'another-lesson' }, binding), /brief has changed/);
  assert.throws(() => existingFileTaskReply({ ...record, fingerprint: undefined }, binding), /brief has changed/, 'unbound legacy jobs use status instead of accepting changed data');
  const version = { ...request, mode: 'differentiate', taskId: 'task1', variantLabel: 'Supported' };
  for (const change of [{ taskId: 'task2' }, { variantLabel: 'Stretch' }]) assert.notEqual(fileTaskRequestFingerprint(version), fileTaskRequestFingerprint({ ...version, ...change }));
  assert.equal(fileTaskRequestFingerprint(request), fileTaskRequestFingerprint({ ...request, requestId: 'another-id', variantLabel: 'Stretch' }), 'irrelevant UI fields do not change a creation request');
});

test('rejected provider output retains verified usage once per call without exposing its candidate', async () => {
  const { OutputValidationError } = await import('../../functions/ai/errors.js');
  const { generateChecked } = await import('../../functions/ai/recovery.js');
  const usage = { inputTokens: 100, outputTokens: 200, model: 'deepseek-v4-pro' };
  const diagnostic = { kind: 'schema', path: 'output.tasks', rule: 'array' };
  const usages = [], diagnostics = [];
  let calls = 0, reserves = 0;
  const provider = async () => {
    calls++;
    throw new OutputValidationError({ usage, diagnostic, candidate: { tasks: [], privateText: 'PRIVATE-CANARY' } });
  };
  await assert.rejects(generateChecked({
    generate: args => generateFileTaskWithinDeadline({ generate: provider, args, deadline: Date.now() + 60000, usages, diagnostics }),
    args: completionArgs, decode: value => value, check: () => { throw Error('No accepted output'); }, reserveRepair: async () => { reserves++; }, deadline: Date.now() + 60000,
  }), error => {
    assert.equal(error.reason, 'output_validation');
    assert.doesNotMatch(JSON.stringify(fileTaskFailure(error)), /PRIVATE-CANARY|privateText|tasks/);
    return true;
  });
  assert.equal(calls, 2); assert.equal(reserves, 1);
  assert.deepEqual(usages, [usage, usage], 'initial rejected response and one failed repair each count exactly once');
  assert.deepEqual(diagnostics, [diagnostic, diagnostic]);
});

test('generic errors and invalid usage cannot inject budget charges or private diagnostics', async () => {
  const { OutputValidationError } = await import('../../functions/ai/errors.js');
  for (const error of [
    Object.assign(new Error('PRIVATE-CANARY'), { usage: { inputTokens: 100, outputTokens: 100 }, validation: { path: 'PRIVATE-CANARY' } }),
    Object.assign(Object.create(OutputValidationError.prototype), { usage: { inputTokens: 100, outputTokens: 100 }, validation: { path: 'PRIVATE-CANARY' } }),
    new OutputValidationError({ usage: { inputTokens: -1, outputTokens: 100 }, diagnostic: { kind: 'schema', path: 'PRIVATE-CANARY', rule: 'unknown_fields' }, candidate: { privateText: 'PRIVATE-CANARY' } }),
  ]) {
    const usages = [], diagnostics = [];
    await assert.rejects(generateFileTaskWithinDeadline({ generate: async () => { throw error; }, args: {}, deadline: Date.now() + 60000, usages, diagnostics }));
    assert.deepEqual(usages, []);
    assert.doesNotMatch(JSON.stringify(diagnostics), /PRIVATE-CANARY/);
    assert.ok(diagnostics.length <= 1);
    if (diagnostics.length) assert.deepEqual(diagnostics[0], { kind: 'schema', path: 'output', rule: 'unknown_fields' });
  }
});

test('running-job expiry respects persisted deadlines, conservative legacy fallback and finished results', () => {
  const createdAt = { toMillis: () => 1000 };
  assert.equal(fileTaskHasExpired({ status: 'running', executionExpiresAtMs: 1021000, createdAt }, 1020999), false);
  assert.equal(fileTaskHasExpired({ status: 'running', executionExpiresAtMs: 1021000, createdAt }, 1021000), true);
  assert.equal(fileTaskHasExpired({ status: 'running', createdAt }, 1021000), true);
  for (const record of [{ status: 'completed', executionExpiresAtMs: 1 }, { status: 'failed', executionExpiresAtMs: 1 }, { status: 'running' }, { status: 'running', createdAt: { toMillis: () => NaN } }]) assert.equal(fileTaskHasExpired(record, 2000000), false);
});

test('expired jobs settle only known reservations once and retain unknown usage protection', async () => {
  const { RESERVATION_PER_CALL, usageCost } = await import('../../functions/ai/budget.js');
  const usage = { inputTokens: 100, outputTokens: 100 };
  const reserved = RESERVATION_PER_CALL * 2, balance = reserved + 1000;
  const expired = { reserved, expiredAt: {} };
  const partial = fileTaskFailureSettlement(expired, balance, [usage]);
  assert.deepEqual(partial, { balance: 1000 + RESERVATION_PER_CALL + usageCost(usage), reservationReleased: false, retainedReservationMicroUsd: RESERVATION_PER_CALL, lateUsageSettled: true });
  assert.equal(fileTaskFailureSettlement({ ...expired, ...partial }, partial.balance, [usage]), null);
  const all = fileTaskFailureSettlement(expired, balance, [usage, usage]);
  assert.equal(all.balance, 1000 + 2 * usageCost(usage)); assert.equal(all.reservationReleased, true);
  const unknown = fileTaskFailureSettlement(expired, balance, []);
  assert.equal(unknown.balance, balance); assert.equal(unknown.retainedReservationMicroUsd, reserved);
  assert.deepEqual(fileTaskFailureSettlement({ reserved }, balance, []), { balance: 1000, reservationReleased: true }, 'normal failure settlement remains unchanged');
});
