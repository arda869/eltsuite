import {withCosts} from '../costs/callable.js';
import {markCostFailure} from '../costs/context.js';
import {routedImageResponse} from './image-provider.js';
import {liveMediaModelFor} from './live-routing.js';
import {preparedScript} from './prepared-script.js';
import { prepareEditorialIllustration } from './illustration.js';
import { prepareCommonsImage } from './commons.js';
import { generate } from './provider.js';
import { PILOT_MODEL } from './budget.js';
import { getAuth } from 'firebase-admin/auth';
import { usageContext, chargeFeature } from './feature-usage.js';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { MEDIA_ACTIONS } from './models.js';
import { generateSpeech } from '../speech/provider.js';
import { putTogether, tracksOf } from '../speech/way-mix.js';
import { takeId } from './listening-again.js';
import { sameFillers } from '../speech/ways.js';
import { getVoiceConfiguration } from '../speech/voices.js';
import { canPlan } from './contract.js';
import { mediaReservation, sameWords, wav } from './media-contract.js';
import { mediaFailureMessage } from './media-error.js';
const PART=450*1024;
// Automatic listenings require a transcript and fixed-rate audio before any
// checkpoint is written. Pin the model selected before the budget reservation.
export async function generateLessonSpeechTake(line, speech, voice, { generate = generateSpeech, way } = {}) {
 if(!MEDIA_ACTIONS.find(action=>action.id==='lesson_speech')?.models.includes(speech.model))throw Error('The selected model cannot verify automatic lesson speech.');
 const result=await generate(undefined,{text:line.text,voice,expectedModel:speech.model,accent:'',direction:speech.supportsDirections?way?'A classroom listening recording. Read only the supplied words.':'Natural conversational English for a classroom listening recording. Read only the supplied words.':'',...(way?{way}:{})},{action:'lesson_speech',modelResolver:async()=>speech.model});
 if(result.rate!==24000||typeof result.transcript!=='string'||!(way==='messy'?sameWords(sameFillers(line.text),sameFillers(result.transcript)):sameWords(line.text,result.transcript)))throw Error('The recording did not match its script.');
 const pcm=Buffer.from(result.pcm,'base64');
 if(pcm.length<4800||pcm.length>2880000||pcm.length%2)throw Error('The recording returned invalid audio.');
 return pcm;
}

export async function savePrepared(db,classId,mediaId,bytes,meta){
 const col=db.collection(`classes/${classId}/media`);
 if(meta.kind==='image'){
  if(bytes.length>600*1024)throw Error('Image exceeds storage size.');
  await col.doc(mediaId).set({data:'data:image/jpeg;base64,'+bytes.toString('base64'),type:'image/jpeg',size:bytes.length,public:false,aiGenerated:!meta.credit,...(meta.credit?{credit:meta.credit}: {})});
 }else{
  for(let i=0;i<Math.ceil(bytes.length/PART);i++)await col.doc(`${mediaId}_p${i}`).set({part:i,data:bytes.subarray(i*PART,(i+1)*PART).toString('base64'),size:Math.min(PART,bytes.length-i*PART),public:false});
  // The manifest and audio parts are readable by class members. Keep the transcript in a
  // separate teacher-only document; commit both records together so a ready recording
  // cannot appear without its script.
  const batch=db.batch();
  batch.set(db.doc(`classes/${classId}/mediaScripts/${mediaId}`),{script:meta.script??preparedScript(meta.lines),aiGenerated:true,updatedAt:Timestamp.now()});
  batch.set(col.doc(mediaId),{kind:'audio',type:'audio/wav',parts:Math.ceil(bytes.length/PART),size:0,title:meta.title+' · AI-generated audio',duration:(bytes.length-44)/48000,public:false,aiGenerated:true,...(meta.way?{way:meta.way}:{}),...(meta.v?{v:meta.v}:{})});
  await batch.commit();
 }
}
// Each line's own sound, and the project that puts them together. The project has the words, so it stays where only
// teachers can read; it is used only with the version of the sound it was made for (v).
export async function saveTakes(db,classId,mediaId,takes,meta){
 const col=db.collection(`classes/${classId}/media`),refs=meta.tracks.sources;
 for(const [i,pcm] of takes.entries()){
  const bytes=wav(pcm),id=refs[i].mediaId;
  for(let k=0;k<Math.ceil(bytes.length/PART);k++)await col.doc(`${id}_p${k}`).set({part:k,data:bytes.subarray(k*PART,(k+1)*PART).toString('base64'),size:Math.min(PART,bytes.length-k*PART),public:false});
  await col.doc(id).set({kind:'audio',type:'audio/wav',parts:Math.ceil(bytes.length/PART),size:0,title:refs[i].name+' (track)',duration:pcm.length/48000,public:false,aiGenerated:true,...(meta.v?{v:meta.v}:{})});
 }
 await db.doc(`classes/${classId}/mediaScripts/${mediaId}_tracks`).set({script:[],project:JSON.stringify(meta.tracks),v:meta.v??0,aiGenerated:true,updatedAt:Timestamp.now()});
}
export const prepareLessonMedia=onDocumentWritten({document:'aiPrivate/{uid}/jobs/{jobId}/media/{assetId}',region:'us-central1',secrets:[],timeoutSeconds:540,memory:'512MiB',maxInstances:3,concurrency:1,retry:false},event=>withCosts({uid:event.params.uid,classId:event.data?.after.get('classId')},async()=>{
 if(event.data?.after.get('status')!=='queued')return;
 const db=getFirestore(),ref=event.data.after.ref,{uid,jobId,assetId}=event.params;
 let asset;
 try{
  const user=await getAuth().getUser(uid);
  const usagePolicy=await usageContext(db,{uid,token:{email:user.email,email_verified:user.emailVerified}});
  const queued=event.data.after.data();
  const imageModel=queued.kind==='image'&&queued.source!=='commons'?await liveMediaModelFor('lesson_image','gpt-image-2.5-flare',{db}):undefined;
  const speech=queued.kind==='audio'?await getVoiceConfiguration({action:'lesson_speech'}):undefined;
  asset=await db.runTransaction(async tx=>{
   const snapshot=await tx.get(ref);if(snapshot.get('status')!=='queued')return null;
   const a=snapshot.data(),month=new Date().toISOString().slice(0,7),budget=db.doc(`${usagePolicy.isAdmin ? 'aiAdminBudgets' : 'aiBudgets'}/${month}`);
   const [b,p,account,cls,pilot]=await Promise.all([tx.get(budget),tx.get(db.doc(`users/${uid}`)),tx.get(db.doc(`accounts/${uid}`)),tx.get(db.doc(`classes/${a.classId}`)),tx.get(db.doc(`aiPilot/${uid}`))]);
   if(!canPlan(uid,p.data(),account.data(),cls.data())||pilot.get('enabled')!==true)throw Error('Teaching access changed.');
   await chargeFeature(tx,db,usagePolicy,a.kind==='image'?'lessonImage':'lessonAudio');
   const reservation=mediaReservation({...a,model:a.kind==='image'?imageModel:speech?.model},b.get('committedMicroUsd')??0,Date.now(),usagePolicy.isAdmin);
   tx.set(budget,{committedMicroUsd:reservation.balance,limitMicroUsd:20000000,month},{merge:true});
   tx.update(ref,{status:'running',startedAt:Timestamp.now(),reservedMicroUsd:reservation.amount});return a;
  });
  if(!asset)return;
  const mediaId='ai_media_'+createHash('sha256').update(uid+jobId+assetId).digest('hex').slice(0,32);
  let bytes,takesOf=[];
  if(asset.kind==='image'){
   if(asset.source==='commons') {
   const photo=await prepareCommonsImage(asset,{generate,apiKey:undefined,model:PILOT_MODEL});
   bytes=photo.bytes;asset.credit=photo.credit;asset.alt=photo.alt;
   await ref.update({credit:photo.credit,alt:photo.alt,visualReview:photo.review});
   } else if(asset.source==='editorial') {
    const illustration=await prepareEditorialIllustration(asset,{generate,apiKey:undefined,model:PILOT_MODEL,imageModel});
    bytes=illustration.bytes;asset.alt=illustration.alt;
    await ref.update({alt:illustration.alt,visualReview:illustration.review,imageStyle:'editorial'});
   } else {
    const response=await routedImageResponse('lesson_image',{apiKey:undefined,resolvedModel:imageModel,timeoutMs:180000,maxBytes:600*1024,request:{model:'gpt-image-2.5-flare',prompt:'Create one original classroom learning image. No text, labels, logos or watermarks. '+asset.prompt,n:1,size:'1024x1024',quality:'low',output_format:'jpeg',output_compression:65}});
    if(!response.ok)throw Error('Image generation failed.');
    const result=await response.json();if(!result.data?.[0]?.b64_json)throw Error('Missing image.');
    bytes=Buffer.from(result.data[0].b64_json,'base64');
    if(bytes.length<100||bytes[0]!==255||bytes[1]!==216)throw Error('Invalid image.');
   }
  }else{
   const speakers=[...new Set(asset.lines.map(x=>x.speaker))],voices=speech.provider==='OpenAI'?['marin','cedar','coral','ash']:speech.voices.map(voice=>voice.id);
   const chunks=[],durations=[];
   // A line is checkpointed before the next provider call, so a retry retains completed takes.
   for(const [i,line] of asset.lines.entries()){
    const take=ref.collection('takes').doc(takeId(asset.round,i)),old=await take.get();let pcm;
    if(!old.exists){
     pcm=await generateLessonSpeechTake(line,speech,voices[speakers.indexOf(line.speaker)%voices.length],{way:asset.way});
     // Store large PCM in bounded documents; avoid a Firestore size failure after a paid take.
     const parts=Math.ceil(pcm.length/PART);
     for(let k=0;k<parts;k++)await take.collection('parts').doc(String(k)).set({data:pcm.subarray(k*PART,(k+1)*PART).toString('base64')});
     await take.set({parts});
    }
    if(old.exists){const parts=await Promise.all(Array.from({length:old.get('parts')},(_,k)=>take.collection('parts').doc(String(k)).get()));pcm=Buffer.concat(parts.map(p=>Buffer.from(p.get('data'),'base64')));}
    durations.push(pcm.length/48000);chunks.push(pcm);await ref.update({completedLines:i+1});
   }
   takesOf=chunks;
   // An asset with no way (made before the choice) is put together as it always was.
   if(asset.way){
    const mixed=putTogether(chunks,asset.lines,asset.way);
    bytes=wav(mixed.pcm);asset.script=preparedScript(asset.lines,durations,mixed.starts);asset.plain=mixed.plain;
    // Kept apart, so the teacher can turn the overlaps and the room sound down or off in Media Editor.
    if(asset.way==='messy'&&!mixed.plain)asset.tracks=tracksOf({lines:asset.lines,durations,starts:mixed.starts,voices:asset.lines.map(line=>voices[speakers.indexOf(line.speaker)%voices.length]),way:asset.way,classId:asset.classId,mediaId});
   }
   else {bytes=wav(Buffer.concat(chunks.flatMap(pcm=>[pcm,Buffer.alloc(12000)])));asset.script=preparedScript(asset.lines,durations);}
  }
  asset.v=asset.round?Date.now():0;
  if(asset.tracks)await saveTakes(db,asset.classId,mediaId,takesOf,asset).catch(error=>console.warn('The separate tracks were not kept',error));
  await savePrepared(db,asset.classId,mediaId,bytes,asset);
  await ref.update({status:'ready',mediaId,completedAt:Timestamp.now(),error:'',...(asset.plain!==undefined?{plain:asset.plain}:{})});
 }catch(error){
  markCostFailure();
  await ref.update({status:'failed',error:mediaFailureMessage(error),failedAt:Timestamp.now()});
 }
}));
