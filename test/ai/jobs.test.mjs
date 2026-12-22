import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbandonedJob, RUNNING_JOB_MAX_AGE_MS, requestFingerprints } from '../../functions/ai/jobs.js';
test('an interrupted job becomes recoverable only after the callable limit plus grace', () => {
  const start = 1_000_000;
  for (const elapsed of [0, 180000, 420000, RUNNING_JOB_MAX_AGE_MS - 1]) assert.equal(isAbandonedJob('running', start, start + elapsed), false);
  assert.equal(isAbandonedJob('running', start, start + RUNNING_JOB_MAX_AGE_MS), true);
  assert.equal(isAbandonedJob('running', start, start + 86400000), true);
});
test('completed jobs remain idempotent and missing or future timestamps fail closed', () => {
  for (const status of ['completed', 'failed', undefined]) assert.equal(isAbandonedJob(status, 1000, 1_000_000), false);
  for (const stamp of [undefined, null, NaN, Infinity, '1000', 0, -1, 2_000_000]) assert.equal(isAbandonedJob('running', stamp, 1_000_000), false);
});
// The lesson assistant's fingerprint, as it was made before exams became self-practice: the type as it was sent.
const sent = { classId: 'class1', action: 'outline', brief: { topic: 'Travel', objectives: 'Compare two trips.', level: 'B1', duration: 60 } };
const fingerprintFor = creationType => createHash('sha256').update(JSON.stringify({ classId: sent.classId, action: sent.action, brief: sent.brief, creationType, useEvidence: false, useLearnerMemories: false, memoryIds: [] })).digest('hex');
const before = type => fingerprintFor(['lesson', 'exam', 'homework', 'practice'].includes(type) ? type : 'lesson');
test('a job started as an exam before exams became self-practice still matches the same request', () => {
  const again = requestFingerprints('exam', fingerprintFor);
  assert.ok(again.includes(before('exam')), 'the job started before is found');
  assert.equal(again[0], fingerprintFor('practice'), 'a new job keeps the self-practice form');
  assert.ok(again.includes(again[0]), 'and the same request finds that job too');
  assert.equal(again.length, 2);
});
test('every other request matches only its own job, as before', () => {
  for (const type of ['lesson', 'homework', 'practice', undefined, 'anything']) assert.deepEqual(requestFingerprints(type, fingerprintFor), [before(type)], String(type));
  assert.ok(!requestFingerprints('practice', fingerprintFor).includes(before('exam')), 'self-practice does not pick up an exam job');
  assert.ok(!requestFingerprints('lesson', fingerprintFor).includes(before('exam')));
  const changed = type => fingerprintFor(type).replace(/^./, c => c === '0' ? '1' : '0');
  assert.ok(!requestFingerprints('exam', changed).includes(before('exam')), 'a changed brief still needs a new request');
});
test('the lesson assistant compares a saved job with both forms and keeps the first for a new job', () => {
  const source = readFileSync(new URL('../../functions/ai/assistant.js', import.meta.url), 'utf8');
  assert.match(source, /const fingerprintFor = creationType => createHash\('sha256'\)\.update\(JSON\.stringify\(\{ classId: d\.classId, action: d\.action, brief, creationType, /);
  assert.match(source, /const fingerprints = requestFingerprints\(d\.creationType, fingerprintFor\), fingerprint = fingerprints\[0\];/);
  assert.match(source, /if \(!fingerprints\.includes\(j\.get\('fingerprint'\)\)\) fail\('Use a new request for a changed brief\.'\);/);
  assert.doesNotMatch(source, /j\.get\('fingerprint'\) !== fingerprint/);
});
