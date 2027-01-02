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
  assert.equal(TEXT_ACTIONS.length, 44); // the newest: replies in the Cantonese page; two fewer: the retired teaching coach and Help; more: Fast and messy scripts, Schwa’s answers, lesson plan suggestions, chosen conversation feedback, writing feedback, pronunciation wording, choosing a task’s Interaction, a survey in another language, survey answers in the teacher’s language, misheard words in voice notes, Cantonese phrases
  assert.equal(MEDIA_ACTIONS.length, 14);
  assert.equal(AI_ACTIONS.length, 58);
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
  assert.ok(AI_ACTIONS.find(action => action.id === 'teaching_dialogue').models.includes(deepseek));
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
  const db = dbWith(() => ({ routes: { brief_image: 'gemini-3.1-flash-image', recording_speech: 'eleven_v4' } }));
  assert.equal(await liveMediaModelFor('brief_image', 'gpt-image-2.5-sunburst', { db }), 'gemini-3.1-flash-image');
  assert.equal(await liveMediaModelFor('recording_speech', 'gpt-realtime-2.1-mini', { db }), 'eleven_v4');
  assert.throws(() => mediaModelFor('brief_image', null, { brief_image: 'scribe_v3' }));
  assert.throws(() => mediaModelFor('plan', 'gpt-6.1-sol'));
  assert.throws(() => mediaModelFor('recording_speech', null, { recording_speech: null }));
  assert.equal(Object.values(TEXT_MODELS).filter(model => model.family === 'DeepSeek' && model.provider === 'Google Cloud').length, 2);
  assert.equal(Object.values(TEXT_MODELS).filter(model => model.family === 'DeepSeek' && model.provider === 'DeepSeek').length, 2);
});

test('slower models make single tasks only: whole lessons never run on them', async () => {
  const { SLOW_TEXT_MODELS, WHOLE_LESSON_ACTIONS, SHARED_LESSON_ACTIONS, lessonRouting } = await import('../../functions/ai/models.js');
  const { liveRoutingFor } = await import('../../functions/ai/live-routing.js');
  const slow = [...SLOW_TEXT_MODELS];
  assert.ok(slow.length > 0);
  for (const id of slow) assert.equal(TEXT_MODELS[id].slow, true, id);
  // No default is slow, so falling back to a default always gives a whole lesson a model that can make it.
  for (const action of TEXT_ACTIONS) assert.ok(!SLOW_TEXT_MODELS.has(action.defaultModel), action.id);
  for (const id of WHOLE_LESSON_ACTIONS) assert.equal(TEXT_ACTIONS.find(entry => entry.id === id).wholeLesson, true, id);
  for (const id of SHARED_LESSON_ACTIONS) assert.equal(TEXT_ACTIONS.find(entry => entry.id === id).tasksOnlyOnSlow, true, id);
  // A slower route is set aside for a whole lesson, with its thinking level; other routes stay.
  assert.deepEqual(lessonRouting('plan', { routes: { plan: slow[0], outline: gemini }, thinking: { plan: 'high', outline: 'low' } }), { routes: { outline: gemini }, thinking: { outline: 'low' } });
  for (const model of slow) {
    const db = dbWith(() => ({ routes: { plan: model, task_ideas: model }, thinking: {} }));
    assert.equal((await liveRoutingFor('plan', null, { db, scope: 'lesson' })).model, JOB_MODEL.plan, model);
    // The same model still makes single tasks.
    assert.equal((await liveRoutingFor('task_ideas', null, { db })).model, model);
  }
  // A faster saved route is kept for a whole lesson.
  assert.equal((await liveRoutingFor('plan', null, { db: dbWith(() => ({ routes: { plan: gemini } })), scope: 'lesson' })).model, gemini);
  // Every call the lesson assistant makes is a whole-lesson call.
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../../functions/ai/assistant.js', import.meta.url), 'utf8');
  assert.match(source, /const generate = args => generateAny\(\{ \.\.\.args, scope: 'lesson' \}\);/);
});
