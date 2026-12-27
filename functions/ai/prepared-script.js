import {createHash} from 'node:crypto';
import {HttpsError} from 'firebase-functions/v2/https';
import {takeId} from './listening-again.js';
import {turnStarts} from '../speech/way-mix.js';
import {FieldValue,Timestamp} from 'firebase-admin/firestore';
export function preparedScript(lines,durations,starts){
 let at=0;
 return (lines??[]).map((line,i)=>{const seconds=durations?.[i];if(starts)at=starts[i];const timed=Number.isFinite(seconds)&&seconds>=0;const row={t:timed?at:null,text:String(line.text??'').trim(),...(line.speaker?{who:String(line.speaker)}:{}),...(timed?{e:at+seconds}:{})};if(timed)at+=seconds+.25;return row;}).filter(line=>line.text);
}
// Called only after lessonAssistant checks the caller's teaching access to the class.
// Recover supplied words from the matching saved generation, never transcribe or regenerate audio.
export async function restorePreparedScript(db,uid,classId,mediaId){
 if(!/^ai_media_[a-f0-9]{32}$/.test(mediaId??''))throw new HttpsError('failed-precondition','This recording has no recoverable generated script. Add its script in Media Editor.');
 const ref=db.doc(`classes/${classId}/media/${mediaId}`),privateRef=db.doc(`classes/${classId}/mediaScripts/${mediaId}`);
 const [m,saved]=await Promise.all([ref.get(),privateRef.get()]);
 if(!m.exists||m.get('kind')!=='audio'||m.get('aiGenerated')!==true)throw new HttpsError('not-found','This generated recording is not available in the class.');
 // Opportunistically move an older public transcript when a teacher opens it. The bulk
 // migration handles recordings whose teachers never reopen them.
 if(m.get('script')?.some(l=>l.text?.trim())){
  let script;
  await db.runTransaction(async tx=>{
   const [current,privateDoc]=await Promise.all([tx.get(ref),tx.get(privateRef)]);
   if(!current.exists)throw new HttpsError('not-found','The recording was removed.');
   script=privateDoc.get('script')?.some(l=>l.text?.trim())?privateDoc.get('script'):current.get('script');
   if(!script?.length)throw new HttpsError('not-found','The saved script is unavailable.');
   if(current.get('script')?.length){if(!privateDoc.get('script')?.length)tx.set(privateRef,{script,aiGenerated:true,updatedAt:Timestamp.now()});tx.update(ref,{script:FieldValue.delete()});}
  });
  return {restored:true,script};
 }
 if(saved.get('script')?.some(l=>l.text?.trim()))return {restored:true,script:saved.get('script')};
 let asset;
 // Historical manifests have no source pointer. Match their deterministic ID using only
 // this teacher's job IDs in this class; private job payloads are not loaded or returned.
 let cursor;
 for(let page=0;page<10&&!asset;page++){
  let q=db.collection(`aiPrivate/${uid}/jobs`).where('classId','==',classId).select('classId').limit(100);if(cursor)q=q.startAfter(cursor);
  const jobs=await q.get();
  for(const job of jobs.docs){for(let task=0;task<20&&!asset;task++)for(let index=0;index<2&&!asset;index++){
   const assetId=`t${task}_m${index}`;
   if('ai_media_'+createHash('sha256').update(uid+job.id+assetId).digest('hex').slice(0,32)!==mediaId)continue;
   const candidate=await job.ref.collection('media').doc(assetId).get();
   if(candidate.get('classId')===classId&&candidate.get('kind')==='audio'&&candidate.get('mediaId')===mediaId&&candidate.get('status')==='ready')asset=candidate;
  }}
  if(jobs.size<100)break;cursor=jobs.docs.at(-1);
 }
 if(!asset)throw new HttpsError('not-found','The original script could not be located automatically. Add a transcript in Media Editor; your audio is unchanged.');
 const lines=asset.get('lines')??[],durations=[];
 for(let i=0;i<lines.length;i++){
  const take=await asset.ref.collection('takes').doc(takeId(asset.get('round'),i)).get();
  const parts=take.get('parts');if(!Number.isInteger(parts)||parts<1||parts>100){durations.length=0;break;}
  const chunks=await take.ref.collection('parts').get();
  if(chunks.size!==parts){durations.length=0;break;}
  durations.push(chunks.docs.reduce((n,p)=>n+Buffer.byteLength(p.get('data')??'','base64'),0)/48000);
 }
 const script=durations.length===lines.length?preparedScript(lines,durations,asset.get('way')?turnStarts(durations,lines,asset.get('plain')?'natural':asset.get('way'),asset.get('keep')):undefined):preparedScript(lines);
 if(!script.length)throw new HttpsError('not-found','This recording has no saved script. Add a transcript in Media Editor.');
 const retained=await db.runTransaction(async tx=>{const [current,privateDoc]=await Promise.all([tx.get(ref),tx.get(privateRef)]);if(!current.exists)throw new HttpsError('not-found','The recording was removed.');const existing=privateDoc.get('script');if(!existing?.length)tx.set(privateRef,{script,aiGenerated:true,updatedAt:Timestamp.now()});if(current.get('script')?.length)tx.update(ref,{script:FieldValue.delete()});return existing?.length?existing:script;});
 return {restored:true,script:retained};
}
