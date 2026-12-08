import test from 'node:test';
import assert from 'node:assert/strict';
import { googleAccessToken, googleRequestBody, googleUsage, generateGoogle, checkGoogleModel } from '../../functions/ai/google-provider.js';
import { generate } from '../../functions/ai/provider.js';

const gemini = 'gemini-3-flash-preview', deepseek = 'deepseek-v4.1-flash-1017-maas';
const schema = { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } };
const request = { model: gemini, instructions: 'Preserve the teaching instructions.', input: '{"task":"test"}', max_output_tokens: 12000, reasoning: { effort: 'medium' }, text: { format: { name: 'plan', schema } } };
const complete = { choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }], usage: { prompt_tokens: 27, completion_tokens: 45, completion_tokens_details: { reasoning_tokens: 504 }, total_tokens: 576 } };
const respond = body => async () => ({ ok: true, json: async () => body });
const options = { request, schema, project: 'test-project', tokenProvider: async () => 'cloud-token-test' };
const fails = reason => error => error.reason === reason && !error.message.includes('SECRET');

test('metadata auth uses attached service account with a bounded request and no stored API key', async () => {
  let calls = 0;
  const token = await googleAccessToken({ fetchImpl: async (url, options) => {
    calls++; assert.equal(url, 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token');
    assert.deepEqual(options.headers, { 'Metadata-Flavor': 'Google' }); assert.ok(options.signal);
    return { ok: true, json: async () => ({ access_token: 'synthetic-token', token_type: 'Bearer', expires_in: 3600 }) };
  } });
  assert.equal(token, 'synthetic-token'); assert.equal(calls, 1);
  for (const body of [null, {}, { access_token: 'SECRET', token_type: 'Bearer', expires_in: -1 }]) await assert.rejects(googleAccessToken({ fetchImpl: respond(body) }), fails('access'));
  await assert.rejects(googleAccessToken({ fetchImpl: async () => ({ ok: false, status: 403 }) }), fails('access'));
  await assert.rejects(googleAccessToken({ fetchImpl: async () => { throw Object.assign(Error('SECRET'), { name: 'TimeoutError' }); } }), fails('timeout'));
});

test('Google payload keeps structured schema and system/user boundaries', () => {
  const body = googleRequestBody(request);
  assert.equal(body.model, 'google/' + gemini); assert.equal(body.reasoning_effort, 'medium');
  assert.deepEqual(body.messages, [{ role: 'system', content: request.instructions }, { role: 'user', content: request.input }]);
  assert.deepEqual(body.response_format, { type: 'json_schema', json_schema: { name: 'plan', strict: true, schema } });
  assert.equal(body.stream, false); assert.equal(body.max_tokens, 12000);
  const deepseekBody = googleRequestBody({ ...request, model: deepseek });
  assert.equal(deepseekBody.model, 'deepseek-ai/' + deepseek);
  assert.equal(deepseekBody.reasoning_effort, undefined);
  assert.throws(() => googleRequestBody({ ...request, model: 'untrusted/model' }), fails('model_access'));
});

test('Google usage counts reasoning exactly once and rejects inconsistent or out-of-budget totals', () => {
  assert.deepEqual(googleUsage(complete), { inputTokens: 27, outputTokens: 549 });
  assert.deepEqual(googleUsage({ usage: { prompt_tokens: 27, completion_tokens: 549, completion_tokens_details: { reasoning_tokens: 504 }, total_tokens: 576 } }), { inputTokens: 27, outputTokens: 549 });
  for (const usage of [{}, { prompt_tokens: 27, completion_tokens: 45 }, { prompt_tokens: -1, completion_tokens: 1, total_tokens: 0 }, { prompt_tokens: 1.5, completion_tokens: 1, total_tokens: 2.5 }, { prompt_tokens: 27, completion_tokens: 45, total_tokens: 999 }, { prompt_tokens: 100001, completion_tokens: 1, total_tokens: 100002 }, { prompt_tokens: 1, completion_tokens: 24001, total_tokens: 24002 }, { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3, prompt_tokens_details: { cached_tokens: 2 } }, { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3, reasoning_tokens: 3 }]) assert.throws(() => googleUsage({ usage }), fails('usage'));
});

test('Google parsing requires complete valid JSON and sanitized provider failures', async () => {
  const result = await generateGoogle({ ...options, fetchImpl: respond(complete) });
  assert.deepEqual(result.value, { ok: true }); assert.equal(result.usage.outputTokens, 549);
  await assert.rejects(generateGoogle({ ...options, fetchImpl: respond(null) }), fails('incomplete'));
  for (const [finish_reason, content, expected] of [['length', '{}', 'output_limit'], ['content_filter', '', 'refusal'], ['tool_calls', '', 'incomplete'], ['stop', '{"wrong":true}', 'output_validation'], ['stop', 'SECRET not JSON', 'output_validation']]) {
    await assert.rejects(generateGoogle({ ...options, fetchImpl: respond({ ...complete, choices: [{ finish_reason, message: { content } }] }) }), fails(expected));
  }
  for (const [status, reason] of [[401, 'access'], [403, 'access'], [404, 'model_access'], [429, 'rate_limit'], [400, 'request'], [500, 'provider']]) await assert.rejects(generateGoogle({ ...options, fetchImpl: async () => ({ ok: false, status, json: async () => ({ error: { message: 'SECRET details' } }) }) }), fails(reason));
  await assert.rejects(generateGoogle({ ...options, tokenProvider: async () => { throw Error('SECRET token'); } }), fails('access'));
  await assert.rejects(generateGoogle({ ...options, fetchImpl: async () => { throw Object.assign(Error('SECRET'), { name: 'TimeoutError' }); } }), fails('timeout'));
});

test('oversized Google requests fail before any generation or OpenAI token count', async () => {
  let calls = 0;
  await assert.rejects(generate({ name: 'plan', schema, input: { text: 'x'.repeat(125000) }, routingDb: { doc() { return { get: async () => ({ exists: true, data: () => ({ routes: { plan: gemini } }) }) }; } }, googleProject: 'test-project', googleTokenProvider: async () => 'synthetic', fetchImpl: async () => { calls++; } }), fails('input_limit'));
  assert.equal(calls, 0);
});

test('Gemini counts image input on Google before generating with unchanged JPEGs', async () => {
  const image = 'data:image/jpeg;base64,/9j/AA==';
  const visual = { ...request, input: [{ role: 'user', content: [{ type: 'input_text', text: request.input }, { type: 'input_image', image_url: image }] }] };
  const calls = [];
  await generateGoogle({ ...options, request: visual, fetchImpl: async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok: true, json: async () => url.endsWith(':countTokens') ? { totalTokens: 1000 } : complete }; } });
  assert.equal(calls.length, 2); assert.match(calls[0].url, /publishers\/google\/models\/gemini-3-flash-preview:countTokens$/);
  assert.deepEqual(calls[0].body.contents[0].parts, [{ inlineData: { mimeType: 'image/jpeg', data: '/9j/AA==' } }]);
  assert.deepEqual(calls[1].body.messages[1].content[1].image_url, { url: image, detail: 'high' });
  let count = 0;
  await assert.rejects(generateGoogle({ ...options, request: visual, fetchImpl: async () => { count++; return { ok: true, json: async () => ({ totalTokens: 100000 }) }; } }), fails('input_limit'));
  assert.equal(count, 1);
  // A low estimate must not remove the reserved image-token headroom.
  const nearLimit = { ...visual, input: [{ role: 'user', content: [{ type: 'input_text', text: 'x'.repeat(97000) }, { type: 'input_image', image_url: image }] }] };
  count = 0;
  await assert.rejects(generateGoogle({ ...options, request: nearLimit, fetchImpl: async () => { count++; return { ok: true, json: async () => ({ totalTokens: 0 }) }; } }), fails('input_limit'));
  assert.equal(count, 1);
});

test('connection check uses a tiny synthetic schema and verifies ok:true', async () => {
  let sent;
  const result = await checkGoogleModel(gemini, { ...options, fetchImpl: async (_url, init) => { sent = JSON.parse(init.body); return { ok: true, json: async () => complete }; } });
  assert.equal(result.model, gemini); assert.equal(sent.max_tokens, 1024); assert.equal(sent.reasoning_effort, 'minimal');
  assert.deepEqual(JSON.parse(sent.messages[1].content), { ok: true });
  await assert.rejects(checkGoogleModel(gemini, { ...options, fetchImpl: respond({ ...complete, choices: [{ finish_reason: 'stop', message: { content: '{"ok":false}' } }] }) }), fails('output_validation'));
  await checkGoogleModel('gemini-3.1-pro-preview', { ...options, fetchImpl: async (_url, init) => {
    const body = JSON.parse(init.body); assert.equal(body.max_tokens, 2048); assert.equal(body.reasoning_effort, 'low');
    return { ok: true, json: async () => complete };
  } });
});
