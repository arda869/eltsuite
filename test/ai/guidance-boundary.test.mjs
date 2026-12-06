import test from 'node:test';
import assert from 'node:assert/strict';
import { assertNoPrivateKnowledge } from '../../functions/ai/guidance-boundary.js';
import { GenerationError, describeFailure } from '../../functions/ai/errors.js';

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
