import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCost,normaliseGoogleModel,normaliseUsage,SOURCES} from '../../functions/costs/pricing.js';
import {trackedFetch} from '../../functions/costs/fetch.js';
import {costContext,newContext} from '../../functions/costs/context.js';
import {costReport} from '../../functions/costs/report.js';
import {beginAttempt} from '../../functions/costs/ledger.js';
import {monitorSpeakingCosts} from '../../functions/costs/realtime.js';
import {EventEmitter} from 'node:events';

const endpoint='https://aiplatform.googleapis.com/v1/projects/test-project/locations/global/endpoints/openapi/chat/completions';
const gemini='gemini-3-flash-preview',deepseek='deepseek-v4.1-flash-1017-maas';
const chatUsage={prompt_tokens:1000,prompt_tokens_details:{cached_tokens:600},completion_tokens:200,completion_tokens_details:{reasoning_tokens:100},total_tokens:1200};

// Exercise the real ledger and attribution path without a remote database.
function memoryDb() {
 const data=new Map([
  ['aiAgreements/teacher',{answer:'yes'}],['aiAgreements/learner',{answer:'told'}],
  ['users/learner',{role:'learner',classId:'class1'}],
  ['classes/class1',{teacherId:'teacher'}],
  ['classes/class1/members/learner',{}],
 ]);
 const snapshot=path=>{
  const value=structuredClone(data.get(path));
  return {exists:value!==undefined,get:key=>key.split('.').reduce((v,k)=>v?.[k],value),data:()=>value};
 };
 const db={
  data,
  doc(path){return {path,id:path.split('/').at(-1),get:async()=>snapshot(path),update:async patch=>data.set(path,{...data.get(path),...patch}),set:async(value,options)=>data.set(path,options?.merge?{...data.get(path),...value}:value),collection:name=>db.collection(path+'/'+name)};},
  collection(path){return {doc:id=>db.doc(path+'/'+id),get:async()=>{const docs=[...data.keys()].filter(key=>key.startsWith(path+'/')&&!key.slice(path.length+1).includes('/')).map(snapshot);return {docs,size:docs.length};}};},
  async runTransaction(fn){return fn({
   get:async ref=>snapshot(ref.path),
   set:(ref,value,options)=>data.set(ref.path,options?.merge?{...data.get(ref.path),...value}:value),
   update:(ref,patch)=>data.set(ref.path,{...data.get(ref.path),...patch}),
   create:(ref,value)=>{assert.equal(data.has(ref.path),false);data.set(ref.path,value);},
  });},
 };
 return db;
}
async function record({model='google/'+gemini,body={model:'google/'+gemini,usage:chatUsage,choices:[{message:{content:'private generated content'}}]},requestBody,rawBody,headers={},status=200,url=endpoint,method='POST'}={}) {
 const db=memoryDb(),context=newContext({uid:'learner',feature:'lessonPlan',db});
 const response=await costContext.run(context,()=>trackedFetch(url,{
  method,headers:{authorization:'Bearer private-token'},
  body:requestBody instanceof FormData?requestBody:JSON.stringify(requestBody??{model,messages:[{role:'user',content:'private classroom prompt'}]}),
 },async()=>new Response(rawBody??JSON.stringify(body),{status,headers:{'x-request-id':'request-123',...headers}})));
 const attempts=[...db.data.entries()].filter(([path])=>path.startsWith('aiCostAttempts/')).map(([,value])=>value);
 return {db,response,context,attempts};
}

test('Google model aliases share verified Cloud rates without changing music prices',()=>{
 assert.equal(normaliseGoogleModel('google/'+gemini),gemini);
 assert.equal(normaliseGoogleModel('deepseek-ai/'+deepseek),deepseek);
 assert.equal(normaliseGoogleModel('google/future'), 'google/future');
 const usage=normaliseUsage(gemini,{usage:chatUsage});
 assert.deepEqual(usage,{textInput:400,textCached:600,textOutput:200});
 const price=calculateCost('google/'+gemini,usage);
 assert.equal(price.costMicroUsd,830);
 assert.equal(price.source,SOURCES.googleCloud);
 assert.equal(calculateCost(deepseek,usage).costMicroUsd,364);
 assert.equal(calculateCost(deepseek,usage).source,SOURCES.googleCloudPartner);
 assert.equal(calculateCost('lyria-3.5',{songs:1},'calculated_units').costMicroUsd,80000);
 assert.equal(calculateCost('lyria-3.5',{songs:1}).source,SOURCES.google);
});

test('reasoning is counted once whether included in or separate from chat completions',()=>{
 for(const model of [gemini,deepseek]) {
  assert.equal(normaliseUsage(model,{usage:chatUsage}).textOutput,200);
  assert.equal(normaliseUsage(model,{usage:{...chatUsage,total_tokens:1300}}).textOutput,300);
 }
 const googleExample={prompt_tokens:27,completion_tokens:45,completion_tokens_details:{reasoning_tokens:504},total_tokens:576};
 assert.equal(normaliseUsage(gemini,{usage:googleExample}).textOutput,549);
 assert.deepEqual(normaliseUsage(gemini,{usageMetadata:{promptTokenCount:1000,cachedContentTokenCount:600,candidatesTokenCount:200,thoughtsTokenCount:100,totalTokenCount:1300}}),{textInput:400,textCached:600,textOutput:300});
});

test('malformed or inconsistent Google usage remains unknown instead of claiming zero cost',()=>{
 for(const usage of [
  {},{prompt_tokens:1},{...chatUsage,prompt_tokens:-1},{...chatUsage,completion_tokens:1.5},
  {...chatUsage,prompt_tokens_details:{cached_tokens:1001}},
  {...chatUsage,total_tokens:1250},{...chatUsage,total_tokens:'1200'},{...chatUsage,total_tokens:undefined},
  {...chatUsage,completion_tokens_details:{reasoning_tokens:201}},
  {...chatUsage,completion_tokens_details:{reasoning_tokens:NaN}},
  {...chatUsage,reasoning_tokens:50},
 ]) {
  assert.deepEqual(normaliseUsage(gemini,{usage}),{});
  assert.equal(calculateCost(gemini,normaliseUsage(gemini,{usage})).costMicroUsd,null);
 }
 assert.deepEqual(normaliseUsage(gemini,{}),{});
 assert.deepEqual(normaliseUsage(gemini,{usageMetadata:{promptTokenCount:10,cachedContentTokenCount:11}}),{});
 assert.equal(calculateCost('unknown-google-model',normaliseUsage(gemini,{usage:chatUsage})).costMicroUsd,null);
});

test('Google Cloud calls retain learner, teacher, feature and Google cost dashboard attribution',async()=>{
 const {db,response,attempts,context}=await record();
 assert.equal(attempts.length,1);
 const attempt=attempts[0];
 assert.equal(attempt.model,gemini);
 assert.equal(attempt.provider,'google');
 assert.equal(attempt.actorUid,'learner');
 assert.equal(attempt.teacherUid,'teacher');
 assert.equal(attempt.classId,'class1');
 assert.equal(attempt.attribution,'class_owner');
 assert.equal(attempt.feature,'lessonPlan');
 assert.equal(attempt.status,'success');
 assert.equal(attempt.costMicroUsd,830);
 assert.equal(attempt.providerRequestId,'request-123');
 assert.equal(context.generations.size,1);
 assert.equal((await response.json()).model,'google/'+gemini);
 for(const path of attempt.guardPaths)assert.equal(db.data.get(path).committedMicroUsd,830);
 const report=costReport([{id:attempt.generationId,feature:'lessonPlan',status:'success'}],attempts);
 assert.equal(report.calculatedMicroUsd,830);
 assert.equal(report.provider.google.costMicroUsd,830);
 const stored=JSON.stringify([...db.data.values()]);
 assert.equal(stored.includes('private-token'),false);
 assert.equal(stored.includes('private classroom prompt'),false);
 assert.equal(stored.includes('private generated content'),false);
});

test('DeepSeek response aliases are priced, and failed billable calls retain their cost',async()=>{
 const {attempts}=await record({model:'deepseek-ai/'+deepseek,body:{model:deepseek,usage:chatUsage,error:{message:'private provider error'}},status:400});
 assert.equal(attempts[0].model,deepseek);
 assert.equal(attempts[0].costMicroUsd,364);
 assert.equal(attempts[0].status,'failed');
 assert.equal(attempts[0].failureCode,'http_400');
 assert.equal(JSON.stringify(attempts).includes('private provider error'),false);
});

test('missing usage or unexpected returned model keeps the spend reservation visible',async()=>{
 for(const body of [{model:'google/'+gemini},{model:'google/future',usage:chatUsage}]) {
  const {attempts,db}=await record({body});
  assert.equal(attempts[0].costMicroUsd,null);
  assert.equal(attempts[0].basis,'unknown');
  for(const path of attempts[0].guardPaths)assert.equal(db.data.get(path).committedMicroUsd,attempts[0].ceilingMicroUsd);
 }
});

test('tracking is limited to Google inference POSTs on exact Google API hosts',async()=>{
 for(const [url,method] of [
  [endpoint,'GET'],
  [endpoint.replace('aiplatform.googleapis.com','aiplatform.googleapis.com.example.org'),'POST'],
  [endpoint.replace('/chat/completions','/models'),'POST'],
  ['https://aiplatform.googleapis.com/v1/projects/test-project/locations/global/publishers/google/models/'+gemini+':countTokens','POST'],
 ])assert.equal((await record({url,method})).attempts.length,0);
 assert.equal((await record({url:endpoint.replace('aiplatform.googleapis.com','us-central1-aiplatform.googleapis.com')})).attempts.length,1);
});

const imageUsage={promptTokenCount:1000,cachedContentTokenCount:100,candidatesTokenCount:1200,thoughtsTokenCount:50,totalTokenCount:2250,candidatesTokensDetails:[{modality:'TEXT',tokenCount:80},{modality:'IMAGE',tokenCount:1120}]};
test('Google native images separate image output from text and reasoning before pricing',async()=>{
 for(const [model,cost] of [['gemini-3.1-flash-image',68045],['gemini-3-pro-image',137780]]) {
  const body={usageMetadata:imageUsage,candidates:[{content:{parts:[{inlineData:{data:'private-image',mimeType:'image/png'}}]}}]};
  const result=await record({url:`https://aiplatform.googleapis.com/v1/projects/test-project/locations/global/publishers/google/models/${model}:generateContent`,requestBody:{contents:[{parts:[{text:'private picture prompt'}]}]},body});
  assert.equal(result.attempts[0].model,model);
  assert.equal(result.attempts[0].provider,'google');
  assert.equal(result.attempts[0].costMicroUsd,cost);
  assert.deepEqual(result.attempts[0].usage,{textInput:900,textCached:100,textOutput:130,imageOutput:1120});
  assert.deepEqual(await result.response.json(),body);
  assert.equal(JSON.stringify([...result.db.data.values()]).includes('private-image'),false);
 }
});

test('Google images never invent a missing or inconsistent output modality split',()=>{
 for(const patch of [{candidatesTokensDetails:undefined},{candidatesTokensDetails:[]},{candidatesTokensDetails:[{modality:'IMAGE',tokenCount:1201}]},{candidatesTokensDetails:[{modality:'AUDIO',tokenCount:1200}]},{totalTokenCount:2200},{cachedContentTokenCount:1001}]) {
  const usage=normaliseUsage('gemini-3-pro-image',{usageMetadata:{...imageUsage,...patch}});
  assert.deepEqual(usage,{});
  assert.equal(calculateCost('gemini-3-pro-image',usage).costMicroUsd,null);
 }
});

test('additional Google text variants retain their own cache and output prices',async()=>{
 for(const [model,prefix,cost] of [['gemini-3.1-pro-preview','google/',3320],['deepseek-v4.1-flash-maas','deepseek-ai/',378]]) {
  const result=await record({model:prefix+model,body:{model:prefix+model,usage:chatUsage}});
  assert.equal(result.attempts[0].model,model);
  assert.equal(result.attempts[0].costMicroUsd,cost);
  assert.equal(result.attempts[0].basis,'provider_usage');
 }
});

test('direct DeepSeek is attributed separately and peak tariff is clearly an estimate',async()=>{
 const usage={input_tokens:1000,input_tokens_details:{cached_tokens:600},output_tokens:200,output_tokens_details:{reasoning_tokens:100},total_tokens:1200};
 for(const [model,cost] of [['deepseek-flash',364],['deepseek-v4-pro',1347]]) {
  const {attempts}=await record({url:'https://api.deepseek.com/responses',model,body:{model,usage}});
  assert.equal(attempts[0].provider,'deepseek');
  assert.equal(attempts[0].model,model);
  assert.equal(attempts[0].costMicroUsd,cost);
  assert.equal(attempts[0].basis,'estimated_usage');
  assert.match(attempts[0].reason,/Peak list rates/);
  assert.deepEqual(attempts[0].usage,{textInput:400,textCached:600,textOutput:200});
 }
 for(const patch of [{total_tokens:1300},{input_tokens_details:{}},{output_tokens_details:{reasoning_tokens:201}}])assert.deepEqual(normaliseUsage('deepseek-v4-pro',{usage:{...usage,...patch}}),{});
});

test('ElevenLabs music keeps binary audio intact and estimates only validated requested duration',async()=>{
 const audio=new Uint8Array([73,68,51,0,1,2,255]);
 for(const model of ['music_v1','music_v2','music_v2_5']) {
  const plan=model==='music_v1'?{sections:[{duration_ms:30000},{duration_ms:30000}]}:{chunks:[{duration_ms:60000}]};
  const {response,attempts}=await record({url:'https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128',requestBody:{model_id:model,composition_plan:plan},rawBody:audio,headers:{'song-id':'song-123'}});
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),audio);
  assert.equal(attempts[0].provider,'elevenlabs');
  assert.equal(attempts[0].model,model);
  assert.equal(attempts[0].costMicroUsd,150000);
  assert.equal(attempts[0].basis,'estimated_usage');
  assert.equal(attempts[0].providerRequestId,'song-123');
 }
 const result=await record({url:'https://api.elevenlabs.io/v1/music',requestBody:{model_id:'music_v2',composition_plan:{chunks:[{duration_ms:-1000}]}},rawBody:audio});
 assert.equal(result.attempts[0].costMicroUsd,null);
});

test('ElevenLabs TTS records only header units with unknown dollars, preserving both response formats',async()=>{
 for(const suffix of ['', '/with-timestamps']) {
  const body={audio_base64:'private-audio',alignment:{characters:['private text']}};
  const audio=new Uint8Array([0,1,0,2]);
  const result=await record({url:'https://api.elevenlabs.io/v1/text-to-speech/voice123'+suffix,requestBody:{model_id:'eleven_v4',text:'private spoken text'},body,rawBody:suffix?undefined:audio,headers:{'character-cost':'12.5','request-id':'eleven-request'}});
  assert.equal(result.attempts[0].model,'eleven_v4');
  assert.deepEqual(result.attempts[0].usage,{characterCost:12.5});
  assert.equal(result.attempts[0].costMicroUsd,null);
  assert.equal(result.attempts[0].basis,'unknown');
  assert.equal(result.attempts[0].providerRequestId,'eleven-request');
  for(const path of result.attempts[0].guardPaths)assert.equal(result.db.data.get(path).committedMicroUsd,result.attempts[0].ceilingMicroUsd);
  if(suffix)assert.deepEqual(await result.response.json(),body);
  else assert.deepEqual(new Uint8Array(await result.response.arrayBuffer()),audio);
  assert.equal(JSON.stringify([...result.db.data.values()]).includes('private'),false);
 }
});

test('Scribe uses the multipart model and never treats client duration or last word as billed duration',async()=>{
 const requestBody=new FormData();requestBody.set('model_id','scribe_v3');requestBody.set('duration','100');requestBody.set('file',new Blob(['private audio']),'speech.wav');
 const {attempts}=await record({url:'https://api.elevenlabs.io/v1/speech-to-text',requestBody,body:{text:'private transcript',words:[{text:'private',end:2}]}});
 assert.equal(attempts[0].model,'scribe_v3');
 assert.equal(attempts[0].provider,'elevenlabs');
 assert.deepEqual(attempts[0].usage,{});
 assert.equal(attempts[0].costMicroUsd,null);
 assert.equal(JSON.stringify(attempts).includes('private'),false);
});

test('standard realtime speech retains multimodal usage at its own verified prices',()=>{
 const usage=normaliseUsage('gpt-realtime-2.1',{usage:{input_token_details:{text_tokens:100,audio_tokens:200,cached_tokens:100,cached_tokens_details:{audio_tokens:100}},output_token_details:{text_tokens:50,audio_tokens:300}}});
 assert.equal(calculateCost('gpt-realtime-2.1',usage).costMicroUsd,24040);
});

test('realtime watchdog bills persisted ASR selection separately and deduplicates server events',async()=>{
 // Sound at $3 and $6 a million, the older models; the newer one by the minute: 40 seconds at $0.0045.
 for(const [transcriptionModel,expectedModel,asrCost,said] of [[undefined,'gpt-4o-mini-transcribe',400],['gpt-4o-mini-transcribe','gpt-4o-mini-transcribe',400],['gpt-4o-transcribe','gpt-4o-transcribe',800],['gpt-transcribe','gpt-transcribe',3000,{type:'duration',seconds:40}],['invalid-model','unknown-transcription',null]]) {
  const db=memoryDb(),context=newContext({uid:'learner',feature:'speakingPractice',db});
  const attempt=await costContext.run(context,()=>beginAttempt({provider:'openai',model:'gpt-realtime-2.1',ceilingMicroUsd:20000000}));
  const ref=db.doc('speakingCalls/test');await ref.set({status:'closed'});
  const response={type:'response.done',response:{id:'response-1',usage:{input_token_details:{text_tokens:100,audio_tokens:200,cached_tokens:100,cached_tokens_details:{audio_tokens:100}},output_token_details:{text_tokens:50,audio_tokens:300}}}};
  const transcription={type:'conversation.item.input_audio_transcription.completed',item_id:'transcript-1',content_index:0,transcript:'private words',usage:said??{type:'tokens',input_tokens:100,input_token_details:{audio_tokens:100,text_tokens:0},output_tokens:20}};
  class Socket extends EventEmitter {
   constructor(){super();queueMicrotask(()=>{this.emit('open');for(const event of [response,response,transcription,transcription])this.emit('message',Buffer.from(JSON.stringify(event)));this.emit('close');});}
   close(){}
  }
  await monitorSpeakingCosts({db,ref,data:{costAttemptId:attempt.id,callId:'call-1',deadline:Date.now()+10000,...(transcriptionModel===undefined?{}:{transcriptionModel})},key:'private-key',hangup:async()=>{},Socket});
  const main=db.data.get(attempt.ref.path),asr=db.data.get(attempt.ref.path+'_transcription');
  assert.equal(main.model,'gpt-realtime-2.1');
  assert.equal(asr.model,expectedModel);
  assert.equal(asr.costMicroUsd,asrCost);
  assert.equal(main.costMicroUsd,asrCost===null?null:24040);
  for(const path of main.guardPaths)assert.equal(db.data.get(path).committedMicroUsd,asrCost===null?20000000:24040+asrCost);
  assert.equal((await attempt.ref.collection('events').get()).size,1);
  assert.equal((await attempt.ref.collection('transcription').get()).size,1);
  assert.equal(JSON.stringify([...db.data.values()]).includes('private'),false);
 }
});

test('direct Claude usage preserves cache reads and thinking totals at each verified model rate',async()=>{
 const usage={input_tokens:400,cache_read_input_tokens:600,cache_creation_input_tokens:0,output_tokens:200,output_tokens_details:{thinking_tokens:150}};
 for(const [model,cost] of [['claude-fable-5-2',11320],['claude-opus-5-6',5720],['claude-opus-5-5',5720],['claude-sonnet-5-6',2860],['claude-sonnet-5-5',2860],['claude-haiku-5-5',146]]) {
  const body={model,usage,content:[{type:'thinking',thinking:'private hidden reasoning'},{type:'text',text:'private generated content'}]};
  const {attempts,response,db}=await record({url:'https://api.anthropic.com/v1/messages',requestBody:{model,system:'private system prompt',messages:[{role:'user',content:'private classroom prompt'}]},body,headers:{'request-id':'anthropic-request'}});
  assert.equal(attempts.length,1);
  const attempt=attempts[0];
  assert.equal(attempt.model,model);assert.equal(attempt.provider,'anthropic');
  assert.equal(attempt.actorUid,'learner');assert.equal(attempt.teacherUid,'teacher');assert.equal(attempt.feature,'lessonPlan');
  assert.deepEqual(attempt.usage,{textInput:400,textCached:600,textOutput:200});
  assert.equal(attempt.costMicroUsd,cost);assert.equal(attempt.basis,'provider_usage');
  assert.equal(attempt.providerRequestId,'anthropic-request');assert.equal(attempt.source,SOURCES.anthropic);
  assert.deepEqual(await response.json(),body);
  for(const path of attempt.guardPaths)assert.equal(db.data.get(path).committedMicroUsd,cost);
  const stored=JSON.stringify([...db.data.values()]);
  for(const sensitive of ['private hidden reasoning','private generated content','private system prompt','private classroom prompt'])assert.equal(stored.includes(sensitive),false);
 }
});

test('unexpected Claude cache writes, invalid usage or higher Haiku tariff retain unknown spend',async()=>{
 for(const usage of [
  {},{input_tokens:1,output_tokens:2,cache_creation_input_tokens:3},
  {input_tokens:-1,output_tokens:2},{input_tokens:1,output_tokens:2.5},
  {input_tokens:1,output_tokens:2,output_tokens_details:{thinking_tokens:3}},
  {input_tokens:100000,cache_read_input_tokens:1,output_tokens:2},
 ]) {
  const {attempts,db}=await record({url:'https://api.anthropic.com/v1/messages',requestBody:{model:'claude-haiku-5-5'},body:{usage}});
  assert.equal(attempts[0].costMicroUsd,null);assert.equal(attempts[0].basis,'unknown');
  for(const path of attempts[0].guardPaths)assert.equal(db.data.get(path).committedMicroUsd,attempts[0].ceilingMicroUsd);
 }
 for(const url of ['https://api.anthropic.com/v1/messages/count_tokens','https://api.anthropic.com.example.org/v1/messages'])assert.equal((await record({url,requestBody:{model:'claude-sonnet-5-5'},body:{usage:{input_tokens:1,output_tokens:2}}})).attempts.length,0);
});
