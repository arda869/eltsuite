import { HttpsError } from 'firebase-functions/v2/https';
import { trackedFetch } from '../costs/fetch.js';
import { readProviderSecret } from './provider-secrets.js';
import { TEXT_MODELS } from './models.js';
import { checkModel, modelInputLimit, modelOutputLimit, usageCost } from './budget.js';
import { validate } from './contract.js';
import { GenerationError, httpFailure } from './errors.js';
import { liveRequest } from './live.js';

// Direct Anthropic API. No cloud proxy, third-party gateway or arbitrary endpoint.
// https://platform.claude.com/docs/en/api/messages/create
// https://platform.claude.com/docs/en/build-with-claude/structured-outputs
const ORIGIN = 'https://api.anthropic.com';
export const ANTHROPIC_VERSION = '2026-10-21';
const tokens = value => Number.isSafeInteger(value) && value >= 0;
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];

// Match the documented SDK transformation: grammar enforces shape, while the
// original contract still validates every omitted length/numeric constraint.
// Walk schema nodes separately from property maps so a field named "minimum"
// or "pattern" is never removed accidentally.
export function anthropicSchema(schema) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) throw new GenerationError('request');
  const result = {}, constraints = [];
  const omit = new Set(['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minLength', 'maxLength', 'maxItems', 'uniqueItems', 'pattern']);
  for (const [key, value] of Object.entries(schema)) {
    if (omit.has(key) || (key === 'minItems' && value > 1)) { constraints.push(key + ': ' + JSON.stringify(value)); continue; }
    if (['properties', '$defs', 'definitions'].includes(key)) result[key] = Object.fromEntries(Object.entries(value).map(([name, child]) => [name, anthropicSchema(child)]));
    else if (['anyOf', 'allOf', 'oneOf'].includes(key)) result[key === 'oneOf' ? 'anyOf' : key] = value.map(anthropicSchema);
    else if (key === 'items') result[key] = anthropicSchema(value);
    else if (key === 'additionalProperties' && value !== false) throw new GenerationError('request');
    else if (key === '$ref' && !String(value).startsWith('#/')) throw new GenerationError('request');
    else if (key === 'not') throw new GenerationError('request');
    else result[key] = value;
  }
  if (constraints.length) result.description = [result.description, 'Required constraints: ' + constraints.join('; ')].filter(Boolean).join('\n');
  return result;
}

export function anthropicRequestBody(request) {
  const spec = TEXT_MODELS[request?.model];
  if (spec?.api !== 'anthropic') throw new GenerationError('model_access');
  if (!Number.isSafeInteger(request.max_output_tokens) || request.max_output_tokens < 1 || typeof request.instructions !== 'string') throw new GenerationError('request');
  const effort = request.reasoning?.effort ?? 'low';
  if (!EFFORTS.includes(effort)) throw new GenerationError('request');
  let content;
  if (typeof request.input === 'string') content = request.input;
  else if (Array.isArray(request.input) && request.input.length === 1 && Array.isArray(request.input[0]?.content)) {
    content = request.input[0].content.map(part => {
      if (part.type === 'input_text' && typeof part.text === 'string') return { type: 'text', text: part.text };
      const match = part.type === 'input_image' && /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(part.image_url ?? '');
      if (!match || !spec.supportsImages) throw new GenerationError('request');
      return { type: 'image', source: { type: 'base64', media_type: 'image/' + match[1], data: match[2] } };
    });
    if (content.filter(part => part.type === 'image').length > 6) throw new GenerationError('request');
  } else throw new GenerationError('request');
  const body = {
    model: request.model, system: request.instructions, messages: [{ role: 'user', content }],
    max_tokens: Math.min(request.max_output_tokens, modelOutputLimit(request.model)),
    thinking: { type: 'adaptive' }, output_config: { effort, format: { type: 'json_schema', schema: anthropicSchema(request.text?.format?.schema) } },
    service_tier: 'standard_only', stream: false,
  };
  // The caller bounds page pictures separately. This also protects direct probes.
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > 3_200_000) throw new GenerationError('input_limit');
  return body;
}

export function anthropicUsage(body, model) {
  const u = body?.usage, input = u?.input_tokens, outputTokens = u?.output_tokens;
  const cached = u?.cache_read_input_tokens ?? 0, written = u?.cache_creation_input_tokens ?? 0;
  const thinking = u?.output_tokens_details?.thinking_tokens ?? 0;
  if (![input, outputTokens, cached, written, thinking].every(tokens) || thinking > outputTokens) throw new GenerationError('usage');
  // This adapter requests no cache writes. Unexpected writes cannot be settled
  // as ordinary input; retain the reservation and report the provider's usage.
  if (written !== 0) throw new GenerationError('usage');
  const usage = { inputTokens: input + cached, outputTokens, model };
  try { usageCost(usage); } catch { throw new GenerationError('usage'); }
  return usage;
}

async function post(path, body, { key, fetchImpl, timeoutMs, live }) {
  let response;
  try {
    response = await fetchImpl(ORIGIN + path, {
      method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(Math.max(1, timeoutMs)), ...(live ? { live } : {}),
    });
  } catch (error) {
    if (error instanceof HttpsError && error.code === 'resource-exhausted') throw error;
    throw new GenerationError(['TimeoutError', 'AbortError'].includes(error?.name) ? 'timeout' : 'connection');
  }
  let result;
  try { result = await response.json(); } catch { throw new GenerationError('provider'); }
  if (!response.ok) throw response.status === 402 ? new GenerationError('billing') : httpFailure(response.status, response.status === 404 ? 'model_not_found' : result?.error?.type);
  return result;
}

export async function generateAnthropic({ request, schema, fetchImpl = trackedFetch, secretProvider = readProviderSecret, key, timeoutMs = 180000 }) {
  checkModel(request.model);
  const body = anthropicRequestBody(request), started = Date.now();
  const apiKey = key ?? await secretProvider('anthropic');
  if (typeof apiKey !== 'string' || !apiKey.trim()) throw new GenerationError('credentials');
  const { max_tokens, stream, service_tier, ...countBody } = body;
  // Provider-native counting includes the actual tokenizer, images and schema.
  // This endpoint is free; content is never sent to OpenAI for token counting.
  const counted = await post('/v1/messages/count_tokens', countBody, { key: apiKey, fetchImpl, timeoutMs: Math.min(20000, timeoutMs) });
  if (!tokens(counted?.input_tokens) || counted.input_tokens + 1000 > modelInputLimit(request.model)) throw new GenerationError('input_limit');
  const remaining = timeoutMs - (Date.now() - started);
  if (remaining <= 0) throw new GenerationError('timeout');
  // A key may have been replaced or removed while token counting was in flight.
  // Only administrator capability probes deliberately pin a candidate key.
  const generationKey = key ?? await secretProvider('anthropic');
  if (typeof generationKey !== 'string' || !generationKey.trim()) throw new GenerationError('credentials');
  const live = liveRequest(request.text?.format?.name, 'messages');
  const result = await post('/v1/messages', live ? { ...body, stream: true } : body, { key: generationKey, fetchImpl, timeoutMs: remaining, live });
  if (result?.stop_reason === 'refusal' || result?.content?.some(part => part.type === 'refusal')) throw new GenerationError('refusal');
  if (result?.stop_reason === 'max_tokens') throw new GenerationError('output_limit');
  if (result?.stop_reason !== 'end_turn' || !Array.isArray(result.content)) throw new GenerationError('incomplete');
  const usage = anthropicUsage(result, request.model);
  if (usage.outputTokens > body.max_tokens) throw new GenerationError('usage');
  const output = result.content.filter(part => part.type === 'text').map(part => part.text).join('');
  let value;
  try { value = validate(schema, JSON.parse(output)); } catch { throw new GenerationError('output_validation'); }
  return { value, usage };
}

export async function checkAnthropicModel(model, { key, fetchImpl = trackedFetch, timeoutMs = 90000 } = {}) {
  const schema = { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } };
  const request = { model, instructions: 'Return exactly the requested JSON object.', input: '{"ok":true}', max_output_tokens: 2048, reasoning: { effort: 'low' }, text: { format: { name: 'connection_check', schema } } };
  const result = await generateAnthropic({ request, schema, key, fetchImpl, timeoutMs });
  if (result.value.ok !== true) throw new GenerationError('output_validation');
  return { available: true, model };
}
