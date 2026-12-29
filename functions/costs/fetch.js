import {costContext,safeCostMetadata,safeModelId} from './context.js';
import {beginAttempt,settleAttempt} from './ledger.js';
import {wholeReply} from '../ai/provider-stream.js';
import {normaliseGoogleModel,normaliseUsage,usageObservations,GOOGLE_SPEECH_MODELS} from './pricing.js';
function characterCost(response) {
 const header=response.headers?.get?.('character-cost');
 if(typeof header!=='string'||!/^\d+(?:\.\d+)?$/.test(header)||Number(header)>Number.MAX_SAFE_INTEGER)return {};
 return {characterCost:Number(header)};
}
function musicDuration(request) {
 const plan=request.composition_plan,parts=plan?.chunks??plan?.sections;
 if(!Array.isArray(parts)||!parts.length||parts.some(p=>!Number.isSafeInteger(p.duration_ms)||p.duration_ms<=0))return null;
 const seconds=parts.reduce((sum,p)=>sum+p.duration_ms,0)/1000;
 return seconds>0&&seconds<=300?seconds:null;
}
// The one time every cache mark of a request asks for, if they all ask for the same (ai/cached-text.js).
function onlyTtl(request) {
 const marks=(Array.isArray(request.input)?request.input:[]).flatMap(m=>Array.isArray(m.content)?m.content:[]).map(c=>c.prompt_cache_breakpoint).filter(Boolean);
 const asked=new Set(marks.map(m=>m.ttl??request.prompt_cache_options?.ttl??'30m'));
 return request.prompt_cache_options?.mode==='explicit'&&asked.size===1?[...asked][0]:undefined;
}
export async function trackedFetch(url,options={},fetchImpl=globalThis.fetch) {
 // This is server-only operational metadata. Never forward it to a provider.
 // `live` says a teacher is watching: the reply comes as a stream and is made whole before anything reads it.
 const {costMetadata,live,...networkOptions}=options;
 const u=new URL(url),method=options.method??'GET';
 const openai=u.hostname==='api.openai.com'&&/^\/v1\/(responses$|chat\/completions$|images\/(generations|edits)$|audio\/(transcriptions|speech)$)/.test(u.pathname);
 const openaiSpeech=openai&&u.pathname==='/v1/audio/speech';
 const openaiAudioChat=openai&&u.pathname==='/v1/chat/completions';
 const googleMusic=u.hostname==='generativelanguage.googleapis.com'&&u.pathname==='/v1beta/interactions';
 const googleText=/^(?:[a-z0-9-]+-)?aiplatform\.googleapis\.com$/.test(u.hostname)&&/^\/v1\/projects\/[^/]+\/locations\/[^/]+\/endpoints\/openapi\/chat\/completions$/.test(u.pathname);
 const googleNative=u.hostname==='aiplatform.googleapis.com'&&u.pathname.match(/^\/v1\/projects\/[^/]+\/locations\/global\/publishers\/google\/models\/([^/:]+):generateContent$/);
 const googleSpeech=!!googleNative&&GOOGLE_SPEECH_MODELS.includes(googleNative[1]);
 const deepseek=u.hostname==='api.deepseek.com'&&/^\/(?:v1\/)?responses$/.test(u.pathname);
 const anthropic=u.hostname==='api.anthropic.com'&&u.pathname==='/v1/messages';
 const eleven=u.hostname==='api.elevenlabs.io';
 const elevenSpeech=eleven&&/^\/v1\/text-to-speech\/[^/]+(?:\/(?:stream|with-timestamps))?$/.test(u.pathname);
 const elevenTranscription=eleven&&u.pathname==='/v1/speech-to-text';
 const elevenMusic=eleven&&u.pathname==='/v1/music';
 const runway=u.hostname==='api.dev.runwayml.com'&&/\/v1\/(text_to_video|image_to_video)$/.test(u.pathname);
 if(method!=='POST'||!openai&&!googleMusic&&!googleText&&!googleNative&&!deepseek&&!anthropic&&!elevenSpeech&&!elevenTranscription&&!elevenMusic&&!runway){const plain=await fetchImpl(url,networkOptions);return live?wholeReply(plain,live):plain;}
 let request={};try{request=typeof options.body==='string'?JSON.parse(options.body):Object.fromEntries(['model','model_id'].map(k=>[k,options.body?.get?.(k)]));}catch{}
 const provider=openai?'openai':googleMusic||googleText||googleNative?'google':deepseek?'deepseek':anthropic?'anthropic':eleven?'elevenlabs':'runway';
 const model=safeModelId(googleNative?googleNative[1]:googleText?normaliseGoogleModel(request.model??'unknown'):request.model??request.model_id??'unknown');
 const fallbackAction=googleSpeech||openaiSpeech||openaiAudioChat&&model==='gpt-audio-1.5'||elevenSpeech?'recording_speech':elevenTranscription||openai&&u.pathname==='/v1/audio/transcriptions'?'recording_transcription':runway?'video_rendering':null;
 const inferredAction=request.text?.format?.name??request.response_format?.json_schema?.name??(/^eltsuite:([^:]+)$/.exec(request.prompt_cache_key??'')?.[1])??fallbackAction;
 const inferredThinking=request.reasoning?.effort??request.reasoning_effort??request.output_config?.effort??request.generationConfig?.thinkingConfig?.thinkingLevel?.toLowerCase?.();
 // Prefer the actual provider parameter when an adapter maps the saved setting
 // to another supported effort. Explicit metadata fills transports without it.
 const metadata=safeCostMetadata({action:costMetadata?.action??inferredAction,thinkingLevel:safeCostMetadata({thinkingLevel:inferredThinking}).thinkingLevel??costMetadata?.thinkingLevel});
 const attempt=await beginAttempt({provider,model,metadata,ceilingMicroUsd:runway?Math.ceil(request.duration*120000):googleMusic?80000:5000000});
 try {
  const arrived=await fetchImpl(url,networkOptions),response=live?await wholeReply(arrived,live):arrived;
  if(openaiSpeech||(elevenSpeech&&!u.pathname.endsWith('/with-timestamps'))||elevenMusic) {
   // These endpoints return audio. Reading JSON here would consume the recording.
   let usage={},basis='provider_usage';
   // The provider's character-cost unit is retained verbatim; it is not assumed
   // to be raw input characters or converted from plan-specific credits to USD.
   if(elevenSpeech)usage=characterCost(response);
   const seconds=elevenMusic&&response.ok?musicDuration(request):null;
   if(seconds!==null){usage={audioSeconds:seconds};basis='estimated_usage';}
   await settleAttempt(attempt,{usage,basis,status:response.ok?'success':'failed',providerRequestId:response.headers?.get?.('request-id')??response.headers?.get?.('song-id')??response.headers?.get?.('x-request-id'),failureCode:response.ok?null:'http_'+response.status,observations:{usageFlags:openaiSpeech?['binary_usage_unavailable']:[]}});
   return response;
  }
  // Parse once before application validation: invalid output can still be billable.
  // Reuse the parsed body to avoid duplicating large base64 images in memory.
  // A response body can still time out after HTTP headers arrive. Do not turn
  // a failed read into an empty successful response with unpriced usage.
  let body;
  try{body=await response.json();}catch(error){
   // Error pages may be HTML. Keep their HTTP status available to the adapter,
   // but never swallow a timeout or connection failure while reading the body.
   if(!response.ok&&error instanceof SyntaxError)body={};else throw error;
  }
  if(!body||typeof body!=='object'||Array.isArray(body)){
   if(!response.ok)body={};else throw new SyntaxError('The AI response must contain a JSON object.');
  }
  response.json=async()=>body;
  const returnedModel=googleText?normaliseGoogleModel(body.model):googleNative?body.modelVersion??body.model:body.model;
  const responseModel=returnedModel==null?model:safeModelId(returnedModel);
  if(attempt&&responseModel!==model)attempt.model=responseModel;
  let usage=normaliseUsage(responseModel,body,{cacheTtl:openai?onlyTtl(request):undefined}),basis='provider_usage';
  if(elevenSpeech)usage=characterCost(response);
  if(model.startsWith('gpt-image-')&&Array.isArray(body.data))usage.images=body.data.length;
  if(googleMusic&&response.ok&&(body.steps??[]).some(s=>(s.content??[]).some(c=>c.type==='audio'&&typeof c.data==='string'&&c.data.length))){usage={songs:1};basis='calculated_units';}
  if(runway&&response.ok){usage={videoSeconds:request.duration};basis='estimated_usage';}
  if(model==='gpt-4o-transcribe-diarize'&&!Object.keys(usage).length&&Number.isFinite(body.duration)){usage={audioSeconds:body.duration};basis='estimated_usage';}
  const observations=usageObservations(responseModel,body);
  if((googleSpeech||model==='gpt-audio-1.5')&&!Object.keys(usage).length)observations.usageFlags.push('usage_incomplete_split');
  const responseFailure=(openai||deepseek)&&['incomplete','failed','in_progress','queued','cancelled'].includes(body.status)
    ? 'response_'+body.status : null;
  await settleAttempt(attempt,{usage,basis,status:!response.ok||responseFailure?'failed':runway?'pending':'success',providerRequestId:body.id??body.responseId??response.headers?.get?.('request-id')??response.headers?.get?.('x-request-id'),failureCode:!response.ok?'http_'+response.status:responseFailure,observations});
  if(runway&&response.ok&&attempt){costContext.getStore().deferred.add(attempt.generationId);Object.defineProperty(response,'costAttemptId',{value:attempt.id});}
  return response;
 } catch(e){const failureCode=['TimeoutError','AbortError'].includes(e?.name)?'timeout':e instanceof SyntaxError?'invalid_json':'connection_or_accounting';await settleAttempt(attempt,{status:'failed',failureCode}).catch(()=>console.error('ai_cost_settlement_failed'));throw e;}
}
