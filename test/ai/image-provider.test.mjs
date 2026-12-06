import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { googleImageRequest, generateGoogleImage, routedImageResponse, normaliseImageBytes, checkGoogleImageModel, imageRouteStatus } from '../../functions/ai/image-provider.js';
import { characterImage } from '../../functions/video/contract.js';
import { generateDefinitionPicture } from '../../functions/definitions/pictures.js';
import { prepareEditorialIllustration } from '../../functions/ai/illustration.js';
import { jpegSize } from '../../functions/ai/material-contract.js';

const model = 'gemini-3.1-flash-image';
const request = { model: 'gpt-image-2.5-flare', prompt: 'Preserve this exact teaching scene.', n: 1, size: '1024x1024', quality: 'low', output_format: 'jpeg', output_compression: 65 };
const dbFor = (routes, status = 'verified') => ({ doc: path => ({ get: async () => path === 'aiRouting/settings' ? { exists: true, data: () => ({ routes }) } : { get: key => key === 'status' ? status : undefined } }) });
const fails = reason => error => error.reason === reason && !error.message.includes('SECRET');

// Small, valid PNG fixture built locally without invoking a model or storing artwork.
function pngFixture() {
  const crc = data => { let c = 0xffffffff; for (const byte of data) { c ^= byte; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; };
  const chunk = (name, data) => { const type = Buffer.from(name), length = Buffer.alloc(4), checksum = Buffer.alloc(4); length.writeUInt32BE(data.length); checksum.writeUInt32BE(crc(Buffer.concat([type, data]))); return Buffer.concat([length, type, data, checksum]); };
  const header = Buffer.alloc(13); header.writeUInt32BE(32, 0); header.writeUInt32BE(24, 4); header[8] = 8; header[9] = 2;
  const pixels = Buffer.alloc(24 * (1 + 32 * 3));
  for (let y = 0; y < 24; y++) for (let x = 0; x < 32; x++) { const i = y * 97 + 1 + x * 3; pixels[i] = x * 8; pixels[i + 1] = y * 10; pixels[i + 2] = 180; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}
const png = pngFixture(), encoded = png.toString('base64');
const complete = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Created.' }, { inlineData: { mimeType: 'image/png', data: encoded } }] } }], usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 1122, thoughtsTokenCount: 10, totalTokenCount: 1152, candidatesTokensDetails: [{ modality: 'IMAGE', tokenCount: 1120 }, { modality: 'TEXT', tokenCount: 2 }] } };
const options = { project: 'test-project', tokenProvider: async () => 'cloud-test-token', normalise: async bytes => bytes };
const respond = data => async () => ({ ok: true, status: 200, json: async () => data });

test('native image requests retain reference order, teaching prompt, MIME and bounded output', () => {
  const refs = [{ image_url: 'data:image/png;base64,' + encoded }, { image_url: 'data:image/jpeg;base64,/9j/AA==' }];
  const body = googleImageRequest({ ...request, images: refs, size: '1024x1536' });
  assert.deepEqual(body.contents[0].parts.slice(0, 2), [{ inlineData: { mimeType: 'image/png', data: encoded } }, { inlineData: { mimeType: 'image/jpeg', data: '/9j/AA==' } }]);
  assert.equal(body.contents[0].parts[2].text, request.prompt + '\nReturn exactly one finished image.');
  assert.deepEqual(body.generationConfig, { responseModalities: ['TEXT', 'IMAGE'], candidateCount: 1, maxOutputTokens: 4096, imageConfig: { aspectRatio: '2:3', imageSize: '1K', imageOutputOptions: { mimeType: 'image/jpeg', compressionQuality: 65 } } });
  assert.deepEqual(googleImageRequest({ ...request, output_format: 'png', size: '1536x1024' }).generationConfig.imageConfig, { aspectRatio: '3:2', imageSize: '1K', imageOutputOptions: { mimeType: 'image/png' } });
  for (const change of [{ mask: '' }, { mask: 'mask' }, { n: 2 }, { size: 'auto' }, { output_format: 'webp' }, { images: [{ image_url: 'https://private.example/image' }] }, { images: Array(15).fill(refs[0]) }, { prompt: 'x'.repeat(30001) }]) assert.throws(() => googleImageRequest({ ...request, ...change }), fails('request'));
});

test('a saved image choice changes the real endpoint, body and credential, including on a warm instance', async () => {
  const routes = {}, db = dbFor(routes), calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return { ok: true, json: async () => url.includes('aiplatform') ? complete : { data: [{ b64_json: encoded }] } }; };
  await routedImageResponse('lesson_image', { apiKey: 'openai-test-secret', request, db, fetchImpl, ...options });
  assert.equal(calls[0].url, 'https://api.openai.com/v1/images/generations');
  assert.deepEqual(calls[0].body, request);
  assert.equal(calls[0].init.headers.Authorization, 'Bearer openai-test-secret');
  routes.lesson_image = model;
  const response = await routedImageResponse('lesson_image', { apiKey: 'openai-test-secret', request, db, fetchImpl, ...options });
  assert.equal(calls[1].url, `https://aiplatform.googleapis.com/v1/projects/test-project/locations/global/publishers/google/models/${model}:generateContent`);
  assert.equal(calls[1].init.headers.Authorization, 'Bearer cloud-test-token');
  assert.ok(!JSON.stringify(calls[1]).includes('openai-test-secret'));
  assert.equal((await response.json()).data[0].b64_json, encoded);
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.deepEqual(call.init.costMetadata, { action: 'lesson_image' });
    assert.equal(Object.hasOwn(call.body, 'costMetadata'), false);
  }
  routes.lesson_image = 'gpt-realtime-2.1';
  await assert.rejects(routedImageResponse('lesson_image', { request, db, fetchImpl, ...options }), fails('provider'));
  assert.equal(calls.length, 2);
});

test('Google image transport uses native REST output options for both image models and storage formats', async () => {
  for (const selected of ['gemini-3.1-flash-image', 'gemini-3-pro-image']) for (const format of ['jpeg', 'png']) {
    let calls = 0;
    const result = await generateGoogleImage(selected, { ...request, output_format: format }, { ...options, fetchImpl: async (url, init) => {
      calls++; assert.match(url, new RegExp('/models/' + selected.replaceAll('.', '\\.') + ':generateContent$'));
      const config = JSON.parse(init.body).generationConfig.imageConfig;
      // The native ImageConfig schema accepts imageOutputOptions. The SDK-only
      // convenience fields would be rejected by the REST service as HTTP 400.
      assert.deepEqual(Object.keys(config).sort(), ['aspectRatio', 'imageOutputOptions', 'imageSize']);
      assert.deepEqual(config.imageOutputOptions, { mimeType: 'image/' + format, ...(format === 'jpeg' ? { compressionQuality: 65 } : {}) });
      return { ok: true, status: 200, json: async () => complete };
    } });
    assert.equal(calls, 1); assert.ok(result.bytes.equals(png));
  }
});

test('a worker uses the exact image model it reserved, with strict action compatibility', async () => {
  let called = 0;
  await routedImageResponse('import_picture', { request, resolvedModel: model, db: { doc() { throw Error('route must not be reread'); } }, ...options, fetchImpl: async (url) => { called++; assert.match(url, /gemini-3.1-flash-image:generateContent$/); return { ok: true, json: async () => complete }; } });
  assert.equal(called, 1);
  await assert.rejects(routedImageResponse('recording_speech', { request, resolvedModel: model, ...options }), fails('model_access'));
});

test('image generation fails closed on denied access, missing images, limits and malformed provider output', async () => {
  for (const [status, reason] of [[401, 'access'], [403, 'access'], [404, 'model_access'], [429, 'rate_limit'], [400, 'request'], [500, 'provider']]) await assert.rejects(generateGoogleImage(model, request, { ...options, fetchImpl: async () => ({ ok: false, status, json: async () => ({ error: { message: 'SECRET' } }) }) }), fails(reason));
  for (const [data, reason] of [[null, 'incomplete'], [{ promptFeedback: { blockReason: 'SAFETY' } }, 'refusal'], [{ candidates: [{ finishReason: 'MAX_TOKENS' }] }, 'output_limit'], [{ candidates: [{ finishReason: 'IMAGE_SAFETY' }] }, 'refusal'], [{ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'No image' }] } }] }, 'output_validation'], [{ candidates: [{ finishReason: 'STOP', content: { parts: [complete.candidates[0].content.parts[1], complete.candidates[0].content.parts[1]] } }] }, 'output_validation']]) await assert.rejects(generateGoogleImage(model, request, { ...options, fetchImpl: respond(data) }), fails(reason));
  await assert.rejects(generateGoogleImage(model, request, { ...options, tokenProvider: async () => { throw Error('SECRET credentials'); } }), fails('access'));
  await assert.rejects(generateGoogleImage(model, request, { ...options, fetchImpl: async () => { throw Object.assign(Error('SECRET'), { name: 'TimeoutError' }); } }), fails('timeout'));
  await assert.rejects(generateGoogleImage('untrusted/model', request, options), fails('model_access'));
});

test('native PNG responses become valid bounded JPEGs for existing storage contracts', async () => {
  const converted = await normaliseImageBytes(png, 'image/png', { format: 'jpeg', size: '1536x1024', maxBytes: 600000 });
  assert.ok(converted.length >= 100 && converted.length <= 600000);
  assert.deepEqual(jpegSize(converted), { width: 1536, height: 1024 });
  assert.deepEqual(await normaliseImageBytes(converted, 'image/jpeg', { format: 'jpeg', size: '1536x1024', maxBytes: 600000 }), converted);
  assert.deepEqual(await normaliseImageBytes(png, 'image/png', { format: 'png', size: '1536x1024', maxBytes: 600000 }), png);
  await assert.rejects(normaliseImageBytes(Buffer.alloc(100), 'image/jpeg', { format: 'jpeg', size: '1024x1024', maxBytes: 600000 }), fails('output_validation'));
  const tooLarge = Buffer.from(png); tooLarge.writeUInt32BE(65535, 16);
  await assert.rejects(normaliseImageBytes(tooLarge, 'image/png', { format: 'jpeg', size: '1024x1024', maxBytes: 600000 }), fails('output_validation'));
});

test('admin image check is a bounded real image operation; teacher readiness never generates', async () => {
  let sent;
  const checked = await checkGoogleImageModel(model, { ...options, fetchImpl: async (_url, init) => { sent = JSON.parse(init.body); return { ok: true, json: async () => complete }; } });
  assert.equal(checked.model, model); assert.equal(checked.provider, 'Google Cloud'); assert.equal(checked.region, 'global');
  assert.deepEqual(checked.usage, complete.usageMetadata); assert.equal(sent.generationConfig.maxOutputTokens, 4096); assert.equal(sent.generationConfig.imageConfig.imageSize, '1K');
  let called = 0;
  for (const [status, ready] of [['verified', true], ['failed', false]]) {
    const result = await imageRouteStatus('designer_image', { db: dbFor({ designer_image: model }, status), fetchImpl: async () => { called++; } });
    assert.deepEqual(result, { model, ready });
  }
  assert.equal(called, 0);
  const status = await imageRouteStatus('designer_image', { apiKey: 'test-only', db: dbFor({ designer_image: 'gpt-image-2.5-flare' }), fetchImpl: async url => { called++; assert.equal(url, 'https://api.openai.com/v1/models/gpt-image-2.5-flare'); return { ok: true }; } });
  assert.equal(status.ready, true); assert.equal(called, 1);
});

test('Designer edit references use the configured image model and keep PNG storage', async () => {
  const image = 'data:image/png;base64,' + encoded;
  const bytes = await characterImage('unused-openai-key', 'Keep the same person; change the background.', [image], async (url, init) => {
    assert.match(url, /gemini-3-pro-image:generateContent$/);
    const body = JSON.parse(init.body); assert.deepEqual(body.contents[0].parts[0], { inlineData: { mimeType: 'image/png', data: encoded } });
    assert.equal(body.generationConfig.imageConfig.imageOutputOptions.mimeType, 'image/png');
    return { ok: true, json: async () => complete };
  }, { action: 'designer_image_edit', db: dbFor({ designer_image_edit: 'gemini-3-pro-image' }), project: 'test-project', tokenProvider: options.tokenProvider });
  assert.deepEqual(bytes, png);
});

test('existing OpenAI illustration and definition prompts, models and verification remain intact', async () => {
  const jpeg = await normaliseImageBytes(png, 'image/png', { format: 'jpeg', size: '1024x1024', maxBytes: 600000 });
  const fetchImpl = async (url, init) => { assert.equal(url, 'https://api.openai.com/v1/images/generations'); const body = JSON.parse(init.body); assert.ok(['gpt-image-2.5-flare', 'gpt-image-2.5-sunburst'].includes(body.model)); assert.equal(body.output_format, 'jpeg'); assert.match(body.prompt, /No text/); return { ok: true, json: async () => ({ data: [{ b64_json: jpeg.toString('base64') }] }) }; };
  const picture = await generateDefinitionPicture('test-only', { prompt: 'An adult opening a window.' }, 'editorial', fetchImpl);
  assert.ok(picture.startsWith('data:image/jpeg;base64,'));
  let reviewed = false;
  const illustration = await prepareEditorialIllustration({ prompt: 'A teacher pointing at one book.', learnerAction: 'Identify the book.' }, { apiKey: 'test-only', model: 'gpt-6.1-sol', fetchImpl, generate: async input => { reviewed = true; assert.equal(input.name, 'image_review'); assert.equal(input.sourceImages[0], picture); return { value: { selection: 1, alt: 'A teacher points at a book.', reason: 'Matches the scene.' } }; } });
  assert.equal(reviewed, true); assert.deepEqual(illustration.bytes, jpeg);
});
