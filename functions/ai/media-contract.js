import { BEGINS } from '../speech/ways.js';
import { says } from '../speech/talk.js';
import { MONTHLY_LIMIT_MICRO_USD, monthWords, PRICE_REVIEW_AFTER, RESERVATION_PER_CALL } from './budget.js';
export const mediaSchema={type:'object',additionalProperties:false,properties:{sourceRef:{type:'string',maxLength:160},style:{type:'string',enum:['photo','editorial','']},kind:{type:'string',enum:['image','audio']},title:{type:'string',minLength:1,maxLength:100},prompt:{type:'string',maxLength:1200},alt:{type:'string',maxLength:300},lines:{type:'array',maxItems:18,items:{type:'object',additionalProperties:false,properties:{speaker:{type:'string',minLength:1,maxLength:40},text:{type:'string',minLength:1,maxLength:600},begins:{type:'string',enum:BEGINS,optional:true}},required:['speaker','text']}}},required:['kind','title','prompt','alt','lines']};
export const mediaInstructions=`MEDIA PREPARATION IS AVAILABLE. For each activity, mediaPlan lists the photographs and audio the server will prepare and save before the lesson can be created. For adult images choose style photo for real photographs of actual people or places, retrieved from Wikimedia Commons; choose editorial for all original illustrations, conceptual scenes and generic activity illustrations. Editorial uses exactly our adult editorial art direction; never request photorealistic generation. Audio has style empty. For editorial images give a precise illustration specification; only photo prompts start with a Commons search query. Use images only for a concrete learner action, with the exact visible content required and how learners will use it. For photo style, put a concise Wikimedia Commons search query on the FIRST LINE of prompt. Prefer real photographs. Choose scenes and objects that can realistically be found, not bespoke multi-panel compositions. The server searches licensed photographs and visually checks them; it does not generate a photograph of an invented event. Include neutral alt text. At most four images and eight media assets in the whole lesson; at most two assets per activity. No publisher characters, copied compositions, learner likenesses or invented source URLs. Number pictures in their displayed order; do not ask the image generator to draw labels or text. For audio supply only the exact spoken words in lines, with consistent speaker names, up to twelve short turns and 4,000 characters per recording. No stage directions or speaker labels inside spoken text. Leave image lines empty and audio prompt/alt empty. Every listening activity needs audio in mediaPlan; its private script must match those lines exactly. Say 'Listen', not 'Listen to your teacher'. For repeat listens refer to the recording in the earlier activity by its title rather than generating a duplicate. Later script analysis must remain separate. Do not include media if it does not serve the objective. For task layout choose stacked or columns; columns put input beside questions, useful for text/reference comparison. imageLayout chooses row or stacked: use row for comparisons and stacked when each picture needs full width. Keep layouts readable; do not force columns for dense input or long questions. Media preparation happens after activities, so do not claim assets exist during planning.`;
// Fast and messy: the writer says how each line starts, and may add listening noises to the twelve turns.
export function askBegins(schema){
 const copy=structuredClone(schema),lines=copy.properties.tasks.items.properties.mediaPlan.items.properties.lines;
 delete lines.items.properties.begins.optional;
 return copy;
}
// A draft from before a line said how it starts, or whose way was changed since, is still a good draft.
export function looseBegins(schema){
 const copy=structuredClone(schema),line=copy.properties.tasks?.items.properties.mediaPlan.items.properties.lines.items;
 if(line){line.properties.begins={type:'string',enum:BEGINS};line.required=line.required.filter(key=>key!=='begins');}
 return copy;
}
export const messyLines='LISTENING LINES: Set begins on every line. Up to twelve turns, and up to six more lines that are only listening noises. The private script has the same lines in the same order, noises included.';
// The answers learners listen for: nobody speaks over them in the recording.
function answersIn(task,lines){
 const said=lines.map(line=>line.text).join(' '),found=new Set();
 const walk=(value,key)=>{
  if(Array.isArray(value))value.forEach(v=>walk(v,key));
  else if(value&&typeof value==='object')for(const [k,v] of Object.entries(value))walk(v,k);
  else if(typeof value==='string'&&/^(?:answers?|acceptedAnswers)$/.test(key)&&value.length<=60&&/[\p{L}\p{N}]/u.test(value)&&says(said,value))found.add(value.trim());
 };
 for(const body of [task,...(task.subTasks??[])])walk([body.questions,body.inlineElements],'');
 return [...found].slice(0,20);
}
export function mediaRequests(activities){
 const requests=[];
 for(const [taskIndex,t] of activities.tasks.entries()) for(const [index,asset] of (t.mediaPlan??[]).entries()) {
  if(asset.sourceRef){
   if(!new RegExp('^'+(asset.kind==='image'?'(?:image|file)':'recording')+':[\\w-]{1,150}$').test(asset.sourceRef)||asset.kind==='image'&&!asset.alt.trim()||asset.lines.length)throw Error('Use the listed reference, image alt text, and no generated lines for existing media.');
  }else if(asset.kind==='image'&&(!asset.prompt.trim()||!asset.alt.trim()||asset.lines.length))throw Error('An image needs a prompt and alt text.');
  if(!asset.sourceRef&&asset.kind==='audio'&&(!asset.lines.length||asset.lines.map(x=>x.text).join('').length>4000||asset.prompt||asset.alt))throw Error('A recording needs a bounded spoken script.');
  requests.push({learnerAction:t.instructions,id:`t${taskIndex}_m${index}`,taskIndex,index,...asset,...(asset.lines?.some(line=>line.begins)?{keep:answersIn(t,asset.lines)}:{})});
 }
 if(requests.length>8||requests.filter(x=>x.kind==='image').length>4)throw Error('Too many media assets.');
 return requests;
}
// Conservative reservations retained even on uncertain provider failures. No automatic paid retries.
// Verified 8 Nov 2026: image output $30/M, text $5/M; realtime mini audio output $20/M.
export function mediaReservation(asset,balance,now=Date.now(),isAdmin=false,cap=MONTHLY_LIMIT_MICRO_USD){
 if(now>=PRICE_REVIEW_AFTER)throw Error('Media prices need review.');
 // Native Google image calls cap output at 4096 tokens, with image output up to
 // $120/M plus bounded prompt/reference input. Reserve before using this model.
 const imageAmount=['gemini-3.1-flash-image','gemini-3-pro-image'].includes(asset.model)?1000000:100000;
 const audioAmount=asset.model==='gpt-realtime-2.1'||['gpt-audio-1.5','eleven_v4','eleven_v3','eleven_multilingual_v2','eleven_flash_v2_5','eleven_flash_v2'].includes(asset.model)?500000:60000;
 const amount=asset.kind==='image'?(asset.source==='commons'?3*RESERVATION_PER_CALL:asset.source==='editorial'?2*(imageAmount+RESERVATION_PER_CALL):imageAmount):asset.lines.length*audioAmount;
 if(!Number.isSafeInteger(balance)||balance<0||(!isAdmin&&balance+amount>(Number.isSafeInteger(cap)&&cap>=0?cap:MONTHLY_LIMIT_MICRO_USD)))throw Error(monthWords('The US$20 monthly AI allowance cannot cover this media.'));
 return {amount,balance:balance+amount};
}
export function wav(pcm){
 if(!Buffer.isBuffer(pcm)||!pcm.length||pcm.length%2)throw Error('Invalid audio.');
 const h=Buffer.alloc(44);h.write('RIFF');h.writeUInt32LE(36+pcm.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(24000,24);h.writeUInt32LE(48000,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40);return Buffer.concat([h,pcm]);
}
export function sameWords(a,b){const words=x=>x.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").match(/[\p{L}\p{N}]+(?:'[\p{L}]+)?/gu)?.join(' ')??'';return !!words(a)&&words(a)===words(b);}
