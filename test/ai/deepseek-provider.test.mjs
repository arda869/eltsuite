import test from 'node:test';
import assert from 'node:assert/strict';
import { deepSeekRequestBody, deepSeekUsage, generateDeepSeek, checkDeepSeekModel } from '../../functions/ai/deepseek-provider.js';
import { generate } from '../../functions/ai/provider.js';
import { createRequire } from 'node:module';
const { HttpsError } = createRequire(new URL('../../functions/package.json', import.meta.url))('firebase-functions/v2/https');

const schema = { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } };
const request = { model: 'deepseek-v4-pro', input: '{"task":"test"}', instructions: 'Preserve these teaching requirements.', max_output_tokens: 24000, reasoning: { effort: 'medium' }, text: { format: { name: 'plan', schema, strict: true } } };
const complete = { status: 'completed', output: [{ type: 'reasoning', content: [{ type: 'reasoning_text', text: 'Not output to the user.' }] }, { type: 'message', content: [{ type: 'output_text', text: '{"ok":true}' }] }], usage: { input_tokens: 100, input_tokens_details: { cached_tokens: 40 }, output_tokens: 60, output_tokens_details: { reasoning_tokens: 50 }, total_tokens: 160 } };
const response = body => async () => ({ ok: true, json: async () => body });
const options = { request, schema, secretProvider: async provider => { assert.equal(provider, 'deepseek'); return 'saved-key-test'; } };
const fails = reason => error => error.reason === reason && !error.message.includes('SECRET');

test('direct DeepSeek sends the verified Responses JSON schema format without OpenAI-only fields', () => {
  const body = deepSeekRequestBody(request);
  assert.deepEqual(body.text.format, { type: 'json_schema', name: 'plan', schema });
  assert.equal(body.reasoning.effort, 'high'); assert.equal(body.store, false); assert.equal(body.stream, false);
  assert.equal(body.max_output_tokens, 24000); assert.equal(body.service_tier, undefined); assert.equal(body.prompt_cache_key, undefined);
  assert.throws(() => deepSeekRequestBody({ ...request, input: [] }), fails('request'));
  assert.throws(() => deepSeekRequestBody({ ...request, model: 'gemini-3-flash-preview' }), fails('model_access'));
  for (const effort of ['none', 'low', 'medium', 'high', 'max']) assert.equal(deepSeekRequestBody({ ...request, reasoning: { effort } }).reasoning.effort, effort === 'medium' ? 'high' : effort);
  assert.throws(() => deepSeekRequestBody({ ...request, reasoning: { effort: 'invented' } }), fails('request'));
});

test('both direct DeepSeek routes consume the saved secret and validate actual output', async () => {
  for (const model of ['deepseek-flash', 'deepseek-v4-pro']) {
    let secretReads = 0, calls = 0;
    const result = await generate({ name: 'plan', apiKey: 'wrong-openai-key-test', schema, input: {},
      routingDb: { doc: () => ({ get: async () => ({ exists: true, data: () => ({ routes: { plan: model } }) }) }) },
      deepseekSecretProvider: async provider => { secretReads++; assert.equal(provider, 'deepseek'); return 'saved-key-test'; },
      fetchImpl: async (url, init) => {
        calls++; assert.equal(url, 'https://api.deepseek.com/responses'); assert.equal(init.headers.Authorization, 'Bearer saved-key-test');
        const body = JSON.parse(init.body); assert.equal(body.model, model); assert.match(body.instructions, /Preserve every stage ID/);
        assert.deepEqual(body.text.format.schema, schema); return { ok: true, json: async () => complete };
      },
    });
    assert.equal(secretReads, 1); assert.equal(calls, 1);
    assert.deepEqual(result, { value: { ok: true }, usage: { inputTokens: 100, outputTokens: 60 } });
  }
});

test('direct usage includes reasoning once, validates cache totals and fails closed on limits', () => {
  assert.deepEqual(deepSeekUsage(complete), { inputTokens: 100, outputTokens: 60 });
  for (const patch of [{ total_tokens: 159 }, { output_tokens: 24001, total_tokens: 24101 }, { input_tokens: -1 }, { input_tokens_details: { cached_tokens: 101 } }, { output_tokens_details: { reasoning_tokens: 61 } }, { total_tokens: undefined }]) assert.throws(() => deepSeekUsage({ usage: { ...complete.usage, ...patch } }), fails('usage'));
});

test('direct DeepSeek preserves refusal, truncation, validation and safe error behavior', async () => {
  for (const [status, reason] of [[401, 'credentials'], [402, 'billing'], [403, 'access'], [404, 'model_access'], [429, 'rate_limit'], [500, 'provider']]) await assert.rejects(generateDeepSeek({ ...options, fetchImpl: async () => ({ ok: false, status, json: async () => ({ error: { message: 'SECRET' } }) }) }), fails(reason));
  for (const [body, reason] of [[null, 'incomplete'], [{ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } }, 'output_limit'], [{ status: 'incomplete', incomplete_details: { reason: 'content_filter' } }, 'refusal'], [{ ...complete, output: [{ type: 'message', content: [{ type: 'output_text', text: '{"wrong":true}' }] }] }, 'output_validation']]) await assert.rejects(generateDeepSeek({ ...options, fetchImpl: response(body) }), fails(reason));
  const guard = new HttpsError('resource-exhausted', 'AI spending safeguard reached.');
  await assert.rejects(generateDeepSeek({ ...options, fetchImpl: async () => { throw guard; } }), error => error === guard);
});

test('oversized direct requests never read a key or call a token-count endpoint', async () => {
  let calls = 0;
  await assert.rejects(generateDeepSeek({ ...options, request: { ...request, input: 'x'.repeat(100000) }, secretProvider: async () => { calls++; }, fetchImpl: async () => { calls++; } }), fails('input_limit'));
  assert.equal(calls, 0);
});

test('direct connection probe uses the locked key and requires ok:true', async () => {
  const result = await checkDeepSeekModel('deepseek-v4-pro', { key: 'locked-test-key', fetchImpl: async (_url, init) => {
    assert.equal(init.headers.Authorization, 'Bearer locked-test-key'); const body = JSON.parse(init.body);
    assert.equal(body.reasoning.effort, 'none'); assert.equal(body.max_output_tokens, 1024); assert.equal(body.input, '{"ok":true}');
    return { ok: true, json: async () => complete };
  } });
  assert.equal(result.model, 'deepseek-v4-pro');
  await assert.rejects(checkDeepSeekModel('deepseek-v4-pro', { key: 'locked-test-key', fetchImpl: response({ ...complete, output: [{ type: 'message', content: [{ type: 'output_text', text: '{"ok":false}' }] }] }) }), fails('output_validation'));
});
