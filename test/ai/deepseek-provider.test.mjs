import test from 'node:test';
import assert from 'node:assert/strict';
import { deepSeekRequestBody, deepSeekUsage, generateDeepSeek, checkDeepSeekModel } from '../../functions/ai/deepseek-provider.js';
import { generate } from '../../functions/ai/provider.js';
import { createRequire } from 'node:module';
import { asProven } from './proven-fixture.mjs';
const asProvenAll = work => asProven({ activities: 'deepseek-v4-pro', review: 'deepseek-v4-pro', editorial_repair: 'deepseek-v4-pro' }, () => asProven({ activities: 'deepseek-flash', review: 'deepseek-flash', editorial_repair: 'deepseek-flash' }, work));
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
    assert.deepEqual(result, { value: { ok: true }, usage: { inputTokens: 100, outputTokens: 60, model } });
  }
});

test('direct usage includes reasoning once, validates cache totals and fails closed on limits', () => {
  assert.deepEqual(deepSeekUsage(complete, 'deepseek-v4-pro'), { inputTokens: 100, outputTokens: 60, model: 'deepseek-v4-pro' });
  for (const patch of [{ total_tokens: 159 }, { output_tokens: 24001, total_tokens: 24101 }, { input_tokens: -1 }, { input_tokens_details: { cached_tokens: 101 } }, { output_tokens_details: { reasoning_tokens: 61 } }, { total_tokens: undefined }]) assert.throws(() => deepSeekUsage({ usage: { ...complete.usage, ...patch } }, 'deepseek-v4-pro'), fails('usage'));
});

test('direct DeepSeek preserves refusal, truncation, validation and safe error behavior', async () => {
  for (const [status, reason] of [[401, 'credentials'], [402, 'billing'], [403, 'access'], [404, 'model_access'], [429, 'rate_limit'], [500, 'provider']]) await assert.rejects(generateDeepSeek({ ...options, fetchImpl: async () => ({ ok: false, status, json: async () => ({ error: { message: 'SECRET' } }) }) }), fails(reason));
  for (const [body, reason] of [[null, 'provider'], [{ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } }, 'output_limit'], [{ status: 'incomplete', incomplete_details: { reason: 'content_filter' } }, 'refusal'], [{ ...complete, output: [{ type: 'message', content: [{ type: 'output_text', text: '{"wrong":true}' }] }] }, 'output_validation']]) await assert.rejects(generateDeepSeek({ ...options, fetchImpl: response(body) }), fails(reason));
  const guard = new HttpsError('resource-exhausted', 'AI spending safeguard reached.');
  await assert.rejects(generateDeepSeek({ ...options, fetchImpl: async () => { throw guard; } }), error => error === guard);
});

test('oversized direct requests never read a key or call a token-count endpoint', async () => {
  let calls = 0;
  await assert.rejects(generateDeepSeek({ ...options, request: { ...request, input: 'x'.repeat(250000) }, secretProvider: async () => { calls++; }, fetchImpl: async () => { calls++; } }), fails('input_limit'));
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

test('Class Create a task requests retain all native tools and fit the same dollar reservation', async () => asProvenAll(async () => {
  const { taskCreationSchema, activityInstructions } = await import('../../functions/ai/activities.js');
  const { modelInputLimit } = await import('../../functions/ai/budget.js');
  const fullSchema = taskCreationSchema(false);
  let calls = 0;
  for (const model of ['deepseek-v4-pro', 'deepseek-flash']) {
    await assert.rejects(generate({ name: 'activities', schema: fullSchema, instructions: activityInstructions,
      input: { brief: { objectives: 'Create a complete reading lesson.', duration: 60 }, approvedPlan: { learnerMaterials: [{ task: 'Original lesson material. '.repeat(1200) }] } },
      routingDb: { doc: () => ({ get: async () => ({ exists: true, data: () => ({ routes: { activities: model } }) }) }) },
      deepseekSecretProvider: async () => 'synthetic-test-only',
      fetchImpl: async (url, init) => {
        calls++;
        assert.equal(url, 'https://api.deepseek.com/responses');
        const body = JSON.parse(init.body);
        assert.equal(body.model, model);
        assert.ok(body.text.format.schema.$defs.importElement.anyOf.some(branch => branch.properties.kind.enum[0] === 'ca-board'));
        assert.ok(Buffer.byteLength(init.body) + 1000 < modelInputLimit(model));
        assert.match(body.instructions, /AVAILABLE EDITOR CATALOGUE/);
        return { ok: false, status: 429, json: async () => ({}) };
      },
    }), fails('rate_limit'));
  }
  assert.equal(calls, 2);
}));

test('direct byte limits include multibyte text and reject exactly one byte beyond the bound', async () => {
  const { modelInputLimit } = await import('../../functions/ai/budget.js');
  for (const model of ['deepseek-v4-pro', 'deepseek-flash']) {
    const base = { ...request, model, input: '漢字' };
    const overhead = Buffer.byteLength(JSON.stringify(deepSeekRequestBody(base))) + 1000;
    const exact = { ...base, input: base.input + 'x'.repeat(modelInputLimit(model) - overhead) };
    assert.equal(Buffer.byteLength(JSON.stringify(deepSeekRequestBody(exact))) + 1000, modelInputLimit(model));
    assert.throws(() => deepSeekRequestBody({ ...exact, input: exact.input + 'x' }), fails('input_limit'));
    assert.deepEqual(deepSeekUsage({ ...complete, model: 'untrusted-alias' }, model), { model, inputTokens: 100, outputTokens: 60 });
    const atLimit = { usage: { input_tokens: 250000, output_tokens: 24000, total_tokens: 274000 } };
    assert.deepEqual(deepSeekUsage(atLimit, model), { model, inputTokens: 250000, outputTokens: 24000 });
    assert.throws(() => deepSeekUsage({ usage: { ...atLimit.usage, input_tokens: 250001, total_tokens: 274001 } }, model), fails('usage'));
    assert.throws(() => deepSeekUsage({ usage: { ...atLimit.usage, output_tokens: 24001, total_tokens: 274001 } }, model), fails('usage'));
  }
  assert.throws(() => deepSeekUsage(complete, 'unknown-provider-model'), fails('usage'));
});

test('the real Class planner stage contract fits direct DeepSeek with its approved seven-stage plan', async () => asProvenAll(async () => {
  const { activitySchema, activityInstructions } = await import('../../functions/ai/activities.js');
  const { generationSchema } = await import('../../functions/ai/contract.js');
  const { stageContract } = await import('../../functions/ai/sequence.js');
  const contract = stageContract('activities', generationSchema(activitySchema), { stages: Array.from({ length: 7 }, (_, i) => ({ id: `s${i}`, minutes: 10, title: `Stage ${i + 1}`, aim: 'Read accurately.', interaction: 'pairs' })) });
  let calls = 0;
  await assert.rejects(generate({ name: 'activities', schema: contract.schema, instructions: activityInstructions + contract.instructions,
    input: { ...contract.input, approvedPlan: { learnerMaterials: [{ task: 'Original reading and task material. '.repeat(1000) }] } },
    routingDb: { doc: () => ({ get: async () => ({ exists: true, data: () => ({ routes: { activities: 'deepseek-v4-pro' } }) }) }) },
    deepseekSecretProvider: async () => 'synthetic-test-only', fetchImpl: async (_url, init) => {
      calls++; const body = JSON.parse(init.body);
      assert.equal(Object.keys(body.text.format.schema.properties.tasks.properties).length, 7);
      return { ok: false, status: 429, json: async () => ({}) };
    },
  }), fails('rate_limit'));
  assert.equal(calls, 1);
}));

test('DeepSeek identifies body timeouts, malformed responses and provider failed states safely',async()=>{
 for(const name of ['TimeoutError','AbortError']) {
  const error=Object.assign(new Error('SECRET_BODY'),{name});
  await assert.rejects(generateDeepSeek({...options,fetchImpl:async()=>({ok:true,json:async()=>{throw error;}})}),fails('timeout'));
  await assert.rejects(generateDeepSeek({...options,fetchImpl:async()=>{throw error;}}),fails('timeout'));
 }
 for(const [body,reason] of [[{},'provider'],[{status:'failed',error:{code:'insufficient_quota',message:'SECRET'}},'billing'],[{status:'failed',error:{message:'SECRET'}},'provider'],[{status:'in_progress'},'incomplete']])
  await assert.rejects(generateDeepSeek({...options,fetchImpl:response(body)}),fails(reason));
 await assert.rejects(generateDeepSeek({...options,fetchImpl:async()=>{throw new SyntaxError('SECRET_BODY');}}),fails('provider'));
});

test('output validation preserves verified usage and only safe schema-owned diagnostics',async()=>{
 const {OutputValidationError,outputValidationUsage,outputValidationDiagnostic}=await import('../../functions/ai/errors.js');
 const nested={type:'object',additionalProperties:false,required:['items'],properties:{items:{type:'array',minItems:1,maxItems:2,items:{type:'object',additionalProperties:false,required:['title'],properties:{title:{type:'string',minLength:1,maxLength:10}}}}}};
 const cases=[
  [{items:[{title:''}]},{kind:'schema',path:'output.items[0].title',rule:'text',expected:{type:'string',minLength:1,maxLength:10,minimumAfterTrim:true}}],
  [{items:[{title:'fine',PRIVATE_FIELD:'PRIVATE_VALUE'}]},{kind:'schema',path:'output.items[0]',rule:'unknown_fields'}],
 ];
 for(const [value,diagnostic]of cases) {
  await assert.rejects(generateDeepSeek({...options,schema:nested,fetchImpl:response({...complete,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}]})}),error=>{
   assert.ok(error instanceof OutputValidationError);
   assert.deepEqual(outputValidationUsage(error),{model:'deepseek-v4-pro',inputTokens:100,outputTokens:60});
   assert.deepEqual(outputValidationDiagnostic(error),diagnostic);
   assert.deepEqual(error.candidate,value);
   assert.equal(Object.keys(error).includes('candidate'),false);
   assert.equal(JSON.stringify(error).includes('PRIVATE_'),false);
   const copy=outputValidationDiagnostic(error);copy.path='PRIVATE_MUTATION';assert.deepEqual(outputValidationDiagnostic(error),diagnostic);
   if(copy.expected){copy.expected.minLength=999;assert.deepEqual(outputValidationDiagnostic(error),diagnostic);assert.throws(()=>{error.validation.expected.minLength=999;},TypeError);}
   assert.throws(()=>{error.validation.path='PRIVATE_MUTATION';},TypeError);
   return true;
  });
 }
 await assert.rejects(generateDeepSeek({...options,fetchImpl:response({...complete,output:[{type:'message',content:[{type:'output_text',text:'PRIVATE_INVALID_JSON'}]}]})}),error=>{
  assert.deepEqual(outputValidationDiagnostic(error),{kind:'json',path:'output',rule:'syntax'});
  assert.ok(outputValidationUsage(error));assert.equal(Object.hasOwn(error,'candidate'),false);assert.equal(JSON.stringify(error).includes('PRIVATE_'),false);return true;
 });
 const forged=Object.assign(new Error('PRIVATE'),{usage:{model:'deepseek-v4-pro',inputTokens:100,outputTokens:60},validation:{kind:'schema',path:'PRIVATE_FIELD',rule:'text'}});
 assert.equal(outputValidationUsage(forged),null);assert.equal(outputValidationDiagnostic(forged),null);
 const invalidUsage=new OutputValidationError({usage:{inputTokens:-1,outputTokens:60},diagnostic:{kind:'schema',path:'output',rule:'object'},candidate:{}});
 assert.equal(outputValidationUsage(invalidUsage),null);assert.equal(Object.hasOwn(invalidUsage,'candidate'),false);
 const oversized=new OutputValidationError({usage:{model:'deepseek-v4-pro',inputTokens:100,outputTokens:60},diagnostic:{kind:'schema',path:'output',rule:'object'},candidate:{text:'x'.repeat(200001)}});
 assert.equal(Object.hasOwn(oversized,'candidate'),false);
 const withPrivateConstraint=new OutputValidationError({usage:{model:'deepseek-v4-pro',inputTokens:100,outputTokens:60},diagnostic:{kind:'schema',path:'output.title',rule:'text',expected:{type:'string',minLength:1,maxLength:5000,minimumAfterTrim:true,description:'PRIVATE_VALUE',enum:['PRIVATE_VALUE'],actual:'PRIVATE_VALUE'}},candidate:{}});
 assert.deepEqual(outputValidationDiagnostic(withPrivateConstraint).expected,{type:'string',minLength:1,maxLength:5000,minimumAfterTrim:true});
 assert.equal(JSON.stringify(withPrivateConstraint).includes('PRIVATE_VALUE'),false);
});
