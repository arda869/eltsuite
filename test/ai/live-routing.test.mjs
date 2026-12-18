import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_ACTIONS, AI_ACTION_GROUPS, TEXT_ACTIONS, MEDIA_ACTIONS, ALL_MODELS, JOB_MODEL, TEXT_MODELS, modelFor, mediaModelFor } from '../../functions/ai/models.js';
import { liveModelFor, liveMediaModelFor, LIVE_ROUTING_DOCUMENT } from '../../functions/ai/live-routing.js';
import { generate } from '../../functions/ai/provider.js';
import { MAX_INPUT_TOKENS, MAX_OUTPUT_TOKENS, RESERVATION_PER_CALL, modelInputLimit, modelOutputLimit, usageCost } from '../../functions/ai/budget.js';

const gemini = 'gemini-3-flash-preview', deepseek = 'deepseek-v4.1-flash-1017-maas';
const schema = { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } };
const cloudResponse = { choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }], usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 } };
const openaiResponse = { status: 'completed', output: [{ content: [{ type: 'output_text', text: '{"ok":true}' }] }], usage: { input_tokens: 100, output_tokens: 20 } };
function dbWith(getData) { return { doc(path) { assert.equal(path, LIVE_ROUTING_DOCUMENT); return { async get() { const data = getData(); return { exists: data !== null, data: () => data }; } }; } }; }

test('every registered action has an explicit default and compatible model choices', () => {
  assert.equal(TEXT_ACTIONS.length, 31); // one more: flashcard drafts
  assert.equal(MEDIA_ACTIONS.length, 14);
  assert.equal(AI_ACTIONS.length, 45);
  assert.deepEqual(TEXT_ACTIONS.map(action => action.id).sort(), Object.keys(JOB_MODEL).sort());
  for (const action of TEXT_ACTIONS) {
    assert.equal(action.defaultModel, JOB_MODEL[action.id]);
    assert.ok(AI_ACTION_GROUPS.some(group => group.id === action.group));
    assert.ok(action.models.includes(action.defaultModel));
    // Task jobs offer only models that passed the side-by-side test; none has yet.
    if (action.gated) assert.deepEqual(action.models, [action.defaultModel], action.id);
    else assert.ok(action.models.includes(gemini));
  }
  assert.ok(!AI_ACTIONS.find(action => action.id === 'importPictureCheck').models.includes(deepseek));
  assert.ok(AI_ACTIONS.find(action => action.id === 'teaching_coach').models.includes(deepseek));
});

test('saved routes override caller models only for known actions and allowed combinations', () => {
  assert.equal(modelFor('plan', 'gpt-6.1-terra'), 'gpt-6.1-sol');
  assert.equal(modelFor('plan', 'gpt-6.1-sol', { plan: gemini }), gemini);
  assert.equal(modelFor('new-local-experiment', 'gpt-6.1-terra', { 'new-local-experiment': gemini }), 'gpt-6.1-terra');
  for (const saved of ['external-model', null, '__proto__', {}]) assert.throws(() => modelFor('plan', null, { plan: saved }));
  assert.throws(() => modelFor('rebuild', null, { rebuild: deepseek }));
  assert.throws(() => modelFor('new-local-experiment', '__proto__'));
});

test('live routing uses missing-document defaults, sees consecutive saves, and fails closed on read errors', async () => {
  let data = null;
  const db = dbWith(() => data);
  assert.equal(await liveModelFor('plan', undefined, { db }), 'gpt-6.1-sol');
  data = { routes: { plan: gemini } };
  assert.equal(await liveModelFor('plan', undefined, { db }), gemini);
  data = { routes: { plan: 'gpt-6.1-terra' } };
  assert.equal(await liveModelFor('plan', undefined, { db }), 'gpt-6.1-terra');
  data = { routes: { plan: 'unregistered' } };
  await assert.rejects(liveModelFor('plan', undefined, { db }), error => error.reason === 'provider');
  await assert.rejects(liveModelFor('plan', undefined, { db: { doc() { throw Error('private database details'); } } }), error => error.reason === 'provider' && !error.message.includes('private'));
});

test('generate consumes each saved provider choice and preserves schema, prompts and output caps', async () => {
  for (const model of ['gpt-6.1-terra', gemini, deepseek, 'gemini-3.1-pro-preview', 'deepseek-v4.1-flash-maas']) {
    const calls = [];
    const result = await generate({
      name: 'plan', model: 'gpt-6.1-sol', apiKey: 'openai-key-test', schema, input: { approvedOutline: { id: 'first' } }, maxOutputTokens: 999999,
      routingDb: dbWith(() => ({ routes: { plan: model } })), googleProject: 'test-project', googleTokenProvider: async () => 'cloud-token-test',
      fetchImpl: async (url, options) => { calls.push({ url, options, body: JSON.parse(options.body) }); return { ok: true, json: async () => model === 'gpt-6.1-terra' ? openaiResponse : cloudResponse }; },
    });
    assert.deepEqual(result, { value: { ok: true }, usage: { inputTokens: 100, outputTokens: 20, ...(model === 'gemini-3.1-pro-preview' ? { model } : {}) } });
    assert.equal(calls.length, 1);
    const { url, body, options } = calls[0];
    assert.deepEqual(options.costMetadata, { action: 'plan', thinkingLevel: TEXT_MODELS[model].defaultReasoningEffort });
    assert.equal(Object.hasOwn(body, 'costMetadata'), false);
    if (model === 'gpt-6.1-terra') {
      assert.equal(body.model, model); assert.equal(body.max_output_tokens, MAX_OUTPUT_TOKENS);
      assert.equal(options.headers.Authorization, 'Bearer openai-key-test');
      assert.match(body.instructions, /Preserve every stage ID/);
      assert.match(url, /api.openai.com\/v1\/responses$/);
    } else {
      assert.equal(body.model, TEXT_MODELS[model].requestModel); assert.equal(body.max_tokens, modelOutputLimit(model));
      assert.equal(options.headers.Authorization, 'Bearer cloud-token-test');
      assert.match(body.messages[0].content, /Preserve every stage ID/);
      assert.deepEqual(body.response_format.json_schema.schema, schema);
      assert.match(url, /^https:\/\/aiplatform.googleapis.com\/v1\/projects\/test-project\/locations\/global\/endpoints\/openapi\/chat\/completions$/);
    }
  }
});

test('all registered rates remain covered by the existing conservative allowance', () => {
  assert.equal(RESERVATION_PER_CALL, 440000);
  for (const [id, model] of Object.entries(TEXT_MODELS)) {
    assert.ok(model.input * modelInputLimit(id) + model.output * modelOutputLimit(id) <= RESERVATION_PER_CALL);
    assert.ok(model.cachedInput <= model.input);
  }
  assert.equal(usageCost({ inputTokens: MAX_INPUT_TOKENS, outputTokens: MAX_OUTPUT_TOKENS }), RESERVATION_PER_CALL);
  assert.equal(modelOutputLimit('gemini-3.1-pro-preview'), 20000);
  assert.equal(usageCost({ model: 'gemini-3.1-pro-preview', inputTokens: 100000, outputTokens: 20000 }), RESERVATION_PER_CALL);
  assert.throws(() => usageCost({ model: 'gemini-3.1-pro-preview', inputTokens: 100000, outputTokens: 20001 }));
});

test('media actions keep compatible provider choices and their deployed defaults', async () => {
  for (const action of MEDIA_ACTIONS) {
    assert.equal(mediaModelFor(action.id), action.defaultModel);
    assert.ok(action.models.includes(action.defaultModel));
    for (const id of action.models) assert.equal(ALL_MODELS[id].modality, action.modality);
  }
  const db = dbWith(() => ({ routes: { designer_image: 'gemini-3.1-flash-image', recording_speech: 'eleven_v4' } }));
  assert.equal(await liveMediaModelFor('designer_image', 'gpt-image-2.5-sunburst', { db }), 'gemini-3.1-flash-image');
  assert.equal(await liveMediaModelFor('recording_speech', 'gpt-realtime-2.1-mini', { db }), 'eleven_v4');
  assert.throws(() => mediaModelFor('designer_image', null, { designer_image: 'scribe_v3' }));
  assert.throws(() => mediaModelFor('plan', 'gpt-6.1-sol'));
  assert.throws(() => mediaModelFor('recording_speech', null, { recording_speech: null }));
  assert.equal(Object.values(TEXT_MODELS).filter(model => model.family === 'DeepSeek' && model.provider === 'Google Cloud').length, 2);
  assert.equal(Object.values(TEXT_MODELS).filter(model => model.family === 'DeepSeek' && model.provider === 'DeepSeek').length, 2);
});
