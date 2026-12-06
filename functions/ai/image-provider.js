import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { trackedFetch } from '../costs/fetch.js';
import { MEDIA_MODELS, MEDIA_ACTIONS } from './models.js';
import { liveMediaModelFor } from './live-routing.js';
import { googleAccessToken, googleProject } from './google-provider.js';
import { GenerationError, httpFailure } from './errors.js';
import { PRICE_REVIEW_AFTER } from './budget.js';
import { jpegSize } from './material-contract.js';
import { resolveProviderKey } from './provider-secrets.js';

// Native Google Cloud GenerateContent, not the text-only compatibility endpoint.
// https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/image-generation
// REST uses nested imageOutputOptions, unlike the SDK's convenience fields.
// https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/rest/Shared.Types/GeminiExample#ImageConfig
const sizes = { '1024x1024': [1024, 1024, '1:1'], '1536x1024': [1536, 1024, '3:2'], '1024x1536': [1024, 1536, '2:3'] };
const MAX_PROVIDER_BYTES = 20 * 1024 * 1024;
const exec = promisify(execFile);
const validProject = value => typeof value === 'string' && /^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(value);
const failure = error => error instanceof GenerationError ? error : new GenerationError(['TimeoutError', 'AbortError'].includes(error?.name) ? 'timeout' : 'connection');

export function googleImageRequest(request) {
  if (typeof request.prompt !== 'string' || !request.prompt.trim() || Buffer.byteLength(request.prompt, 'utf8') > 30000 || request.n !== 1 || !sizes[request.size] || !['jpeg', 'png'].includes(request.output_format) || Object.hasOwn(request, 'mask'))
    throw new GenerationError('request');
  const images = request.images ?? [];
  if (!Array.isArray(images) || images.length > 14) throw new GenerationError('request');
  let inputBytes = 0;
  const parts = images.map(image => {
    const match = typeof image?.image_url === 'string' && /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(image.image_url);
    if (!match) throw new GenerationError('request');
    inputBytes += Buffer.byteLength(match[2], 'base64');
    if (inputBytes > 24 * 1024 * 1024) throw new GenerationError('input_limit');
    return { inlineData: { mimeType: match[1], data: match[2] } };
  });
  parts.push({ text: request.prompt + '\nReturn exactly one finished image.' });
  return {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'], candidateCount: 1, maxOutputTokens: 4096,
      imageConfig: { aspectRatio: sizes[request.size][2], imageSize: '1K', imageOutputOptions: { mimeType: 'image/' + request.output_format,
        ...(request.output_format === 'jpeg' ? { compressionQuality: request.output_compression ?? 65 } : {}) } },
    },
  };
}

function imageDimensions(bytes, mime) {
  if (mime === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216) {
    try { return jpegSize(bytes); } catch { throw new GenerationError('output_validation'); }
  }
  if (mime === 'image/png' && bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  throw new GenerationError('output_validation');
}

// Keep the existing storage MIME and byte/dimension limits. Never relabel PNG bytes as JPEG.
// Conversion uses the project's existing ffmpeg dependency, one still frame, bounded buffers,
// no URLs, no shell interpolation, and removes the private temporary files on every outcome.
export async function normaliseImageBytes(bytes, mime, { format, size, maxBytes }) {
  const dimension = imageDimensions(bytes, mime), [width, height] = sizes[size];
  if (!dimension.width || !dimension.height || dimension.width > 4096 || dimension.height > 4096) throw new GenerationError('output_validation');
  if (mime === 'image/' + format && dimension.width <= width && dimension.height <= height && bytes.length <= maxBytes) return bytes;
  const directory = await mkdtemp(join(tmpdir(), 'elt-image-'));
  try {
    const { default: ffmpeg } = await import('ffmpeg-static');
    const source = join(directory, 'source.' + (mime === 'image/png' ? 'png' : 'jpg'));
    const output = join(directory, 'image.' + (format === 'png' ? 'png' : 'jpg'));
    await writeFile(source, bytes);
    const filter = `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=white`;
    for (const quality of (format === 'jpeg' ? ['5', '9', '14'] : ['5'])) {
      await exec(ffmpeg, ['-v', 'error', '-nostdin', '-y', '-protocol_whitelist', 'file,pipe', '-i', source, '-frames:v', '1', '-vf', filter,
        ...(format === 'jpeg' ? ['-q:v', quality, '-pix_fmt', 'yuvj420p'] : ['-compression_level', '9']), output], { timeout: 15000, maxBuffer: 1024 * 1024 });
      const converted = await readFile(output);
      imageDimensions(converted, 'image/' + format);
      if (converted.length >= 100 && converted.length <= maxBytes) return converted;
    }
    throw new GenerationError('output_validation');
  } finally { await rm(directory, { recursive: true, force: true }); }
}

export async function generateGoogleImage(model, request, { fetchImpl = trackedFetch, tokenProvider = googleAccessToken, project, timeoutMs = 180000, maxBytes = 600000, normalise = normaliseImageBytes } = {}) {
  if (MEDIA_MODELS[model]?.api !== 'google-image' || Date.now() >= PRICE_REVIEW_AFTER) throw new GenerationError('model_access');
  const body = googleImageRequest(request), projectId = project ?? googleProject();
  if (!validProject(projectId)) throw new GenerationError('access');
  const deadline = Date.now() + timeoutMs;
  let token;
  try { token = await tokenProvider({ timeoutMs: Math.min(8000, timeoutMs) }); }
  catch { throw new GenerationError('access'); }
  if (typeof token !== 'string' || !token) throw new GenerationError('access');
  let response, data;
  try {
    response = await fetchImpl(`https://aiplatform.googleapis.com/v1/projects/${projectId}/locations/global/publishers/google/models/${model}:generateContent`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
    });
    data = await response.json();
  } catch (error) { throw failure(error); }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new GenerationError('access');
    throw httpFailure(response.status, response.status === 404 ? 'model_not_found' : data?.error?.code);
  }
  if (data?.promptFeedback?.blockReason) throw new GenerationError('refusal');
  const candidate = data?.candidates?.[0];
  if (candidate?.finishReason === 'MAX_TOKENS') throw new GenerationError('output_limit');
  if (['SAFETY', 'IMAGE_SAFETY', 'PROHIBITED_CONTENT', 'RECITATION'].includes(candidate?.finishReason)) throw new GenerationError('refusal');
  if (candidate?.finishReason !== 'STOP') throw new GenerationError('incomplete');
  const parts = candidate.content?.parts;
  const images = Array.isArray(parts) ? parts.filter(part => !part?.thought && part?.inlineData) : [];
  if (images.length !== 1) throw new GenerationError('output_validation');
  const image = images[0].inlineData;
  if (!['image/jpeg', 'image/png'].includes(image.mimeType) || typeof image.data !== 'string' || !image.data.length || image.data.length > Math.ceil(MAX_PROVIDER_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image.data))
    throw new GenerationError('output_validation');
  const bytes = Buffer.from(image.data, 'base64');
  if (bytes.length < 100 || bytes.length > MAX_PROVIDER_BYTES) throw new GenerationError('output_validation');
  const normalised = await normalise(bytes, image.mimeType, { format: request.output_format, size: request.size, maxBytes });
  return { bytes: normalised, usage: data.usageMetadata };
}

// Existing callers retain their response/storage contracts and OpenAI request bodies.
// The action id is fixed by server code. No client can supply a model or endpoint.
export async function routedImageResponse(action, { apiKey, request, fetchImpl = trackedFetch, timeoutMs = 180000, db, tokenProvider, project, maxBytes = 600000, normalise, resolvedModel, openaiSecretProvider } = {}) {
  // A worker may pin the server-resolved model before its spending reservation.
  const model = resolvedModel ?? await liveMediaModelFor(action, request.model, { db });
  if (!MEDIA_ACTIONS.find(item => item.id === action)?.models.includes(model) || MEDIA_MODELS[model]?.modality !== 'image') throw new GenerationError('model_access');
  if (Date.now() >= PRICE_REVIEW_AFTER) throw new GenerationError('model_access');
  const providerFetch = (url, options = {}) => fetchImpl(url, { ...options, costMetadata: { action } });
  if (MEDIA_MODELS[model]?.api === 'google-image') {
    const result = await generateGoogleImage(model, request, { fetchImpl: providerFetch, tokenProvider, project, timeoutMs, maxBytes, normalise });
    const body = { data: [{ b64_json: result.bytes.toString('base64') }], model, usageMetadata: result.usage };
    return { ok: true, status: 200, json: async () => body };
  }
  if (MEDIA_MODELS[model]?.provider !== 'OpenAI') throw new GenerationError('model_access');
  const currentKey = await resolveProviderKey('openai', apiKey, { secretProvider: openaiSecretProvider });
  return providerFetch(`https://api.openai.com/v1/images/${request.images?.length ? 'edits' : 'generations'}`, {
    method: 'POST', headers: { Authorization: `Bearer ${currentKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...request, model }), signal: AbortSignal.timeout(timeoutMs),
  });
}

export async function checkGoogleImageModel(model, options = {}) {
  const result = await generateGoogleImage(model, { prompt: 'Create one simple blue circle centred on a plain white background. No text.',
    n: 1, size: '1024x1024', output_format: 'jpeg', output_compression: 65 }, { ...options, timeoutMs: 60000 });
  return { model, provider: 'Google Cloud', region: 'global', usage: result.usage };
}

export async function checkOpenAIImageModel(model, { key, fetchImpl = trackedFetch } = {}) {
  if (MEDIA_MODELS[model]?.provider !== 'OpenAI' || MEDIA_MODELS[model]?.modality !== 'image') throw new GenerationError('model_access');
  const response = await routedImageResponse('lesson_image', { apiKey: key, openaiSecretProvider: async () => key, resolvedModel: model, fetchImpl, timeoutMs: 60000,
    request: { model, prompt: 'Create one simple blue circle centred on a plain white background. No text.', n: 1,
      size: '1024x1024', quality: 'low', output_format: 'jpeg', output_compression: 65 } });
  if (!response.ok) throw httpFailure(response.status);
  const body = await response.json(), data = body.data?.[0]?.b64_json;
  if (body.data?.length !== 1 || typeof data !== 'string' || data.length > 820000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new GenerationError('output_validation');
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length < 100 || bytes.length > 600 * 1024) throw new GenerationError('output_validation');
  imageDimensions(bytes, 'image/jpeg');
  return { model, provider: 'OpenAI', usage: body.usage };
}

// Teacher-facing readiness must describe the chosen route without a billable probe.
// Google readiness comes only from the authenticated administrator's real model check.
export async function imageRouteStatus(action, { db, apiKey, fetchImpl = fetch, openaiSecretProvider } = {}) {
  try {
    const model = await liveMediaModelFor(action, undefined, { db });
    if (MEDIA_MODELS[model]?.api === 'google-image') {
      const check = await db.doc('aiRoutingModelChecks/' + model).get();
      return { model, ready: check.get('status') === 'verified' };
    }
    if (MEDIA_MODELS[model]?.provider !== 'OpenAI') return { model, ready: false };
    const currentKey = await resolveProviderKey('openai', apiKey, { secretProvider: openaiSecretProvider });
    const response = await fetchImpl('https://api.openai.com/v1/models/' + encodeURIComponent(model), { headers: { Authorization: `Bearer ${currentKey}` }, signal: AbortSignal.timeout(15000) });
    return { model, ready: response.ok };
  } catch { return { ready: false }; }
}
