// Real Auth + Firestore emulators and callable handlers. Paid provider HTTP is mocked.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
if(!process.env.FIRESTORE_EMULATOR_HOST||!process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Both isolated emulators are required.');
const {initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),{getAuth}=require('firebase-admin/auth');
const projectId='demo-ai-allowances';initializeApp({projectId});const db=getFirestore(),auth=getAuth();
const {AI_FEATURES,usageContext,chargeFeature,reserveFeature}=await import('../../functions/ai/feature-usage.js');
const {weekId}=await import('../../functions/ai/weekly.js');
const {adminAiUsage}=await import('../../functions/ai/admin-usage.js');
const {reserveSpeech}=await import('../../functions/speech/access.js');
const {recordingSong,recordingLyrics,recordingSongResult}=await import('../../functions/songs/index.js');
process.env.VIDEO_AI_ENABLED='true';process.env.RUNWAYML_API_SECRET='test-only';process.env.GEMINI_API_KEY='test-only';process.env.OPENAI_API_KEY='test-only';
const {videoStudio}=await import('../../functions/video/index.js');
const person=(uid,email,verified=true)=>({uid,token:{email,email_verified:verified}});
const owner=person('owner','ardanurioglu@gmail.com'),teacher=person('teacher','teacher@example.test'),learner=person('learner','learner@example.test'),superUser=person('super','super@example.test');
for(const p of [owner,teacher,learner,superUser]){try{await auth.deleteUser(p.uid);}catch{}await auth.createUser({uid:p.uid,email:p.token.email,emailVerified:true});await db.doc('users/'+p.uid).set({role:p===learner?'learner':'teacher'});await db.doc('aiAgreements/'+p.uid).set({answer:'yes'});}
// A learner's class teacher answers for them about AI (functions/ai/permission.js), so this one is in a class.
await db.doc('classes/usage-class').set({teacherId:'teacher'});await db.doc('users/learner').update({classId:'usage-class'});
await db.doc('superAdmins/super@example.test').set({name:'Super'});
// A task's picture keeps back the most it could cost, and gives back the rest at the end, with the weekly allowance off too.
async function mediaCosts({db,auth,month,day,prepareLessonMedia}){
 const uid='media-teacher',shared=db.doc('aiBudgets/'+month),before=globalThis.fetch,left=async()=>(await shared.get()).get('committedMicroUsd');
 try{await auth.deleteUser(uid);}catch{}await auth.createUser({uid,email:'media@example.test',emailVerified:true});
 await Promise.all([db.doc('users/'+uid).set({role:'teacher'}),db.doc('accounts/'+uid).set({}),db.doc('aiAgreements/'+uid).set({answer:'yes'}),db.doc('aiPilot/'+uid).set({enabled:true}),db.doc('aiAllowances/'+uid).set({limits:{lessonImage:20}}),db.doc('classes/media-class').set({teacherId:uid})]);
 assert.notEqual((await db.doc('aiWeeklySettings/control').get()).get('on'),true,'the weekly allowance is off here');
 const picture=Buffer.concat([Buffer.from([255,216]),Buffer.alloc(200)]).toString('base64');let kept=0,answer=null,refused=0;
 globalThis.fetch=async(url,opts)=>{if(!String(url).includes('api.openai.com/v1/images/'))return before(url,opts);kept=await left();return answer();};
 const go=async(id,times=1)=>{const ref=db.doc(`aiPrivate/${uid}/jobs/costs/media/${id}`);for(let i=0;i<times;i++){await ref.set({status:'queued',kind:'image',classId:'media-class',title:'A picture',prompt:'A bridge'},{merge:true});await prepareLessonMedia.run({data:{after:await ref.get()},params:{uid,jobId:'costs',assetId:id}});}return (await ref.get()).data();};
 const usage={input_tokens:40,output_tokens:272,input_tokens_details:{text_tokens:40,image_tokens:0}},cost=40*5+272*30;
 const good=body=>()=>({ok:true,status:200,headers:new Headers(),json:async()=>({data:[{b64_json:picture}],...body})});
 await shared.set({committedMicroUsd:1000000});
 answer=good({usage});let made=await go('known');
 assert.equal(made.status,'ready');assert.equal(kept,1100000,'the most it could cost is kept back while it is made');
 assert.equal(await left(),1000000+cost,'and only its real cost stays');assert.equal(made.reservedMicroUsd,cost);
 // The same picture asked for again after it failed: each go counts once, by its own calls.
 answer=()=>({ok:true,status:200,headers:new Headers(),json:async()=>({data:[{b64_json:'bm8='}],usage})});made=await go('again');assert.equal(made.status,'failed');
 assert.equal(await left(),1000000+2*cost,'one that came to nothing still cost us');
 answer=good({usage});made=await go('again');assert.equal(made.status,'ready');assert.equal(await left(),1000000+3*cost);
 // Nobody knows what it cost: what was kept back stays.
 answer=good({});await go('unknown');assert.equal(await left(),1000000+3*cost+100000);
 // Stopped before anything was sent: all of it comes back.
 await db.doc('aiCostSettings/control').set({paused:true},{merge:true});answer=()=>{refused++;return {ok:false};};made=await go('stopped');await db.doc('aiCostSettings/control').delete();
 assert.equal(made.status,'failed');assert.equal(refused,0);assert.equal(await left(),1000000+3*cost+100000);
}
const day=new Date().toISOString().slice(0,10),call=(who,data)=>adminAiUsage.run({auth:who,data});
await assert.rejects(call(teacher,{action:'get',uid:'teacher'}),{code:'permission-denied'});
await assert.rejects(call({...owner,token:{...owner.token,email_verified:false}},{action:'get',uid:'teacher'}),{code:'permission-denied'});
await assert.rejects(call({...owner,token:{...owner.token,proxyBy:'teacher'}},{action:'get',uid:'teacher'}),{code:'permission-denied'});
let settings=await call(owner,{action:'get',uid:'teacher'});assert.equal(settings.isAdmin,false);assert.equal(settings.features.length,AI_FEATURES.length);
await call(owner,{action:'save',uid:'teacher',version:0,limits:{song:1,lyrics:0,videoScene:null}});
await assert.rejects(call(owner,{action:'save',uid:'teacher',version:0,limits:{song:99}}),{code:'aborted'});
await assert.rejects(call(owner,{action:'save',uid:'teacher',version:1,limits:{song:-1}}),{code:'invalid-argument'});
assert.equal((await call(owner,{action:'get',uid:'owner'})).isAdmin,true);
await assert.rejects(call(owner,{action:'save',uid:'owner',version:0,limits:{song:0}}),{code:'failed-precondition'});
// Atomic last-use contention; exactly one admitted. Rejections never write counters.
const results=await Promise.allSettled(Array.from({length:8},()=>reserveFeature(db,teacher,'song')));
assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
assert.equal((await db.doc(`aiFeatureUsage/teacher/days/${day}`).get()).get('counts.song'),1);
for(const r of results.filter(r=>r.status==='rejected'))assert.equal(r.reason.code,'resource-exhausted');
await assert.rejects(reserveFeature(db,teacher,'lyrics'),e=>e.code==='resource-exhausted'&&/disabled/.test(e.message));
settings=await call(owner,{action:'get',uid:'teacher'});
await call(superUser,{action:'save',uid:'teacher',version:settings.version,limits:{song:null,lyrics:0,videoScene:null}});
await reserveFeature(db,teacher,'song');
// Every catalog entry honours a block and the verified super-admin exemption, even above old caps.
await db.doc('aiAllowances/learner').set({limits:Object.fromEntries(AI_FEATURES.map(f=>[f.id,0]))});
for(const f of AI_FEATURES)await assert.rejects(reserveFeature(db,learner,f.id),{code:'resource-exhausted'});
for(const who of [owner,superUser]){
 await db.doc('aiAllowances/'+who.uid).set({limits:Object.fromEntries(AI_FEATURES.map(f=>[f.id,0]))});
 await db.doc(`aiFeatureUsage/${who.uid}/days/${day}`).set({counts:Object.fromEntries(AI_FEATURES.map(f=>[f.id,100000]))});
 for(const f of AI_FEATURES)await reserveFeature(db,who,f.id);
}
// A later transaction failure cannot consume a use.
const before=(await db.doc(`aiFeatureUsage/owner/days/${day}`).get()).get('counts.song');
const context=await usageContext(db,owner);
await assert.rejects(db.runTransaction(async tx=>{await chargeFeature(tx,db,context,'song');throw Error('Budget/job validation failed');}));
assert.equal((await db.doc(`aiFeatureUsage/owner/days/${day}`).get()).get('counts.song'),before);
// Revoking a protected registry grant takes effect on the next request.
await db.doc('superAdmins/super@example.test').delete();
await assert.rejects(reserveFeature(db,superUser,'song'),{code:'resource-exhausted'});
// Speech no longer has an unrelated shared hard cap. It uses the requesting user's feature policy.
await db.doc('speechUsage/'+day).set({count:999999});
await reserveSpeech(owner,'speech');
await assert.rejects(reserveSpeech(learner,'speech'),{code:'resource-exhausted'});
// Global release states and feature-specific testing grants are server enforced.
await assert.rejects(call(teacher,{action:'releaseSave',states:{definitions:'testing'},version:0}),{code:'permission-denied'});
let releases=await call(owner,{action:'releaseGet'});
await call(owner,{action:'releaseSave',states:{definitions:'testing'},version:releases.version});
await assert.rejects(call(owner,{action:'releaseSave',states:{},version:releases.version}),{code:'aborted'});
await assert.rejects(reserveFeature(db,teacher,'definitions'),{code:'permission-denied'});
settings=await call(owner,{action:'get',uid:'teacher'});
await call(owner,{action:'save',uid:'teacher',version:settings.version,limits:settings.limits,testingAccess:['definitions']});
await reserveFeature(db,teacher,'definitions');
settings=await call(owner,{action:'get',uid:'teacher'});
await call(owner,{action:'save',uid:'teacher',version:settings.version,limits:settings.limits,testingAccess:[]});
await assert.rejects(reserveFeature(db,teacher,'definitions'),{code:'permission-denied'});
assert.equal((await db.doc(`aiFeatureUsage/teacher/days/${day}`).get()).get('counts.definitions'),1,'denials do not consume allowance');
releases=await call(owner,{action:'releaseGet'});
await call(owner,{action:'releaseSave',states:{definitions:'off'},version:releases.version});
await reserveFeature(db,owner,'definitions');
await assert.rejects(reserveFeature(db,teacher,'definitions'),{code:'permission-denied'});
releases=await call(owner,{action:'releaseGet'});await call(owner,{action:'releaseSave',states:{},version:releases.version});
let music=0,drafts=0,videos=0,researchCalls=0;const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,opts)=>{
 if(String(url).startsWith('https://en.wikipedia.org/w/api.php'))return {ok:true,text:async()=>JSON.stringify(new URL(url).searchParams.has('list')?{query:{search:[{pageid:1}]}}:{query:{pages:[{title:'Rail transport',fullurl:'https://en.wikipedia.org/wiki/Rail_transport',extract:'This is simulated source evidence for a transport lesson. '.repeat(5)}]}})};
 if(String(url).includes('generativelanguage.googleapis.com')){music++;return {ok:true,json:async()=>({steps:[{type:'model_output',content:[{type:'audio',data:Buffer.alloc(1000,1).toString('base64'),mime_type:'audio/mpeg'}]}]})};}
 if(String(url).includes('api.openai.com/v1/images/'))return {ok:true,json:async()=>({data:[{b64_json:Buffer.concat([Buffer.from([255,216]),Buffer.alloc(200)]).toString('base64')}]})};
 if(String(url).includes('api.openai.com')){const request=JSON.parse(opts.body);if(request.text?.format?.schema?.properties?.changes)return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({summary:'Changed title only.',changes:[{path:'/title',valueJson:'\"A better travel choice\"'}]})}]}],usage:{input_tokens:100,output_tokens:30}})};const name=request.text?.format?.name;if(name==='research')researchCalls++;if(name==='review')return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({checks:Array.from({length:11},(_,i)=>({criterion:'Criterion '+i,score:5,evidence:'Simulated editorial review'})),criticalErrors:[],suggestions:[]})}]}],usage:{input_tokens:100,output_tokens:30}})};if(['outline','help_selection','research','research_review'].includes(name)){const value=name==='research_review'?{usableIndices:[0],reason:'Relevant transport evidence',queries:[{title:'Rail transport',focus:'passenger travel'},{title:'Bus',focus:'public transport'}]}:name==='research'?{queries:[{title:'Rail transport',focus:'passenger travel'},{title:'Bus',focus:'public transport'}]}:name==='outline'?{title:'Choose a trip',outcomes:['Compare options'],methodology:'Task-based',rationale:'A practical decision drives language use.',stages:[{id:'task',title:'Choose',aim:'Agree on a trip',minutes:60,interaction:'Pairs',activityType:'Speaking · decision',learnerAction:'Compare two travel options and agree on one',material:'Separate travel option cards',outcome:'A shared choice supported by two reasons'}]}:{articleIds:[]};return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}],usage:{input_tokens:100,output_tokens:30}})};}drafts++;return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({title:'Head and shoulders',lyrics:'Head and shoulders.\nSing together.'})}]}],usage:{input_tokens:100,output_tokens:30}})};}
 if(String(url).includes('api.dev.runwayml.com')){videos++;return {ok:true,json:async()=>({id:'mock-render-'+videos})};}
 return originalFetch(url,opts);
};
try{
 const brief={title:'Parts of the body',audience:'Young learners',level:'A1',style:'Pop',language:'English',delivery:'Solo singer',duration:30,focus:'',prompt:'Parts of the body',lyrics:'Head and shoulders.\nSing together.'};
 await db.doc(`songUsage/${day}`).set({song:99999,lyrics:99999});await db.doc(`songUsage/${day}/teachers/owner`).set({song:99999,lyrics:99999});
 const lyricId='lyrics-admin-12345678',songId='song-admin-12345678';
 await recordingLyrics.run({auth:owner,data:{id:lyricId,brief}});assert.equal(drafts,1);
 assert.match((await recordingSongResult.run({auth:owner,data:{id:lyricId}})).lyrics,/Head/);
 await recordingSong.run({auth:owner,data:{id:songId,brief,approved:true}});assert.equal(music,1);
 const result=await recordingSongResult.run({auth:owner,data:{id:songId}});assert.equal(result.status,'complete');assert.ok(result.audio);
 await recordingSong.run({auth:owner,data:{id:songId,brief,approved:true}});assert.equal(music,1);
 assert.equal((await db.doc(`aiFeatureUsage/owner/days/${day}`).get()).get('counts.song'),before+1,'recovery and duplicate ID do not consume a second use');
 await assert.rejects(recordingLyrics.run({auth:teacher,data:{id:'lyrics-blocked-12345678',brief}}),{code:'resource-exhausted'});assert.equal(drafts,1);
 await db.doc(`videoUsage/${day}`).set({seconds:99999,images:99999,plans:99999});await db.doc(`videoUsage/${day}/teachers/owner`).set({seconds:99999,images:99999,plans:99999});
 const video={action:'generate',requestId:'admin-scene-12345678',prompt:'A friendly original cartoon robot waves.',name:'',duration:5,references:[],visualStyle:'cartoon3d',voice:''};
 await videoStudio.run({auth:owner,data:video});assert.equal(videos,1);
 await videoStudio.run({auth:owner,data:video});assert.equal(videos,1,'duplicate scene never starts a second render');
 await db.doc('aiAllowances/teacher').set({limits:{videoScene:0}});
 await assert.rejects(videoStudio.run({auth:teacher,data:{...video,requestId:'blocked-scene-12345678'}}),{code:'resource-exhausted'});assert.equal(videos,1);
 // Exercise real text and background-media reservation/settlement above both monthly caps.
 process.env.ELT_AI_ENABLED='true';process.env.ELT_AI_MODEL='gpt-6.1-sol';
 const {lessonAssistant}=await import('../../functions/ai/assistant.js'),{prepareLessonMedia}=await import('../../functions/ai/media-worker.js');
 const month=day.slice(0,7);
 for(const col of ['aiBudgets','aiAdminBudgets'])await db.doc(col+'/'+month).set({committedMicroUsd:80000000});
 await db.doc('classes/allowance-class').set({teacherId:'owner'});await db.doc('aiPilot/owner').set({enabled:true});
 const lessonBrief={topic:'',objectives:'Compare two travel options and agree on a choice.',context:'Adult group, pairs, board available.',level:'B1',methodology:'Task-based',duration:60};
 const outline=await lessonAssistant.run({auth:owner,data:{action:'outline',requestId:'admin-outline-12345678',classId:'allowance-class',brief:lessonBrief}});assert.equal(outline.outline.title,'Choose a trip');
 const current={...outline.outline,rationale:'A teacher’s manual rationale.'};const revise={action:'outline',requestId:'admin-revision-12345678',classId:'allowance-class',brief:lessonBrief,revision:{instructions:'Change only the title.',current}};
 const revised=await lessonAssistant.run({auth:owner,data:revise});assert.equal(revised.outline.title,'A better travel choice');assert.equal(revised.outline.rationale,current.rationale);assert.equal(current.title,'Choose a trip');assert.deepEqual(await lessonAssistant.run({auth:owner,data:revise}),revised);
 await assert.rejects(lessonAssistant.run({auth:owner,data:{...revise,revision:{...revise.revision,instructions:'A different request'}}}),/new request/);
 const {planSchema}=await import('../../functions/ai/contract.js');
 const sample=s=>s.type==='object'?Object.fromEntries(Object.entries(s.properties).map(([k,v])=>[k,sample(v)])):s.type==='array'?Array.from({length:s.minItems},()=>sample(s.items)):s.type==='integer'?s.minimum:s.enum?s.enum[0]:'Text';
 const plan=sample(planSchema);plan.stages=[{...plan.stages[0],...outline.outline.stages[0],materialIds:[]}];plan.learnerMaterials=[];plan.sourceEvidence=outline.outline.sourceEvidence;plan.rationale='Keep this manually edited plan rationale.';
 const researchBefore=researchCalls;
 const planRevision=await lessonAssistant.run({auth:owner,data:{action:'plan',requestId:'admin-plan-revision-12345678',classId:'allowance-class',brief:lessonBrief,revision:{instructions:'Change only the title.',current:plan}}});
 assert.equal(planRevision.plan.title,'A better travel choice');assert.equal(planRevision.plan.rationale,plan.rationale);assert.deepEqual(planRevision.plan.stages,plan.stages);
 assert.equal(researchCalls,researchBefore,'a saved-plan revision reuses verified evidence instead of researching the same topic again');
 assert.ok((await db.doc('aiAdminBudgets/'+month).get()).get('committedMicroUsd')>80000000);
 assert.equal((await db.doc('aiBudgets/'+month).get()).get('committedMicroUsd'),80000000,'super admin does not consume ordinary shared budget');
 const media=db.doc('aiPrivate/owner/jobs/admin-media/media/picture');await media.set({status:'queued',kind:'image',classId:'allowance-class',title:'Test image',prompt:'An original cartoon robot'});
 await prepareLessonMedia.run({data:{after:await media.get()},params:{uid:'owner',jobId:'admin-media',assetId:'picture'}});
 assert.equal((await media.get()).get('status'),'ready');
 await mediaCosts({db,auth,month,day,prepareLessonMedia});
}finally{globalThis.fetch=originalFetch;}
// Client rules: even an admin cannot forge usage or bypass the audited callable to write policy.
const rules=await import(process.env.AI_RULES_MODULE||'@firebase/rules-unit-testing');
const client=await import(process.env.AI_FIRESTORE_MODULE||'firebase/firestore');
const env=await rules.initializeTestEnvironment({projectId,firestore:{rules:readFileSync('firestore.rules','utf8')}});
try{
 for(const who of [owner,teacher,learner]){
  const c=env.authenticatedContext(who.uid,who.token).firestore();
  await rules.assertFails(client.setDoc(client.doc(c,'aiAllowances',who.uid),{limits:{song:null}}));
  await rules.assertFails(client.setDoc(client.doc(c,'aiFeatureReleases','settings'),{states:{song:'live'}}));
  await rules.assertFails(client.setDoc(client.doc(c,'aiFeatureUsage',who.uid,'days',day),{counts:{song:0}}));
  // The weekly allowance: nobody writes their amount, their use or the week from a browser, and nobody reads it in money.
  const week=weekId();
  await rules.assertFails(client.setDoc(client.doc(c,'aiAllowances',who.uid),{limits:{},weeklyMicroUsd:900000000}));
  await rules.assertFails(client.updateDoc(client.doc(c,'aiAllowances','teacher'),{weeklyMicroUsd:900000000}));
  for(const [path,value] of [[['aiWeeklySettings','control'],{on:false}],[['aiWeeks',who.uid,'weeks',week],{usedMicroUsd:0,heldMicroUsd:0}],[['aiWeeks',who.uid,'weeks','2099-01-05'],{usedMicroUsd:0}],[['aiWeekHolds','mine'],{uid:who.uid,status:'released'}],[['aiWeeklySettingsAudit','x'],{on:true}],[['aiWeekUse','someone'],{percent:0}]]){
   const ref=client.doc(c,...path);
   await rules.assertFails(client.setDoc(ref,value));await rules.assertFails(client.setDoc(ref,value,{merge:true}));await rules.assertFails(client.deleteDoc(ref));await rules.assertFails(client.getDoc(ref));
  }
  await rules.assertSucceeds(client.getDoc(client.doc(c,'aiWeekUse',who.uid)));await rules.assertFails(client.setDoc(client.doc(c,'aiWeekUse',who.uid),{week,percent:0}));
  await rules.assertFails(client.getDocs(client.collection(c,'aiWeekUse')));
  await rules.assertSucceeds(client.getDoc(client.doc(c,'publicSettings','aiWeek')));await rules.assertFails(client.setDoc(client.doc(c,'publicSettings','aiWeek'),{on:false}));
  await rules.assertFails(client.getDocs(client.query(client.collection(c,'aiWeekHolds'),client.where('uid','==',who.uid))));
  if(who===owner)await rules.assertSucceeds(client.getDoc(client.doc(c,'aiAllowances','teacher')));
  else await rules.assertFails(client.getDoc(client.doc(c,'aiAllowances','teacher')));
 }
}finally{await env.cleanup();await db.terminate();}
console.log('PASS: all catalogued features, admin controls + version conflicts, zero/custom/unlimited, last-use concurrency, rollback, revocation, protected rules, real song/video/text callables, background media above monthly budgets + dedup and recovery. Provider responses mocked; no billable generation.');
