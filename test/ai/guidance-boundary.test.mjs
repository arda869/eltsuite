import test from 'node:test';
import assert from 'node:assert/strict';
import { assertNoPrivateKnowledge } from '../../functions/ai/guidance-boundary.js';
import { GenerationError, describeFailure } from '../../functions/ai/errors.js';
import { createRequire } from 'node:module';
import { generate } from '../../functions/ai/provider.js';
import { captureOn, captureRequest } from '../../functions/ai/capture.js';

const privateValue = 'PRIVATE-RESEARCH-CANARY-68723';
const privateKeys = [
  'knowledgeHub', 'referenceKnowledgeHub', 'privateKnowledge',
  'knowledgeHubSources', 'knowledgeHubMetadata', 'knowledgeHubProvenance',
  'privateKnowledgeSources', 'privateKnowledgeMetadata',
  'researchDossier', 'sourceDossier', 'sourceBooks', 'sourceBookTitles',
  'sourceBibliography', 'sourceProvenance', 'sourceAudit',
  'trainingCorpus', 'trainingBibliography',
];

test('private research containers fail closed at any depth, including empty containers', () => {
  for (const key of privateKeys) for (const value of [privateValue, null, [], {}]) {
    const input = { approvedPlan: { stages: [{ material: { [key]: value } }] } };
    const before = structuredClone(input);
    assert.throws(() => assertNoPrivateKnowledge(input), error => {
      assert.ok(error instanceof GenerationError);
      assert.equal(error.reason, 'guidance_privacy');
      assert.equal(JSON.stringify({ message: error.message, ...error }).includes(privateValue), false);
      assert.equal(JSON.stringify(describeFailure(error, 'plan')).includes(privateValue), false);
      return true;
    });
    assert.deepEqual(input, before, 'rejection must not silently strip part of the request');
  }
});

test('private-container keys tolerate case, separator and compatibility spelling variants', () => {
  for (const key of ['Knowledge_Hub', 'KNOWLEDGE-HUB', 'Knowledge Hub', 'knowledge.hub', 'Source_Bibliography', 'SOURCE-PROVENANCE', 'ｋｎｏｗｌｅｄｇｅＨｕｂ']) {
    assert.throws(() => assertNoPrivateKnowledge({ nested: [{ [key]: privateValue }] }), error => error.reason === 'guidance_privacy');
  }
});

test('teacher material, selected references and licensed public attribution stay unchanged', () => {
  const input = {
    brief: { objectives: 'Compare two journeys.', context: 'Adults in pairs.' },
    trainingProfile: { programme: 'Teacher development' },
    sourceTasks: [{ title: 'Teacher-selected text', content: { type: 'doc', content: [{ text: 'Research dossier is a phrase in this reading.' }] } }],
    sourceEvidence: [{ title: 'Public factual source', url: 'https://en.wikipedia.org/wiki/Train', extract: 'Teacher-selected factual context.' }],
    sourceAttributions: [{ title: 'Public photograph', url: 'https://commons.wikimedia.org/wiki/File:Example.jpg', licence: 'CC BY 4.0' }],
    sourceIds: ['teacher-material-1'],
    reference: { title: 'Teacher-selected reading', authors: [{ first: 'Example', last: 'Author' }], publisher: 'A publisher', url: 'https://example.org/reading' },
    teacherNotes: 'Use this teacher-selected reference during feedback.',
  };
  const before = structuredClone(input);
  assert.doesNotThrow(() => assertNoPrivateKnowledge(input));
  assert.deepEqual(input, before);
});

test('repeated objects and cycles do not hide nested private containers or hang traversal', () => {
  const shared = { text: 'A teacher-written note.' };
  const input = { first: shared, second: shared };
  input.self = input;
  assert.doesNotThrow(() => assertNoPrivateKnowledge(input));
  shared.details = { sourceAudit: privateValue };
  assert.throws(() => assertNoPrivateKnowledge(input), error => error.reason === 'guidance_privacy');
});

test('all routed providers reject private research before routing, credentials, capture or transport', async t => {
  const require = createRequire(new URL('../../functions/package.json', import.meta.url));
  const { initializeApp, getApps, deleteApp } = require('firebase-admin/app');
  const { getFirestore } = require('firebase-admin/firestore');
  const createdApp = getApps().length ? null : initializeApp({ projectId: 'privacy-test-project' });
  const events = [], db = getFirestore();
  // Capture uses the default Admin Firestore instance, independently of routingDb.
  // Intercept its write boundary so even an accidental capture cannot use a network.
  t.mock.method(db, 'collection', path => {
    events.push('capture:' + path);
    return { doc: () => ({ set: async () => {}, collection: () => ({ doc: () => ({ set: async () => {} }) }) }) };
  });
  t.mock.method(globalThis, 'fetch', async () => { events.push('global-fetch'); throw Error('Unexpected external request'); });
  const previousCapture = process.env.ELT_AI_CAPTURE, previousRate = process.env.ELT_AI_CAPTURE_RATE;
  process.env.ELT_AI_CAPTURE = 'on'; process.env.ELT_AI_CAPTURE_RATE = '1';
  t.after(async () => {
    if (previousCapture === undefined) delete process.env.ELT_AI_CAPTURE; else process.env.ELT_AI_CAPTURE = previousCapture;
    if (previousRate === undefined) delete process.env.ELT_AI_CAPTURE_RATE; else process.env.ELT_AI_CAPTURE_RATE = previousRate;
    if (createdApp) await deleteApp(createdApp);
  });
  assert.equal(captureOn(), true);
  await captureRequest('guidance-boundary-control', { model: 'gpt-6.2-sol', instructions: 'Synthetic control.', input: '{}' });
  assert.deepEqual(events, ['capture:aiCaptures'], 'the capture write interceptor must be active');
  events.length = 0;
  const forbidden = kind => async () => { events.push(kind); throw Error('Unexpected ' + kind); };
  const schema = { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } };
  for (const model of ['gpt-6.2-sol', 'gemini-3-flash-preview', 'deepseek-v4-pro', 'claude-sonnet-5-5']) {
    const input = { nested: [{ knowledgeHub: { title: privateValue, authors: [privateValue], url: 'https://example.invalid/private' } }], padding: 'x'.repeat(130000) };
    await assert.rejects(generate({
      name: 'plan', model, schema, input, forceTokenCount: true,
      routingDb: { doc() { events.push('routing'); throw Error('Unexpected routing read'); } },
      googleProject: 'privacy-test-project', googleTokenProvider: forbidden('google-token'),
      openaiSecretProvider: forbidden('openai-secret'), deepseekSecretProvider: forbidden('deepseek-secret'), anthropicSecretProvider: forbidden('anthropic-secret'),
      fetchImpl: forbidden('provider-fetch'),
    }), error => error.reason === 'guidance_privacy' && !JSON.stringify({ message: error.message, ...error }).includes(privateValue));
    assert.deepEqual(events, [], model + ' must reject before any operational access or capture');
  }
});
