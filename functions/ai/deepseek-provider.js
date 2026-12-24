import { HttpsError } from 'firebase-functions/v2/https';
import { trackedFetch } from '../costs/fetch.js';
import { readProviderSecret } from './provider-secrets.js';
import { TEXT_MODELS } from './models.js';
import { checkModel, modelInputLimit, modelOutputLimit, usageCost } from './budget.js';
import { validate, ContractValidationError } from './contract.js';
import { GenerationError, OutputValidationError, httpFailure } from './errors.js';
import { liveRequest } from './live.js';

// DeepSeek's Responses API supports JSON Schema; its Chat Completions endpoint
// currently guarantees only JSON syntax. Preserve the suite's full schema.
// https://api-docs.deepseek.com/api/create-response/
export function deepSeekRequestBody(request) {
  if (TEXT_MODELS[request.model]?.api !== 'deepseek') throw new GenerationError('model_access');
  // Image token accounting is not verified for this adapter. Visual actions
  // remain on the OpenAI and Gemini routes in the server-owned registry.
  if (typeof request.input !== 'string') throw new GenerationError('request');
  if (!Number.isSafeInteger(request.max_output_tokens) || request.max_output_tokens < 1) throw new GenerationError('request');
  const effort = request.reasoning?.effort ?? 'low';
  if (!['none', 'low', 'medium', 'high', 'max'].includes(effort)) throw new GenerationError('request');
  const body = {
    model: request.model, input: request.input, instructions: request.instructions,
    store: false, stream: false,
    reasoning: { effort: effort === 'medium' ? 'high' : effort },
    max_output_tokens: Math.min(request.max_output_tokens, modelOutputLimit(request.model)),
    text: { format: { type: 'json_schema', name: request.text.format.name, schema: request.text.format.schema } },
  };
  // Include the entire schema and system instructions. No request is sent to
  // OpenAI to count text intended for DeepSeek.
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') + 1000 > modelInputLimit(request.model)) throw new GenerationError('input_limit');
  return body;
}

export function deepSeekUsage(body, model) {
  if (TEXT_MODELS[model]?.api !== 'deepseek') throw new GenerationError('usage');
  const u = body?.usage;
  const valid = value => Number.isSafeInteger(value) && value >= 0;
  const inputTokens = u?.input_tokens, outputTokens = u?.output_tokens;
  const cached = u?.input_tokens_details?.cached_tokens ?? 0, reasoning = u?.output_tokens_details?.reasoning_tokens ?? 0;
  if (![inputTokens, outputTokens, u?.total_tokens, cached, reasoning].every(valid) || u.total_tokens !== inputTokens + outputTokens || cached > inputTokens || reasoning > outputTokens) throw new GenerationError('usage');
  const usage = { inputTokens, outputTokens, model };
  try { usageCost(usage); } catch { throw new GenerationError('usage'); }
  return usage;
}

export async function generateDeepSeek({ request, schema, fetchImpl = trackedFetch, secretProvider = readProviderSecret, key, timeoutMs = 180000 }) {
  checkModel(request.model);
  const body = deepSeekRequestBody(request), started = Date.now();
  // key is an internal injection for the administrator's locked connection check.
  // Normal generation always reads the currently saved server secret.
  const apiKey = key ?? await secretProvider('deepseek');
  if (typeof apiKey !== 'string' || !apiKey.trim()) throw new GenerationError('credentials');
  const remaining = timeoutMs - (Date.now() - started);
  if (remaining <= 0) throw new GenerationError('timeout');
  const live = liveRequest(request.text?.format?.name, 'responses');
  let response;
  try {
    response = await fetchImpl('https://api.deepseek.com/responses', {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(live ? { ...body, stream: true } : body), signal: AbortSignal.timeout(remaining), ...(live ? { live } : {}),
    });
  } catch (error) {
    if (error instanceof HttpsError && error.code === 'resource-exhausted') throw error;
    throw new GenerationError(['TimeoutError', 'AbortError'].includes(error?.name) ? 'timeout' : error instanceof SyntaxError ? 'provider' : 'connection');
  }
  let data;
  try { data = await response.json(); } catch (error) {
    throw new GenerationError(['TimeoutError', 'AbortError'].includes(error?.name) ? 'timeout' : 'provider');
  }
  if (!response.ok) throw response.status === 402 ? new GenerationError('billing') : httpFailure(response.status, response.status === 404 ? 'model_not_found' : data?.error?.code);
  if (!data || !['completed','incomplete','failed','in_progress','queued','cancelled'].includes(data.status)) throw new GenerationError('provider');
  if (data.status === 'failed') throw httpFailure(500, data?.error?.code);
  if (data?.incomplete_details?.reason === 'content_filter') throw new GenerationError('refusal');
  if (data?.status !== 'completed') throw new GenerationError(data?.incomplete_details?.reason === 'max_output_tokens' ? 'output_limit' : 'incomplete');
  const content = (Array.isArray(data.output) ? data.output : []).filter(item => item.type === 'message').flatMap(item => item.content ?? []);
  if (content.some(item => item.type === 'refusal')) throw new GenerationError('refusal');
  const text = content.filter(item => item.type === 'output_text').map(item => item.text).join('');
  const usage = deepSeekUsage(data, request.model);
  let value;
  try { value = JSON.parse(text); } catch {
    throw new OutputValidationError({ usage, diagnostic: { kind: 'json' } });
  }
  try { validate(schema, value); } catch (error) {
    if (!(error instanceof ContractValidationError)) throw new GenerationError('output_validation');
    throw new OutputValidationError({ usage, diagnostic: { kind: 'schema', path: error.path, rule: error.rule, expected: error.expected }, candidate: value });
  }
  return { value, usage };
}

export async function checkDeepSeekModel(model, options = {}) {
  const schema = { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } };
  const request = { model, instructions: 'Return exactly the requested JSON object.', input: '{"ok":true}', max_output_tokens: 1024, reasoning: { effort: 'none' }, text: { format: { name: 'connection_check', schema } } };
  const result = await generateDeepSeek({ ...options, request, schema, timeoutMs: 30000 });
  if (result.value.ok !== true) throw new GenerationError('output_validation');
  return { model, provider: 'DeepSeek', usage: result.usage };
}
