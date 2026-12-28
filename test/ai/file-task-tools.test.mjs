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
  assert.ok(calls.every(call => call.timeoutMs > 0 && call.timeoutMs <= 180000));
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


test('standalone failures show actionable safe reasons rather than hiding every error', () => {
  for (const reason of ['input_limit', 'credentials', 'billing', 'model_access', 'access', 'rate_limit', 'timeout', 'connection', 'output_limit', 'guidance_privacy', 'editorial']) {
    const original = new GenerationError(reason);
    const expected = original.message;
    original.message = 'PRIVATE-CANARY provider response with key and prompt';
    const failed = fileTaskFailure(original);
    assert.equal(failed.failureCode, reason);
    assert.ok(failed.error.endsWith(`[${reason}]`));
    if (reason !== 'editorial') assert.ok(failed.error.includes(expected));
    assert.match(failed.error, /lesson is unchanged/);
    assert.doesNotMatch(failed.error, /PRIVATE-CANARY/);
  }
});

test('unknown and forged failure reasons never disclose arbitrary exception text', () => {
  const tampered = new GenerationError('provider'); tampered.reason = 'PRIVATE-CANARY';
  for (const original of [new Error('PRIVATE-CANARY'), { reason: 'credentials', message: 'PRIVATE-CANARY' }, tampered, null]) {
    assert.deepEqual(fileTaskFailure(original), {
      failureCode: 'unknown',
      error: 'This draft could not finish. Your lesson is unchanged. Please try again. [unknown]',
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

test('existing lesson context and a complete candidate survive structural and editorial repairs within the direct reservation', async t => asProvenAll(async () => {
  const { fileTaskCreationContract } = await import('../../functions/ai/file-task-tools.js');
  const { generate } = await import('../../functions/ai/provider.js');
  const { modelInputLimit, usageCost, RESERVATION_PER_CALL } = await import('../../functions/ai/budget.js');
  const { subTasks, ...part } = body;
  const full = { ...generated, tasks: [{ ...activity, format: 'reading', minutes: 60, input: '', questions: [],
    blocks: [{ kind: 'reading', title: 'Urban wildlife', text: 'A city habitat needs evidence and careful interpretation. '.repeat(200), items: [] }],
    subTasks: Array.from({ length: 7 }, (_, i) => ({ ...part, input: '', instructions: `Part ${i + 1}: read and explain the evidence.`, inlineElements: [],
      questions: i === 3 ? Array.from({ length: 12 }, (_, j) => ({ ...body.questions[0], prompt: `Claim ${j + 1}: the recorded city trial confirms this prediction.`, options: ['True', 'False', 'Not Given'], answer: 'True' })) : [body.questions[0]] })),
    teacherNotes: 'Compare the precise claim with the supplied passage; explain the supporting or conflicting evidence. '.repeat(120).slice(0, 12000) }] };
  const prior = { id: 'existing-task', ...fileTaskDraftResult('next', full, [], null), order: 0 };
  const input = { lessonTitle: 'Existing IELTS lesson', sourceTasks: [prior], selectedTask: null,
    teacherDirection: 'Create a complete sixty-minute IELTS reading task with lead-in, guided practice, twelve judgements and discussion. '.repeat(23).slice(0, 2500),
    mode: 'next', minutes: null, isFirstActivity: false, editableFields: [], missingAnswers: [] };
  assert.ok(Buffer.byteLength(JSON.stringify(input)) <= 48000, 'the original input fits the standalone context guard');
  for (const model of ['deepseek-v4-pro', 'deepseek-flash']) {
    const calls = [], usages = []; let reserves = 0, reviews = 0;
    const args = { ...fileTaskCreationContract(), name: 'activities', input, timeoutMs: 600000,
      routingDb: { doc: () => ({ get: async () => ({ exists: true, data: () => ({ routes: { activities: model, review: model, editorial_repair: model } }) }) }) },
      deepseekSecretProvider: async () => 'synthetic-test-only',
      fetchImpl: async (url, init) => {
        assert.equal(url, 'https://api.deepseek.com/responses');
        const request = JSON.parse(init.body), data = JSON.parse(request.input), name = request.text.format.name;
        const bytes = Buffer.byteLength(init.body) + 1000;
        calls.push({ name, bytes });
        assert.ok(bytes <= modelInputLimit(model));
        assert.equal(request.max_output_tokens, name === 'review' ? 8000 : 24000);
        assert.equal(data.teacherDirection, input.teacherDirection);
        if (name !== 'review') assert.deepEqual(data.sourceTasks, input.sourceTasks, 'all existing material, keys and notes remain intact');
        if (data.repair) {
          assert.deepEqual(data.repair.output.tasks, full.tasks, 'the complete candidate is not truncated or reduced');
          assert.ok(bytes > 150000, 'this reproduces the old post-generation byte-limit failure');
        }
        const value = name === 'review' ? (++reviews === 1 ? { complete: false, issues: ['Clarify the final discussion instructions.'] } : { complete: true, issues: [] })
          : calls.length === 1 ? { ...full, extraUnsupportedField: true } : full;
        const outputTokens = name === 'review' ? 1000 : 18000;
        return { ok: true, json: async () => ({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }],
          usage: { input_tokens: 40000, output_tokens: outputTokens, total_tokens: 40000 + outputTokens } }) };
      },
    };
    const deadline = Date.now() + 900000;
    const tracked = request => generateFileTaskWithinDeadline({ generate, args: request, deadline, usages });
    const reserve = async () => { reserves++; };
    const checked = await checkFileTaskStructure({ generate: tracked, args, mode: 'next', scope: [prior], minutes: null, reserve, deadline });
    const final = await checkFileTaskCompletion({ value: checked.value, args, generate: tracked, reserve, scope: [prior], minutes: null, deadline });
    assert.deepEqual(final, full);
    assert.deepEqual(calls.map(call => call.name), ['activities', 'activities', 'review', 'editorial_repair', 'review']);
    assert.equal(reserves, 4); assert.equal(usages.length, 5);
    assert.ok(calls[0].bytes <= 150000, 'the original generation fitted the old input policy');
    assert.ok(usages.reduce((sum, usage) => sum + usageCost(usage), 0) <= (reserves + 1) * RESERVATION_PER_CALL);
    t.diagnostic(`${model}: initial ${calls[0].bytes} bytes; structural repair ${calls[1].bytes}; editorial repair ${calls[3].bytes}`);
  }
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

test('completeness repair preserves two minutes for the final review', async t => {
  let clock = 600000;
  t.mock.method(Date, 'now', () => clock);
  const calls = [];
  const result = await completionCall({ deadline: 900000, generate: async args => {
    calls.push(args);
    if (calls.length === 1) { clock += 120000; return { value: { complete: false, issues: ['Discussion is missing.'] } }; }
    if (args.name === 'editorial_repair') { clock += 59000; return { value: generated }; }
    clock += 119000; return { value: { complete: true, issues: [] } };
  } });
  assert.equal(result, generated);
  assert.deepEqual(calls.map(args => args.timeoutMs), [120000, 60000, 120000]);
});

test('an expired completeness check cannot accept a draft or begin another repair', async t => {
  let clock = 1000;
  t.mock.method(Date, 'now', () => clock);
  let calls = 0;
  await assert.rejects(completionCall({ deadline: 61000, generate: async () => {
    calls++; clock = 61000; return { value: { complete: true, issues: [] } };
  } }), error => error.reason === 'timeout');
  assert.equal(calls, 1);
  clock = 1000;
  await assert.rejects(completionCall({ deadline: 61000, generate: async () => {
    calls++; return { value: { complete: false, issues: ['Missing questions.'] } };
  } }), error => error.reason === 'editorial');
  assert.equal(calls, 2, 'insufficient repair plus final-review budget never starts a repair');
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

test('standalone review checks the specific trial defects and carries concrete repairs forward', async () => {
  const { fileTaskCreationContract } = await import('../../functions/ai/file-task-tools.js');
  const contract = fileTaskCreationContract(60);
  const defects = ['The 12 judgement keys repeat an obvious three-answer cycle.', 'The claimed completed trial contradicts the proposed future trial.', 'Example answers are visible before the requested attempt.', 'Manual prompt numbers duplicate native numbering and misidentify the key.', 'A paired speaking timer gives each speaker ten minutes inside a ten-minute stage.', 'A guided example gives away an independent assessment answer by using the identical garden fact.'];
  const calls = [];
  await completionCall({ args: { ...completionArgs, ...contract }, generate: async args => {
    calls.push(args);
    if (args.name === 'editorial_repair') {
      assert.deepEqual(args.input.repair.issues, defects);
      assert.ok(args.instructions.startsWith(contract.instructions), 'repair preserves the standalone generation contract');
      return { value: generated };
    }
    assert.match(args.instructions, /counterevidence from absence/);
    assert.match(args.instructions, /predictable repeated answer cycles/);
    assert.match(args.instructions, /example=true answers being visible immediately/);
    assert.match(args.instructions, /manual numeric prefixes/);
    assert.match(args.instructions, /seconds per speaker, not the duration of the whole stage/);
    assert.match(args.instructions, /full-stage allowance assigned to each speaker as a timing defect/);
    assert.match(args.instructions, /a single shared timer with pairs=false is valid/);
    assert.match(args.instructions, /paraphrasing the identical answer-bearing fact is not a fresh assessment item/);
    assert.match(args.instructions, /concrete blocking defects, not optional improvements/);
    return { value: calls.length === 1 ? { complete: false, issues: defects } : { complete: true, issues: [] } };
  } });
  assert.match(contract.instructions, /redesign statements while keeping their order of evidence/);
  assert.match(contract.instructions, /ordinary question when they must decide before feedback/);
  assert.match(contract.instructions, /omit manual question-number prefixes/);
  assert.match(contract.instructions, /For shared pair discussion or negotiation without separate timed turns, pairs=false provides one shared countdown/);
  const speakingSchema = schema => schema.$defs.importElement.anyOf.find(branch => branch.properties.kind.enum[0] === 'pq-speaking').properties.data.properties.timer;
  assert.match(speakingSchema(contract.schema).description, /seconds PER SPEAKER/i);
  assert.equal(speakingSchema(taskCreationSchema(false)).description, undefined, 'standalone advice does not mutate the shared/manual speaking schema');
  assert.deepEqual(calls.map(args => args.name), ['review', 'editorial_repair', 'review']);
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

test('one structural repair fixes all required open-question answers and explanations using the actual schema bounds', async () => asProvenAll(async () => {
  const { fileTaskCreationContract } = await import('../../functions/ai/file-task-tools.js');
  const { generate } = await import('../../functions/ai/provider.js');
  const { outputValidationDiagnostic } = await import('../../functions/ai/errors.js');
  const { subTasks, ...part } = body;
  const valid = { ...generated, tasks: [{ ...activity, questions: [], subTasks: [
    { ...part, instructions: 'Discuss and justify your view.', inlineElements: [], questions: ['discussion', 'writing'].map(format => ({
      format, acceptedAnswers: [], prompt: 'Which habitat would you prioritise and why?', options: [],
      answer: 'Accept a clear choice supported by relevant reasons and consideration of another view.',
      explanation: 'Assess the relevance of the reasons and the clarity of the justification; opinions may differ.',
    })) },
  ] }] };
  for (const invalid of ['', '   ', null, [], 'x'.repeat(12001)]) {
    for (const finish of invalid === '' ? ['all-fields', 'answer-only'] : ['all-fields']) {
      const broken = structuredClone(valid);
      for (const question of broken.tasks[0].subTasks[0].questions) { question.answer = invalid; question.explanation = invalid; }
      const partial = structuredClone(valid);
      for (const question of partial.tasks[0].subTasks[0].questions) question.explanation = '';
      let calls = 0, reserves = 0;
      const usages = [], diagnostics = [], deadline = Date.now() + 900000;
      const args = { ...fileTaskCreationContract(10), name: 'activities', timeoutMs: 600000,
        input: { mode: 'next', minutes: 10, teacherDirection: 'Include open discussion and writing tasks.', sourceTasks: [], selectedTask: null },
        routingDb: { doc: () => ({ get: async () => ({ exists: true, data: () => ({ routes: { activities: 'deepseek-v4-pro' } }) }) }) },
        deepseekSecretProvider: async () => 'synthetic-test-only', fetchImpl: async (_url, init) => {
          calls++;
          const request = JSON.parse(init.body), input = JSON.parse(request.input);
          assert.match(request.instructions, /requires BOTH answer and explanation/);
          assert.match(request.instructions, /sample response or assessment criteria/);
          if (calls === 2) {
            assert.match(input.repair.issue, /output\.tasks\[0\]\.subTasks\[0\]\.questions\[0\]\.answer/);
            assert.match(input.repair.issue, /JSON string with at least 1 characters after trimming whitespace and at most 12000 characters in total/);
            assert.match(request.instructions, /Check the whole candidate for other violations/);
          }
          const value = calls === 1 ? broken : finish === 'all-fields' ? valid : partial;
          return { ok: true, json: async () => ({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }],
            usage: { input_tokens: 10000, output_tokens: 2000, total_tokens: 12000 } }) };
        },
      };
      const run = () => checkFileTaskStructure({ generate: request => generateFileTaskWithinDeadline({ generate, args: request, deadline, usages, diagnostics }), args,
        mode: 'next', scope: [], minutes: 10, reserve: async () => { reserves++; }, deadline });
      if (finish === 'all-fields') assert.deepEqual((await run()).value, valid);
      else await assert.rejects(run(), error => {
        assert.deepEqual(outputValidationDiagnostic(error), { kind: 'schema', path: 'output.tasks[0].subTasks[0].questions[0].explanation', rule: 'text',
          expected: { type: 'string', minLength: 1, maxLength: 12000, minimumAfterTrim: true } });
        return error.reason === 'output_validation';
      });
      assert.equal(calls, 2); assert.equal(reserves, 1); assert.equal(usages.length, 2);
      assert.deepEqual(diagnostics[0], { kind: 'schema', path: 'output.tasks[0].subTasks[0].questions[0].answer', rule: 'text',
        expected: { type: 'string', minLength: 1, maxLength: 12000, minimumAfterTrim: true } });
      assert.doesNotMatch(JSON.stringify(diagnostics), /habitat|prioritise/);
    }
  }
}));


test('a full structural repair can exceed ninety seconds and still leave its final two-minute review window', async t => {
  let clock = 0;
  t.mock.method(Date, 'now', () => clock);
  const calls = [], usages = [];
  const provider = async args => {
    calls.push(args);
    if (calls.length === 1) { clock = 600000; return { value: { ...generated, tasks: [] }, usage: { inputTokens: 100, outputTokens: 100 } }; }
    if (args.name === 'activities') { clock += 110000; return { value: generated, usage: { inputTokens: 100, outputTokens: 100 } }; }
    clock += 100000; return { value: { complete: true, issues: [] }, usage: { inputTokens: 100, outputTokens: 100 } };
  };
  const tracked = args => generateFileTaskWithinDeadline({ generate: provider, args, deadline: 900000, usages });
  const checked = await checkFileTaskStructure({ generate: tracked, args: { ...completionArgs, timeoutMs: 600000 }, mode: 'next', scope: [], minutes: 10, reserve: async () => {}, deadline: 900000 });
  const accepted = await completionCall({ value: checked.value, generate: tracked, deadline: 900000 });
  assert.equal(accepted, generated);
  assert.deepEqual(calls.map(args => args.timeoutMs), [600000, 180000, 120000]);
  assert.equal(clock, 810000);
  assert.equal(usages.length, 3);
});

test('a structural repair arriving in the reserved review window cannot be accepted', async t => {
  let clock = 0, calls = 0;
  t.mock.method(Date, 'now', () => clock);
  const usages = [];
  const provider = async () => {
    calls++; clock = calls === 1 ? 600000 : 781000;
    return { value: calls === 1 ? { ...generated, tasks: [] } : generated, usage: { inputTokens: 100, outputTokens: 100 } };
  };
  await assert.rejects(checkFileTaskStructure({
    generate: args => generateFileTaskWithinDeadline({ generate: provider, args, deadline: 900000, usages }),
    args: { ...completionArgs, timeoutMs: 600000 }, mode: 'next', scope: [], minutes: 10, reserve: async () => {}, deadline: 900000,
  }), error => error.reason === 'timeout');
  assert.equal(calls, 2); assert.equal(usages.length, 2, 'late responses retain their observed cost');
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
