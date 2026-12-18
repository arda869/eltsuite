import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSuiteScriptRepairRequest, validateSuiteScriptRepairResult, suiteScriptRepair } from '../../functions/ai/suite-script-repair.js';

const source = 'SuiteScript v1\n@bold("Keep these words")';
const request = { requestId: 'repair_1234', scope: 'field', source, problems: ['Line 2: Missing closing parenthesis'], destination: { kind: 'class', classId: 'lesson-class' } };

test('syntax repair accepts bounded text and rejects unsupported scopes and oversized payloads', () => {
  assert.doesNotThrow(() => validateSuiteScriptRepairRequest(request));
  for (const override of [{ source: 'No header' }, { source: 'SuiteScript v1\n' + 'a'.repeat(30000) }, { scope: 'allFiles' }, { destination: { kind: 'class', classId: '../private' } }, { problems: [] }, { problems: ['x'.repeat(801)] }]) {
    assert.throws(() => validateSuiteScriptRepairRequest({ ...request, ...override }));
  }
});

test('syntax repair preserves every authorised file reference including multiplicity', () => {
  const original = 'SuiteScript v1\n@image("ELTSUITE-0001-0002-0003-0018")';
  assert.equal(validateSuiteScriptRepairResult({ source: original + '\n', summary: 'Completed the command.' }, original).source, original + '\n');
  assert.throws(() => validateSuiteScriptRepairResult({ source: original.replace('0018', '0019'), summary: 'Changed a file.' }, original), /file reference/);
  assert.throws(() => validateSuiteScriptRepairResult({ source: original + '\n@image("ELTSUITE-0001-0002-0003-0018")', summary: 'Duplicated a file.' }, original), /file reference/);
});

const snapshot = value => ({ exists: value !== undefined, get: key => value?.[key], data: () => value });
function fakeDb(records) { return { doc: path => ({ get: async () => snapshot(records[path]) }), runTransaction: async () => { throw Error('A denied request must not reserve budget or write a job.'); } }; }

test('syntax repair denies a teacher without Class editing access before billing or generation', async () => {
  const db = fakeDb({ 'users/t': { role: 'teacher' }, 'accounts/t': {}, 'aiPilot/t': { enabled: true }, 'classes/lesson-class': { teacherId: 'someone-else' } });
  await assert.rejects(suiteScriptRepair({ auth: { uid: 't', token: {} }, data: request }, { db, uid: 't', enabled: 'true', model: 'gpt-6.1-sol', generateFn: () => { throw Error('Must not generate'); } }), /teaching access/);
});

test('syntax repair requires ownership of a Lesson file and rejects proxy sessions', async () => {
  const db = fakeDb({ 'users/t': { role: 'teacher' }, 'accounts/t': {}, 'aiPilot/t': { enabled: true }, 'sharedDocs/file-1': { kind: 'lesson', owner: 'other' } });
  await assert.rejects(suiteScriptRepair({ auth: { uid: 't', token: {} }, data: { ...request, destination: { kind: 'file', fileId: 'file-1' } } }, { db, uid: 't', enabled: 'true' }), /own this Lesson file/);
  await assert.rejects(suiteScriptRepair({ auth: { uid: 't', token: { proxyBy: 'admin' } }, data: request }, { db, uid: 't', enabled: 'true' }), /own teacher account/);
});

function workingDb(records) {
  const ref = path => ({ path, get: async () => snapshot(records[path]) });
  const tx = { get: async item => snapshot(records[item.path]), set: (item, value) => { records[item.path] = { ...records[item.path], ...value }; }, create: (item, value) => { records[item.path] = value; }, update: (item, value) => { records[item.path] = { ...records[item.path], ...value }; } };
  return { doc: ref, runTransaction: async run => run(tx) };
}

test('Fix with AI sends only the lines with problems and their context, and returns the whole fixed script', async () => {
  const body = Array.from({ length: 30 }, (_, index) => `Private learner sentence ${index + 2}.`);
  body[14] = '@bold("Keep these words"';
  const source = ['SuiteScript v1', ...body].join('\n');
  const records = { 'users/t': { role: 'teacher' }, 'accounts/t': {}, 'aiPilot/t': { enabled: true }, 'classes/lesson-class': { teacherId: 't' } };
  const sent = [];
  const generateFn = async request => {
    sent.push(request);
    return { value: { segments: request.input.excerpts.map(part => ({ id: part.id, text: part.text.replace('words"', 'words")') })), summary: 'Closed the command.' }, usage: { inputTokens: 10, outputTokens: 10 } };
  };
  const reply = await suiteScriptRepair({ auth: { uid: 't', token: {} }, data: { ...request, requestId: 'repair_excerpt_1', scope: 'task', source, problems: ['Line 16: Unclosed SuiteScript command.'] } }, { db: workingDb(records), uid: 't', enabled: 'true', generateFn });
  assert.equal(sent.length, 1);
  const shown = JSON.stringify(sent[0].input);
  assert.deepEqual(sent[0].input.excerpts.map(part => [part.firstLine, part.lastLine]), [[14, 22]]);
  assert.ok(!shown.includes('SuiteScript v1'), 'The header stays out');
  assert.ok(!shown.includes('sentence 2.') && !shown.includes('sentence 31.'), 'Lines far from the problem stay out');
  assert.equal(reply.status, 'completed');
  assert.equal(reply.suggestion.source, source.replace('words"', 'words")'));
  assert.equal(reply.suggestion.lines, 9);
  assert.deepEqual(reply.suggestion.changes.map(change => change.from), [14]);
  assert.equal(records['aiFeatureUsage/t/days/' + new Date().toISOString().slice(0, 10)].counts.lessonActivities, 1, 'One use is counted');
});

test('Fix with AI needs at least one problem with a line before it charges anything', () => {
  assert.throws(() => validateSuiteScriptRepairRequest({ ...request, problems: ['This view needs @task(…).'] }), /line/);
});
