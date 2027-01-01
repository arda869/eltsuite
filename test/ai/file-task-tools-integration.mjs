// Firestore emulator and a fake AI provider: no paid generation or production writes.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const require = createRequire(new URL('../../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
initializeApp({ projectId: 'demo-file-task-ai' });
const db = getFirestore();
const { fileTaskTools } = await import('../../functions/ai/file-task-tools.js');
const { splitKey } = await import('../../functions/ai/import-question-core.js');
const uid = 'file-ai-owner', fileId = 'file-ai-lesson';
await db.doc(`users/${uid}`).set({ role: 'teacher' });
await db.doc(`accounts/${uid}`).set({});
await db.doc(`aiAgreements/${uid}`).set({ answer: 'yes' });
await db.doc(`aiPilot/${uid}`).set({ enabled: true });
await db.doc(`aiAllowances/${uid}`).set({ limits: { lessonActivities: 100 } });
const file = db.doc(`sharedDocs/${fileId}`);
await file.set({ owner: uid, kind: 'lesson', title: 'Yesterday', standaloneLesson: true });
const content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Yesterday I ' }, { type: 'gap', attrs: { id: 'missing', answers: [] } }, { type: 'text', text: ' home.' }] }] };
await file.collection('tasks').doc('first').set({ kind: 'task', order: 0, title: 'Complete', instructions: 'Use the past tense.', content });
const body = { blocks: [], definitions: [], structures: [], subTasks: [], visuals: [], input: 'Yesterday in the park.', questions: [{ format: 'choice', acceptedAnswers: [], prompt: 'Yesterday I ___ to the park.', options: ['went', 'go'], answer: 'went', explanation: 'Past time.' }] };
const activity = { stageId: 'tool', title: 'Yesterday in the park', format: 'choice', mediaPlan: [], layout: 'stacked', imageLayout: 'row', teacherOnlyInput: '', roles: [], minutes: 10, instructions: 'Choose the correct word.', ...body, inlineElements: [], versions: [], teacherNotes: 'Check the past form.', support: '', challenge: '' };
let generations = 0;
const generateFn = async args => {
  generations++;
  let value;
  assert.ok(['activities', 'task_edit', 'task_keys'].includes(args.name), 'no second reader');
  if (args.name === 'task_edit') value = { summary: 'Clearer title.', changes: [{ path: 'title', before: args.input.sourceTasks[0].title, after: 'A memorable day' }], answers: [] };
  else if (args.name === 'task_keys') value = { entries: [{ taskId: 'first', questionId: 'missing', answerJson: '{"answers":["went"]}', reason: 'Past time.' }], issues: [] };
  else value = { title: 'Yesterday', rationale: 'Past tense practice.', differentiation: 'No class data.', recycling: 'No class data.', tasks: [activity] };
  return { value, usage: { inputTokens: 100, outputTokens: 100 } };
};
const call = (data, user = uid) => fileTaskTools({ auth: { uid: user, token: {} }, data: { fileId, direction: '', ...data } }, { db, uid: user, apiKey: 'test-only', model: 'gpt-6.1-sol', enabled: 'true', generateFn });

const next = await call({ action: 'fileTaskAiDraft', mode: 'next', requestId: 'next' });
assert.equal(next.status, 'completed');
assert.equal(next.result.key.q0_0.correct, 0);
assert.equal((await file.collection('tasks').get()).size, 1, 'drafting leaves the file untouched');
const added = await call({ action: 'fileTaskAiApply', requestId: 'next' });
assert.equal(added.applied, true);
assert.equal((await call({ action: 'fileTaskAiApply', requestId: 'next' })).taskId, added.taskId, 'apply is idempotent');
const loaded = await file.collection('tasks').doc(added.taskId).get();
assert.equal(loaded.get('title'), 'Yesterday in the park');
assert.equal(splitKey(loaded.get('content')).key.q0_0.correct, 0, 'a reloaded file retains the inline question key');
assert.equal(loaded.get('teacherNotes'), undefined, 'teacher notes are absent from member-readable task rows');
assert.match((await file.collection('taskNotes').doc(added.taskId).get()).get('text'), /Check the past form/);

const answers = await call({ action: 'fileTaskAiDraft', mode: 'answers', taskId: 'first', requestId: 'answers' });
assert.equal(answers.result.entries.length, 1);
await call({ action: 'fileTaskAiApply', requestId: 'answers' });
assert.deepEqual(splitKey((await file.collection('tasks').doc('first').get()).get('content')).key.missing.answers, ['went']);

// The teacher's own formatted instruction and notes, beside their plain words.
const formatted = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'formatted' }] }] };
await file.collection('tasks').doc(added.taskId).update({ instrDoc: formatted });
await file.collection('taskNotes').doc(added.taskId).set({ doc: formatted }, { merge: true });
const wordsBefore = (await file.collection('tasks').doc(added.taskId).get()).get('instructions');
const notesBefore = (await file.collection('taskNotes').doc(added.taskId).get()).get('text') ?? '';
const edit = await call({ action: 'fileTaskAiDraft', mode: 'edit', taskId: added.taskId, requestId: 'edit', direction: 'Make the title clearer.' });
assert.equal(edit.result.title, 'A memorable day');
await call({ action: 'fileTaskAiApply', requestId: 'edit' });
assert.equal((await file.collection('tasks').doc(added.taskId).get()).get('title'), 'A memorable day');
const editedTask = await file.collection('tasks').doc(added.taskId).get(), editedNotes = await file.collection('taskNotes').doc(added.taskId).get();
assert.deepEqual(editedTask.get('instrDoc'), editedTask.get('instructions') === wordsBefore ? formatted : null, 'A formatted instruction stays only while its words do');
assert.deepEqual(editedNotes.get('doc'), editedNotes.get('text') === notesBefore ? formatted : undefined, 'Formatted notes stay only while their words do');

const version = await call({ action: 'fileTaskAiDraft', mode: 'differentiate', taskId: 'first', requestId: 'version', variantLabel: 'Supported' });
assert.equal(version.status, 'completed');
const variant = await call({ action: 'fileTaskAiApply', requestId: 'version' });
assert.equal((await file.collection('tasks').doc(variant.taskId).get()).get('title'), 'Supported · Complete');

await call({ action: 'fileTaskAiDraft', mode: 'edit', taskId: added.taskId, requestId: 'stale', direction: 'Change the title.' });
await file.collection('tasks').doc(added.taskId).update({ title: 'Manually changed' });
await assert.rejects(call({ action: 'fileTaskAiApply', requestId: 'stale' }), /changed/);
await assert.rejects(call({ action: 'fileTaskAiDraft', mode: 'next', requestId: 'intruder' }, 'someone-else'), /own this Lesson/);
assert.equal(generations, 5, 'one call each: a new task, answers, an edit, a version and another edit');

const old = await call({ action: 'fileTaskAiDraft', mode: 'next', requestId: 'legacy' });
assert.equal(old.status, 'completed');
await db.doc(`aiPrivate/${uid}/jobs/legacy`).update({ completionChecked: false });
await assert.rejects(call({ action: 'fileTaskAiApply', requestId: 'legacy' }), /older draft/);

const budget = db.doc('aiBudgets/' + new Date().toISOString().slice(0, 7));
const beforeBudget = (await budget.get()).get('committedMicroUsd');
const beforeTasks = (await file.collection('tasks').get()).size;
const incomplete = { ...activity, format: 'reading', input: 'We went to the park and saw the old bridge.', questions: [], teacherNotes: 'The questions have not been supplied.' };
const seen = [];
const failed = await fileTaskTools({ auth: { uid, token: {} }, data: { action: 'fileTaskAiDraft', fileId, requestId: 'incomplete', mode: 'next', direction: 'A reading task with questions.', minutes: 10 } }, {
  db, uid, apiKey: 'test-only', model: 'gpt-6.1-sol', enabled: 'true',
  generateFn: async args => {
    seen.push(args.name);
    return { value: args.name === 'task_edit' ? { piece_1: { questions: [], inlineElements: [] } } : { title: 'Reading', rationale: 'Practice.', differentiation: 'None.', recycling: 'None.', tasks: [incomplete] }, usage: { inputTokens: 100, outputTokens: 100 } };
  }
});
assert.equal(failed.status, 'failed');
assert.equal(failed.failureCode, 'content');
assert.deepEqual(seen, ['activities', 'task_edit'], 'the missing questions are asked for once, by themselves');
assert.equal((await file.collection('tasks').get()).size, beforeTasks);
assert.equal((await call({ action: 'fileTaskAiApply', requestId: 'incomplete' })).status, 'failed');
assert.equal((await budget.get()).get('committedMicroUsd') - beforeBudget, 2400, 'failed drafts still settle every completed provider call');

// Provider success does not make an application-level rejected draft successful.
const { withCosts } = await import('../../functions/costs/callable.js');
const { beginAttempt, settleAttempt } = await import('../../functions/costs/ledger.js');
let chargedAttempt;
const rejectedWithCosts = await withCosts({ db, uid, operationId: 'standalone-failed-draft-costs' }, () => fileTaskTools({ auth: { uid, token: {} }, data: { action: 'fileTaskAiDraft', fileId, requestId: 'cost-failed', mode: 'next', direction: '' } }, {
  db, uid, apiKey: 'test-only', model: 'gpt-6.1-sol', enabled: 'true',
  generateFn: async () => {
    chargedAttempt = await beginAttempt({ provider: 'openai', model: 'gpt-6.1-sol', metadata: { action: 'activities' } });
    await settleAttempt(chargedAttempt, { usage: { textInput: 100, textOutput: 100 }, status: 'success' });
    throw new Error('PRIVATE-CANARY invalid provider result');
  },
}));
assert.equal(rejectedWithCosts.status, 'failed');
assert.equal(rejectedWithCosts.failureCode, 'unknown');
const charged = await chargedAttempt.ref.get();
assert.equal(charged.get('status'), 'success', 'successful transport remains distinct from rejected application result');
assert.ok(charged.get('costMicroUsd') > 0, 'failed draft does not erase actual usage charges');
assert.equal((await db.doc('aiCostGenerations/' + chargedAttempt.generationId).get()).get('status'), 'failed');
assert.equal((await file.collection('tasks').get()).size, beforeTasks);
assert.doesNotMatch(JSON.stringify(rejectedWithCosts), /PRIVATE-CANARY/);

// A size/account failure remains visible after refresh and releases the reserve.
const { GenerationError } = await import('../../functions/ai/errors.js');
for (const reason of ['input_limit', 'credentials']) {
  const beforeFailureBudget = (await budget.get()).get('committedMicroUsd');
  const requestId = 'failure-' + reason;
  const response = await fileTaskTools({ auth: { uid, token: {} }, data: { action: 'fileTaskAiDraft', fileId, requestId, mode: 'next', direction: '' } }, {
    db, uid, apiKey: 'test-only', model: 'gpt-6.1-sol', enabled: 'true',
    generateFn: async () => { const error = new GenerationError(reason); error.message = 'PRIVATE-CANARY'; throw error; }
  });
  assert.equal(response.status, 'failed');
  assert.equal(response.failureCode, reason);
  assert.ok(response.error.includes(new GenerationError(reason).message));
  assert.doesNotMatch(response.error, /PRIVATE-CANARY/);
  assert.deepEqual(await call({ action: 'fileTaskAiStatus', requestId }), response);
  const stored = await db.doc(`aiPrivate/${uid}/jobs/${requestId}`).get();
  assert.equal(stored.get('failureCode'), reason);
  assert.equal(stored.get('reservationReleased'), true);
  assert.equal((await budget.get()).get('committedMicroUsd'), beforeFailureBudget);
  assert.equal((await file.collection('tasks').get()).size, beforeTasks);
}

const automatic = await fileTaskTools({ auth: { uid, token: {} }, data: { action: 'fileTaskAiDraft', fileId, requestId: 'duration', mode: 'next', direction: 'Create a 60 minute task.' } }, {
  db, uid, apiKey: 'test-only', model: 'gpt-6.1-sol', enabled: 'true',
  generateFn: async args => {
    assert.equal(args.input.minutes, null, 'an omitted duration does not silently force ten minutes');
    assert.equal(args.name, 'activities');
    assert.equal(args.timeoutMs, 600000, 'slow standalone creation has a bounded ten-minute initial allowance');
    assert.deepEqual(args.schema.properties.tasks.items.properties.minutes, { type: 'integer', minimum: 1, maximum: 60 });
    return { value: { title: 'Sixty minutes', rationale: 'Practice.', differentiation: 'None.', recycling: 'None.', tasks: [{ ...activity, minutes: 60 }] }, usage: { inputTokens: 100, outputTokens: 100 } };
  }
});
assert.equal(automatic.status, 'completed');
assert.match(automatic.result.notes, /60 minutes/);
await assert.rejects(call({ action: 'fileTaskAiDraft', mode: 'next', requestId: 'invalid-duration', minutes: 0 }), /duration/);

// A schema-rejected complete response still costs money. Capture its verified
// usage exactly once whether the one permitted repair succeeds or also fails.
const { OutputValidationError } = await import('../../functions/ai/errors.js');
const { usageCost, RESERVATION_PER_CALL } = await import('../../functions/ai/budget.js');
const observedUsage = { inputTokens: 100, outputTokens: 200, model: 'deepseek-v4-pro' };
const validationDiagnostic = { kind: 'schema', path: 'output.tasks', rule: 'array' };
for (const outcome of ['schema', 'timeout', 'success']) {
  const before = (await budget.get()).get('committedMicroUsd');
  const requestId = 'schema-repair-' + outcome;
  let calls = 0;
  const question = activity.questions[0], wrong = { ...question, answer: 'nowhere in the options' }, more = [1, 2, 3].map(n => ({ ...question, prompt: `On day ${n} we ___ home.` }));
  const response = await fileTaskTools({ auth: { uid, token: {} }, data: { action: 'fileTaskAiDraft', fileId, requestId, mode: 'next', direction: 'Create a task.' } }, {
    db, uid, apiKey: 'test-only', model: 'gpt-6.1-sol', enabled: 'true',
    generateFn: async args => {
      calls++;
      // A reply that breaks the format somewhere, and has one question only a writer can put right.
      if (calls === 1) throw new OutputValidationError({ usage: observedUsage, diagnostic: validationDiagnostic, candidate: outcome === 'schema' ? { tasks: [], privateText: 'PRIVATE-CANARY' } : { title: 'Yesterday', rationale: 'Practice.', differentiation: 'None.', recycling: 'None.', privateText: 'PRIVATE-CANARY', tasks: [{ ...activity, questions: [...more, wrong] }] } });
      assert.equal(args.name, 'task_edit'); assert.ok(args.timeoutMs >= 1000 && args.timeoutMs <= 90000, 'a short call');
      assert.equal(args.input.pieces.length, 1, 'only the wrong question is asked for again');
      if (outcome === 'timeout') throw new GenerationError('timeout');
      return { value: { piece_1: question }, usage: observedUsage };
    },
  });
  assert.equal(response.status, outcome === 'schema' ? 'failed' : 'completed', outcome);
  assert.equal(calls, outcome === 'schema' ? 1 : 2, 'one writing call and one short one at most');
  assert.equal(response.result?.leftOut, outcome === 'timeout' ? 1 : undefined, 'the teacher is told when a question was left out');
  const paidCalls = outcome === 'success' ? 2 : 1, keptBack = outcome === 'timeout' ? RESERVATION_PER_CALL : 0;
  assert.equal((await budget.get()).get('committedMicroUsd') - before, usageCost(observedUsage) * paidCalls + keptBack);
  const stored = (await db.doc(`aiPrivate/${uid}/jobs/${requestId}`).get()).data();
  assert.deepEqual(stored.validationDiagnostic, validationDiagnostic);
  assert.equal(stored.candidate, undefined);
  assert.doesNotMatch(JSON.stringify(stored), /PRIVATE-CANARY|privateText/);
  assert.equal(response.validationDiagnostic, undefined, 'diagnostics stay in the private job');
  const status = await call({ action: 'fileTaskAiStatus', requestId });
  assert.equal(status.validationDiagnostic, undefined);
  assert.doesNotMatch(JSON.stringify(status), /PRIVATE-CANARY|privateText/);
}

// Duplicate HTTP delivery must reuse a bound job, without a second reservation,
// allowance charge or provider call while the first worker is still running.
const dailyUsage = db.doc(`aiFeatureUsage/${uid}/days/${new Date().toISOString().slice(0, 10)}`);
const countBeforeDuplicate = (await dailyUsage.get()).get('counts.lessonActivities');
let releaseProvider, reportStarted, duplicateCalls = 0;
const holdProvider = new Promise(resolve => { releaseProvider = resolve; });
const providerStarted = new Promise(resolve => { reportStarted = resolve; });
const duplicateRequest = { auth: { uid, token: {} }, data: { action: 'fileTaskAiDraft', fileId, requestId: 'duplicate-delivery', mode: 'next', direction: 'Create a reading task.' } };
const duplicateDeps = { db, uid, apiKey: 'test-only', model: 'gpt-6.1-sol', enabled: 'true' };
const firstDelivery = fileTaskTools(duplicateRequest, { ...duplicateDeps, generateFn: async args => {
  duplicateCalls++;
  if (args.name === 'activities') { reportStarted(); await holdProvider; }
  return generateFn(args);
} });
await providerStarted;
const reservedForFirst = (await budget.get()).get('committedMicroUsd');
const duplicateDelivery = await fileTaskTools(duplicateRequest, { ...duplicateDeps, generateFn: async () => { throw Error('Duplicate provider call'); } });
assert.deepEqual(duplicateDelivery, { status: 'running', requestId: 'duplicate-delivery' });
assert.equal((await budget.get()).get('committedMicroUsd'), reservedForFirst);
assert.equal((await dailyUsage.get()).get('counts.lessonActivities'), countBeforeDuplicate + 1);
releaseProvider();
const firstResult = await firstDelivery;
assert.equal(firstResult.status, 'completed');
assert.equal(duplicateCalls, 1, 'one call for both deliveries');
const budgetAfterFirst = (await budget.get()).get('committedMicroUsd');
assert.deepEqual(await fileTaskTools(duplicateRequest, { ...duplicateDeps, generateFn: async () => { throw Error('Cached result must not call provider'); } }), firstResult);
assert.equal((await budget.get()).get('committedMicroUsd'), budgetAfterFirst);
assert.equal((await dailyUsage.get()).get('counts.lessonActivities'), countBeforeDuplicate + 1);
await assert.rejects(fileTaskTools({ ...duplicateRequest, data: { ...duplicateRequest.data, direction: 'A different task.' } }, duplicateDeps), /brief has changed/);
await db.doc('sharedDocs/another-owned-file').set({ owner: uid, kind: 'lesson', title: 'Other file' });
await assert.rejects(fileTaskTools({ ...duplicateRequest, data: { ...duplicateRequest.data, fileId: 'another-owned-file' } }, duplicateDeps), /brief has changed/);

// Simulate Firestore losing the commit acknowledgement and rerunning the same
// reservation callback after it has already committed. The owning invocation
// must continue, without double charging or leaving its own job stuck running.
const countBeforeRetry = (await dailyUsage.get()).get('counts.lessonActivities');
const budgetBeforeRetry = (await budget.get()).get('committedMicroUsd');
let lostAcknowledgement = false, retryCalls = 0;
const retryDb = {
  doc: path => db.doc(path),
  runTransaction: async work => {
    if (!lostAcknowledgement) {
      lostAcknowledgement = true;
      await db.runTransaction(work);
      return db.runTransaction(work);
    }
    return db.runTransaction(work);
  },
};
const retried = await fileTaskTools({ ...duplicateRequest, data: { ...duplicateRequest.data, requestId: 'lost-commit-ack' } }, {
  ...duplicateDeps, db: retryDb, generateFn: async args => { retryCalls++; return generateFn(args); },
});
assert.equal(retried.status, 'completed');
assert.equal(retryCalls, 1);
assert.equal((await dailyUsage.get()).get('counts.lessonActivities'), countBeforeRetry + 1);
assert.equal((await budget.get()).get('committedMicroUsd') - budgetBeforeRetry, 1200);
assert.equal((await db.doc(`aiPrivate/${uid}/jobs/lost-commit-ack`).get()).get('status'), 'completed');

const savedEditWindow = (await db.doc(`aiPrivate/${uid}/jobs/edit`).get()).data();
assert.equal(savedEditWindow.executionExpiresAtMs - savedEditWindow.executionDeadlineMs, 540000, 'edit retains480s rather than taking the900s creation budget');

// Persisted and legacy execution expiry never erases an unknown reservation.
const { Timestamp } = require('firebase-admin/firestore');
const legacyJob = db.doc(`aiPrivate/${uid}/jobs/expired-legacy`);
await legacyJob.set({ action: 'fileTaskAiDraft', fileId, status: 'running', reserved: RESERVATION_PER_CALL, createdAt: Timestamp.fromMillis(Date.now() - 1020001) });
await budget.update({ committedMicroUsd: (await budget.get()).get('committedMicroUsd') + RESERVATION_PER_CALL });
const beforeExpiry = (await budget.get()).get('committedMicroUsd');
const expiredStatus = await call({ action: 'fileTaskAiStatus', requestId: 'expired-legacy' });
assert.equal(expiredStatus.status, 'failed'); assert.equal(expiredStatus.failureCode, 'timeout');
assert.equal((await budget.get()).get('committedMicroUsd'), beforeExpiry);
assert.equal((await legacyJob.get()).get('reservationReleased'), false);
assert.equal((await legacyJob.get()).get('retainedReservationMicroUsd'), RESERVATION_PER_CALL);
await db.doc(`aiPrivate/${uid}/jobs/undated-legacy`).set({ action: 'fileTaskAiDraft', fileId, status: 'running', reserved: 0 });
assert.equal((await call({ action: 'fileTaskAiStatus', requestId: 'undated-legacy' })).status, 'running');
await db.doc(`aiPrivate/${uid}/jobs/duplicate-delivery`).update({ executionExpiresAtMs: 1 });
assert.equal((await call({ action: 'fileTaskAiStatus', requestId: 'duplicate-delivery' })).status, 'completed', 'execution expiry never expires a completed draft');

// A polling invocation expires a live worker during its short second call. A late successful
// reply cannot publish, and an unknown reply retains only that call's reserve.
for (const lateOutcome of ['known', 'unknown']) {
  const before = (await budget.get()).get('committedMicroUsd');
  const requestId = 'expiry-race-' + lateOutcome;
  const jobRef = db.doc(`aiPrivate/${uid}/jobs/${requestId}`);
  let started, release;
  const pending = new Promise(resolve => { release = resolve; });
  const reviewing = new Promise(resolve => { started = resolve; });
  const request = { auth: { uid, token: {} }, data: { action: 'fileTaskAiDraft', fileId, requestId, mode: 'next', direction: 'Create a task.' } };
  const worker = fileTaskTools(request, { ...duplicateDeps, generateFn: async args => {
    if (args.name === 'activities') return { value: { title: 'Yesterday', rationale: 'Practice.', differentiation: 'None.', recycling: 'None.', tasks: [{ ...activity, questions: [{ ...activity.questions[0], answer: 'elsewhere' }] }] }, usage: { inputTokens: 100, outputTokens: 100 } };
    started(); await pending;
    if (lateOutcome === 'unknown') throw new GenerationError('timeout');
    return { value: { piece_1: activity.questions[0] }, usage: { inputTokens: 100, outputTokens: 100 } };
  } });
  await reviewing;
  const running = (await jobRef.get()).data();
  assert.ok(Number.isSafeInteger(running.executionDeadlineMs));
  assert.equal(running.executionExpiresAtMs - running.executionDeadlineMs, 120000, 'creation expires only after its900s budget and120s safety margin');
  await jobRef.update({ executionExpiresAtMs: Date.now() - 1 });
  const reservedBalance = (await budget.get()).get('committedMicroUsd');
  const expired = await call({ action: 'fileTaskAiStatus', requestId });
  assert.equal(expired.status, 'failed'); assert.equal(expired.failureCode, 'timeout');
  assert.equal((await budget.get()).get('committedMicroUsd'), reservedBalance);
  const duplicateExpired = await fileTaskTools(request, { ...duplicateDeps, generateFn: async () => { throw Error('Must not restart an expired job'); } });
  assert.equal(duplicateExpired.status, 'failed'); assert.equal(duplicateExpired.failureCode, 'timeout');
  assert.equal((await budget.get()).get('committedMicroUsd'), reservedBalance);
  release();
  const late = await worker;
  assert.equal(late.status, 'failed'); assert.equal(late.failureCode, 'timeout');
  const finished = (await jobRef.get()).data();
  assert.equal(finished.status, 'failed'); assert.equal(finished.resultJson, undefined);
  assert.equal(finished.lateUsageSettled, true);
  const retained = lateOutcome === 'known' ? 0 : RESERVATION_PER_CALL;
  assert.equal(finished.retainedReservationMicroUsd, retained);
  assert.equal(finished.reservationReleased, retained === 0);
  assert.equal((await budget.get()).get('committedMicroUsd') - before, retained + (lateOutcome === 'known' ? 2400 : 1200));
  const settledBalance = (await budget.get()).get('committedMicroUsd');
  await call({ action: 'fileTaskAiStatus', requestId });
  assert.equal((await budget.get()).get('committedMicroUsd'), settledBalance, 'repeated expiry polling does not settle twice');
}

// A completed transaction can commit and then throw instead of retrying its
// callback. Recover its saved result without double settlement or a failed cost.
const beforeLostAck = (await budget.get()).get('committedMicroUsd');
const ackJob = db.doc(`aiPrivate/${uid}/jobs/completed-lost-ack`);
let completionAckLost = false, ackAttempt;
const ackDb = { doc: path => db.doc(path), runTransaction: async work => {
  const result = await db.runTransaction(work);
  if (!completionAckLost && (await ackJob.get()).get('status') === 'completed') {
    completionAckLost = true;
    throw Error('PRIVATE-CANARY lost completed commit acknowledgement');
  }
  return result;
} };
const ackResult = await withCosts({ db, uid, operationId: 'completed-lost-ack-costs' }, () => fileTaskTools({ auth: { uid, token: {} }, data: { action: 'fileTaskAiDraft', fileId, requestId: 'completed-lost-ack', mode: 'next', direction: 'Create a task.' } }, {
  ...duplicateDeps, db: ackDb, generateFn: async args => {
    ackAttempt = await beginAttempt({ provider: 'openai', model: 'gpt-6.1-sol', metadata: { action: args.name } });
    await settleAttempt(ackAttempt, { usage: { textInput: 100, textOutput: 100 } });
    return generateFn(args);
  },
}));
assert.equal(completionAckLost, true); assert.equal(ackResult.status, 'completed');
assert.equal((await ackJob.get()).get('status'), 'completed');
assert.equal((await budget.get()).get('committedMicroUsd') - beforeLostAck, 1200);
assert.equal((await db.doc('aiCostGenerations/' + ackAttempt.generationId).get()).get('status'), 'success');
assert.doesNotMatch(JSON.stringify((await ackJob.get()).data()), /PRIVATE-CANARY/);

// Several tasks from one request: one call, added in order in one step, and each with its own key and notes.
const three = ['First', 'Second', 'Third'].map(title => ({ ...activity, title })), manyCalls = [];
const several = await fileTaskTools({ auth: { uid, token: {} }, data: { action: 'fileTaskAiDraft', fileId, requestId: 'several', mode: 'next', direction: 'Reading, then grammar, then speaking.', howMany: 3, taskFor: 'grammar', level: 'B2', grouping: 'Individual' } }, { ...duplicateDeps, generateFn: async args => {
  manyCalls.push(args.name); assert.match(args.input.teacherDirection, /then speaking\.[\s\S]*Individual/); assert.deepEqual([args.schema.properties.tasks.minItems, args.schema.properties.tasks.maxItems, args.input.howMany, args.input.level, args.input.taskFor], [3, 3, 3, 'B2', 'grammar']);
  return { value: { title: 'Three', rationale: 'Practice.', differentiation: 'None.', recycling: 'None.', tasks: three }, usage: { inputTokens: 100, outputTokens: 100 } };
} });
assert.deepEqual([several.result.title, ...several.result.more.map(task => task.title), manyCalls.length], ['First', 'Second', 'Third', 1]);
const lastOrder = (await file.collection('tasks').orderBy('order').get()).docs.at(-1).get('order');
const addedAll = await call({ action: 'fileTaskAiApply', requestId: 'several' });
assert.equal(addedAll.taskIds.length, 3); assert.deepEqual((await call({ action: 'fileTaskAiApply', requestId: 'several' })).taskIds, addedAll.taskIds, 'adding again adds nothing');
for (const [i, id] of addedAll.taskIds.entries()) {
  const row = await file.collection('tasks').doc(id).get(); assert.deepEqual([row.get('title'), row.get('order')], [three[i].title, lastOrder + 1 + i]); assert.equal(splitKey(row.get('content')).key.q0_0.correct, 0);
  assert.match((await file.collection('taskNotes').doc(id).get()).get('text'), /Check the past form/);
}
// Say what should change: the last draft goes along, from the job that made it.
let changed; await fileTaskTools({ auth: { uid, token: {} }, data: { action: 'fileTaskAiDraft', fileId, requestId: 'several-again', mode: 'next', direction: 'Make the second one easier.', basedOn: 'several' } }, { ...duplicateDeps, generateFn: async args => { changed = args; return { value: { title: 'Three', rationale: 'Practice.', differentiation: 'None.', recycling: 'None.', tasks: three }, usage: { inputTokens: 100, outputTokens: 100 } }; } });
assert.deepEqual(changed.input.previousDraft.map(task => task.title), ['First', 'Second', 'Third']); assert.match(changed.instructions, /previousDraft/);
// A task the teacher left out stays out.
await assert.rejects(call({ action: 'fileTaskAiApply', requestId: 'several-again', leaveOut: [0, 1, 2] }), /at least one/);
const some = await call({ action: 'fileTaskAiApply', requestId: 'several-again', leaveOut: [1] });
assert.deepEqual(await Promise.all(some.taskIds.map(async id => (await file.collection('tasks').doc(id).get()).get('title'))), ['First', 'Third']);
await assert.rejects(call({ action: 'fileTaskAiDraft', mode: 'next', requestId: 'lost-draft', basedOn: 'nothing-here' }), /find this draft/);
for (const wrongRequest of [{ howMany: 5 }, { howMany: 0 }, { taskFor: 'anything' }, { level: 'D1' }]) await assert.rejects(call({ action: 'fileTaskAiDraft', mode: 'next', requestId: 'wrong', ...wrongRequest }));

// In the lesson itself (src/lessons/taskHelp.ts): one call each, and the page puts it in.
await file.collection('tasks').doc('place').set({ kind: 'task', title: 'New task', instructions: '', content: { type: 'doc', content: [{ type: 'paragraph' }] }, order: 900 });
await file.collection('tasks').doc('talk').set({ kind: 'task', title: 'My weekend', instructions: 'Tell your partnr about a weekend.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Where did you go?' }] }] }, order: 901 });
const inPlace = async (data, value) => { const sent = []; const reply = await fileTaskTools({ auth: { uid, token: {} }, data: { action: 'fileTaskAiDraft', fileId, direction: '', variantLabel: 'Supported', ...data } }, { ...duplicateDeps, generateFn: async args => { sent.push(args); return { value, usage: { inputTokens: 100, outputTokens: 100 } }; } }); assert.equal(reply.status, 'completed', reply.error); assert.equal(sent.length, 1, data.requestId + ' is one call'); await assert.rejects(call({ action: 'fileTaskAiApply', requestId: data.requestId }), /Keep this change/); return { reply, sent: sent[0] }; };
const oneIdea = { title: 'One', rationale: 'Practice.', differentiation: 'None.', recycling: 'None.', tasks: [{ ...activity, title: 'Idea' }] };
const idea = await inPlace({ taskId: 'place', mode: 'next', requestId: 'idea', direction: 'Matching. Six words.', inPlace: true, howMany: 1 }, oneIdea);
assert.equal(idea.sent.name, 'activities'); assert.equal(idea.sent.schema.properties.tasks.maxItems, 1); assert.equal(idea.sent.input.sourceTasks.at(-1).title, 'My weekend'); assert.equal(idea.sent.input.sourceTasks.at(-1).where, 'after'); assert.match(idea.sent.instructions, /PLACE: sourceTasks/);
assert.deepEqual((await inPlace({ taskId: 'place', mode: 'next', requestId: 'idea-2', direction: 'Easier.', inPlace: true, basedOn: 'idea' }, oneIdea)).sent.input.previousDraft.map(task => task.title), ['Idea']);
assert.equal((await inPlace({ taskId: 'talk', mode: 'check', requestId: 'check' }, { fixes: [{ path: 'instructions', find: 'partnr', put: 'partner', why: 'Spelling' }], remarks: [] })).reply.result.help.to.instructions, 'Tell your partner about a weekend.');
assert.match(JSON.stringify((await inPlace({ taskId: 'talk', mode: 'finish', requestId: 'finish' }, { texts: [], add: [{ kind: 'text', instead: '', prompt: '', data: { text: 'Who were you with?' } }] })).reply.result.help.to.content), /Who were you with/);
await assert.rejects(call({ action: 'fileTaskAiDraft', taskId: 'talk', mode: 'finish', requestId: 'mixed', direction: 'More.', basedOn: 'check' }), /find this draft/);

console.log('PASS standalone AI: owner gate, optional blank direction, review before apply, reloadable inline key, answers, edit, differentiation, stale draft and idempotency (fake provider).');
