import {encodeGenerationResult,readGenerationResult} from '../../functions/ai/storage.js';
// Runs only against a disposable Firestore emulator; never contacts the model provider.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required.');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
initializeApp({projectId:'demo-ai-access'});
process.env.ELT_AI_ENABLED='true';
const {lessonAssistant}=await import('../../functions/ai/assistant.js');
const db=getFirestore(),uid='studio-owner',classId='studio-class';
await Promise.all([db.doc(`users/${uid}`).set({role:'teacher'}),db.doc(`accounts/${uid}`).set({}),db.doc(`aiAgreements/${uid}`).set({answer:'yes'}),db.doc(`classes/${classId}`).set({teacherId:uid}),db.doc(`classes/studio-other`).set({teacherId:uid}),db.doc(`aiPilot/${uid}`).set({enabled:true})]);
const plan={mainAim:'Explain a choice',languageAnalysis:'Modal could',assessment:'Two reasons',stages:[{id:'s',minutes:15}]};
const activities={title:'Choose a trip',rationale:'Decision task',differentiation:'Optional scaffolding',recycling:'No history',tasks:[{stageId:'s',title:'Choose',format:'choice',teacherOnlyInput:'Private reference.',roles:[],minutes:15,instructions:'Choose.',input:'Travel plans.',questions:[{format:'choice',acceptedAnswers:[],prompt:'Which is an arrangement?',options:['I am flying tomorrow.','I flew yesterday.'],answer:'I am flying tomorrow.',explanation:'Future arrangement.'}],teacherNotes:'Check reasons.',support:'Consider the time reference.',challenge:'Explain another possible context.'}]};
activities.tasks[0].versions=[{label:'Supported',reason:'Recognition before recall',instructions:'Choose the reply.',input:'Travel plans.',visuals:[],questions:activities.tasks[0].questions},{label:'Stretch',reason:'Recall without choices',instructions:'Complete the reply.',input:'Travel plans.',visuals:[],questions:[{format:'gap',acceptedAnswers:[],prompt:'I ___ tomorrow.',options:[],answer:'am flying',explanation:'Future arrangement.'}]}];
activities.tasks[0].visuals=[{title:'Travel options',headers:['Trip','Time'],rows:[['Train','09:00'],['Bus','10:00']]}];
activities.tasks[0].versions[0].visuals=activities.tasks[0].visuals;
const call=data=>lessonAssistant.run({auth:{uid,token:{}},data:{classId,...data}});
// The AI makes a lesson, homework or self-practice. Exams are no longer made: a job saved as an exam before
// that becomes self-practice, with its tasks and versions and no exam settings.
const madeAs={lesson:'lesson',exam:'practice',homework:'homework',practice:'practice'};
for(const creationType of Object.keys(madeAs)) {
 const sourceRequestId='create_'+creationType;
 await db.doc(`aiPrivate/${uid}/jobs/${sourceRequestId}`).set({status:'completed',action:'activities',classId,creationType,duration:15,sourcePlan:plan,...encodeGenerationResult({activities})});
 const saved=await db.doc(`aiPrivate/${uid}/jobs/${sourceRequestId}`).get();
 assert.deepEqual(readGenerationResult(saved.data()).activities.tasks[0].visuals[0].rows,[['Train','09:00'],['Bus','10:00']]);
 const first=await call({action:'create',sourceRequestId,createVariants:true});
 const again=await call({action:'create',sourceRequestId,createVariants:true});
 assert.equal(first.createdItemId,again.createdItemId);
 const ref=db.doc(`classes/${classId}/items/${first.createdItemId}`),item=await ref.get();
 assert.equal(item.get('type'),madeAs[creationType]);assert.equal(item.get('hidden'),true);assert.equal(item.get('examReleased'),undefined);assert.equal(item.get('exam'),undefined);
 const tasks=await ref.collection('tasks').get();assert.equal(tasks.size,3);
 const main=await ref.collection('tasks').doc('activity_0').get();assert.ok(main.get('content').content.some(n=>n.type==='table'));assert.ok(!JSON.stringify(main.get('content')).includes('Future arrangement.'));
 const key=await main.ref.collection('private').doc('key').get();assert.equal(key.get('q0_0.correct'),0);assert.equal(main.get('afterCheck'),'retry');
 const support=await ref.collection('tasks').doc('activity_0_support').get();assert.equal(support.get('restricted'),true);assert.deepEqual(support.get('allowed'),[]);assert.equal(support.get('content'),null);const stretch=ref.collection('tasks').doc('activity_0_challenge');const stretchKey=await stretch.collection('private').doc('key').get();assert.equal(stretchKey.get('q0_0.kind'),'gap');assert.deepEqual(stretchKey.get('q0_0.answers'),['am flying']);const body=await stretch.collection('private').doc('body').get();assert.ok(!JSON.stringify(body.data()).includes('Extension:'));
}
await assert.rejects(call({action:'create',classId:'studio-other',sourceRequestId:'create_lesson'}));
await db.doc(`aiPilot/${uid}`).update({enabled:false});
await assert.rejects(call({action:'create',sourceRequestId:'create_lesson'}));
console.log('Lesson, homework and self-practice (a saved exam job makes self-practice), atomic retries, private keys, optional variants, class isolation and revoked access passed.');

await db.doc(`aiPilot/${uid}`).update({enabled:true});
await db.doc(`classes/${classId}`).update({kind:'training',level:'TKT'});
await db.doc(`aiPrivate/${uid}/jobs/create_training`).set({status:'completed',action:'activities',classId,creationType:'practice',duration:15,sourcePlan:plan,...encodeGenerationResult({activities:{...activities,tasks:activities.tasks.map(t=>({...t,trainingTool:'exam'}))}})});
const training=await call({action:'create',sourceRequestId:'create_training'});
const trainingTask=await db.doc(`classes/${classId}/items/${training.createdItemId}/tasks/activity_0`).get();
assert.ok(trainingTask.get('content').content.some(n=>n.type==='tt'&&n.attrs.kind==='exam'));
console.log('Training creation uses native trainer forms.');

await db.doc(`classes/${classId}`).update({kind:'language'});
const mediaActivities={...activities,tasks:[{...activities.tasks[0],mediaPlan:[{kind:'image',title:'A station',prompt:'An original railway station',alt:'A railway station',lines:[]}],layout:'columns',imageLayout:'row'}]};
const mediaJob=db.doc(`aiPrivate/${uid}/jobs/media_example`);
await mediaJob.set({status:'completed',action:'activities',classId,creationType:'lesson',duration:15,sourcePlan:plan,...encodeGenerationResult({activities:mediaActivities})});
await mediaJob.collection('media').doc('t0_m0').set({classId,taskIndex:0,index:0,kind:'image',title:'A station',alt:'A railway station',lines:[],status:'queued'});
await assert.rejects(call({action:'create',sourceRequestId:'media_example'}));
const status=await call({action:'mediaStatus',sourceRequestId:'media_example'});assert.equal(status.media[0].status,'queued');
await assert.rejects(call({action:'retryMedia',sourceRequestId:'media_example',assetId:'t0_m0'}));
await mediaJob.collection('media').doc('t0_m0').update({status:'ready',mediaId:'saved_image'});
const withMedia=await call({action:'create',sourceRequestId:'media_example'});
const created=await db.doc(`classes/${classId}/items/${withMedia.createdItemId}/tasks/activity_0`).get();
assert.equal(created.get('layout'),'two');assert.match(JSON.stringify(created.get('content')),/media:saved_image/);
await assert.rejects(call({action:'mediaStatus',classId:'studio-other',sourceRequestId:'media_example'}));
console.log('Media completion gate, native attachment and class isolation passed.');

const {createHash}=await import('node:crypto');
const {Timestamp}=require('firebase-admin/firestore');
const {validateBrief,planSchema}=await import('../../functions/ai/contract.js');
const {RESERVATION_PER_CALL,usageCost}=await import('../../functions/ai/budget.js');
process.env.ELT_AI_MODEL='gpt-6.1-sol';process.env.OPENAI_API_KEY='test-only';
const sample=s=>s.type==='object'?Object.fromEntries(Object.entries(s.properties).filter(([k])=>s.required.includes(k)).map(([k,v])=>[k,sample(v)])):s.type==='array'?Array.from({length:s.minItems??0},()=>sample(s.items)):s.enum?s.enum[0]:s.type==='integer'?s.minimum:'Sample teaching content';
const savedPlan=sample(planSchema);savedPlan.stages=savedPlan.stages.slice(0,1);savedPlan.stages[0].minutes=15;
const savedOutline={title:savedPlan.title,outcomes:[savedPlan.mainAim],methodology:savedPlan.methodology,rationale:savedPlan.rationale,stages:savedPlan.stages.map(s=>Object.fromEntries(['id','title','aim','minutes','interaction'].map(k=>[k,s[k]])))};
const resumeBrief=validateBrief({objectives:'Use past forms',context:'Adult learners',level:'A2',methodology:'Recommend',duration:15});
const resumeId='review-resume',resumeRef=db.doc(`aiPrivate/${uid}/jobs/${resumeId}`),month=new Date().toISOString().slice(0,7),budgetRef=db.doc('aiBudgets/'+month);
const fingerprint=createHash('sha256').update(JSON.stringify({classId,action:'plan',brief:resumeBrief,creationType:'lesson',useEvidence:false,useLearnerMemories:false,memoryIds:[],outline:savedOutline})).digest('hex');
const firstUsage={inputTokens:100,outputTokens:100};
await budgetRef.set({committedMicroUsd:RESERVATION_PER_CALL});
await resumeRef.set({status:'failed',failure:{phase:'review',reason:'provider'},classId,action:'plan',budgetMonth:month,fingerprint,reservedMicroUsd:RESERVATION_PER_CALL,checkpointReservedMicroUsd:RESERVATION_PER_CALL,checkpointJson:JSON.stringify({plan:savedPlan,usage:[firstUsage],sourceEvidence:[]}),expiresAt:Timestamp.fromMillis(Date.now()+86400000)});
const originalFetch=globalThis.fetch;let providerCalls=0;
globalThis.fetch=async(url,options)=>{
 assert.equal(String(url),'https://api.openai.com/v1/responses');assert.equal(JSON.parse(options.body).text.format.name,'review');providerCalls++;
 if(providerCalls<=2)return {ok:false,status:503,json:async()=>({})};
 const review={checks:Array.from({length:11},(_,i)=>({criterion:'Criterion '+i,score:4,evidence:'Checked fixture'})),criticalErrors:[],suggestions:[]};
 return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(review)}]}],usage:{input_tokens:100,output_tokens:100}})};
};
try {
 const request={action:'plan',brief:resumeBrief,outline:savedOutline,approved:true,requestId:resumeId};
 await assert.rejects(call(request),e=>e.details?.resumable===true);
 const failed=await resumeRef.get();assert.equal(failed.get('status'),'failed');assert.equal(failed.get('retainedMicroUsd'),RESERVATION_PER_CALL);assert.ok(failed.get('checkpointJson'));
 await assert.rejects(call(request),e=>e.details?.resumable===true);
 assert.equal((await resumeRef.get()).get('retainedMicroUsd'),2*RESERVATION_PER_CALL);
 const result=await call(request);assert.deepEqual(result.plan,savedPlan);assert.equal(providerCalls,3);
 const completed=await resumeRef.get();assert.equal(completed.get('status'),'completed');assert.equal(completed.get('checkpointJson'),undefined);
 assert.equal((await budgetRef.get()).get('committedMicroUsd'),2*RESERVATION_PER_CALL+2*usageCost(firstUsage));
 await assert.rejects(call({...request,brief:{...resumeBrief,context:'Changed context'}}));
} finally {globalThis.fetch=originalFetch;}
console.log('Saved review resumes without regenerating a plan, preserves unknown-usage reservations, cleans checkpoints and rejects changed briefs.');

// Recover original speech from historical prepared-media records without a provider call.
const {savePrepared}=await import('../../functions/ai/media-worker.js');
const {wav}=await import('../../functions/ai/media-contract.js');
const scriptJob='script-recovery',assetId='t0_m0',mediaId='ai_media_'+createHash('sha256').update(uid+scriptJob+assetId).digest('hex').slice(0,32);
const scriptLines=[{speaker:'A',text:'Could you help me?'},{speaker:'B',text:'Of course.'}];
const scriptAsset=db.doc(`aiPrivate/${uid}/jobs/${scriptJob}/media/${assetId}`);
await db.doc(`aiPrivate/${uid}/jobs/${scriptJob}`).set({classId,action:'activities',status:'completed'});
await scriptAsset.set({classId,kind:'audio',status:'ready',mediaId,lines:scriptLines});
for(let i=0;i<2;i++){await scriptAsset.collection('takes').doc(String(i)).set({parts:1});await scriptAsset.collection('takes').doc(String(i)).collection('parts').doc('0').set({data:Buffer.alloc(48000).toString('base64')});}
await savePrepared(db,classId,mediaId,wav(Buffer.alloc(108000)),{kind:'audio',title:'Script regression',lines:scriptLines});
const scriptRef=db.doc(`classes/${classId}/media/${mediaId}`);
const privateScriptRef=db.doc(`classes/${classId}/mediaScripts/${mediaId}`);
assert.equal((await scriptRef.get()).get('script'),undefined,'learner-readable audio must not carry the teacher script');
assert.equal((await privateScriptRef.get()).get('script')[0].text,'Could you help me?');
await privateScriptRef.delete();
const recovered=await call({action:'restoreAudioScript',mediaId});
assert.deepEqual(recovered.script,[{t:0,e:1,who:'A',text:'Could you help me?'},{t:1.25,e:2.25,who:'B',text:'Of course.'}]);
assert.equal((await scriptRef.get()).get('script'),undefined);
assert.deepEqual((await privateScriptRef.get()).get('script'),recovered.script);
await privateScriptRef.update({script:[{t:null,text:'Teacher-reviewed correction'}]});
assert.equal((await call({action:'restoreAudioScript',mediaId})).script[0].text,'Teacher-reviewed correction');
assert.equal((await scriptRef.get()).get('script'),undefined);
await assert.rejects(call({action:'restoreAudioScript',classId:'studio-other',mediaId}));
await assert.rejects(lessonAssistant.run({auth:{uid:'outsider',token:{}},data:{action:'restoreAudioScript',classId,mediaId}}));
await assert.rejects(lessonAssistant.run({auth:{uid,token:{proxyBy:'admin'}},data:{action:'restoreAudioScript',classId,mediaId}}));
console.log('PASS: new audio keeps private script; historical script recovered with exact timings; teacher corrections preserved; cross-class/account/proxy access rejected; no AI generation.');
