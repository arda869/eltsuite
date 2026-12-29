import test from 'node:test';
import assert from 'node:assert/strict';
import {trackedFetch} from '../../functions/costs/fetch.js';
import {costContext,newContext} from '../../functions/costs/context.js';
import {beginAttempt,settleAttempt} from '../../functions/costs/ledger.js';
import {normaliseUsage,usageObservations,calculateCost,GOOGLE_SPEECH_MODELS} from '../../functions/costs/pricing.js';

function memoryDb() {
 const data=new Map([['users/teacher',{role:'teacher'}],['aiAgreements/teacher',{answer:'yes'}]]);
 let queue=Promise.resolve();
 const snap=path=>{const value=structuredClone(data.get(path));return {exists:value!==undefined,get:key=>key.split('.').reduce((v,k)=>v?.[k],value),data:()=>value};};
 const db={data,doc(path){return {path,id:path.split('/').at(-1),get:async()=>snap(path),update:async patch=>data.set(path,{...data.get(path),...patch}),set:async(value,options)=>data.set(path,options?.merge?{...data.get(path),...value}:value)};},
 runTransaction(work){const pending=queue.then(()=>work({get:async ref=>snap(ref.path),set:(ref,value,options)=>data.set(ref.path,options?.merge?{...data.get(ref.path),...value}:value),update:(ref,value)=>data.set(ref.path,{...data.get(ref.path),...value}),create:(ref,value)=>{assert.equal(data.has(ref.path),false);data.set(ref.path,value);}}));queue=pending.catch(()=>{});return pending;}};
 return db;
}
const attempts=db=>[...db.data.entries()].filter(([path])=>path.startsWith('aiCostAttempts/')).map(([,record])=>record);
const textUsage={input_tokens:100,output_tokens:30,output_tokens_details:{reasoning_tokens:20}};
const openai='https://api.openai.com/v1/responses';
async function record({url=openai,request={model:'gpt-6.1-sol'},body={model:'gpt-6.1-sol',usage:textUsage},metadata,feature='lessonPlan',fetchImpl}={}) {
 const db=memoryDb(),context=newContext({uid:'teacher',feature,db});
 const response=await costContext.run(context,()=>trackedFetch(url,{method:'POST',body:JSON.stringify(request),costMetadata:metadata,headers:{Authorization:'Bearer PRIVATE_KEY'}},fetchImpl??(async(_url,options)=>{assert.equal(Object.hasOwn(options,'costMetadata'),false);return new Response(JSON.stringify(body),{status:200});})));
 return {db,response,record:attempts(db)[0]};
}

test('exact action, thinking, requested/actual models and reasoning observations exclude all content',async()=>{
 const {db,record:a}=await record({request:{model:'gpt-6.1-sol',instructions:'PRIVATE_PROMPT',input:'PRIVATE_LEARNER',reasoning:{effort:'high'},text:{format:{name:'outline'}}},body:{model:'gpt-6.2-sol',usage:textUsage,output:[{text:'PRIVATE_OUTPUT'}]}});
 assert.equal(a.requestedModel,'gpt-6.1-sol');assert.equal(a.model,'gpt-6.2-sol');assert.equal(a.action,'outline');assert.equal(a.thinkingLevel,'high');
 assert.equal(a.reasoningTokens,20);assert.deepEqual(a.usage,{textInput:100,textCached:0,textOutput:30});assert.equal(a.costMicroUsd,500);
 assert.ok(a.usageFlags.includes('model_changed'));assert.ok(a.usageFlags.includes('reasoning_observed'));assert.ok(Number.isSafeInteger(a.latencyMs)&&a.latencyMs>=0);
 assert.equal(JSON.stringify([...db.data.values()]).includes('PRIVATE_'),false);
});

test('explicit metadata is allowlisted, overrides inference and isolates concurrent calls',async()=>{
 const db=memoryDb(),context=newContext({uid:'teacher',feature:'lessonPlan',db});
 await costContext.run(context,()=>Promise.all(['outline','review'].map((action,i)=>trackedFetch(openai,{method:'POST',body:JSON.stringify({model:'gpt-6.1-sol',text:{format:{name:'plan'}}}),costMetadata:{action,thinkingLevel:i?'medium':'low',prompt:'PRIVATE_UNLISTED'}},async(_url,options)=>{assert.equal(options.costMetadata,undefined);await new Promise(resolve=>setTimeout(resolve,i?1:5));return new Response(JSON.stringify({usage:textUsage}));}))));
 const rows=attempts(db).sort((a,b)=>a.action.localeCompare(b.action));assert.deepEqual(rows.map(a=>[a.action,a.thinkingLevel]),[['outline','low'],['review','medium']]);
 assert.equal(JSON.stringify([...db.data.values()]).includes('PRIVATE_UNLISTED'),false);
 const {record:a}=await record({metadata:{action:'PRIVATE_ACTION',thinkingLevel:'PRIVATE_THINKING',usageFlags:['PRIVATE_FLAG']}});
 assert.equal(a.action,null);assert.equal(a.thinkingLevel,null);assert.equal(JSON.stringify(a).includes('PRIVATE_'),false);
});

test('all admin samples are marked as connection checks rather than teacher actions',async()=>{
 const {record:a}=await record({feature:'aiRoutingCheck',metadata:{action:'recording_speech',thinkingLevel:'low'}});
 assert.equal(a.action,'aiRoutingCheck');assert.equal(a.feature,'aiRoutingCheck');
});

test('provider effort is recorded after adapter mapping and malformed returned models stay unknown',async()=>{
 const {record:a}=await record({request:{model:'gpt-6.1-sol',reasoning:{effort:'high'}},metadata:{action:'plan',thinkingLevel:'medium'}});
 assert.equal(a.thinkingLevel,'high');assert.equal(a.action,'plan');
 const {record:b}=await record({body:{model:'PRIVATE_RESPONSE WITH SPACES',usage:textUsage}});
 assert.equal(b.requestedModel,'gpt-6.1-sol');assert.equal(b.model,'unknown');assert.equal(b.costMicroUsd,null);
 assert.ok(b.usageFlags.includes('model_changed'));assert.equal(JSON.stringify(b).includes('PRIVATE_'),false);
});

test('Google compatibility metadata and Anthropic reasoning are observed without double charging',async()=>{
 const {record:a}=await record({url:'https://aiplatform.googleapis.com/v1/projects/test-project/locations/global/endpoints/openapi/chat/completions',request:{model:'google/gemini-3-flash-preview',reasoning_effort:'medium',response_format:{json_schema:{name:'review'}}},body:{model:'google/gemini-3-flash-preview',usage:{prompt_tokens:100,completion_tokens:30,total_tokens:150,reasoning_tokens:20}}});
 assert.equal(a.action,'review');assert.equal(a.thinkingLevel,'medium');assert.equal(a.reasoningTokens,20);assert.equal(a.usage.textOutput,50);assert.equal(a.costMicroUsd,200);
 const {record:claude}=await record({url:'https://api.anthropic.com/v1/messages',request:{model:'claude-sonnet-5-5',output_config:{effort:'high'}},metadata:{action:'task_edit'},body:{model:'claude-sonnet-5-5',usage:{input_tokens:100,output_tokens:30,output_tokens_details:{thinking_tokens:20}}}});
 assert.equal(claude.action,'task_edit');assert.equal(claude.thinkingLevel,'high');assert.equal(claude.reasoningTokens,20);assert.equal(claude.costMicroUsd,500);
 assert.deepEqual(usageObservations('gpt-6.1-sol',{usage:{...textUsage,output_tokens_details:{reasoning_tokens:-1}}}),{reasoningTokens:null,usageFlags:['reasoning_invalid']});
});

test('binary speech is tracked without consuming bytes or inventing token usage',async()=>{
 const audio=Buffer.from([82,73,70,70,0,0,0,0,87,65,86,69]);
 const {record:a,response}=await record({url:'https://api.openai.com/v1/audio/speech',request:{model:'gpt-4o-mini-tts',input:'PRIVATE_SCRIPT'},fetchImpl:async()=>new Response(audio,{headers:{'content-type':'audio/wav','x-request-id':'tts-request'}})});
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),audio);assert.equal(a.action,'recording_speech');assert.equal(a.costMicroUsd,null);assert.equal(a.providerRequestId,'tts-request');
 assert.ok(a.usageFlags.includes('binary_usage_unavailable'));assert.ok(a.usageFlags.includes('cost_unpriced'));
});

const speechUsage={promptTokenCount:100,candidatesTokenCount:500,totalTokenCount:600,promptTokensDetails:[{modality:'TEXT',tokenCount:100}],candidatesTokensDetails:[{modality:'AUDIO',tokenCount:500}]};
test('every Google TTS model has tracked modality-specific usage and published rates',async()=>{
 const expected=[9100,6100,10100,5050,5050,10100];
 for(const [i,model] of GOOGLE_SPEECH_MODELS.entries()) {
  const {record:a}=await record({url:`https://aiplatform.googleapis.com/v1/projects/test-project/locations/global/publishers/google/models/${model}:generateContent`,request:{contents:[{parts:[{text:'PRIVATE_SCRIPT'}]}]},body:{modelVersion:model,usageMetadata:speechUsage,candidates:[{content:{parts:[{inlineData:{data:'PRIVATE_AUDIO'}}]}}]}});
  assert.equal(a.action,'recording_speech');assert.equal(a.model,model);assert.equal(a.requestedModel,model);assert.deepEqual(a.usage,{textInput:100,audioOutput:500});assert.equal(a.costMicroUsd,expected[i]);
  assert.equal(a.basis,i<2?'estimated_usage':'provider_usage');assert.equal(JSON.stringify(a).includes('PRIVATE_'),false);
 }
 for(const patch of [{candidatesTokensDetails:undefined},{promptTokensDetails:undefined},{cachedContentTokenCount:1},{thoughtsTokenCount:1},{totalTokenCount:599},{candidatesTokensDetails:[{modality:'TEXT',tokenCount:500}]}]) {
  const usage=normaliseUsage(GOOGLE_SPEECH_MODELS[0],{usageMetadata:{...speechUsage,...patch}});assert.deepEqual(usage,{});assert.equal(calculateCost(GOOGLE_SPEECH_MODELS[0],usage).costMicroUsd,null);
 }
});

test('OpenAI audio chat splits text and audio costs and fails closed on missing usage',async()=>{
 const usage={prompt_tokens:100,completion_tokens:520,total_tokens:620,prompt_tokens_details:{audio_tokens:0},completion_tokens_details:{audio_tokens:500}};
 const {record:a,response}=await record({url:'https://api.openai.com/v1/chat/completions',request:{model:'gpt-audio-1.5',modalities:['text','audio']},body:{model:'gpt-audio-1.5',usage,choices:[{message:{audio:{data:'PRIVATE_AUDIO',transcript:'PRIVATE_SCRIPT'}}}]}});
 assert.equal(a.action,'recording_speech');assert.equal(a.costMicroUsd,32450);assert.deepEqual(a.usage,{textInput:100,audioInput:0,textOutput:20,audioOutput:500});
 assert.equal((await response.json()).choices[0].message.audio.transcript,'PRIVATE_SCRIPT');assert.equal(JSON.stringify(a).includes('PRIVATE_'),false);
 for(const patch of [{completion_tokens_details:undefined},{completion_tokens_details:{audio_tokens:521}},{prompt_tokens_details:{cached_tokens:1}},{total_tokens:619}])assert.deepEqual(normaliseUsage('gpt-audio-1.5',{usage:{...usage,...patch}}),{});
});

test('manual attempts preserve first settlement latency and allow only safe observation flags',async()=>{
 const db=memoryDb(),context=newContext({uid:'teacher',feature:'speech',db});
 await costContext.run(context,async()=>{
  const a=await beginAttempt({provider:'openai',model:'gpt-realtime-2.1-mini',metadata:{action:'recording_speech',thinkingLevel:'none',prompt:'PRIVATE_PROMPT'}});
  db.data.get('aiCostAttempts/'+a.id).startedAt-=250;
  await settleAttempt(a,{usage:{audioOutput:10},observations:{reasoningTokens:0,usageFlags:['PRIVATE_FLAG','usage_partial']}});
  const first=structuredClone(attempts(db)[0]);assert.ok(first.latencyMs>=250);assert.equal(first.reasoningTokens,0);assert.equal(first.action,'recording_speech');assert.equal(first.requestedModel,first.model);
  assert.ok(first.usageFlags.includes('usage_partial'));assert.equal(first.usageFlags.includes('PRIVATE_FLAG'),false);
  await settleAttempt(a,{usage:{audioOutput:100},observations:{reasoningTokens:100}});assert.deepEqual(attempts(db)[0],first);
 });
});

test('free token counting remains unbilled and custom metadata is never forwarded',async()=>{
 const db=memoryDb(),context=newContext({uid:'teacher',feature:'lessonPlan',db});
 await costContext.run(context,()=>trackedFetch(openai+'/input_tokens',{method:'POST',costMetadata:{action:'plan'}},async(_url,options)=>{assert.equal(Object.hasOwn(options,'costMetadata'),false);return new Response('{}');}));
 assert.equal(attempts(db).length,0);
});

test('a timed-out JSON body remains a failed attempt instead of HTTP 200 success without usage',async()=>{
 for(const name of ['AbortError','TimeoutError']) {
  const db=memoryDb(),context=newContext({uid:'teacher',feature:'lessonActivities',db});
  const error=Object.assign(new Error('PRIVATE_BODY_FAILURE'),{name});
  await assert.rejects(costContext.run(context,()=>trackedFetch('https://api.deepseek.com/responses',{method:'POST',body:JSON.stringify({model:'deepseek-v4-pro'})},async()=>({ok:true,status:200,json:async()=>{throw error;}}))),caught=>caught===error);
  const [attempt]=attempts(db);
  assert.equal(attempt.status,'failed');assert.equal(attempt.failureCode,'timeout');
  assert.equal(attempt.costMicroUsd,null);assert.ok(attempt.usageFlags.includes('usage_unavailable'));
  for(const path of attempt.guardPaths)assert.equal(db.data.get(path).committedMicroUsd,attempt.ceilingMicroUsd,'unknown billable usage retains the spend reservation');
  assert.equal(JSON.stringify([...db.data.values()]).includes('PRIVATE_BODY_FAILURE'),false);
 }
});

test('malformed JSON is propagated and recorded as failed without exposing response content',async()=>{
 const db=memoryDb(),context=newContext({uid:'teacher',feature:'lessonActivities',db});
 await assert.rejects(costContext.run(context,()=>trackedFetch(openai,{method:'POST',body:JSON.stringify({model:'gpt-6.1-sol'})},async()=>new Response('PRIVATE_NOT_JSON',{status:200}))),SyntaxError);
 assert.equal(attempts(db)[0].status,'failed');assert.equal(attempts(db)[0].failureCode,'invalid_json');
 assert.equal(JSON.stringify([...db.data.values()]).includes('PRIVATE_NOT_JSON'),false);
});

test('HTTP 200 incomplete provider responses preserve billed usage but are not successful attempts',async()=>{
 const {record:a,response}=await record({url:'https://api.deepseek.com/responses',request:{model:'deepseek-v4-pro'},body:{model:'deepseek-v4-pro',status:'incomplete',incomplete_details:{reason:'max_output_tokens'},usage:{input_tokens:100,input_tokens_details:{cached_tokens:0},output_tokens:30,output_tokens_details:{reasoning_tokens:0},total_tokens:130}}});
 assert.equal(a.status,'failed');assert.equal(a.failureCode,'response_incomplete');
 assert.ok(a.costMicroUsd>0);assert.equal((await response.json()).status,'incomplete');
});

test('the DeepSeek adapter receives a body timeout through cost tracking as timeout, not incomplete',async()=>{
 const {generateDeepSeek}=await import('../../functions/ai/deepseek-provider.js');
 const db=memoryDb(),context=newContext({uid:'teacher',feature:'lessonActivities',db});
 const schema={type:'object',properties:{ok:{type:'boolean'}},required:['ok'],additionalProperties:false};
 const request={model:'deepseek-v4-pro',instructions:'Return JSON.',input:'{}',max_output_tokens:1000,text:{format:{name:'activities',schema}}};
 await assert.rejects(costContext.run(context,()=>generateDeepSeek({request,schema,key:'synthetic-only',fetchImpl:(url,options)=>trackedFetch(url,options,async()=>({ok:true,status:200,json:async()=>{throw Object.assign(new Error('PRIVATE_TIMEOUT'),{name:'AbortError'});}}))})),error=>error.reason==='timeout');
 const [attempt]=attempts(db);assert.equal(attempt.status,'failed');assert.equal(attempt.failureCode,'timeout');
 assert.equal(JSON.stringify([...db.data.values()]).includes('PRIVATE_TIMEOUT'),false);
});

test('non-JSON HTTP error pages retain status classification without hiding body timeouts',async()=>{
 const {generateDeepSeek}=await import('../../functions/ai/deepseek-provider.js');
 const schema={type:'object',properties:{ok:{type:'boolean'}},required:['ok'],additionalProperties:false};
 const request={model:'deepseek-v4-pro',instructions:'Return JSON.',input:'{}',max_output_tokens:1000,text:{format:{name:'activities',schema}}};
 for(const [status,reason] of [[401,'credentials'],[429,'rate_limit'],[500,'provider']]) {
  const db=memoryDb(),context=newContext({uid:'teacher',feature:'lessonActivities',db});
  await assert.rejects(costContext.run(context,()=>generateDeepSeek({request,schema,key:'synthetic-only',fetchImpl:(url,options)=>trackedFetch(url,options,async()=>new Response('PRIVATE_HTML',{status}))})),error=>error.reason===reason);
  const [attempt]=attempts(db);assert.equal(attempt.status,'failed');assert.equal(attempt.failureCode,'http_'+status);
  assert.equal(JSON.stringify([...db.data.values()]).includes('PRIVATE_HTML'),false);
 }
 const db=memoryDb(),context=newContext({uid:'teacher',feature:'lessonActivities',db});
 await assert.rejects(costContext.run(context,()=>generateDeepSeek({request,schema,key:'synthetic-only',fetchImpl:(url,options)=>trackedFetch(url,options,async()=>({ok:false,status:401,json:async()=>{throw Object.assign(new Error('PRIVATE_BODY'),{name:'AbortError'});}}))})),error=>error.reason==='timeout');
 assert.equal(attempts(db)[0].failureCode,'timeout');
});
