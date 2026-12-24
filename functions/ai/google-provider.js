import { trackedFetch } from '../costs/fetch.js';
import { HttpsError } from 'firebase-functions/v2/https';
import { TEXT_MODELS } from './models.js';
import { GenerationError, httpFailure } from './errors.js';
import { MAX_INPUT_TOKENS, MAX_OUTPUT_TOKENS, modelOutputLimit, checkModel, usageCost } from './budget.js';
import { validate } from './contract.js';
import { liveRequest } from './live.js';

const METADATA_ROOT = 'http://metadata.google.internal/computeMetadata/v1';
const validProject = value => typeof value === 'string' && /^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(value);
let cachedToken;

function networkFailure(error) {
  if (error instanceof HttpsError && error.code === 'resource-exhausted') return error;
  return new GenerationError(['TimeoutError', 'AbortError'].includes(error?.name) ? 'timeout' : 'connection');
}
function googleFailure(status, body) {
  // OAuth failures refer to the attached service account, never a teacher's API key.
  if (status === 401 || status === 403) return new GenerationError('access');
  return httpFailure(status, status === 404 ? 'model_not_found' : body?.error?.code);
}

// Runtime service-account identity only. No downloaded key, browser token, or key textbox.
// https://cloud.google.com/docs/authentication/application-default-credentials
export async function googleAccessToken({ fetchImpl = globalThis.fetch, timeoutMs = 8000 } = {}) {
  if (fetchImpl === globalThis.fetch && cachedToken?.expiresAt > Date.now() + 60000) return cachedToken.value;
  let response;
  try {
    response = await fetchImpl(`${METADATA_ROOT}/instance/service-accounts/default/token`, {
      headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) { throw networkFailure(error); }
  if (!response.ok) throw new GenerationError('access');
  let body;
  try { body = await response.json(); } catch { throw new GenerationError('access'); }
  if (typeof body?.access_token !== 'string' || !body.access_token || !Number.isFinite(body.expires_in) || body.expires_in <= 0 || body.token_type !== 'Bearer') throw new GenerationError('access');
  if (fetchImpl === globalThis.fetch) cachedToken = { value: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
  return body.access_token;
}

export function googleProject() {
  const project = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
  if (validProject(project)) return project;
  try {
    const configured = JSON.parse(process.env.FIREBASE_CONFIG ?? '{}').projectId;
    if (validProject(configured)) return configured;
  } catch { /* Only fixed error text leaves this module. */ }
  throw new GenerationError('access');
}

export function googleRequestBody(request) {
  const model = TEXT_MODELS[request.model];
  if (model?.api !== 'google-cloud') throw new GenerationError('model_access');
  if (!Number.isSafeInteger(request.max_output_tokens) || request.max_output_tokens < 1) throw new GenerationError('request');
  const source = request.input;
  const content = typeof source === 'string' ? source : source?.[0]?.content?.map(part => {
    if (part.type === 'input_text') return { type: 'text', text: part.text };
    if (part.type === 'input_image' && model.supportsImages) return { type: 'image_url', image_url: { url: part.image_url, detail: 'high' } };
    throw new GenerationError('request');
  });
  if (!content) throw new GenerationError('request');
  return {
    model: model.requestModel,
    messages: [{ role: 'system', content: request.instructions }, { role: 'user', content }],
    response_format: { type: 'json_schema', json_schema: { name: request.text.format.name, strict: true, schema: request.text.format.schema } },
    max_tokens: Math.min(request.max_output_tokens, MAX_OUTPUT_TOKENS, modelOutputLimit(request.model)),
    stream: false,
    ...(model.family === 'Gemini' ? { reasoning_effort: request.reasoning?.effort ?? 'low' } : {}),
  };
}

export function googleUsage(body, model) {
  const usage = body?.usage;
  const inputTokens = usage?.prompt_tokens, completion = usage?.completion_tokens, total = usage?.total_tokens;
  const nestedReasoning = usage?.completion_tokens_details?.reasoning_tokens;
  const reasoning = nestedReasoning ?? usage?.reasoning_tokens ?? 0;
  const cached = usage?.prompt_tokens_details?.cached_tokens ?? 0;
  const valid = value => Number.isSafeInteger(value) && value >= 0;
  if (![inputTokens, completion, total, reasoning, cached].every(valid) || cached > inputTokens) throw new GenerationError('usage');
  if (nestedReasoning !== undefined && usage.reasoning_tokens !== undefined && nestedReasoning !== usage.reasoning_tokens) throw new GenerationError('usage');
  // Google can return completion excluding reasoning; other endpoints include it.
  // Total tokens disambiguates both documented representations without double counting.
  const outputTokens = total - inputTokens;
  if (outputTokens !== completion && outputTokens !== completion + reasoning) throw new GenerationError('usage');
  if (reasoning > outputTokens) throw new GenerationError('usage');
  const result = { inputTokens, outputTokens, ...(model && (TEXT_MODELS[model]?.input > 2 || TEXT_MODELS[model]?.output > 10) ? { model } : {}) };
  try { usageCost(result); } catch { throw new GenerationError('usage'); }
  return result;
}

async function requestJson(url, body, { fetchImpl, token, timeoutMs, live }) {
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(Math.max(1, timeoutMs)), ...(live ? { live } : {}),
    });
  } catch (error) { throw networkFailure(error); }
  let data;
  try { data = await response.json(); } catch (error) { throw networkFailure(error); }
  if (!response.ok) throw googleFailure(response.status, data);
  return data;
}

// We cannot use one provider's tokenizer to enforce another provider's budget.
// Text is bounded by UTF-8 bytes (including schema/instructions), plus headroom.
// Gemini's preflight counts are estimates. Also reserve twice the documented
// 1,120-token HIGH image limit per image, rather than relying on that estimate.
// https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/get-started-with-gemini-3
async function checkGoogleInput(body, request, { project, fetchImpl, token, deadline }) {
  const images = Array.isArray(body.messages[1].content) ? body.messages[1].content.filter(part => part.type === 'image_url') : [];
  const textBody = images.length ? { ...body, messages: [body.messages[0], { ...body.messages[1], content: body.messages[1].content.filter(part => part.type !== 'image_url') }] } : body;
  let upperBound = Buffer.byteLength(JSON.stringify(textBody), 'utf8') + 1000;
  if (upperBound > MAX_INPUT_TOKENS) throw new GenerationError('input_limit');
  if (images.length) {
    if (TEXT_MODELS[request.model].family !== 'Gemini') throw new GenerationError('request');
    const parts = images.map(part => {
      const match = /^data:image\/jpeg;base64,([a-zA-Z0-9+/]+=*)$/.exec(part.image_url.url);
      if (!match) throw new GenerationError('request');
      return { inlineData: { mimeType: 'image/jpeg', data: match[1] } };
    });
    const count = await requestJson(`https://aiplatform.googleapis.com/v1/projects/${project}/locations/global/publishers/google/models/${request.model}:countTokens`, { contents: [{ role: 'user', parts }] }, { fetchImpl, token, timeoutMs: Math.min(20000, deadline - Date.now()) });
    if (!Number.isSafeInteger(count?.totalTokens) || count.totalTokens < 0) throw new GenerationError('usage');
    upperBound += Math.max(count.totalTokens, images.length * 2240);
  }
  if (upperBound > MAX_INPUT_TOKENS) throw new GenerationError('input_limit');
}

export async function generateGoogle({ request, schema, fetchImpl = trackedFetch, tokenProvider = googleAccessToken, project, timeoutMs = 180000 }) {
  checkModel(request.model);
  const body = googleRequestBody(request);
  if (!Number.isSafeInteger(body.max_tokens) || body.max_tokens < 1) throw new GenerationError('request');
  const projectId = project ?? googleProject();
  if (!validProject(projectId)) throw new GenerationError('access');
  const deadline = Date.now() + timeoutMs;
  let token;
  try { token = await tokenProvider({ timeoutMs: Math.min(8000, timeoutMs) }); }
  catch (error) { throw error instanceof GenerationError ? error : new GenerationError('access'); }
  if (typeof token !== 'string' || !token) throw new GenerationError('access');
  await checkGoogleInput(body, request, { project: projectId, fetchImpl, token, deadline });
  if (Date.now() >= deadline) throw new GenerationError('timeout');
  // The totals come with the last piece only when they are asked for.
  const live = liveRequest(request.text?.format?.name, 'chat');
  const data = await requestJson(`https://aiplatform.googleapis.com/v1/projects/${projectId}/locations/global/endpoints/openapi/chat/completions`, live ? { ...body, stream: true, stream_options: { include_usage: true } } : body, { fetchImpl, token, timeoutMs: deadline - Date.now(), live });
  const choice = data?.choices?.[0];
  if (choice?.finish_reason === 'length') throw new GenerationError('output_limit');
  if (choice?.finish_reason === 'content_filter' || choice?.message?.refusal) throw new GenerationError('refusal');
  if (choice?.finish_reason !== 'stop') throw new GenerationError('incomplete');
  const usage = googleUsage(data, request.model);
  let value;
  try { value = validate(schema, JSON.parse(choice.message.content)); } catch { throw new GenerationError('output_validation'); }
  return { value, usage };
}

export async function checkGoogleModel(model, options = {}) {
  const schema = { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } };
  // Leave room for internal thinking even though the required answer is tiny.
  const pro = model === 'gemini-3.1-pro-preview';
  const request = { model, instructions: 'Return only the requested JSON object.', input: '{"ok":true}', max_output_tokens: pro ? 2048 : 1024, reasoning: { effort: pro ? 'low' : 'minimal' }, text: { format: { name: 'connection_check', schema } } };
  const result = await generateGoogle({ ...options, request, schema, timeoutMs: 30000 });
  if (result.value.ok !== true) throw new GenerationError('output_validation');
  return { model, provider: 'Google Cloud', region: 'global', usage: result.usage };
}
