import {costContext} from './context.js';
import {beginAttempt,settleAttempt} from './ledger.js';
import {normaliseGoogleModel,normaliseUsage} from './pricing.js';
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
export async function trackedFetch(url,options={},fetchImpl=globalThis.fetch) {
 const u=new URL(url),method=options.method??'GET';
 const openai=u.hostname==='api.openai.com'&&/^\/v1\/(responses$|images\/(generations|edits)$|audio\/transcriptions$)/.test(u.pathname);
 const googleMusic=u.hostname==='generativelanguage.googleapis.com'&&u.pathname==='/v1beta/interactions';
 const googleText=/^(?:[a-z0-9-]+-)?aiplatform\.googleapis\.com$/.test(u.hostname)&&/^\/v1\/projects\/[^/]+\/locations\/[^/]+\/endpoints\/openapi\/chat\/completions$/.test(u.pathname);
 const googleImage=u.hostname==='aiplatform.googleapis.com'&&u.pathname.match(/^\/v1\/projects\/[^/]+\/locations\/global\/publishers\/google\/models\/([^/:]+):generateContent$/);
 const deepseek=u.hostname==='api.deepseek.com'&&/^\/(?:v1\/)?responses$/.test(u.pathname);
 const anthropic=u.hostname==='api.anthropic.com'&&u.pathname==='/v1/messages';
 const eleven=u.hostname==='api.elevenlabs.io';
 const elevenSpeech=eleven&&/^\/v1\/text-to-speech\/[^/]+(?:\/(?:stream|with-timestamps))?$/.test(u.pathname);
 const elevenTranscription=eleven&&u.pathname==='/v1/speech-to-text';
 const elevenMusic=eleven&&u.pathname==='/v1/music';
 const runway=u.hostname==='api.dev.runwayml.com'&&/\/v1\/(text_to_video|image_to_video)$/.test(u.pathname);
 if(method!=='POST'||!openai&&!googleMusic&&!googleText&&!googleImage&&!deepseek&&!anthropic&&!elevenSpeech&&!elevenTranscription&&!elevenMusic&&!runway)return fetchImpl(url,options);
 let request={};try{request=typeof options.body==='string'?JSON.parse(options.body):Object.fromEntries(['model','model_id'].map(k=>[k,options.body?.get?.(k)]));}catch{}
 const provider=openai?'openai':googleMusic||googleText||googleImage?'google':deepseek?'deepseek':anthropic?'anthropic':eleven?'elevenlabs':'runway';
 const model=googleImage?googleImage[1]:googleText?normaliseGoogleModel(request.model??'unknown'):request.model??request.model_id??'unknown';
 const attempt=await beginAttempt({provider,model,ceilingMicroUsd:runway?Math.ceil(request.duration*120000):googleMusic?80000:5000000});
 try {
  const response=await fetchImpl(url,options);
  if((elevenSpeech&&!u.pathname.endsWith('/with-timestamps'))||elevenMusic) {
   // These endpoints return audio. Reading JSON here would consume the recording.
   let usage={},basis='provider_usage';
   // The provider's character-cost unit is retained verbatim; it is not assumed
   // to be raw input characters or converted from plan-specific credits to USD.
   if(elevenSpeech)usage=characterCost(response);
   const seconds=elevenMusic&&response.ok?musicDuration(request):null;
   if(seconds!==null){usage={audioSeconds:seconds};basis='estimated_usage';}
   await settleAttempt(attempt,{usage,basis,status:response.ok?'success':'failed',providerRequestId:response.headers?.get?.('request-id')??response.headers?.get?.('song-id'),failureCode:response.ok?null:'http_'+response.status});
   return response;
  }
  // Parse once before application validation: invalid output can still be billable.
  // Reuse the parsed body to avoid duplicating large base64 images in memory.
  const body=await response.json().catch(()=>({}));
  response.json=async()=>body;
  const responseModel=googleText?normaliseGoogleModel(body.model):body.model;
  if(attempt&&typeof responseModel==='string'&&responseModel!==model){attempt.model=responseModel;await attempt.ref.update({model:responseModel});}
  let usage=normaliseUsage(attempt?.model??model,body),basis='provider_usage';
  if(elevenSpeech)usage=characterCost(response);
  if(model.startsWith('gpt-image-')&&Array.isArray(body.data))usage.images=body.data.length;
  if(googleMusic&&response.ok&&(body.steps??[]).some(s=>(s.content??[]).some(c=>c.type==='audio'&&typeof c.data==='string'&&c.data.length))){usage={songs:1};basis='calculated_units';}
  if(runway&&response.ok){usage={videoSeconds:request.duration};basis='estimated_usage';}
  if(model==='gpt-4o-transcribe-diarize'&&!Object.keys(usage).length&&Number.isFinite(body.duration)){usage={audioSeconds:body.duration};basis='estimated_usage';}
  await settleAttempt(attempt,{usage,basis,status:response.ok?(runway?'pending':'success'):'failed',providerRequestId:body.id??body.responseId??response.headers?.get?.('request-id')??response.headers?.get?.('x-request-id'),failureCode:response.ok?null:'http_'+response.status});
  if(runway&&response.ok&&attempt){costContext.getStore().deferred.add(attempt.generationId);Object.defineProperty(response,'costAttemptId',{value:attempt.id});}
  return response;
 } catch(e){await settleAttempt(attempt,{status:'failed',failureCode:'connection_or_accounting'}).catch(()=>console.error('ai_cost_settlement_failed'));throw e;}
}
