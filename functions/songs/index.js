import { GenerationError } from '../ai/errors.js';
import { readSongParts } from './stems.js';
import { usageContext, chargeFeature } from '../ai/feature-usage.js';
import {HttpsError } from 'firebase-functions/v2/https';
import {onCall} from '../costs/callable.js';
import { getFirestore } from 'firebase-admin/firestore';
import { authorizeTeacher } from '../speech/access.js';
import { generate } from '../ai/provider.js';
import { validateBrief, lyricSchema, lyricInstructions } from './contract.js';
import { generateSong, SongCreationError } from './provider.js';
import { lyricsView, showJob } from '../ai/live-jobs.js';
import { liveStage } from '../ai/live.js';
import { songLessonContext } from './lesson.js';
const options = {region:'us-central1',maxInstances:2,concurrency:2,memory:'512MiB'};
export const recordingSongLesson=onCall({...options,timeoutSeconds:30},async req=>{
  const uid=await authorizeTeacher(req);
  try{return await songLessonContext(getFirestore(),uid,req.data?.lesson);}catch(e){if(e instanceof HttpsError)throw e;throw new HttpsError('invalid-argument','Choose a lesson from Classroom.');}
});
async function reserve(uid, kind, jobId, brief, auth) {
  const db=getFirestore(),day=new Date().toISOString().slice(0,10),ref=db.doc(`songPrivate/${uid}/jobs/${jobId}`);
  const context=await usageContext(db,auth);
  return db.runTransaction(async tx=>{
    const prior=await tx.get(ref);
    if(prior.exists) return {ref,created:false};
    const own=db.doc(`songUsage/${day}/teachers/${uid}`),all=db.doc(`songUsage/${day}`),lock=db.doc(`songPrivate/${uid}`);
    // Firestore transaction reads must complete on the same transaction before
    // its writes. Concurrent reads can invalidate a contended reservation in
    // the emulator, especially when two requests reuse the same job ID.
    const a=await tx.get(own),b=await tx.get(all),c=await tx.get(lock);
    if(c.get('busyUntil')>Date.now())throw new HttpsError('resource-exhausted','We’re already making a song or lyrics for you. Open your last request before you start another.');
    await chargeFeature(tx,db,context,kind,{job:kind==='song'&&brief.duration===30?'songShort':kind});
    tx.set(own,{[kind]:(a.get(kind)??0)+1},{merge:true});tx.set(all,{[kind]:(b.get(kind)??0)+1},{merge:true});
    tx.set(lock,{jobId,busyUntil:Date.now()+540000});
    tx.set(ref,{kind,brief,status:'working',createdAt:Date.now(),expiresAt:Date.now()+86400000});
    return {ref,created:true};
  });
}
async function finish(uid, ref, patch) {
  const db=getFirestore(),lock=db.doc(`songPrivate/${uid}`);
  await db.runTransaction(async tx=>{const s=await tx.get(lock);tx.update(ref,patch);if(s.get('jobId')===ref.id)tx.set(lock,{busyUntil:0},{merge:true});});
}
export const recordingLyrics=onCall({...options,secrets:[],timeoutSeconds:240},async req=>{
  const uid=await authorizeTeacher(req);let brief;
  try{brief=validateBrief(req.data?.brief);}catch(e){throw new HttpsError('invalid-argument',e.message);}
  const id=req.data?.id;
  if(typeof id!=='string'||!/^lyrics-[\w-]{8,100}$/.test(id))throw new HttpsError('invalid-argument','Start a new lyric draft.');
  const linkedLesson=await songLessonContext(getFirestore(),uid,brief.lesson);
  const job=await reserve(uid,'lyrics',id,brief,req.auth);
  if(!job.created)return {id,status:(await job.ref.get()).get('status')};
  try{
    showJob('song_lyrics',lyricsView,{read:[linkedLesson?.title?`Reading “${String(linkedLesson.title).slice(0,60)}”.`:'']});
    const {value}=await generate({apiKey:undefined,model:'gpt-6.1-sol',schema:lyricSchema,name:'song_lyrics',input:{...brief,linkedLesson},instructions:lyricInstructions});
    await finish(uid,job.ref,{status:'complete',lyrics:value.lyrics,title:value.title??''});return {id,status:'complete',lyrics:value.lyrics,title:value.title??''};
  }catch(e){
    const reason=e instanceof GenerationError?e.reason:'unknown';
    const error=reason==='billing'?'AI lyric drafting is unavailable because the AI account needs more credit or has reached its spending limit. Your words are kept. You can use your own lyrics to create a song.'
      :['credentials','model_access','access','request'].includes(reason)?'AI lyric drafting needs an administrator to check the service setup. Your words are kept. You can use your own lyrics to create a song.'
      :reason==='rate_limit'?'AI lyric drafting is temporarily busy. Your words are kept. Wait before trying again, or use your own lyrics.'
      :reason==='timeout'?'AI lyric drafting took too long. Your words are kept. Try again later, or use your own lyrics.'
      :'The lyrics could not be drafted. Your existing words are kept.';
    await finish(uid,job.ref,{status:'failed',error,failureReason:reason});
    throw new HttpsError(reason==='billing'?'failed-precondition':'unavailable',error,{reason,charged:true});
  }
});
export const recordingSong=onCall({...options,secrets:[],timeoutSeconds:540},async req=>{
  const uid=await authorizeTeacher(req);let brief;
  try{brief=validateBrief(req.data?.brief,true);}catch(e){throw new HttpsError('invalid-argument',e.message);}
  if(req.data?.approved!==true)throw new HttpsError('failed-precondition','Review and approve the lyrics before creating a song.');
  const id=req.data?.id;
  if(typeof id!=='string'||!/^song-[\w-]{8,100}$/.test(id))throw new HttpsError('invalid-argument','Start a new song.');
  const linkedLesson=await songLessonContext(getFirestore(),uid,brief.lesson);
  const job=await reserve(uid,'song',id,brief,req.auth);
  if(!job.created)return {id,status:(await job.ref.get()).get('status')};
  try{
    liveStage('write');
    const result=await generateSong(undefined,{...brief,focus:[linkedLesson?.title,linkedLesson?.focus,brief.focus].filter(Boolean).join('\n')}),partSize=450*1024,parts=Math.ceil(result.bytes.length/partSize);
    // Match the app's existing audio storage architecture, under server-only job paths.
    await Promise.all(Array.from({length:parts},(_,i)=>job.ref.collection('parts').doc(String(i)).set({bytes:result.bytes.subarray(i*partSize,(i+1)*partSize)})));
    await finish(uid,job.ref,{status:'complete',parts,mime:result.mime,providerLyrics:result.providerLyrics});
    return {id,status:'complete'};
  }catch(e){const error=e instanceof SongCreationError?e.message:['TimeoutError','AbortError'].includes(e.name)?'The music service took too long. Your lyrics are still here.':'The song could not be completed. Your lyrics are kept.';await finish(uid,job.ref,{status:'failed',error});throw new HttpsError('unavailable',error,{charged:true});}
});
// Poll/recover separately: reading a result never starts another paid generation.
export const recordingSongResult=onCall({...options,timeoutSeconds:60},async req=>{
  const uid=await authorizeTeacher(req),id=req.data?.id;
  if(typeof id!=='string'||!/^(song|lyrics)-[\w-]{8,100}$/.test(id))throw new HttpsError('invalid-argument','Choose a song or lyric draft.');
  const ref=getFirestore().doc(`songPrivate/${uid}/jobs/${id}`),s=await ref.get(),d=s.data();
  if(!d || d.expiresAt<Date.now())throw new HttpsError('not-found','This temporary result has expired. Saved recordings are unaffected.');
  if(d.status==='working'&&Date.now()-d.createdAt>540000)return {status:'failed',error:'We couldn’t finish your request. Start again when you’re ready. Your words are still here.',charged:true};
  if(d.status!=='complete')return {status:d.status,error:d.error??'',...(d.status==='failed'?{charged:true}:{})};
  if(d.kind==='lyrics')return {status:'complete',lyrics:d.lyrics,title:d.title??''};
  const stems=d.stems?.status==='working'&&d.stems.busyUntil<Date.now()?{status:'failed',error:'The tracks took too long to prepare. Your original song is still here. Try again.'}:d.stems;
  const metadata=stems?{status:stems.status,progress:stems.progress??0,error:stems.error??''}:null;
  if(req.data?.metaOnly===true)return {status:'complete',stems:metadata};
  const stem=req.data?.stem;
  if(stem!==undefined&&!['vocals','instrumental'].includes(stem))throw new HttpsError('invalid-argument','Choose vocals or instrumental.');
  if(stem&&stems?.status!=='complete')throw new HttpsError('failed-precondition','The sing-along tracks aren’t ready yet.');
  const bytes=await readSongParts(ref.collection(stem||'parts'),stem?stems.parts?.[stem]:d.parts);
  return {status:'complete',audio:bytes.toString('base64'),mime:stem?stems.mime:d.mime,providerLyrics:d.providerLyrics,stems:metadata};
});
