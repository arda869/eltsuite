import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { anthropicSchema, anthropicRequestBody, anthropicUsage, generateAnthropic, checkAnthropicModel, ANTHROPIC_VERSION } from '../../functions/ai/anthropic-provider.js';
import { TEXT_ACTIONS, TEXT_MODELS } from '../../functions/ai/models.js';
import { modelInputLimit, modelOutputLimit } from '../../functions/ai/budget.js';
const { HttpsError } = createRequire(new URL('../../functions/package.json', import.meta.url))('firebase-functions/v2/https');
const model = 'claude-sonnet-5-5';
const schema = { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } };
const request = { model, instructions: 'Follow the teaching requirements.', input: '{"task":"test"}', max_output_tokens: 24000, reasoning: { effort: 'medium' }, text: { format: { name: 'plan', schema } } };
const complete = { model, stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: 'Never return hidden reasoning.' }, { type: 'text', text: '{"ok":true}' }], usage: { input_tokens: 80, cache_read_input_tokens: 20, cache_creation_input_tokens: 0, output_tokens: 60, output_tokens_details: { thinking_tokens: 50 } } };
const response = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const provider = (body = complete, count = 100) => async url => response(url.endsWith('/count_tokens') ? { input_tokens: count } : body);
const fails = reason => error => error.reason === reason && !error.message.includes('SECRET');

test('direct Claude uses native structured output and thinking without another provider endpoint', async () => {
  const calls = [];
  const result = await generateAnthropic({ request, schema, secretProvider: async id => { assert.equal(id, 'anthropic'); return 'stored-test-key'; }, fetchImpl: async (url, init) => {
    calls.push(url); assert.equal(init.headers['x-api-key'], 'stored-test-key'); assert.equal(init.headers['anthropic-version'], ANTHROPIC_VERSION);
    const body = JSON.parse(init.body);
    assert.equal(body.model, model); assert.equal(body.output_config.effort, 'medium'); assert.equal(body.thinking.type, 'adaptive');
    assert.deepEqual(body.output_config.format, { type: 'json_schema', schema });
    assert.equal(body.store, undefined); assert.equal(body.reasoning, undefined); assert.equal(body.cache_control, undefined);
    if (url.endsWith('/count_tokens')) { assert.equal(body.max_tokens, undefined); return response({ input_tokens: 100 }); }
    assert.equal(body.max_tokens, modelOutputLimit(model)); assert.equal(body.service_tier, 'standard_only');
    return response(complete);
  } });
  assert.deepEqual(calls, ['https://api.anthropic.com/v1/messages/count_tokens', 'https://api.anthropic.com/v1/messages']);
  assert.deepEqual(result, { value: { ok: true }, usage: { inputTokens: 100, outputTokens: 60, model } });
});

test('schema adaptation preserves property names and enforces original constraints after grammar output', async () => {
  const constrained = { type: 'object', additionalProperties: false, required: ['minimum', 'pattern', 'items'], properties: {
    minimum: { type: 'integer', minimum: 2, maximum: 5 }, pattern: { type: 'string', minLength: 3, maxLength: 8 },
    items: { type: 'array', minItems: 2, maxItems: 4, items: { type: 'string' } },
  } };
  const transformed = anthropicSchema(constrained);
  assert.equal(transformed.properties.minimum.type, 'integer'); assert.equal(transformed.properties.minimum.minimum, undefined);
  assert.match(transformed.properties.minimum.description, /minimum: 2/); assert.equal(transformed.properties.pattern.type, 'string');
  assert.equal(transformed.properties.items.minItems, undefined); assert.equal(constrained.properties.minimum.minimum, 2);
  await assert.rejects(generateAnthropic({ request: { ...request, text: { format: { schema: constrained } } }, schema: constrained, key: 'test', fetchImpl: provider({ ...complete, content: [{ type: 'text', text: '{"minimum":1,"pattern":"no","items":[]}' }] }) }), fails('output_validation'));
});

test('Claude counts the same bounded image content that it generates from', async () => {
  const visual = { ...request, input: [{ role: 'user', content: [{ type: 'input_text', text: 'Read the page.' }, { type: 'input_image', image_url: 'data:image/jpeg;base64,YWJj' }] }] };
  const body = anthropicRequestBody(visual);
  assert.deepEqual(body.messages[0].content[1], { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'YWJj' } });
  await generateAnthropic({ request: visual, schema, key: 'test', fetchImpl: async (_url, init) => {
    assert.deepEqual(JSON.parse(init.body).messages, body.messages);
    return response(_url.endsWith('/count_tokens') ? { input_tokens: 1200 } : complete);
  } });
  assert.throws(() => anthropicRequestBody({ ...visual, input: [{ content: [{ type: 'input_image', image_url: 'https://untrusted.invalid/picture.jpg' }] }] }), fails('request'));
});

test('native token preflight stops before paid generation at each model-specific cap', async () => {
  for (const id of ['claude-fable-5-2', 'claude-opus-5-6', 'claude-opus-5-5', 'claude-sonnet-5-6', model, 'claude-haiku-5-5']) {
    let calls = 0;
    await assert.rejects(generateAnthropic({ request: { ...request, model: id }, schema, key: 'test', fetchImpl: async url => {
      calls++; assert.match(url, /count_tokens$/); return response({ input_tokens: modelInputLimit(id) - 999 });
    } }), fails('input_limit'));
    assert.equal(calls, 1);
  }
});

test('saved Claude keys are resolved afresh; deletion never falls back to a prior key', async () => {
  let saved = 'first-test-key'; const seen = [];
  const secretProvider = async () => { if (!saved) throw new HttpsError('failed-precondition', 'No saved key.'); return saved; };
  const fetchImpl = async (url, init) => { seen.push(init.headers['x-api-key']); return response(url.endsWith('/count_tokens') ? { input_tokens: 100 } : complete); };
  await generateAnthropic({ request, schema, secretProvider, fetchImpl }); saved = 'second-test-key';
  await generateAnthropic({ request, schema, secretProvider, fetchImpl }); saved = '';
  await assert.rejects(generateAnthropic({ request, schema, secretProvider, fetchImpl }), /No saved key/);
  assert.deepEqual(seen, ['first-test-key', 'first-test-key', 'second-test-key', 'second-test-key']);
});

test('Claude rejects unsupported models, unsupported thinking and external schema references', () => {
  assert.throws(() => anthropicRequestBody({ ...request, model: 'gpt-6.1-sol' }), fails('model_access'));
  assert.throws(() => anthropicRequestBody({ ...request, reasoning: { effort: 'none' } }), fails('request'));
  assert.throws(() => anthropicSchema({ $ref: 'https://external.invalid/schema.json' }), fails('request'));
});

test('Claude rechecks the saved key after token counting before paid generation', async () => {
  for (const replacement of ['replacement-test-key', '']) {
    let saved = 'initial-test-key'; const seen = [];
    const secretProvider = async () => { if (!saved) throw new HttpsError('failed-precondition', 'No saved key.'); return saved; };
    const pending = generateAnthropic({ request, schema, secretProvider, fetchImpl: async (url, init) => {
      seen.push(init.headers['x-api-key']);
      if (url.endsWith('/count_tokens')) { saved = replacement; return response({ input_tokens: 100 }); }
      return response(complete);
    } });
    if (replacement) { await pending; assert.deepEqual(seen, ['initial-test-key', replacement]); }
    else { await assert.rejects(pending, /No saved key/); assert.deepEqual(seen, ['initial-test-key']); }
  }
});

test('Claude usage counts reasoning only once and rejects unrequested cache writes or invalid totals', () => {
  assert.deepEqual(anthropicUsage(complete, model), { inputTokens: 100, outputTokens: 60, model });
  for (const patch of [{ input_tokens: -1 }, { output_tokens_details: { thinking_tokens: 61 } }, { cache_creation_input_tokens: 1 }, { output_tokens: modelOutputLimit(model) + 1 }]) assert.throws(() => anthropicUsage({ usage: { ...complete.usage, ...patch } }, model), fails('usage'));
});

test('Claude never returns reasoning, provider error bodies or partial outputs', async () => {
  for (const [status, reason] of [[401, 'credentials'], [402, 'billing'], [403, 'access'], [404, 'model_access'], [429, 'rate_limit'], [500, 'provider']]) {
    await assert.rejects(generateAnthropic({ request, schema, key: 'SECRET', fetchImpl: async () => response({ error: { message: 'SECRET' } }, status) }), fails(reason));
  }
  for (const [patch, reason] of [[{ stop_reason: 'max_tokens' }, 'output_limit'], [{ stop_reason: 'refusal' }, 'refusal'], [{ stop_reason: 'tool_use' }, 'incomplete'], [{ stop_reason: 'schema_enforcement_failed' }, 'incomplete'], [{ content: [{ type: 'text', text: '{"wrong":true}' }] }, 'output_validation']]) await assert.rejects(generateAnthropic({ request, schema, key: 'test', fetchImpl: provider({ ...complete, ...patch }) }), fails(reason));
  const guard = new HttpsError('resource-exhausted', 'Spending guard reached.');
  await assert.rejects(generateAnthropic({ request, schema, key: 'test', fetchImpl: async () => { throw guard; } }), error => error === guard);
});

test('Claude capability probes use the locked credential and require the expected result', async () => {
  const result = await checkAnthropicModel(model, { key: 'locked-test-key', fetchImpl: provider() });
  assert.deepEqual(result, { available: true, model });
  await assert.rejects(checkAnthropicModel(model, { key: 'locked-test-key', fetchImpl: provider({ ...complete, content: [{ type: 'text', text: '{"ok":false}' }] }) }), fails('output_validation'));
});

test('Claude Opus 5.6 and Sonnet 5.6 are asked in the form they accept, and wait for their own check', async () => {
  for (const id of ['claude-opus-5-6', 'claude-sonnet-5-6']) {
    assert.equal(TEXT_MODELS[id].requiresCheck, true);
    // Both refuse thinking switched off, a thinking budget, sampling settings and a forced tool; effort is always sent.
    const body = anthropicRequestBody({ ...request, model: id });
    assert.deepEqual(body.thinking, { type: 'adaptive' }); assert.equal(body.output_config.effort, 'medium');
    for (const field of ['temperature', 'top_p', 'top_k', 'tools', 'tool_choice']) assert.equal(Object.hasOwn(body, field), false);
    assert.deepEqual(await checkAnthropicModel(id, { key: 'locked-test-key', fetchImpl: provider({ ...complete, model: id }) }), { available: true, model: id });
    for (const action of TEXT_ACTIONS) assert.equal(action.models.includes(id), action.models.includes(id.replace('-5-6', '-5-5')), action.id);
    assert.ok(TEXT_ACTIONS.find(action => action.id === 'outline').models.includes(id));
    assert.ok(!TEXT_ACTIONS.find(action => action.id === 'activities').models.includes(id));
  }
});
