import test from 'node:test';
import assert from 'node:assert/strict';
import { HttpsError } from '../../functions/node_modules/firebase-functions/lib/v2/providers/https.js';
import { TEXT_ACTIONS, TEXT_MODELS, reasoningFor } from '../../functions/ai/models.js';
import { liveRoutingFor, LIVE_ROUTING_DOCUMENT } from '../../functions/ai/live-routing.js';
import { generate, checkOpenAIModel } from '../../functions/ai/provider.js';
import { modelInputLimit, modelOutputLimit, usageCost, RESERVATION_PER_CALL } from '../../functions/ai/budget.js';
import { calculateCost, normaliseUsage } from '../../functions/costs/pricing.js';

const schema = { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } };
const complete = { status: 'completed', output: [{ content: [{ type: 'output_text', text: '{"ok":true}' }] }], usage: { input_tokens: 100, output_tokens: 20 } };
const dbWith = (settings, onRead = () => {}) => ({ doc(path) { assert.equal(path, LIVE_ROUTING_DOCUMENT); return { async get() { onRead(); return { exists: true, data: () => structuredClone(settings) }; } }; } });
const fetchSuccess = calls => async (url, options) => {
  calls.push({ url, headers: options.headers, body: JSON.parse(options.body) });
  return { ok: true, json: async () => url.endsWith('/input_tokens') ? { object: 'response.input_tokens', input_tokens: 100 } : complete };
};

test('per-action default thinking preserves existing low and medium jobs across compatible models', () => {
  const medium = new Set(['review', 'editorial_repair', 'lesson_revision', 'research_review', 'importSenseCheck', 'importPictureCheck']);
  // Typing suggestions have to be quick, so they start with no thinking where the model allows it.
  assert.equal(TEXT_ACTIONS.find(a => a.id === 'typing_suggestion').defaultReasoningEffort, 'none');
  // Choosing one of three ways for a task needs none either.
  assert.equal(TEXT_ACTIONS.find(a => a.id === 'task_interaction').defaultReasoningEffort, 'none');
  assert.equal(TEXT_ACTIONS.find(a => a.id === 'task_suggestions').defaultReasoningEffort, 'none');
  for (const action of TEXT_ACTIONS.filter(a => !['typing_suggestion', 'task_interaction', 'task_suggestions', 'voice_note_check'].includes(a.id))) {
    const expected = medium.has(action.id) ? 'medium' : 'low';
    assert.equal(action.defaultReasoningEffort, expected);
    assert.equal(reasoningFor(action.id, action.defaultModel), expected);
    assert.equal(reasoningFor(action.id, 'gpt-6.2-astra'), expected);
    assert.equal(reasoningFor(action.id, 'claude-fable-5-2'), expected);
  }
  assert.equal(reasoningFor('review', 'deepseek-v4.1-flash-maas'), null);
  assert.equal(reasoningFor('review', 'gpt-6-luna', { review: 'none' }), 'none');
  assert.equal(reasoningFor('plan', 'gemini-3-flash-preview', { plan: 'minimal' }), 'minimal');
  for (const [model, effort] of [['gpt-6.2-astra','none'], ['gpt-6.2-sol','minimal'], ['gemini-3.1-pro-preview','max'], ['deepseek-v4.1-flash-maas','high']]) {
    assert.throws(() => reasoningFor('plan', model, { plan: effort }));
  }
  assert.throws(() => reasoningFor('plan', '__proto__'));
});

test('live model and thinking come from a single snapshot and incompatible saved settings fail closed', async () => {
  let reads = 0;
  const settings = { routes: { plan: 'gpt-6.2-astra' }, thinking: { plan: 'max' } };
  const db = dbWith(settings, () => reads++);
  assert.deepEqual(await liveRoutingFor('plan', undefined, { db }), { model: 'gpt-6.2-astra', effort: 'max' });
  assert.equal(reads, 1);
  settings.routes.plan = 'gpt-6-luna'; settings.thinking.plan = 'none';
  assert.deepEqual(await liveRoutingFor('plan', undefined, { db }), { model: 'gpt-6-luna', effort: 'none' });
  settings.routes.plan = 'gpt-6.2-sol';
  let calls = 0;
  await assert.rejects(generate({ name: 'plan', schema, input: {}, routingDb: db, fetchImpl: async () => { calls++; } }), error => error.reason === 'provider');
  assert.equal(calls, 0);
});

test('expensive models fit the unchanged reservation through input and output caps', () => {
  for (const [model, input, output] of [['gpt-6.2-astra',25000,6000], ['claude-fable-5-2',25000,6000], ['claude-opus-5-6',50000,12000], ['claude-opus-5-5',50000,12000]]) {
    assert.equal(modelInputLimit(model), input);
    assert.equal(modelOutputLimit(model), output);
    assert.equal(usageCost({ model, inputTokens: input, outputTokens: output }), RESERVATION_PER_CALL);
    assert.throws(() => usageCost({ model, inputTokens: input + 1, outputTokens: 0 }));
    assert.throws(() => usageCost({ model, inputTokens: 0, outputTokens: output + 1 }));
  }
  for (const [model, rates] of Object.entries(TEXT_MODELS)) {
    assert.ok(rates.input * modelInputLimit(model) + rates.output * modelOutputLimit(model) <= RESERVATION_PER_CALL);
  }
});

test('direct OpenAI sends the saved thinking level, counts expensive input, and settles at the selected model rate', async () => {
  const calls = [];
  let secretReads = 0;
  const result = await generate({ name: 'plan', schema, input: {}, apiKey: 'stale-key', maxOutputTokens: 24000,
    routingDb: dbWith({ routes: { plan: 'gpt-6.2-astra' }, thinking: { plan: 'xhigh' } }),
    openaiSecretProvider: async provider => { assert.equal(provider, 'openai'); return ++secretReads === 1 ? 'count-key' : 'latest-key'; }, fetchImpl: fetchSuccess(calls),
  });
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /responses\/input_tokens$/);
  assert.equal(calls[0].headers.Authorization, 'Bearer count-key');
  assert.equal(calls[1].headers.Authorization, 'Bearer latest-key');
  assert.deepEqual(calls[1].body.reasoning, { effort: 'xhigh' });
  assert.deepEqual(calls[1].body.prompt_cache_options, { mode: 'explicit' });
  assert.equal(calls[1].body.max_output_tokens, 6000);
  assert.deepEqual(result.usage, { model: 'gpt-6.2-astra', inputTokens: 100, outputTokens: 20 });
  assert.equal(usageCost(result.usage), 1600);
});

test('OpenAI exact token count rejects inputs above the selected allowance before paid generation', async () => {
  let calls = 0;
  await assert.rejects(generate({ name: 'plan', schema, input: {}, apiKey: 'local-key',
    routingDb: dbWith({ routes: { plan: 'gpt-6.2-astra' } }), fetchImpl: async url => {
      calls++; assert.match(url, /input_tokens$/);
      return { ok: true, json: async () => ({ object: 'response.input_tokens', input_tokens: 24001 }) };
    },
  }), error => error.reason === 'input_limit');
  assert.equal(calls, 1);
});

test('new OpenAI connection checks verify count, schema and usage against the supplied key', async () => {
  for (const model of ['gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6-luna']) {
    const calls = [];
    await checkOpenAIModel(model, { key: 'checked-key', fetchImpl: fetchSuccess(calls) });
    assert.equal(calls.length, 2);
    assert.equal(calls[1].body.model, model);
    assert.equal(calls[1].body.max_output_tokens, 1024);
    assert.equal(calls[1].body.reasoning.effort, 'low');
    assert.equal(calls.every(call => call.headers.Authorization === 'Bearer checked-key'), true);
  }
  await assert.rejects(checkOpenAIModel('claude-opus-5-5', { key: 'checked-key' }), error => error.reason === 'provider');
  await assert.rejects(checkOpenAIModel('gpt-6.2-sol', { key: 'checked-key', fetchImpl: async url => ({ ok: true, json: async () => url.endsWith('/input_tokens') ? { object: 'response.input_tokens', input_tokens: 100 } : { ...complete, output: [{ content: [{ type: 'output_text', text: '{\"ok\":false}' }] }] } }) }), error => error.reason === 'output_validation');
});

test('new OpenAI cache writes use total documented tariffs without double-counting input or reasoning', () => {
  const body = { usage: { input_tokens: 1000, output_tokens: 100, output_tokens_details: { reasoning_tokens: 90 }, input_tokens_details: { cached_tokens: 200, cache_write_tokens: 300, cache_write_tokens_details: { ttl_30m_tokens: 100, ttl_12h_tokens: 200 } } } };
  const units = normaliseUsage('gpt-6.2-astra', body);
  assert.deepEqual(units, { textInput: 500, textCached: 200, textOutput: 100, textCacheWrite30m: 100, textCacheWrite12h: 200 });
  assert.equal(calculateCost('gpt-6.2-astra', units).costMicroUsd, 13080);
  assert.equal(calculateCost('gpt-6.2-sol', units).costMicroUsd, 3270);
  assert.equal(calculateCost('gpt-6-luna', units).costMicroUsd, 165);
  delete body.usage.input_tokens_details.cache_write_tokens_details;
  assert.deepEqual(normaliseUsage('gpt-6.2-astra', body), {});
  assert.equal(calculateCost('gpt-6.2-astra', normaliseUsage('gpt-6.2-astra', body)).costMicroUsd, null);
});

test('OpenAI spend safeguards remain explicit when a paid request is blocked', async () => {
  const limit = new HttpsError('resource-exhausted', 'The AI service spending safeguard has been reached.');
  await assert.rejects(generate({ name: 'plan', schema, input: {}, apiKey: 'local-key', fetchImpl: async () => { throw limit; } }), error => error === limit);
});
