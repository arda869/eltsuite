import { fixedText } from './cached-text.js';
import { monthCap } from './month-budget.js';
import { markCostFailure } from '../costs/context.js';
import { reviewedTaskAnswers, taskInsertionOrder, sameReviewedTask } from './task-review.js';
import { mergeKey, shownContent, shownKey, splitKey, storedEntry } from './import-question-core.js';
import { activityMainInstruction } from './activities.js';
import { editableTaskFields, editSchema, applyTaskTextEdits, editInstructions } from './task-edit.js';
import { GenerationError } from './errors.js';
import { generateChecked } from './recovery.js';
import { HttpsError } from 'firebase-functions/v2/https';
import { Timestamp } from 'firebase-admin/firestore';
import { createHash, randomUUID } from 'node:crypto';
import { generate } from './provider.js';
import { activitySchema, activityInstructions, checkActivities, nativeTask, taskCreationSchema, taskCreationCatalogue } from './activities.js';
import { taskMediaContext, checkTaskMediaPlan, prepareActivityAssets, taskMediaGuidance } from './task-media.js';
import { askBegins, mediaRequests, messyLines } from './media-contract.js';
import { listeningAgain, listeningFacts } from './listening-again.js';
import { isWay } from '../speech/ways.js';
import { scriptRules } from '../speech/ways.js';
import { trainingActivityInstructions, trainingActivitySchema } from './training.js';
import { contentReviewStandard } from './pedagogy.js';
import { usageContext, chargeFeature } from './feature-usage.js';
import { reserveBudget, settleBudget, checkModel } from './budget.js';
import { encodeGenerationResult, readGenerationResult } from './storage.js';
import { taskQuestions, hasAnswer, checkedKey, keyInstructions } from './task-keys.js';
import { liveStage } from './live.js';
import { showTaskWork } from './live-tasks.js';
import { draftOf, HELP_MODES, taskHelp } from './task-help.js';
import { nearTasks, usesMedia, WITHOUT_MEDIA } from './task-place.js';
import { stoppedFailure, wasStopped } from './stop-job.js';
import { PRACTICE_TASK, checkNewSentences, practicePoints, withoutPeople } from './practice-points.js';
import { profileOf } from '../messaging/class-rules.js';
// What a new task is asked for, kept as constants so that the provider may keep them for a while (cached-text.js).
const IDEAS_ONLY='\nIDEAS ONLY: Return exactly two genuinely different, concise options, not full activities. For differentiation return one support option and one challenge option addressing the SAME objective and comparable duration. Describe concrete changes to the existing native tasks (e.g. gap to choices; word bank removal), never just extra work. For next activity, read the whole lesson sequence and suggest two pedagogically justified next moves, recycling language where useful. Teacher direction takes precedence. No abstract teacher jargon in titles.';
const ONE_ACTIVITY='\nCreate exactly ONE complete activity with stageId "tool" and exactly the requested minutes. Follow the teacher-selected direction. Differentiation must preserve the original learning aim and change scaffolding or demand, not append more work. Keep important source texts and context. Use no additional versions or roles in this request. For next activity, build a coherent next step from the lesson already taught. Create needed audio/images through mediaPlan, with complete scripts. Never refer to an image or recording that you have not supplied in mediaPlan. Do not invent existing learner evidence. When differentiating, existing pictures, recordings and dialogues are retained automatically; keep the same source and adapt only the response/scaffold. Do not request replacement media for these existing resources.';
const NATIVE_ELEMENTS='\nNATIVE ELEMENTS: You may use inlineElements in the task or a sub-task for the precise teacher-requested editor interaction. Do not put legacy questions in the same part as inlineElements. Every element needs a complete prompt and private answer data where applicable; leave needs empty. Do not use a text box as a substitute for a native question. Use mediaPlan for new pictures and recordings; do not fabricate external URLs. For a label-the-image element, leave data.image empty and request one image in mediaPlan; the app attaches it after preparation. For a speaking prompt with photos, leave data.images empty and request the needed image in mediaPlan. For a listening request, use format listening and request NEW audio with exact spoken lines unless the teacher explicitly asks to use an existing recording. Put only the exact spoken words, one line per turn, in teacherOnlyInput, with no speaker names or stage directions. Never put a transcript in learner input.\nAVAILABLE NATIVE ELEMENTS:\n';
const FIRST_ACTIVITY='\nThis lesson has no previous activities. Create a self-contained first activity using the teacher direction, lesson title, level and class goals. Supply all input and instructions it needs. Use any supplied classMedia when relevant. Do not assume the class has covered it before. Offer two distinct appropriate starting points when asked for ideas.';
const WITH_PICTURE='\nThe teacher requested a picture learners will use in this activity. Include exactly one image in mediaPlan. Use an existing Resources picture only when its metadata fits the task; otherwise request a new illustration or licensed photograph. Give learners a concrete action with the image. Do not claim the picture is already prepared; it must finish preparing before the activity is added.';
const CHANGE_LAST='\nThe teacher has read previousDraft, which you made for this request, and wants it changed. Follow teacherDirection, keep everything it does not mention, and return the complete result again.';
fixedText(IDEAS_ONLY,ONE_ACTIVITY,NATIVE_ELEMENTS,FIRST_ACTIVITY,WITH_PICTURE,CHANGE_LAST);
const id=s=>typeof s==='string'&&/^[\w-]{1,100}$/.test(s);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const obj=properties=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
const text={type:'string',maxLength:2500};
const array=(items,maxItems=100)=>({type:'array',items,maxItems});
const ideasSchema=obj({ideas:{...array(obj({title:text,reason:text,direction:text,kind:{type:'string',enum:['support','challenge','next']}}),2),minItems:2}});
const keysSchema=obj({entries:array(obj({taskId:text,questionId:text,answerJson:{type:'string',maxLength:18000},reason:text})),issues:array(text,30)});
function retainedMedia(content) {
 const nodes=[];const walk=n=>{if(['picture','media','dialogue'].includes(n?.type)){nodes.push(n.type==='picture'?{type:'paragraph',content:[n]}:n);return;}for(const c of n?.content??[])walk(c);};walk(content);return nodes;
}
function previewNative(result) {const native=nativeTask(result.activity,0);if(result.retainedMedia?.length)native.content.content.unshift(...result.retainedMedia);return native;}
const fail=message=>{throw new HttpsError('failed-precondition',message);};
// The AI reads and answers a task as it is shown; what is saved keeps every option's place (src/lib/keptPlaces.ts).
async function sources(item) {
 const list=await item.collection('tasks').orderBy('order').get();
 return Promise.all(list.docs.filter(s=>s.get('kind')!=='section').map(async s=>{
  const [body,key,notes,activities]=await Promise.all([s.ref.collection('private').doc('body').get(),s.ref.collection('private').doc('key').get(),s.ref.collection('private').doc('notes').get(),s.ref.collection('private').doc('activities').get()]);
  const t=s.data();const privateKey=Object.fromEntries(Object.entries(activities.get('nodes')??{}).map(([id,node])=>[id,{kind:'activity',node}]));const hydrated=mergeKey(shownContent(t.restricted?body.get('content'):t.content),privateKey);return {id:s.id,title:t.title,instructions:t.instructions??'',instrDoc:t.instrDoc??null,content:hydrated,key:shownKey(key.data()??{}),notes:notes.get('text')??'',family:t.family??null,variants:t.variants??[],variant:t.variant??null,order:t.order,restricted:!!t.restricted};
 }));
}
// All that is sent for practice from mistakes. The lesson, its title, the class's own notes and the learners are not.
async function practiceInput(d,{db,uid,cls,minutes}) {
 const [learners,me]=await Promise.all([cls.ref.collection('learners').get(),db.doc('users/'+uid).get()]);
 const names=[...learners.docs.map(l=>l.get('displayName')),me.get('displayName')].filter(n=>typeof n==='string');
 const uids=learners.docs.map(l=>l.get('authUid')).filter(Boolean),said=uids.length?await db.getAll(...uids.map(u=>db.doc('aiAgreements/'+u))):[],off=new Set(said.filter(a=>a.get('answer')==='later').map(a=>a.id));
 let practisePoints;try{practisePoints=practicePoints(d.points,names,off);}catch(e){fail(e.message);}
 const ages=profileOf(cls)?.ageGroup;
 return {level:cls.get('level')??'',...(typeof ages==='string'?{ageGroup:ages.slice(0,60)}:{}),...(cls.get('kind')==='training'?{trainingProfile:{programme:String(cls.get('trainingProfile')?.programme??cls.get('level')??'').slice(0,60)}}:{}),practisePoints,teacherDirection:withoutPeople(names)(d.direction.trim()),mode:'practice',minutes};
}
export async function taskTools(req,{db,uid,cls,apiKey,model}) {
 const d=req.data;
 if(d.action==='taskToolsIdeas'){
  if(!id(d.itemId))fail('Open a lesson first.');
  const item=cls.ref.collection('items').doc(d.itemId),saved=await item.get();
  if(!saved.exists)fail('We couldn’t find this lesson. It may have been deleted.');
  if(typeof d.direction!=='string'||d.direction.length>2500)fail('Use a direction up to 2,500 characters.');
  const tasks=(await sources(item)).filter(t=>!t.family||t.family===t.id);
  const minutes=Number.isInteger(d.minutes)&&d.minutes>=1&&d.minutes<=60?d.minutes:10;
  const classMedia=await taskMediaContext({db,uid,cls,tasks,direction:d.direction,title:saved.get('title')});
  const cacheId=hash({version:2,classMedia,model,classId:d.classId,itemId:d.itemId,title:saved.get('title'),objective:saved.get('speakingFocus')??'',level:cls.get('level')??'',profile:profileOf(cls)??{},training:cls.get('trainingProfile')??null,tasks,minutes,direction:d.direction});
  const cache=db.doc(`aiPrivate/${uid}/ideaCache/${cacheId}`);
  const requestId=await db.runTransaction(async tx=>{
   const c=await tx.get(cache),previous=c.get('requestId');
   if(previous){const j=await tx.get(db.doc(`aiPrivate/${uid}/jobs/${previous}`));
    const stale=j.get('status')==='running'&&Date.now()-(j.get('createdAt')?.toMillis()??Date.now())>600000;
    if(!j.exists||j.get('status')==='completed'||j.get('status')==='running'&&!stale||d.background===true)return previous;
   }
   const next='ideas_'+randomUUID();tx.set(cache,{requestId:next,createdAt:Timestamp.now(),classId:d.classId,itemId:d.itemId});return next;
  });
  const ref=db.doc(`aiPrivate/${uid}/jobs/${requestId}`),options={db,uid,cls,apiKey,model};
  const read=()=>taskTools({...req,data:{...d,action:'taskToolsStatus',requestId}},options);
  const previous=await ref.get();
  if(previous.exists){if(previous.get('status')==='running'&&Date.now()-(previous.get('createdAt')?.toMillis()??Date.now())>600000)return {status:'failed',error:'We couldn’t finish the ideas. Open task creation to try again.',requestId};return {...await read(),requestId};}
  try{return {...await taskTools({...req,data:{...d,action:'taskTools',requestId,mode:'next',step:'ideas',scope:'lesson',minutes}},options),requestId};}
  catch(e){if((await ref.get()).exists)return {...await read(),requestId};throw e;}
 }
 if(!id(d.itemId)||!id(d.requestId))fail('Open a lesson and start a new request.');
 const item=cls.ref.collection('items').doc(d.itemId),itemSnap=await item.get();
 if(!itemSnap.exists)fail('We couldn’t find this lesson. It may have been deleted.');
 const job=db.doc(`aiPrivate/${uid}/jobs/${d.requestId}`);
 const old=(await job.get()).data();
 if(['taskToolsStatus','taskToolsApply','taskToolsUndo','taskToolsRetryMedia'].includes(d.action)) {
  if(old?.action!=='taskTools'||old.classId!==d.classId||old.itemId!==d.itemId)fail('We couldn’t find this draft. Start a new one.');
  if(d.action==='taskToolsUndo') {
   if(old.mode!=='edit'||!old.appliedTaskId||!old.appliedEdit)fail('You can’t undo this change here. Open the activity’s saved versions.');
   await db.runTransaction(async tx=>{
    const saved=await tx.get(job);if(saved.get('undoneAt'))return;
    const ref=item.collection('tasks').doc(old.appliedTaskId);
    const [task,body,key,notes,activities,original]=await Promise.all([tx.get(ref),tx.get(ref.collection('private').doc('body')),tx.get(ref.collection('private').doc('key')),tx.get(ref.collection('private').doc('notes')),tx.get(ref.collection('private').doc('activities')),tx.get(job.collection('original').doc('task'))]);
    if(!task.exists||!original.exists)fail('We couldn’t find the original activity.');
    const now={title:task.get('title'),instructions:task.get('instructions')??'',instrDoc:task.get('instrDoc')??null,content:task.get('restricted')?body.get('content'):task.get('content'),key:key.data()??{},notes:notes.get('text')??'',activities:activities.get('nodes')??{},restricted:!!task.get('restricted')};
    if(!sameReviewedTask(now,saved.get('appliedEdit')))fail('This activity has changed since the AI edit. Open its saved versions to restore the parts you want.');
    const before=original.data(),restored=splitKey(mergeKey(before.content,before.key),false,now.content);
    tx.update(ref,{title:before.title,instructions:before.instructions??'',instrDoc:before.instrDoc??null,content:before.restricted?null:restored.content});
    if(before.restricted)tx.set(ref.collection('private').doc('body'),{content:restored.content});
    tx.set(ref.collection('private').doc('key'),restored.key);tx.set(ref.collection('private').doc('activities'),{nodes:restored.activities});
    tx.set(ref.collection('private').doc('notes'),{text:before.notes??'',updatedAt:Timestamp.now()});
    tx.update(job,{undoneAt:Timestamp.now()});
   });
   return {undone:true,taskId:old.appliedTaskId};
  }
  if(d.action==='taskToolsRetryMedia') {
   if(!id(d.assetId))fail('Choose a media asset.');
   const ref=job.collection('media').doc(d.assetId);
   if(d.listeningWay!==undefined){if(old.appliedTaskId)fail('This task is in the lesson already. Open the recording in Media Editor.');await listeningAgain(db,ref,d.listeningWay,fail);return {status:'completed'};}
   const a=await ref.get();
   if(!a.exists||!(a.get('status')==='failed'||['queued','running'].includes(a.get('status'))&&Date.now()-((a.get('startedAt')??a.get('createdAt'))?.toMillis?.()??Date.now())>600000))fail('This asset is already prepared or still running.');
   await ref.update({status:'queued',error:'',retriedAt:Timestamp.now()});return {status:'completed'};
  }
  if(old.status!=='completed')return {status:old.status,error:old.error??''};
  const result=readGenerationResult(old),media=await job.collection('media').get();
  const assets=media.docs.map(s=>({id:s.id,...s.data()}));
  if(result.activity&&!result.edited){result.activity.preparedMedia=assets.filter(a=>a.status==='ready').map(a=>({kind:a.kind,title:a.title,alt:a.alt??'',credit:a.credit??'',existing:a.existing===true,mediaId:a.mediaId}));result.native=previewNative(result);}
  if(d.action==='taskToolsStatus')return {status:'completed',result,media:assets.map(a=>({id:a.id,title:a.title,status:['queued','running'].includes(a.status)&&Date.now()-((a.startedAt??a.createdAt)?.toMillis?.()??Date.now())>600000?'failed':a.status,error:a.error||'We couldn’t finish preparing the picture or recording. Try again.',...listeningFacts(a)}))};
  if(result.ideas)fail('Choose an idea and generate the activity before applying it.');
  // These are put in by the page, as a change of the teacher's own (src/ai/inPlace).
  if(old.inPlace)fail('Keep this change from the task it was made for.');
  if(old.appliedTaskId)return {applied:true,taskId:old.appliedTaskId,...(old.appliedItemId?{itemId:old.appliedItemId}:{})};
  if(assets.some(a=>a.status!=='ready'))fail('Wait for the activity images and recordings to finish before adding it.');
  const current=await sources(item);
  const currentScope=old.mode==='next'?current.filter(t=>!t.family||t.family===t.id):old.mode==='answers'&&old.scope==='lesson'?current:current.filter(t=>old.sourceIds.includes(t.id));
  if(hash(currentScope)!==old.sourceHash)fail('The lesson changed while we were making this draft. Make a new draft to keep your latest changes.');
  let reviewedAnswers=result.entries;
  if(old.mode==='answers')try{reviewedAnswers=reviewedTaskAnswers(result.entries,d.reviewedEntries,currentScope);}catch(error){fail(error.message);}
  // Practice from a lesson's mistakes can go in another lesson of the same class, which is where it is taught next.
  const newLesson=old.mode==='practice'&&d.newLesson===true;
  const elsewhere=newLesson||old.mode==='practice'&&d.toItemId!==undefined&&d.toItemId!==d.itemId;
  if(elsewhere&&!newLesson&&!id(d.toItemId))fail('Choose a lesson.');
  const home=newLesson?cls.ref.collection('items').doc('tool_'+d.requestId):elsewhere?cls.ref.collection('items').doc(d.toItemId):item;
  const target=home.collection('tasks').doc('tool_'+d.requestId);
  await db.runTransaction(async tx=>{
   const liveJob=await tx.get(job);if(liveJob.get('appliedTaskId'))return;
   const itemNow=await tx.get(home);
   if(!newLesson&&(!itemNow.exists||elsewhere&&itemNow.get('type')==='flashcards'))fail('We couldn’t find this lesson. It may have been deleted.');
   const sequence=await tx.get(home.collection('tasks').orderBy('order'));
   if(old.mode==='next'||old.mode==='answers'&&old.scope==='lesson'){const ids=sequence.docs.filter(t=>t.get('kind')!=='section'&&(old.mode!=='next'||!t.get('family')||t.get('family')===t.id)).map(t=>t.id);if(JSON.stringify(ids)!==JSON.stringify(old.sourceIds))fail('The order of the lesson has changed. Make a new draft, then add the task.');}
   const taskSnaps=await Promise.all(currentScope.map(t=>tx.get(item.collection('tasks').doc(t.id))));
   const keySnaps=await Promise.all(currentScope.map(t=>tx.get(item.collection('tasks').doc(t.id).collection('private').doc('key'))));
   const bodySnaps=await Promise.all(currentScope.map(t=>tx.get(item.collection('tasks').doc(t.id).collection('private').doc('body'))));
   const notesSnaps=await Promise.all(currentScope.map(t=>tx.get(item.collection('tasks').doc(t.id).collection('private').doc('notes'))));
   const activitySnaps=await Promise.all(currentScope.map(t=>tx.get(item.collection('tasks').doc(t.id).collection('private').doc('activities'))));
   const snapshot=currentScope.map((t,i)=>({...t,title:taskSnaps[i].get('title'),instructions:taskSnaps[i].get('instructions')??'',instrDoc:taskSnaps[i].get('instrDoc')??null,content:mergeKey(shownContent(taskSnaps[i].get('restricted')?bodySnaps[i].get('content'):taskSnaps[i].get('content')),Object.fromEntries(Object.entries(activitySnaps[i].get('nodes')??{}).map(([id,node])=>[id,{kind:'activity',node}]))),key:shownKey(keySnaps[i].data()??{}),notes:notesSnaps[i].get('text')??'',family:taskSnaps[i].get('family')??null,variants:taskSnaps[i].get('variants')??[],variant:taskSnaps[i].get('variant')??null,order:taskSnaps[i].get('order'),restricted:!!taskSnaps[i].get('restricted')}));
   if(hash(snapshot)!==old.sourceHash)fail('This activity has changed. Make a new draft, then add the task.');
   if(old.mode==='edit') {
    const from=currentScope[0],ref=item.collection('tasks').doc(from.id),updated=applyTaskTextEdits(from,result.edits);
    const separated=splitKey(mergeKey(updated.content,updated.key),false,from.restricted?bodySnaps[0].get('content'):taskSnaps[0].get('content'));updated.content=separated.content;updated.key=separated.key;
    // Keep a private recovery copy in the same atomic transaction as the edit.
    tx.set(job.collection('original').doc('task'),{...from,savedAt:Timestamp.now()});
    tx.set(ref.collection('versions').doc('before_'+d.requestId),{title:from.title,instructions:from.instructions,instrDoc:taskSnaps[0].get('instrDoc')??null,content:mergeKey(from.content,from.key),by:uid,at:Timestamp.now()});
    tx.update(ref,{title:updated.title,instructions:updated.instructions,instrDoc:updated.instructions===from.instructions?from.instrDoc:null,content:from.restricted?null:updated.content});
    if(from.restricted)tx.set(ref.collection('private').doc('body'),{content:updated.content});
    tx.set(ref.collection('private').doc('key'),updated.key);tx.set(ref.collection('private').doc('activities'),{nodes:separated.activities});
    tx.set(ref.collection('private').doc('notes'),{text:updated.notes,updatedAt:Timestamp.now()});
    tx.update(job,{appliedTaskId:from.id,appliedAt:Timestamp.now(),appliedEdit:{title:updated.title,instructions:updated.instructions,instrDoc:updated.instructions===from.instructions?from.instrDoc:null,content:updated.content,key:updated.key,notes:updated.notes,activities:separated.activities,restricted:!!from.restricted}});return;
   }
   if(old.mode==='answers') {
    for(const [i,t] of currentScope.entries()){const saved=keySnaps[i].data()??{},additions=reviewedAnswers.filter(e=>e.taskId===t.id);if(additions.length)tx.set(item.collection('tasks').doc(t.id).collection('private').doc('key'),{...saved,...Object.fromEntries(additions.map(e=>[e.questionId,storedEntry(e.key,saved[e.questionId])]))});}
    tx.update(job,{appliedTaskId:old.sourceIds[0]??'lesson',appliedAt:Timestamp.now()});return;
   }
   const lastLesson=newLesson?await tx.get(cls.ref.collection('items').orderBy('order','desc').limit(1)):null;
   const last=await tx.get(home.collection('tasks').orderBy('order','desc').limit(1));
   let insertionOrder=(last.docs[0]?.get('order')??-1)+1;
   if(old.mode==='next'||old.mode==='practice')try{insertionOrder=taskInsertionOrder(sequence.docs.map(task=>({id:task.id,order:task.get('order')})),d.afterTaskId);}catch(error){fail(error.message);}
   const from=currentScope[0];let main=null;
   if(old.mode==='differentiate'){const mainRef=item.collection('tasks').doc(from.family??from.id);main=await tx.get(mainRef);}
   const native=result.native,activity=result.activity;
   tx.create(target,{kind:'task',title:old.mode==='differentiate'?main.get('title'):activity.title,instructions:activityMainInstruction(activity),content:old.mode==='differentiate'?null:native.content,restricted:old.mode==='differentiate',...(old.mode==='differentiate'?{family:main.id,variant:old.variantLabel,allowed:[]}:{interactionBy:'open'}),order:old.mode==='differentiate'?main.get('order'):insertionOrder,hidden:false,locked:false,layout:activity.layout==='columns'?'two':'single',createdAt:Timestamp.now()});
   if(old.mode==='differentiate') {tx.create(target.collection('private').doc('body'),{content:native.content});tx.update(main.ref,{family:main.id,variant:main.get('variant')??'Standard',variants:[...(main.get('variants')??[]),target.id]});}
   tx.create(target.collection('private').doc('key'),native.key);tx.create(target.collection('private').doc('activities'),{nodes:native.activities??{}});tx.create(target.collection('private').doc('notes'),{text:native.notes,updatedAt:Timestamp.now()});
   // A new lesson starts hidden, as every new lesson does.
   if(newLesson)tx.create(home,{topicId:null,type:'lesson',title:activity.title||'Practice',order:(lastLesson.docs[0]?.get('order')??-1)+1,hidden:true,locked:false,taskCount:1,createdAt:Timestamp.now()});
   else tx.update(home,{taskCount:(itemNow.get('taskCount')??(elsewhere?sequence.docs.filter(t=>t.get('kind')!=='section').length:current.length))+1});
   tx.update(job,{appliedTaskId:target.id,...(elsewhere?{appliedItemId:home.id}:{}),appliedAt:Timestamp.now()});
  });
  return {applied:true,taskId:['answers','edit'].includes(old.mode)?(old.sourceIds[0]??''):target.id,...(elsewhere?{itemId:home.id}:{})};
 }
 if(old)return {status:old.status};
 const help=HELP_MODES.includes(d.mode);
 if(!['answers','differentiate','next','edit','practice',...HELP_MODES].includes(d.mode)||!['ideas','generate'].includes(d.step))fail('Choose a lesson tool.');
 if(typeof d.direction!=='string'||d.direction.length>2500)fail('Use a direction up to 2,500 characters.');
 if(d.mode==='edit'&&(d.step!=='generate'||!d.direction.trim()))fail('Describe the changes you want first.');
 const practice=d.mode==='practice';
 if(practice&&d.step!=='generate')fail('Choose a lesson tool.');
 const way=d.step==='generate'&&['next','differentiate'].includes(d.mode)?d.listeningWay??undefined:undefined;
 if(way&&!isWay(way))fail('Choose how people speak in a listening.');
 const all=practice?[]:await sources(item);let selected=all.find(t=>t.id===d.taskId);
 // A draft the teacher has in front of them and wants changed: read from the job that made it, never from the page.
 let before=null;
 if(d.basedOn!==undefined){
  const last=id(d.basedOn)&&selected?(await db.doc(`aiPrivate/${uid}/jobs/${d.basedOn}`).get()).data():null;
  if(last?.action!=='taskTools'||last.status!=='completed'||last.classId!==d.classId||last.itemId!==d.itemId||last.taskId!==d.taskId)fail('We couldn’t find this draft. Start a new one.');
  before=readGenerationResult(last);
  if(d.mode==='edit'){selected=draftOf(selected,before,d.leave);if(!selected)fail('We couldn’t find this draft. Start a new one.');}
 }
 // A task made where the teacher is: only the tasks around it are read, and it has nothing that must be prepared first.
 const inPlace=d.inPlace===true&&['next','differentiate'].includes(d.mode)&&d.step==='generate';
 if(!selected&&(['differentiate','edit',...HELP_MODES].includes(d.mode)||d.mode==='answers'&&d.scope!=='lesson'))fail('Select an activity first.');
 const scope=d.mode==='answers'&&d.scope==='lesson'?all:practice?[]:d.mode==='next'?inPlace?nearTasks(all.filter(t=>!t.family||t.family===t.id),d.taskId):all.filter(t=>!t.family||t.family===t.id):[selected];
 if(!scope.length&&!practice&&d.mode!=='next')fail('Add an activity before generating its answers or differentiated version.');
 const missing=scope.flatMap(t=>[...taskQuestions(t.content)].filter(([qid,n])=>['gap','choice','mcq','match','dropgap','order','writing','pq'].includes(n.type)&&!hasAnswer(t.key?.[qid])).map(([qid,n])=>({taskId:t.id,questionId:qid,type:n.type,kind:n.attrs?.kind??'',currentKey:t.key?.[qid]??null})));
 if(d.mode==='answers'&&!missing.length)return {status:'completed',result:{entries:[],issues:['The existing inline answer keys are already filled.']},media:[]};
 const minutes=Number.isInteger(d.minutes)&&d.minutes>=1&&d.minutes<=60?d.minutes:10;
 const input=practice?await practiceInput(d,{db,uid,cls,minutes}):{classProfile:profileOf(cls)??{},trainingProfile:cls.get('trainingProfile')??null,level:cls.get('level')??'',lessonTitle:itemSnap.get('title'),learningObjective:itemSnap.get('speakingFocus')??'',sourceTasks:help?[{id:selected.id,title:selected.title,instructions:selected.instructions,content:selected.content,...(d.mode==='check'?{key:selected.key}:{})}]:scope,isFirstActivity:!scope.length,missingAnswers:missing,teacherDirection:d.direction,mode:d.mode,includeImage:d.mode==='next'&&d.step==='generate'&&d.includeImage===true,minutes};
 if(Buffer.byteLength(JSON.stringify(input))>48000)fail('This lesson is too large for one request. Use the tool on an individual activity.');
 const classMedia=practice||inPlace&&d.mode==='next'||(help||d.basedOn!==undefined)&&!usesMedia(selected?.content)?{recordings:[],images:[]}:await taskMediaContext({db,uid,cls,tasks:scope,direction:d.direction,title:itemSnap.get('title')});
 if(!practice)input.classMedia=classMedia;
 if(d.mode==='edit')input.editableFields=editableTaskFields(selected);
 const helping=help?taskHelp(d.mode,selected,{prefix:'h'+d.requestId.replace(/\W/g,'').slice(-10)}):null;
 if(inPlace)delete input.missingAnswers;
 if(helping){Object.assign(input,helping.input,{task:input.sourceTasks[0]});delete input.sourceTasks;delete input.isFirstActivity;delete input.missingAnswers;delete input.includeImage;delete input.minutes;}
 if(before&&d.mode!=='edit')input.previousDraft=before.help?.draft??before.entries??(before.activity?{...before.activity,preparedMedia:undefined}:null);
 if(Buffer.byteLength(JSON.stringify(input))>48000&&(helping||before))fail('This task is too long to change here in one go.');
 // Keep the existing input limit even for large, multilingual transcripts.
 while(Buffer.byteLength(JSON.stringify(input))>48000){
  if(classMedia.images.length)classMedia.images.pop();
  else if(classMedia.recordings.length)classMedia.recordings.pop();
  else break;
 }
 const context=await usageContext(db,req.auth);checkModel(model);
 const month=new Date().toISOString().slice(0,7),budget=db.doc(`${context.isAdmin?'aiAdminBudgets':'aiBudgets'}/${month}`);
 await db.runTransaction(async tx=>{const j=await tx.get(job);if(j.exists)fail('We’re already working on this request.');const b=await tx.get(budget);const reservation=reserveBudget(b.get('committedMicroUsd')??0,1,context.isAdmin,await monthCap(tx, db, context));await chargeFeature(tx,db,context,'lessonActivities',{job:d.mode==='edit'||help?'taskEdit':d.mode==='answers'?'taskAnswers':d.step==='ideas'?'taskIdeas':'taskMake'});tx.set(budget,{committedMicroUsd:reservation.balance,month},{merge:true});tx.create(job,{action:'taskTools',classId:d.classId,itemId:d.itemId,taskId:selected?.id??d.taskId??'',mode:d.mode,...(help||inPlace&&d.mode==='next'||before&&d.mode==='edit'?{inPlace:true}:{}),scope:d.scope??'activity',sourceIds:scope.map(t=>t.id),sourceHash:hash(scope),variantLabel:d.variantLabel==='Challenge'?'Challenge':'Supported',status:'running',createdAt:Timestamp.now(),reserved:reservation.reserved});});
 let repairStarted=false;const usages=[];
 const metered=async args=>{const reply=await generate(args);usages.push(reply.usage);return reply;};
 try {
  let schema,instructions,name,result;
  if(helping){({schema,instructions,name}=helping);}
  else if(d.mode==='edit'){schema=editSchema;instructions=editInstructions;name='task_edit';}
  else if(d.mode==='answers'){schema=keysSchema;instructions=keyInstructions;name='task_keys';}
  else if(d.step==='ideas'){schema=ideasSchema;name='task_ideas';instructions=activityInstructions+'\n'+contentReviewStandard+IDEAS_ONLY;}
  else {
    const training=cls.get('kind')==='training';
    schema=practice||d.mode==='next'?taskCreationSchema(training):structuredClone(training?trainingActivitySchema:activitySchema);
    if(way==='messy')schema=askBegins(schema);
    const taskSchema=schema.properties.tasks.items;
    schema.properties.tasks.maxItems=1;
    taskSchema.properties.roles.maxItems=0;
    taskSchema.properties.versions.maxItems=0;
    taskSchema.properties.stageId={...taskSchema.properties.stageId,enum:['tool']};
    taskSchema.properties.minutes={type:'integer',minimum:input.minutes,maximum:input.minutes};
    if(practice||inPlace)taskSchema.properties.mediaPlan={...taskSchema.properties.mediaPlan,maxItems:0};
    name='activities';
    instructions=activityInstructions+(training?trainingActivityInstructions:'')+(practice?PRACTICE_TASK:ONE_ACTIVITY)+(inPlace?WITHOUT_MEDIA:'');
    if(practice||d.mode==='next')instructions+=NATIVE_ELEMENTS+taskCreationCatalogue(training);
  }
  if(input.isFirstActivity)instructions+=FIRST_ACTIVITY;
  if(input.includeImage)instructions+=WITH_PICTURE;
  if(before&&!helping&&d.mode!=='edit')instructions+=CHANGE_LAST;
  if(!practice&&!help&&!inPlace)instructions+='\n'+taskMediaGuidance;
  if(way)instructions+='\n'+scriptRules(way)+(way==='messy'?'\n'+messyLines:'');
  const checkValue=value=>{
   if(helping)helping.result(value);
   else if(d.mode==='edit')applyTaskTextEdits(selected,value);
   else if(d.mode==='answers'){const seen=new Set();for(const e of value.entries){const m=missing.find(x=>x.taskId===e.taskId&&x.questionId===e.questionId);if(!m||seen.has(e.taskId+':'+e.questionId))throw Error('Return only missing answers, once per question.');seen.add(e.taskId+':'+e.questionId);checkedKey(taskQuestions(scope.find(t=>t.id===e.taskId).content).get(e.questionId),JSON.parse(e.answerJson));}}
   else if(d.step==='ideas'){if(d.mode==='differentiate'&&(!value.ideas.some(i=>i.kind==='support')||!value.ideas.some(i=>i.kind==='challenge')))throw Error('Return one support and one challenge option.');}
   else {
    checkTaskMediaPlan(value.tasks[0],classMedia,d.mode==='differentiate'?retainedMedia(selected.content):[],d.direction);
    if(input.includeImage&&value.tasks[0].mediaPlan.filter(a=>a.kind==='image').length!==1)throw Error('Include the requested picture in the activity media plan.');
    checkActivities(value,{stages:[{id:'tool',minutes:input.minutes}]},cls.get('kind')==='training',practice||d.mode==='next');
    if(practice){if(value.tasks[0].mediaPlan.length)throw Error('Use no pictures or recordings in this activity.');checkNewSentences(value.tasks[0],input.practisePoints);}
   }
  };
  showTaskWork({name,mode:d.mode,step:d.step,scope,tasks:all.filter(t=>!t.family||t.family===t.id),first:!all.length,level:cls.get('level'),media:d.step==='generate'&&['next','differentiate'].includes(d.mode)?classMedia:null,kept:d.mode==='differentiate'&&selected?retainedMedia(selected.content):[],points:practice?input.practisePoints.length:0,view:helping?.view});
  const checked=await generateChecked({generate:metered,args:{apiKey,model,schema,name,input,instructions},decode:v=>v,check:checkValue,reserveRepair:async()=>{repairStarted=true;return db.runTransaction(async tx=>{const [b,j]=await Promise.all([tx.get(budget),tx.get(job)]);if(wasStopped(j.data()))throw new GenerationError('timeout');const reservation=reserveBudget(b.get('committedMicroUsd')??0,1,context.isAdmin,await monthCap(tx, db, context));tx.update(budget,{committedMicroUsd:reservation.balance});tx.update(job,{reserved:j.get('reserved')+reservation.reserved});});}});
  const generated={value:checked.value};
  if(helping)result=helping.result(generated.value);
  else if(d.mode==='edit'){const edited=applyTaskTextEdits(selected,generated.value);result={edited:true,edits:generated.value,activity:{title:edited.title,instructions:edited.instructions},native:{content:edited.content,key:edited.key,notes:edited.notes},issues:[generated.value.summary]};}
  else if(d.mode==='answers') {
   const seen=new Set();const entries=[];
   for(const e of generated.value.entries){const m=missing.find(x=>x.taskId===e.taskId&&x.questionId===e.questionId);if(!m||seen.has(e.taskId+':'+e.questionId))throw Error('Unexpected answer target.');seen.add(e.taskId+':'+e.questionId);const t=scope.find(t=>t.id===e.taskId),node=taskQuestions(t.content).get(e.questionId);entries.push({...e,key:checkedKey(node,JSON.parse(e.answerJson))});}
   result={entries,issues:generated.value.issues};
  } else if(d.step==='ideas')result=generated.value;
  else {const value=generated.value;result={activity:value.tasks[0],retainedMedia:d.mode==='differentiate'?retainedMedia(selected.content):[]};result.native=previewNative(result);}
  const assets=result.activity&&!result.edited?mediaRequests({tasks:[result.activity]}):[];
  if(assets.length)liveStage('pictures');
  const media=await db.runTransaction(async tx=>{
   const [b,j]=await Promise.all([tx.get(budget),tx.get(job)]);
   // Stopped while the last part was being written: nothing is kept.
   if(wasStopped(j.data()))throw new GenerationError('timeout');
   const media=await prepareActivityAssets(tx,{db,uid,cls},assets);
   if(result.activity&&!result.edited){result.activity.preparedMedia=media.filter(a=>a.status==='ready').map(({kind,title,mediaId,alt,credit,existing})=>({kind,title,mediaId,alt,credit,existing}));result.native=previewNative(result);}
   const settled=settleBudget(b.get('committedMicroUsd')??0,j.get('reserved'),checked.usage);
   tx.update(budget,{committedMicroUsd:settled.balance});
   tx.update(job,{status:'completed',...encodeGenerationResult(result),completedAt:Timestamp.now()});
   for(const asset of media)tx.create(job.collection('media').doc(asset.id),{...asset,...(way&&asset.kind==='audio'&&!asset.existing?{way}:{}),classId:d.classId,createdAt:Timestamp.now()});
   return media.map(({id,title,status})=>({id,title,status}));
  });
  return {status:'completed',result,media};
 }catch(e){
  const stopped=await db.runTransaction(async tx=>{
   const [b,j]=await Promise.all([tx.get(budget),tx.get(job)]);if(!wasStopped(j.data()))return false;
   // What was really used is counted; the rest of the reservation goes back.
   if(!j.get('reservationReleased')&&usages.length){const settled=settleBudget(b.get('committedMicroUsd')??0,j.get('reserved')??0,usages);tx.update(budget,{committedMicroUsd:settled.balance});tx.update(job,{reservationReleased:true});}
   return true;
  });
  // It answers normally, but there is no result: nothing is taken for it.
  markCostFailure();
  if(stopped)return {status:'failed',...stoppedFailure};
  const reason=e instanceof GenerationError?e.reason:'unknown';
  const messages={billing:'AI isn’t working at the moment, because our account with the AI service has run out. Contact us so we can fix it. Your lesson hasn’t changed.',rate_limit:'The AI service is busy. Your lesson hasn’t changed. Wait a few minutes, then try again.',timeout:'The AI service took too long, so we stopped. Your lesson hasn’t changed. Try again.',connection:'We lost our connection to the AI service. Your lesson hasn’t changed. Try again.',output_limit:'This draft was too long to finish. Your lesson hasn’t changed. Try one activity at a time.'};
  const error=messages[reason]??'We couldn’t finish this draft. Your lesson hasn’t changed. Try again.';
  console.warn('lesson-tool-failed',{mode:d.mode,step:d.step,reason});
  if(['rate_limit','billing'].includes(reason)&&!repairStarted)await db.runTransaction(async tx=>{const [b,j]=await Promise.all([tx.get(budget),tx.get(job)]);const reserved=j.get('reserved')??0;if(!j.get('reservationReleased')&&b.get('committedMicroUsd')>=reserved){tx.update(budget,{committedMicroUsd:b.get('committedMicroUsd')-reserved});tx.update(job,{reservationReleased:true});}});
  await job.update({status:'failed',error,reason});
  return {status:'failed',error};
 }
}
