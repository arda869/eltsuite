import {beginAttempt,settleAttempt} from '../costs/ledger.js';
import {costContext} from '../costs/context.js';
import {monitorSpeakingCosts} from '../costs/realtime.js';
import { usageContext, chargeFeature } from '../ai/feature-usage.js';
import {HttpsError } from 'firebase-functions/v2/https';
import {onCall} from '../costs/callable.js';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { getFirestore } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { validateActivity, selectFocus, roleplayInstructions, feedbackSchema, feedbackInstructions, saidNothing, validateTurns } from './contract.js';
import { voiceOf } from './partners.js';
import { checkChoice, choiceInstructions, choiceSchema, givenFeedback, teacherCrit } from './feedback.js';
import { checkMistakes } from '../ai/class-mistakes.js';
import { holdForTeacher } from '../learning/feedback-checks.js';
import { cleanFeedback } from '../ai/feedback-choice.js';
import { findIn, talkLength } from '../ai/task-check.js';
import { fullGuide } from '../ai/guide-read.js';
import { classTakes, topicLetsIn } from '../learning/assessment.js';
import { liveStage, withoutWriting } from '../ai/live.js';
import { generate } from '../ai/provider.js';
import { liveMediaModelFor } from '../ai/live-routing.js';
import { resolveProviderKey } from '../ai/provider-secrets.js';
import { coversNow, teachesNow } from '../learning/cover-rules.js';
const valid = x => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(x);
const options={region:'us-central1',secrets:[],maxInstances:5,concurrency:20,timeoutSeconds:240,memory:'512MiB'};
async function context(req) {
  if (!req.auth || req.auth.token.proxyBy) throw new HttpsError('unauthenticated','Sign in with your own account.');
  const d=req.data ?? {}, uid=req.auth.uid;
  if (!valid(d.classId) || !valid(d.activityId)) throw new HttpsError('invalid-argument','Open a speaking task inside a class.');
  const db=getFirestore(), cls=db.doc(`classes/${d.classId}`);
  const [c,member,profile]=await Promise.all([cls.get(),cls.collection('members').doc(uid).get(),db.doc(`users/${uid}`).get()]);
  const teacher=teachesNow(c.data(),uid);
  if (!c.exists || (!teacher && !member.exists)) throw new HttpsError('permission-denied','This speaking task belongs to another class.');
  const account=await db.doc(`accounts/${c.get('teacherId')}`).get();
  if (account.get('suspended')===true || account.get('over')===true) throw new HttpsError('permission-denied','This class can’t start AI speaking tasks right now.');
  return {db,uid,d,teacher,teacherIds:[c.get('teacherId'),...Object.keys(c.get('coTeachers')??{}),...(coversNow(c.data(),uid)?[uid]:[])],owner:c.get('teacherId'),name:profile.get('displayName') || 'Learner', activity:cls.collection('speakingActivities').doc(d.activityId)};
}
export async function hangupSpeakingCall(callId, { apiKey, fetchImpl = fetch, openaiSecretProvider } = {}) {
  if (!callId) return;
  const currentKey = await resolveProviderKey('openai', apiKey, { secretProvider: openaiSecretProvider });
  const r=await fetchImpl(`https://api.openai.com/v1/realtime/calls/${encodeURIComponent(callId)}/hangup`,{method:'POST',headers:{Authorization:`Bearer ${currentKey}`},signal:AbortSignal.timeout(15000)});
  if (!r.ok && r.status!==404 && r.status!==409) throw Error('Could not close the voice session.');
}
const hangup = hangupSpeakingCall;

export async function openSpeakingConnection(sdp, session, uid, { apiKey, fetchImpl = fetch, openaiSecretProvider } = {}) {
  const currentKey = await resolveProviderKey('openai', apiKey, { secretProvider: openaiSecretProvider });
  const form = new FormData(); form.set('sdp', sdp); form.set('session', JSON.stringify(session));
  return fetchImpl('https://api.openai.com/v1/realtime/calls', {
    method: 'POST', headers: { Authorization: `Bearer ${currentKey}`, 'OpenAI-Safety-Identifier': createHash('sha256').update(uid).digest('hex') },
    body: form, signal: AbortSignal.timeout(30000),
  });
}
// The older models take one language, the newer one a list of the languages to expect (OpenAI's Realtime reference).
const hearing = model => (model === 'gpt-transcribe' ? { model, languages: ['en'] } : { model, language: 'en' });
// How long the partner waits before it takes a pause for the end of a turn. Learners stop to think in the middle of a
// sentence; only the most advanced get the usual wait.
const patience = level => (/^\s*c/i.test(level ?? '') ? 'medium' : 'low');
// About half a minute of speech. The instructions keep turns to a sentence or two; this only stops a turn that runs away,
// so it must never be so low that it cuts a sentence off.
const LONGEST_TURN = 700;
export async function prepareSpeakingSession(config, { db, now } = {}) {
  const [model, transcriptionModel] = await Promise.all([
    liveMediaModelFor('speaking_conversation', 'gpt-realtime-2.1-mini', { db, now }),
    liveMediaModelFor('speaking_transcription', 'gpt-transcribe', { db, now }),
  ]);
  // Full Realtime's largest rate increase is 10x (text output); a dearer transcript is up to 2x.
  // Keep the existing default guard and reserve the higher rate before connecting.
  const ceilingMicroUsd = 2_000_000 * Math.max(model === 'gpt-realtime-2.1' ? 10 : 1, transcriptionModel === 'gpt-4o-mini-transcribe' ? 1 : 2);
  return { model, transcriptionModel, ceilingMicroUsd, session: {
    type: 'realtime', model, instructions: roleplayInstructions(config), output_modalities: ['audio'], max_output_tokens: LONGEST_TURN,
    audio: { input: { transcription: hearing(transcriptionModel), noise_reduction: { type: 'far_field' }, turn_detection: { type: 'semantic_vad', eagerness: patience(config.level), create_response: true, interrupt_response: true } }, output: { voice: voiceOf(config) } },
  } };
}
// Feedback as the teacher chose it. What comes back is checked against what was said; a reply that doesn't hold is asked
// for again, twice at most, and then nothing is shown.
export async function choiceFeedback(db,config,choice,turns,teacherIds,ask=generate) {
  const full=choice.kind==='mark'?await fullGuide(db,choice.guide,teacherIds):null;
  const {title,scenario,learnerRole,partnerRole,level}=config;
  let last;
  for(let n=0;n<3;n++)try {
    const {value}=await ask({apiKey:undefined,model:'gpt-6.1-sol',schema:choiceSchema(choice),name:choice.kind==='mark'?'speaking_marks':'speaking_feedback',instructions:choiceInstructions(choice,full)+(last?.message?`\nYour last reply couldn’t be used: ${last.message} Put that right.`:''),input:{task:{title,scenario,learnerRole,partnerRole,level},length:talkLength(turns,config.seconds),turns}});
    return checkChoice(value,turns,choice,config.seconds);
  } catch(e){last=e;}
  throw last;
}
/** A learner's feedback waits for their teacher, and nothing of it is on the record the learner can read. */
export async function keepForTeacher(db,{classId,activityId,itemId,session,turns,value}) {
  const config=session.get('config'),{mistakes:noticed,...draft}=value,mistakes='kind' in value?noticed:checkMistakes(noticed,findIn(turns.filter(t=>t.role==='learner').map(t=>t.text)));
  const batch=await holdForTeacher(db,classId,'talk_'+session.id,{kind:'talk',taskKey:`talk_${activityId}`,link:`/ai-conversation/check/${classId}/${activityId}`,title:config?.title??'AI conversation',uid:session.get('uid'),name:session.get('name')??'Learner',itemId:valid(itemId)?itemId:'',sessionId:session.id,activityId,level:config?.level??'',turns,draft,mistakes});
  batch.update(session.ref,{feedbackState:'waiting',status:'complete',updatedAt:Date.now()});await batch.commit();
}
/** Sends what a teacher has checked, for one learner or for many, with what they changed. */
export async function giveFeedback(db,{classId,activityId,uid,give}) {
  const activity=db.doc(`classes/${classId}/speakingActivities/${activityId}`);
  const list=Array.isArray(give)?give.slice(0,40):[];
  if(!list.length||list.some(g=>!valid(g?.sessionId)))throw new HttpsError('invalid-argument','Choose whose feedback to send.');
  const checks=db.collection(`classes/${classId}/feedbackChecks`),sent=[];
  for(const g of list) {
    const ref=activity.collection('sessions').doc(g.sessionId),held=checks.doc('talk_'+g.sessionId);
    const [s,h]=await Promise.all([ref.get(),held.get()]);
    if(!s.exists||!h.exists||h.get('taskKey')!==`talk_${activityId}`)throw new HttpsError('not-found','We couldn’t find that feedback. It may have been deleted.');
    let feedback;try{feedback=givenFeedback(h.get('draft'),g.edit??h.get('edit'));}catch(e){throw new HttpsError('invalid-argument',e.message);}
    const marks=feedback.crit?Object.fromEntries(Object.entries(feedback.crit).filter(([,m])=>typeof m==='number')):{},now=Date.now(),batch=db.batch();
    batch.update(ref,{feedback,...(feedback.crit?{teacherCrit:marks}:{}),feedbackState:'complete',status:'complete',checkedBy:uid,checkedAt:now,updatedAt:now});
    batch.update(held,{state:'given',givenAt:now,...(g.edit?{edit:g.edit}:{})});
    await batch.commit();sent.push(g.sessionId);
  }
  return {sent};}
export const speakingTask = onCall(options,async req=>{
  const c=await context(req), {db,uid,d,teacher,activity}=c;
  if (d.action==='configure') {
    if (!teacher) throw new HttpsError('permission-denied','Only the class teacher can set up this task.');
    let config; try {config=validateActivity(d.config);} catch(e){throw new HttpsError('invalid-argument',e.message);}
    const batch=db.batch();
    if(config.feedbackMode==='lesson') {
      const lesson=db.doc(`classes/${d.classId}/items/${config.lessonId}`);
      if(!(await lesson.get()).exists)throw new HttpsError('not-found','We couldn’t find this lesson. It may have been deleted.');
      batch.update(lesson,{speakingFocus:config.focus});
    }
    batch.set(activity,{...config,enabled:d.enabled!==false,updatedAt:Date.now(),updatedBy:uid});await batch.commit();return {saved:true};
  }
  // The learner is about to start: this only wakes the service up. It opens no conversation and costs nothing.
  if (d.action==='wake') return {awake:true};
  const snap=await activity.get();
  if (!snap.exists) throw new HttpsError('failed-precondition','Your teacher needs to save this speaking task first.');
  if (d.action==='start') {
    if (!snap.get('enabled')) throw new HttpsError('failed-precondition','Your teacher has paused this speaking task.');
    if (typeof d.sdp!=='string' || d.sdp.length>30000 || !d.sdp.startsWith('v=')) throw new HttpsError('invalid-argument','We couldn’t connect your microphone.');
    if(d.preview===true&&!teacher)throw new HttpsError('permission-denied','Only teachers can preview a speaking task.');
    const config=validateActivity(snap.data()), day=new Date().toISOString().slice(0,10);
    const lesson=config.lessonId?await db.doc(`classes/${d.classId}/items/${config.lessonId}`).get():null;
    if(!teacher&&lesson&&(!lesson.exists||lesson.get('hidden')===true||lesson.get('locked')===true))throw new HttpsError('permission-denied','This lesson is not available for speaking practice.');
    if(!teacher&&lesson&&!await topicLetsIn(db.doc(`classes/${d.classId}`),lesson))throw new HttpsError('permission-denied','This lesson is not available for speaking practice.');
    if(!teacher&&!await classTakes(db.doc(`classes/${d.classId}`)))throw new HttpsError('failed-precondition','This class has ended, so you can’t start a new conversation.');
    const lessonFocus=lesson?.get('speakingFocus');
    try{config.focus=selectFocus(config,d.focusChoice,lessonFocus);}catch(e){throw new HttpsError('failed-precondition',e.message);}
    const routed = await prepareSpeakingSession(config, { db });
    const usagePolicy=await usageContext(db,req.auth);
    const limit=db.doc(`speakingAttempts/${day}/users/${uid}`);
    // In an exam, or while the class is being taught live, the teacher's week of AI never stops a learner.
    const inClass=!teacher&&(lesson?.get('type')==='exam'||(await db.doc(`learningLiveSessions/${d.classId}`).get()).get('teaching')===true);
    const session=activity.collection('sessions').doc();
    await db.runTransaction(async tx=>{const a=await tx.get(limit);await chargeFeature(tx,db,usagePolicy,'speakingPractice',{size:config.seconds,finish:inClass});tx.set(limit,{count:(a.get('count')??0)+1});});
    const costAttempt=await beginAttempt({provider:'openai',model:routed.model,ceilingMicroUsd:routed.ceilingMicroUsd});
    let result;try{result=await openSpeakingConnection(d.sdp,routed.session,uid);}catch(e){await settleAttempt(costAttempt,{status:'failed',failureCode:'connection'});throw e;}
    if(!result.ok){await settleAttempt(costAttempt,{status:'failed',failureCode:'http_'+result.status});throw new HttpsError('unavailable','We couldn’t start the conversation. Try again.');}
    const sdp=await result.text(), callId=result.headers.get('location')?.split('/').pop();
    if(!callId)throw new HttpsError('unavailable','The voice service did not return a session identifier.');
    const startedAt=Date.now(), deadline=startedAt+config.seconds*1000;
    try {
      const both=db.batch();
      both.set(session,{uid,name:c.name,preview:d.preview===true,status:'connecting',startedAt,deadline,updatedAt:startedAt,config,turns:[],help:false,model:routed.model,transcriptionModel:routed.transcriptionModel});
      both.set(db.doc(`speakingCalls/${session.id}`),{callId,sessionPath:session.path,deadline:deadline+10000,status:'open',model:routed.model,transcriptionModel:routed.transcriptionModel,...(costAttempt?{costAttemptId:costAttempt.id}:{})});await both.commit();
      if(costAttempt){
       costContext.getStore().deferred.add(costAttempt.generationId);
       // Do not release the SDP until server-side usage capture is connected.
       let ready=false;const until=Date.now()+20000;for(let n=0;Date.now()<until;n++){if((await db.doc(`speakingCalls/${session.id}`).get()).get('costMonitorReady')){ready=true;break;}await new Promise(r=>setTimeout(r,n<20?150:500));}
       if(!ready)throw new HttpsError('unavailable','We couldn’t start the conversation. Try again.');
      }
    } catch(e){await hangup(callId).catch(()=>{});await settleAttempt(costAttempt,{status:'failed',failureCode:'session_setup'});if(costAttempt)costContext.getStore().deferred.delete(costAttempt.generationId);throw e;}
    return {sdp,sessionId:session.id,deadline,seconds:config.seconds,focus:config.focus};
  }
  // The teacher has checked it: now it goes to the learners. What they changed comes with it.
  if(d.action==='give') {
    if(!teacher)throw new HttpsError('permission-denied','Only the class teacher can send feedback.');
    return giveFeedback(db,{classId:d.classId,activityId:d.activityId,uid,give:d.give});
  }
  if(!valid(d.sessionId))throw new HttpsError('invalid-argument','Choose a speaking attempt.');
  const ref=activity.collection('sessions').doc(d.sessionId), session=await ref.get();
  if(!session.exists || (session.get('uid')!==uid && !teacher))throw new HttpsError('permission-denied','You cannot open this attempt.');
  if(d.action==='progress') {
    if(session.get('uid')!==uid)throw new HttpsError('permission-denied','Only the learner can update their conversation.');
    if(['complete','ended'].includes(session.get('status')))return {saved:false};
    let turns;try{turns=validateTurns(d.turns);}catch(e){throw new HttpsError('invalid-argument',e.message);}
    if(turns.length < (session.get('turns')?.length??0))return {saved:false};
    await ref.update({turns,status:['listening','speaking','wrapping-up','disconnected'].includes(d.status)?d.status:'listening',help:d.help===true,updatedAt:Date.now()});return {saved:true};
  }
  // What a teacher hears, and any mark they change: only they can say how someone sounds.
  if(d.action==='mark') {
    if(!teacher)throw new HttpsError('permission-denied','Only the class teacher can give a mark.');
    const given=session.get('feedback');
    if(given?.kind!=='mark')throw new HttpsError('failed-precondition','This conversation has no marks yet.');
    let crit;try{crit=teacherCrit(given.guide,d.crit);}catch(e){throw new HttpsError('invalid-argument',e.message);}
    const teacherMarks={...(session.get('teacherCrit')??{}),...crit};
    await ref.update({teacherCrit:teacherMarks,markedBy:uid,updatedAt:Date.now()});return {crit:teacherMarks};
  }
  if(d.action==='finish') {
    const callRef=db.doc(`speakingCalls/${d.sessionId}`),call=await callRef.get();
    // Leave the watchdog armed if a transient failure prevents closing the call.
    try{await hangup(call.get('callId'));if(call.exists)await callRef.update({status:'closed'});}catch{}
    if(session.get('feedback'))return {feedback:session.get('feedback')};
    if(session.get('feedbackState')==='waiting')return {waiting:true};
    let turns=session.get('turns')??[];
    if(session.get('uid')===uid && d.turns)try{turns=validateTurns(d.turns);}catch(e){throw new HttpsError('invalid-argument',e.message);}
    // Nothing was said: there is nothing to write feedback on or to check, and it uses no AI.
    if(session.get('feedbackState')==='silent')return {silent:true};
    if(saidNothing(turns)){await ref.update({turns,status:'complete',feedbackState:'silent',...(d.unopened===true?{unopened:true}:{}),endedAt:Date.now(),updatedAt:Date.now()});return {silent:true};}
    const usagePolicy=await usageContext(db,req.auth);
    const reserved=await db.runTransaction(async tx=>{const s=await tx.get(ref);if((s.get('feedbackState')==='pending'&&Date.now()-(s.get('feedbackStartedAt')??0)<240000)||s.get('feedback')||s.get('feedbackState')==='waiting')return false;await chargeFeature(tx,db,usagePolicy,'speakingFeedback',{finish:true});tx.update(ref,{status:'ended',endedAt:Date.now(),turns,feedbackState:'pending',feedbackStartedAt:Date.now(),updatedAt:Date.now()});return true;});
    if(!reserved)return {pending:true};
    try {
      liveStage('read');liveStage('write');
      const config=session.get('config'), choice=cleanFeedback(config?.feedback);
      const value=await withoutWriting(async()=>choice?choiceFeedback(db,config,choice,turns,c.teacherIds):(await generate({apiKey:undefined,model:'gpt-6.1-sol',schema:feedbackSchema,name:'speaking_feedback',instructions:feedbackInstructions,input:{lesson:config,turns}})).value);
      // A teacher trying it out sees it at once. A learner's waits until their teacher has checked it.
      if(teacher&&session.get('preview')===true){await ref.update({feedback:value,feedbackState:'complete',status:'complete',updatedAt:Date.now()});return {feedback:value};}
      await keepForTeacher(db,{classId:d.classId,activityId:d.activityId,itemId:d.itemId,session,turns,value});
      return {waiting:true};
    } catch {await ref.update({feedbackState:'error'});throw new HttpsError('unavailable','We’ve saved your conversation, but we couldn’t prepare your feedback. Try again.');}
  }
  throw new HttpsError('invalid-argument','Unknown speaking action.');
});
// Enforce the deadline independently of a phone tab, including backgrounded/offline clients.
export const closeSpeakingAtDeadline = onDocumentCreated({document:'speakingCalls/{id}',region:'us-central1',secrets:[],maxInstances:5,concurrency:80,timeoutSeconds:360,memory:'256MiB',retry:true},async event=>{
  const data=event.data?.data();if(!data)return;
  if(data.costAttemptId)try{await monitorSpeakingCosts({db:getFirestore(),ref:event.data.ref,data,key:undefined,hangup});}catch{console.error('speaking_cost_monitor_incomplete');}
  // Metering failures must never disarm the independent call deadline.
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,Math.min(320000,data.deadline-Date.now()))));
  const fresh=await event.data.ref.get();if(fresh.get('status')==='closed')return;
  await hangup(data.callId);
  await event.data.ref.update({status:'closed'});
  const session=getFirestore().doc(data.sessionPath),s=await session.get();
  if(!['complete','ended'].includes(s.get('status')))await session.update({status:'ended',endedAt:Date.now(),updatedAt:Date.now()});
});
