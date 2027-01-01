// Added model prices reviewed 2026-12-06; existing prices unchanged from 2026-11-12. Claude prices reviewed 2026-12-31.
// Calculations are NEVER invoice confirmation.
export const PRICING_VERSION = '2026-12-31.1';
export const SOURCES = {
 openai: 'https://developers.openai.com/api/docs/pricing',
 google: 'https://ai.google.dev/gemini-api/docs/pricing',
 googleCloud: 'https://cloud.google.com/model-garden/pricing',
 googleCloudPartner: 'https://cloud.google.com/model-garden/partner-models/pricing',
 googleSpeech: 'https://cloud.google.com/text-to-speech/pricing',
 deepseek: 'https://api-docs.deepseek.com/quick_start/pricing/',
 elevenlabs: 'https://elevenlabs.io/pricing/api',
 anthropic: 'https://platform.claude.com/docs/en/about-claude/pricing',
 runway: 'https://docs.dev.runwayml.com/guides/pricing/',
 azure: 'https://azure.microsoft.com/en-gb/pricing/details/cognitive-services/speech-services/',
 eltsuite: 'https://cloud.google.com/run/pricing',
};
export const RATE_CARD = {
 'gpt-6.1-sol': {provider:'openai',textInput:2,textCached:0.1,textOutput:10,textCacheWrite30m:2.5,textCacheWrite12h:5},
 'gpt-6.1-terra': {provider:'openai',textInput:1,textCached:0.05,textOutput:5,textCacheWrite30m:1.25,textCacheWrite12h:2.5},
 'gpt-6.2-astra': {provider:'openai',textInput:8,textCached:0.4,textOutput:40,textCacheWrite30m:10,textCacheWrite12h:20},
 'gpt-6.2-sol': {provider:'openai',textInput:2,textCached:0.1,textOutput:10,textCacheWrite30m:2.5,textCacheWrite12h:5},
 'gpt-6-luna': {provider:'openai',textInput:0.1,textCached:0.01,textOutput:0.5,textCacheWrite30m:0.125,textCacheWrite12h:0.25},
 'claude-fable-5-2': {provider:'anthropic',textInput:8,textCached:0.2,textOutput:40},
 'claude-opus-5-6': {provider:'anthropic',textInput:4,textCached:0.2,textOutput:20},
 'claude-opus-5-5': {provider:'anthropic',textInput:4,textCached:0.2,textOutput:20},
 'claude-sonnet-5-6': {provider:'anthropic',textInput:2,textCached:0.1,textOutput:10},
 'claude-sonnet-5-5': {provider:'anthropic',textInput:2,textCached:0.1,textOutput:10},
 'claude-haiku-5-5': {provider:'anthropic',textInput:0.1,textCached:0.01,textOutput:0.5},
 'gpt-image-2.5-flare': {provider:'openai',textInput:5,textCached:1.25,imageInput:8,imageCached:2,imageOutput:30},
 'gpt-image-2.5-sunburst': {provider:'openai',textInput:5,textCached:1.25,imageInput:8,imageCached:2,imageOutput:30},
 'gpt-realtime-2.1-mini': {provider:'openai',textInput:0.6,textCached:0.06,textOutput:2.4,audioInput:10,audioCached:0.3,audioOutput:20,imageInput:0.8,imageCached:0.08},
 'gpt-realtime-2.1': {provider:'openai',textInput:4,textCached:0.4,textOutput:24,audioInput:32,audioCached:0.4,audioOutput:64,imageInput:5,imageCached:0.5},
 'gpt-audio-1.5': {provider:'openai',textInput:2.5,textOutput:10,audioInput:32,audioOutput:64},
 // Sound is billed at a higher rate than text: OpenAI's model pages, 29 December 2026. All three close on 26 February 2027.
 'gpt-4o-transcribe-diarize': {provider:'openai',audioInput:6,textInput:2.5,textOutput:10,estimatedMinute:0.006},
 'gpt-4o-transcribe': {provider:'openai',audioInput:6,textInput:2.5,textOutput:10,estimatedMinute:0.006},
 'gpt-4o-mini-transcribe': {provider:'openai',audioInput:3,textInput:1.25,textOutput:5,estimatedMinute:0.003},
 // Sold by the minute of sound: OpenAI's pricing and model pages, 29 December 2026.
 'gpt-transcribe': {provider:'openai',estimatedMinute:0.0045},
 'gpt-live-transcribe': {provider:'openai',estimatedMinute:0.017},
 'gemini-3-flash-preview': {provider:'google',textInput:0.5,textCached:0.05,textOutput:3,source:SOURCES.googleCloud},
 'gemini-3.1-pro-preview': {provider:'google',textInput:2,textCached:0.2,textOutput:12,source:SOURCES.googleCloud},
 'gemini-3.1-flash-image': {provider:'google',textInput:0.5,textCached:0.05,textOutput:3,imageOutput:60,source:SOURCES.googleCloud},
 'gemini-3-pro-image': {provider:'google',textInput:2,textCached:0.2,textOutput:12,imageOutput:120,source:SOURCES.googleCloud},
 'gemini-3.8-flash-tts': {provider:'google',textInput:1,audioOutput:18,source:SOURCES.googleCloud,estimateReason:'Standard list rates before promotional credits. Credits back are not treated as received.'},
 'gemini-3.8-flash-lite-tts': {provider:'google',textInput:1,audioOutput:12,source:SOURCES.googleCloud,estimateReason:'Standard list rates before promotional credits. Credits back are not treated as received.'},
 'gemini-3.1-flash-tts-preview': {provider:'google',textInput:1,audioOutput:20,source:SOURCES.googleSpeech},
 'gemini-2.5-flash-tts': {provider:'google',textInput:0.5,audioOutput:10,source:SOURCES.googleSpeech},
 'gemini-2.5-flash-lite-preview-tts': {provider:'google',textInput:0.5,audioOutput:10,source:SOURCES.googleSpeech},
 'gemini-2.5-pro-tts': {provider:'google',textInput:1,audioOutput:20,source:SOURCES.googleSpeech},
 'deepseek-v4.1-flash-1017-maas': {provider:'google',textInput:0.3,textCached:0.006,textOutput:1.2,source:SOURCES.googleCloudPartner},
 'deepseek-v4.1-flash-maas': {provider:'google',textInput:0.3,textCached:0.03,textOutput:1.2,source:SOURCES.googleCloudPartner},
 'deepseek-flash': {provider:'deepseek',textInput:0.3,textCached:0.006,textOutput:1.2,estimateReason:'Peak list rates; off-peak and Chinese public-holiday discounts are not reconciled.'},
 'deepseek-v4-pro': {provider:'deepseek',textInput:1.32,textCached:0.044,textOutput:3.96,estimateReason:'Peak list rates; off-peak and Chinese public-holiday discounts are not reconciled.'},
 'music_v1': {provider:'elevenlabs',estimatedMinute:0.15},
 'music_v2': {provider:'elevenlabs',estimatedMinute:0.15},
 'music_v2_5': {provider:'elevenlabs',estimatedMinute:0.15},
 // Published USD list rates are plan-independent; the character-cost header is
 // not documented as raw billed characters, so it must not use these rates.
 'eleven_v4': {provider:'elevenlabs',textCharacters:80,usageNote:'Provider character-cost units require verified conversion to billed characters.'},
 'eleven_v3': {provider:'elevenlabs',textCharacters:80,usageNote:'Provider character-cost units require verified conversion to billed characters.'},
 'eleven_multilingual_v2': {provider:'elevenlabs',textCharacters:80,usageNote:'Provider character-cost units require verified conversion to billed characters.'},
 'eleven_flash_v2_5': {provider:'elevenlabs',textCharacters:40,usageNote:'Provider character-cost units require verified conversion to billed characters.'},
 'scribe_v2': {provider:'elevenlabs',estimatedMinute:0.2/60,usageNote:'Provider-reported audio duration is unavailable; client duration and word timestamps are not billing evidence.'},
 'scribe_v3': {provider:'elevenlabs',estimatedMinute:0.2/60,usageNote:'Provider-reported audio duration is unavailable; client duration and word timestamps are not billing evidence.'},
 'lyria-3-clip-preview': {provider:'google',song:0.04},
 'lyria-3.5': {provider:'google',song:0.08},
 'gen4.5': {provider:'runway',videoSecond:0.12},
 // UNCONFIRMED: about 1.32 USD an hour of sound, from public figures. Check it on the provider's price page for our region
 // before suggestions are switched on.
 'azure-pronunciation': {provider:'azure',estimatedMinute:1.32/60,estimateReason:'The price is not confirmed yet.'},
 // UNCONFIRMED list prices for a million characters, from public figures (1 January 2027). Cantonese phrases only.
 'google-chirp3-hd': {provider:'google',textCharacters:30,source:SOURCES.googleSpeech,estimateReason:'The price is not confirmed yet.'},
 'google-tts-standard': {provider:'google',textCharacters:4,source:SOURCES.googleSpeech,estimateReason:'The price is not confirmed yet.'},
 'azure-neural-voice': {provider:'azure',textCharacters:16,estimateReason:'The price is not confirmed yet.'},
 // Our own server, while it turns a video into an MP4: two processors and 2 GiB, by the second.
 'ffmpeg-h264': {provider:'eltsuite',conversionSecond:2*0.000024+2*0.0000025},
};
const number = n => Number.isFinite(n) && n >= 0;
const tokens = n => Number.isSafeInteger(n) && n >= 0;
export const GOOGLE_SPEECH_MODELS=['gemini-3.8-flash-tts','gemini-3.8-flash-lite-tts','gemini-3.1-flash-tts-preview','gemini-2.5-flash-tts','gemini-2.5-flash-lite-preview-tts','gemini-2.5-pro-tts'];
export function normaliseGoogleModel(model) {
 if(model==='google/gemini-3-flash-preview')return 'gemini-3-flash-preview';
 if(model==='google/gemini-3.1-pro-preview')return 'gemini-3.1-pro-preview';
 if(model==='deepseek-ai/deepseek-v4.1-flash-1017-maas')return 'deepseek-v4.1-flash-1017-maas';
 if(model==='deepseek-ai/deepseek-v4.1-flash-maas')return 'deepseek-v4.1-flash-maas';
 return model;
}
export function calculateCost(model, usage = {}, basis = 'provider_usage') {
 const rate=RATE_CARD[normaliseGoogleModel(model)];
 const unknown=reason=>({costMicroUsd:null,basis:'unknown',reason,pricingVersion:PRICING_VERSION});
 if(!rate)return unknown('Unpriced model');
 if(rate.estimateReason)basis='estimated_usage';
 let micro=0, count=0;
 for(const [unit,value] of Object.entries(usage)) {
  if(!number(value))return unknown('Invalid usage');
  if(number(rate[unit])){micro+=value*rate[unit];count++;}
 }
 if(number(usage.songs)&&rate.song){micro+=usage.songs*rate.song*1e6;count++;}
 if(number(usage.videoSeconds)&&rate.videoSecond){micro+=usage.videoSeconds*rate.videoSecond*1e6;count++;}
 if(number(usage.conversionSeconds)&&rate.conversionSecond){micro+=usage.conversionSeconds*rate.conversionSecond*1e6;count++;}
 if(number(usage.audioSeconds)&&rate.estimatedMinute){micro+=usage.audioSeconds/60*rate.estimatedMinute*1e6;count++;basis='estimated_usage';}
 if(!count)return unknown(rate.usageNote??'Provider did not return billable usage');
 return {costMicroUsd:Math.ceil(micro-1e-8),basis,pricingVersion:PRICING_VERSION,rateSnapshot:rate,source:rate.source??SOURCES[rate.provider],...(rate.estimateReason?{reason:rate.estimateReason}:{})};
}
function googleImageUsage(body) {
 const m=body?.usageMetadata;
 if(!m)return {};
 const input=m.promptTokenCount,cached=m.cachedContentTokenCount??0,output=m.candidatesTokenCount,thoughts=m.thoughtsTokenCount??0;
 if(![input,cached,output,thoughts].every(tokens)||cached>input)return {};
 if(m.totalTokenCount!=null&&m.totalTokenCount!==input+output+thoughts)return {};
 // Images and text have different output rates. An undisclosed split is unknown.
 const details=m.candidatesTokensDetails;
 if(!Array.isArray(details)||!details.length)return {};
 let text=0,image=0;
 for(const detail of details) {
  if(!tokens(detail.tokenCount))return {};
  if(detail.modality==='TEXT')text+=detail.tokenCount;
  else if(detail.modality==='IMAGE')image+=detail.tokenCount;
  else return {};
 }
 if(text+image!==output||!tokens(text+thoughts))return {};
 return {textInput:input-cached,textCached:cached,textOutput:text+thoughts,imageOutput:image};
}
function googleSpeechUsage(body) {
 const m=body?.usageMetadata;
 if(!m)return {};
 const input=m.promptTokenCount,output=m.candidatesTokenCount,cached=m.cachedContentTokenCount??0,thoughts=m.thoughtsTokenCount??0;
 if(![input,output,cached,thoughts].every(tokens)||cached!==0||thoughts!==0||(m.totalTokenCount!=null&&m.totalTokenCount!==input+output))return {};
 // Speech prices differ from text/image output. Require the provider's explicit
 // modality split; audio duration and request max_tokens are not billing usage.
 const split=(details,modality,total)=>Array.isArray(details)&&details.length>0&&details.every(d=>d.modality===modality&&tokens(d.tokenCount))&&details.reduce((sum,d)=>sum+d.tokenCount,0)===total;
 if(!split(m.promptTokensDetails,'TEXT',input)||!split(m.candidatesTokensDetails,'AUDIO',output))return {};
 return {textInput:input,audioOutput:output};
}
function openaiAudioUsage(body) {
 const u=body?.usage;
 if(!u)return {};
 const input=u.prompt_tokens,output=u.completion_tokens,ia=u.prompt_tokens_details?.audio_tokens??0,oa=u.completion_tokens_details?.audio_tokens,cached=u.prompt_tokens_details?.cached_tokens??0;
 if(![input,output,ia,oa,cached].every(tokens)||ia>input||oa>output||cached!==0||(u.total_tokens!=null&&u.total_tokens!==input+output))return {};
 return {textInput:input-ia,audioInput:ia,textOutput:output-oa,audioOutput:oa};
}
function googleTextUsage(body) {
 const u=body?.usage;
 if(u) {
  const input=u.prompt_tokens,total=u.total_tokens,cached=u.prompt_tokens_details?.cached_tokens??0;
  const completion=u.completion_tokens,reasoning=u.completion_tokens_details?.reasoning_tokens??u.reasoning_tokens??0;
  if(![input,total,cached,completion,reasoning].every(tokens)||cached>input)return {};
  if(u.completion_tokens_details?.reasoning_tokens!=null&&u.reasoning_tokens!=null&&u.completion_tokens_details.reasoning_tokens!==u.reasoning_tokens)return {};
  // Gemini's compatibility API can report reasoning separately from completion.
  // Other models include it already. Reconcile provider totals to count it once.
  const output=total-input;
  if(output!==completion&&output!==completion+reasoning)return {};
  if(!tokens(output)||reasoning>output)return {};
  return {textInput:input-cached,textCached:cached,textOutput:output};
 }
 const m=body?.usageMetadata;
 if(!m)return {};
 const input=m.promptTokenCount,cached=m.cachedContentTokenCount??0;
 const completion=m.candidatesTokenCount??0,reasoning=m.thoughtsTokenCount??0;
 if(![input,cached,completion,reasoning].every(tokens)||cached>input)return {};
 const output=completion+reasoning;
 if(!tokens(output)||(m.totalTokenCount!=null&&m.totalTokenCount!==input+output))return {};
 return {textInput:input-cached,textCached:cached,textOutput:output};
}
function deepseekUsage(body) {
 const u=body?.usage;
 if(!u)return {};
 const input=u.input_tokens,output=u.output_tokens,cached=u.input_tokens_details?.cached_tokens,reasoning=u.output_tokens_details?.reasoning_tokens??0;
 if(![input,output,cached,reasoning,u.total_tokens].every(tokens)||cached>input||reasoning>output||u.total_tokens!==input+output)return {};
 return {textInput:input-cached,textCached:cached,textOutput:output};
}
export function normaliseAnthropicUsage(body) {
 const u=body?.usage;
 if(!u)return {};
 const input=u.input_tokens,cached=u.cache_read_input_tokens??0,written=u.cache_creation_input_tokens??0,output=u.output_tokens,thinking=u.output_tokens_details?.thinking_tokens??0;
 if(![input,cached,written,output,thinking,input+cached].every(tokens)||written!==0||thinking>output)return {};
 // Anthropic input_tokens excludes cache reads; output_tokens includes thinking.
 // The adapter does not enable cache writes. Unexpected writes remain unpriced.
 return {textInput:input,textCached:cached,textOutput:output};
}
// Flatten only billing fields; no prompts, transcripts, images, names or credentials.
// `cacheTtl`: how long the request asked for what it wrote to be kept. The provider may leave out the split between its
// two prices; when we asked for one only, it is known. Otherwise the call stays unpriced.
export function normaliseUsage(model, body, { cacheTtl } = {}) {
 model=normaliseGoogleModel(model);
 if(GOOGLE_SPEECH_MODELS.includes(model))return googleSpeechUsage(body);
 if(model==='gpt-audio-1.5')return openaiAudioUsage(body);
 if(['claude-fable-5-2','claude-opus-5-6','claude-opus-5-5','claude-sonnet-5-6','claude-sonnet-5-5','claude-haiku-5-5'].includes(model)) {
  const usage=normaliseAnthropicUsage(body);
  if(model==='claude-haiku-5-5'&&usage.textInput+usage.textCached>100000)return {};
  return usage;
 }
 if(model==='gemini-3.1-flash-image'||model==='gemini-3-pro-image')return googleImageUsage(body);
 if(model==='gemini-3-flash-preview'||model==='gemini-3.1-pro-preview'||model==='deepseek-v4.1-flash-1017-maas'||model==='deepseek-v4.1-flash-maas')return googleTextUsage(body);
 if(model==='deepseek-flash'||model==='deepseek-v4-pro')return deepseekUsage(body);
 const u=body?.usage;
 if(!u)return {};
 if(model.includes('transcribe')) {
  if(u.type==='duration'&&number(u.seconds))return {audioSeconds:u.seconds};
  const d=u.input_token_details??u.input_tokens_details;
  if(d&&number(d.audio_tokens)&&number(d.text_tokens)&&number(u.output_tokens))return {audioInput:d.audio_tokens,textInput:d.text_tokens,textOutput:u.output_tokens};
  return {};
 }
 if(['gpt-6.1-sol','gpt-6.1-terra','gpt-6.2-astra','gpt-6.2-sol','gpt-6-luna'].includes(model)) {
  if(!tokens(u.input_tokens)||!tokens(u.output_tokens))return {};
  const reasoning=u.output_tokens_details?.reasoning_tokens??0;
  if(!tokens(reasoning)||reasoning>u.output_tokens||(u.total_tokens!=null&&u.total_tokens!==u.input_tokens+u.output_tokens))return {};
  const cached=u.input_tokens_details?.cached_tokens??0,written=u.input_tokens_details?.cache_write_tokens??0;
  if(![cached,written].every(tokens)||cached+written>u.input_tokens)return {};
  const split=u.input_tokens_details?.cache_write_tokens_details??(written&&cacheTtl==='30m'?{ttl_30m_tokens:written,ttl_12h_tokens:0}:undefined);
  if(written||split) {
   if(!split||![split.ttl_30m_tokens,split.ttl_12h_tokens].every(tokens)||split.ttl_30m_tokens+split.ttl_12h_tokens!==written)return {};
  }
  return {textInput:u.input_tokens-cached-written,textCached:cached,textOutput:u.output_tokens,...(written?{textCacheWrite30m:split.ttl_30m_tokens,textCacheWrite12h:split.ttl_12h_tokens}:{})};
 }
 if(model.startsWith('gpt-image-')) {
  const d=u.input_tokens_details;
  if(!d||!number(d.text_tokens)||!number(d.image_tokens)||!number(u.output_tokens))return {};
  const c=d.cached_tokens_details??{};
  // An undisclosed cache split cannot be billed accurately at two different rates.
  if(d.cached_tokens&&!Object.keys(c).length)return {};
  return {textInput:d.text_tokens-(c.text_tokens??0),textCached:c.text_tokens??0,imageInput:d.image_tokens-(c.image_tokens??0),imageCached:c.image_tokens??0,imageOutput:u.output_tokens};
 }
 if(model.startsWith('gpt-realtime-')) {
  const i=u.input_token_details,o=u.output_token_details,c=i?.cached_tokens_details??{};
  if(!i||!o||!number(i.text_tokens)||!number(i.audio_tokens)||!number(o.text_tokens)||!number(o.audio_tokens))return {};
  if(i.cached_tokens&&!Object.keys(c).length)return {};
  return {textInput:i.text_tokens-(c.text_tokens??0),textCached:c.text_tokens??0,audioInput:i.audio_tokens-(c.audio_tokens??0),audioCached:c.audio_tokens??0,imageInput:(i.image_tokens??0)-(c.image_tokens??0),imageCached:c.image_tokens??0,textOutput:o.text_tokens,audioOutput:o.audio_tokens};
 }
 return {};
}
// Observations are deliberately separate from billable usage. In particular,
// reasoning is already inside output tokens and must never be charged twice.
export function usageObservations(model,body) {
 const u=body?.usage,m=body?.usageMetadata;
 const values=[u?.output_tokens_details?.reasoning_tokens,u?.output_tokens_details?.thinking_tokens,u?.completion_tokens_details?.reasoning_tokens,u?.reasoning_tokens,m?.thoughtsTokenCount].filter(value=>value!==undefined&&value!==null);
 if(!values.length)return {reasoningTokens:null,usageFlags:[]};
 const usage=normaliseUsage(model,body),output=usage.textOutput;
 if(!values.every(tokens)||new Set(values).size!==1||(tokens(output)&&values[0]>output))return {reasoningTokens:null,usageFlags:['reasoning_invalid']};
 return {reasoningTokens:values[0],usageFlags:['reasoning_observed']};
}
export const recommendedCredits = micro => Number.isSafeInteger(micro)&&micro>=0 ? Math.ceil(micro/2500) : null;
