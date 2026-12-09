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
