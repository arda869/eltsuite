// The weekly allowance against the Auth and Firestore emulators, with the real code and no provider.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
if(!process.env.FIRESTORE_EMULATOR_HOST||!process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Both isolated emulators are required.');
const {initializeApp,getApps}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),{getAuth}=require('firebase-admin/auth');
if(!getApps().length)initializeApp({projectId:'demo-ai-allowances'});const db=getFirestore(),auth=getAuth();
const {usageContext,chargeFeature,reserveFeature,resumeFeature}=await import('../../functions/ai/feature-usage.js');
const {adminAiUsage}=await import('../../functions/ai/admin-usage.js');
const {teacherWeek}=await import('../../functions/ai/week-view.js');
const {estimateMicroUsd}=await import('../../functions/ai/weekly-estimates.js');
const {generationOf,lookBack,releaseLost,settleGeneration,settleHold,tidyHolds,weekId,weekStart}=await import('../../functions/ai/weekly.js');
const {withCosts}=await import('../../functions/costs/callable.js');
const {beginAttempt,settleAttempt}=await import('../../functions/costs/ledger.js');
const {markCostFailure}=await import('../../functions/costs/context.js');
const day=new Date().toISOString().slice(0,10);
const make=async(uid,role='teacher',account)=>{const email=uid+'@example.test';try{await auth.deleteUser(uid);}catch{}await auth.createUser({uid,email,emailVerified:true});await db.doc('users/'+uid).set({role});await db.doc('aiAgreements/'+uid).set({answer:role==='learner'?'told':'yes'});if(account)await db.doc('accounts/'+uid).set(account);return {uid,token:{email,email_verified:true}};};
const boss=await make('wk_boss');await db.doc('superAdmins/wk_boss@example.test').set({name:'Boss'});
const call=(who,data)=>adminAiUsage.run({auth:who,data});
const week=async uid=>(await db.doc(`aiWeeks/${uid}/weeks/${weekId()}`).get()).data()??{};
const holds=async uid=>(await db.collection('aiWeekHolds').where('uid','==',uid).get()).docs.map(d=>({id:d.id,...d.data()}));
// A provider call that cost this much, through the real ledger: a tenth of a cent is 100 tokens written.
const spend=async(outputTokens,status='success')=>{const a=await beginAttempt({provider:'openai',model:'gpt-6.1-sol'});await settleAttempt(a,{usage:{textOutput:outputTokens},status});};
const job=(who,feature,work=async()=>{},options={},meta={})=>withCosts({uid:who.uid,...meta},async()=>{await reserveFeature(db,who,feature,options);return work();});

// ---- off: nothing changes, and nobody but a super admin can turn it on
const ayla=await make('wk_ayla','teacher',{plan:'teacher'});
assert.deepEqual(await teacherWeek(db,ayla),{on:false});
await job(ayla,'lyrics');
assert.equal((await holds('wk_ayla')).length,0,'the week is off');
await assert.rejects(call(ayla,{action:'weekGet'}),{code:'permission-denied'});
await assert.rejects(call(ayla,{action:'weekSave',on:true,plans:{free:9e8,teacher:9e8,ai:9e8,video:9e8,school:9e8},version:0}),{code:'permission-denied'});
await assert.rejects(call(ayla,{action:'weekLookBack'}),{code:'permission-denied'});
let settings=await call(boss,{action:'weekGet'});assert.equal(settings.on,false);assert.equal(settings.pricesGoodUntil,(await import('../../functions/ai/budget.js')).PRICE_REVIEW_AFTER);assert.equal(settings.plans.teacher,1150000);
// The limit for all teachers together moves with the switch, in the same write: 20 off, 100 on, whatever is sent.
const capNow=async()=>(await usageContext(db,ayla)).monthCapMicroUsd??20_000_000,control=async()=>(await db.doc('aiWeeklySettings/control').get()).data();
assert.equal(settings.monthCapMicroUsd,20_000_000);assert.equal(await capNow(),20_000_000);
settings=await call(boss,{action:'weekSave',on:false,plans:settings.plans,monthCapMicroUsd:900_000_000,version:settings.version});
assert.equal(settings.monthCapMicroUsd,20_000_000,'it can’t be raised while the week is off');assert.equal(await capNow(),20_000_000);
settings=await call(boss,{action:'weekSave',on:true,plans:{free:0,teacher:1150000,ai:1150000,video:1150000,school:1150000},version:settings.version});
assert.equal(settings.on,true);assert.equal(settings.monthCapMicroUsd,100_000_000);assert.equal(await capNow(),100_000_000);
assert.equal((await control()).monthCapMicroUsd,100_000_000);assert.equal((await control()).on,true);
assert.equal((await db.doc('publicSettings/aiWeek').get()).get('monthCapMicroUsd'),undefined,'teachers can’t read it');
await assert.rejects(call(boss,{action:'weekSave',on:true,plans:settings.plans,monthCapMicroUsd:-1,version:settings.version}),{code:'invalid-argument'});
settings=await call(boss,{action:'weekSave',on:true,plans:settings.plans,monthCapMicroUsd:60_000_000,version:settings.version});assert.equal(await capNow(),60_000_000);
settings=await call(boss,{action:'weekSave',on:true,plans:settings.plans,version:settings.version});assert.equal(await capNow(),60_000_000,'saving the amounts leaves it');
// Every job in the week draws on the one budget. What was spent this month before the week came on counts, and what is
// kept back near the end can't be taken twice: two different jobs at once, with room for one, make one.
const {draftLessonPlan}=await import('../../functions/ai/lesson-plan.js'),{draftFlashcards}=await import('../../functions/ai/flashcards.js'),{RESERVATION_PER_CALL}=await import('../../functions/ai/budget.js');
const month=new Date().toISOString().slice(0,7),spent=async name=>(await db.doc(`${name}/${month}`).get()).get('committedMicroUsd')??0,put=(name,n)=>db.doc(`${name}/${month}`).set({committedMicroUsd:n});
const capped=await make('wk_cap','teacher',{plan:'teacher'});
const CARDS={action:'ask',request:'Travel words for B1',level:'B1',count:4},PLAN={title:'Trains',level:'B1',want:{aim:true},stages:[{id:'s1',name:'Lead-in',tasks:[{id:'a',title:'Talk',text:'Where do you go by train?'}]}]};
let made=0;const slow=async()=>{made++;await new Promise(r=>setTimeout(r,300));throw Error('no provider here');};
const both=()=>Promise.allSettled([withCosts({uid:capped.uid},()=>draftFlashcards({auth:capped,data:CARDS},{db,generateImpl:slow})),withCosts({uid:capped.uid},()=>draftLessonPlan({auth:capped,data:PLAN},{db,generateImpl:slow}))]);
await put('gameBudgets',7_000_000);await put('lessonPlanBudgets',19_900_000);await put('schwaBudgets',19_000_000);
await put('aiBudgets',60_000_000-26_900_000-RESERVATION_PER_CALL-10);
await both();
assert.equal(made,1,'room for one job, so one was made');
assert.equal(await spent('aiBudgets')+await spent('gameBudgets')+await spent('lessonPlanBudgets')+await spent('flashcardBudgets'),60_000_000-10);
assert.equal(await spent('lessonPlanBudgets'),19_900_000,'a plan is counted in the shared budget');assert.equal(await spent('flashcardBudgets'),0);
assert.equal((await call(boss,{action:'weekGet'})).monthUsedMicroUsd,60_000_000-10,'one figure, without Schwa’s');
// With room for both, both are made, though lesson plans' own $20 is nearly gone.
await put('aiBudgets',0);made=0;await both();assert.equal(made,2);
// Off, each has its own again: no room in lesson plans', room in flashcards'.
settings=await call(boss,{action:'weekSave',on:false,plans:settings.plans,version:settings.version});
made=0;await both();assert.equal(made,1);assert.equal(await spent('flashcardBudgets'),RESERVATION_PER_CALL);assert.equal(await spent('lessonPlanBudgets'),19_900_000);
settings=await call(boss,{action:'weekSave',on:true,plans:settings.plans,version:settings.version});
for(const name of ['aiBudgets','gameBudgets','lessonPlanBudgets','flashcardBudgets','schwaBudgets'])await db.doc(`${name}/${month}`).delete();
// Songs, voices, videos and the rest are held in the same limit, with the week, and settled at what they cost us.
const {monthOutWords,nextMonth}=await import('../../functions/ai/month-budget.js'),shared=()=>spent('aiBudgets');
settings=await call(boss,{action:'weekSave',on:true,plans:settings.plans,monthCapMicroUsd:60_000_000,version:settings.version});
const demir=await make('wk_demir','teacher',{plan:'teacher'}),song=estimateMicroUsd('song');
await job(demir,'song',async()=>{assert.equal(await shared(),song);await spend(100);});assert.equal(await shared(),1000);
await job(demir,'lyrics',()=>spend(9000));assert.equal(await shared(),91_000,'the month counts what is over the estimate, though the teacher’s week doesn’t');assert.equal((await week('wk_demir')).usedMicroUsd,1000+estimateMicroUsd('lyrics'));
await assert.rejects(job(demir,'lyrics',async()=>{await spend(200);throw Error('stopped');}));assert.equal(await shared(),93_000,'a job that came to nothing still cost us');
await assert.rejects(job(demir,'song',async()=>{await beginAttempt({provider:'google',model:'lyria-3.5'});throw Error('lost');}));assert.equal(await shared(),93_000+song,'a cost we don’t know keeps what was held');
await job(demir,'lessonActivities',()=>spend(100));assert.equal(await shared(),93_000+song,'a task keeps back its own money, so it isn’t held twice');
await job(boss,'song',()=>spend(100));assert.equal(await shared(),93_000+song,'super admins are apart');
// Two different kinds at once, a song and flashcards, with room for one: never past the limit.
await put('aiBudgets',60_000_000-RESERVATION_PER_CALL);made=0;
const pair=await Promise.allSettled([withCosts({uid:capped.uid},()=>draftFlashcards({auth:capped,data:CARDS},{db,generateImpl:slow})),job(demir,'song',async()=>{made++;await new Promise(r=>setTimeout(r,300));await spend(1);})]);
assert.equal(made,1);assert.ok(await shared()<=60_000_000);assert.ok(pair.some(r=>r.reason?.details?.monthly&&r.reason.message===monthOutWords()));
const eight=await usageContext(db,demir);await put('aiBudgets',60_000_000-RESERVATION_PER_CALL-song-5);
assert.equal((await Promise.allSettled(Array.from({length:8},()=>db.runTransaction(tx=>chargeFeature(tx,db,eight,'song'))))).filter(r=>r.status==='fulfilled').length,2);assert.ok(await shared()<=60_000_000);
// At the limit: words that say when, in the same way for every job, a number for Super Admin, and no money for teachers.
await put('aiBudgets',60_000_000);
for(const feature of ['speech','song','videoScene','writingFeedback','pronunciation','transcription','lessonImage','designerImage','speakingPractice'])await assert.rejects(job(demir,feature,undefined,feature==='lessonImage'?{job:'picture'}:{size:5}),e=>e.code==='resource-exhausted'&&e.message===monthOutWords()&&e.details.monthly===true&&e.details.startsAgainAt===nextMonth());
const seen=await teacherWeek(db,demir);assert.equal(seen.monthOut,true);assert.equal(seen.monthStartsAgainAt,nextMonth());assert.doesNotMatch(JSON.stringify(seen),/icroUsd|60000000/);
assert.equal((await call(boss,{action:'weekGet'})).monthOut,true);
// Speaking in an exam or a live lesson, feedback on it, and what comes with a task: never refused, and counted.
for(const [feature,options] of [['speakingPractice',{size:300,finish:true}],['speakingFeedback',{finish:true}],['lessonImage',{job:'taskPicture',finish:true}]]){const was=await shared();await job(demir,feature,async()=>{assert.equal(await shared(),was+estimateMicroUsd(options.job??feature,options.size));await spend(10);},options);assert.equal(await shared(),was+100);}
// Raised, it goes on at once.
settings=await call(boss,{action:'weekSave',on:true,plans:settings.plans,monthCapMicroUsd:70_000_000,version:settings.version});await job(demir,'song',()=>spend(1));assert.equal((await teacherWeek(db,demir)).monthOut,undefined);
// Off: nothing of theirs is held or counted. What they cost before the switch counts when it goes on, once.
settings=await call(boss,{action:'weekSave',on:false,plans:settings.plans,version:settings.version});const quiet=await shared();
// Off, the daily limits hold again, and she has made her songs for today.
await assert.rejects(job(demir,'song'),e=>/daily uses/.test(e.message));await db.doc(`aiFeatureUsage/wk_demir/days/${day}`).delete();
await job(demir,'song',()=>spend(700));await job(demir,'lessonActivities',()=>spend(900));await job(boss,'song',()=>spend(800));assert.equal(await shared(),quiet);
for(const on of [true,false,true]){settings=await call(boss,{action:'weekSave',on,plans:settings.plans,version:settings.version});if(on)assert.equal(await spent('monthBeforeBudgets'),7000,'the song alone: not the task, which has a budget, nor what was already in the limit, nor a super admin’s');}
assert.equal(settings.monthUsedMicroUsd,await shared()+7000);
for(const name of ['aiBudgets','monthBeforeBudgets'])await db.doc(`${name}/${month}`).delete();
// Off: back to the one before. On again: 100.
settings=await call(boss,{action:'weekSave',on:false,plans:settings.plans,monthCapMicroUsd:60_000_000,version:settings.version});assert.equal(settings.monthCapMicroUsd,20_000_000);assert.equal(await capNow(),20_000_000);assert.equal((await control()).monthCapMicroUsd,undefined);
settings=await call(boss,{action:'weekSave',on:true,plans:settings.plans,version:settings.version});assert.equal(await capNow(),100_000_000);
await assert.rejects(call(boss,{action:'weekSave',on:false,plans:settings.plans,version:settings.version-1}),{code:'aborted'});

// ---- held while it runs, then the calculated cost, never more than the estimate
await job(ayla,'lessonActivities',async()=>{const w=await week('wk_ayla');assert.equal(w.heldMicroUsd,estimateMicroUsd('taskMake'));assert.equal(w.usedMicroUsd,0);await spend(1000);});
let w=await week('wk_ayla');assert.equal(w.heldMicroUsd,0);assert.equal(w.usedMicroUsd,10000);assert.deepEqual(w.jobs,{taskMake:10000});
await job(ayla,'lyrics',()=>spend(9000));
w=await week('wk_ayla');assert.equal(w.usedMicroUsd,10000+estimateMicroUsd('lyrics'),'we carry what is over the estimate');
// A failed call inside a job that worked is ours; a job that failed, stopped or gave nothing takes nothing.
const before=w.usedMicroUsd;
await job(ayla,'lessonActivities',async()=>{await spend(3000,'failed');await spend(500);});
assert.equal((await week('wk_ayla')).usedMicroUsd,before+5000);
await assert.rejects(job(ayla,'lessonActivities',async()=>{await spend(2000);throw Error('stopped');}));
await job(ayla,'lessonActivities',async()=>{await spend(2000);markCostFailure();});
w=await week('wk_ayla');assert.equal(w.usedMicroUsd,before+5000);assert.equal(w.heldMicroUsd,0);
// Settling twice changes nothing.
for(const h of await holds('wk_ayla'))assert.equal(await settleHold(db,h.id,true),false);
assert.equal((await week('wk_ayla')).usedMicroUsd,before+5000);

// ---- daily counts no longer stop ordinary use; zero still turns a feature off
await db.doc(`aiFeatureUsage/wk_ayla/days/${day}`).set({counts:{song:50}});
await job(ayla,'song');
await db.doc('aiAllowances/wk_ayla').set({limits:{lyrics:0},version:1});
await assert.rejects(job(ayla,'lyrics'),e=>e.code==='resource-exhausted'&&/disabled/.test(e.message));
await db.doc(`aiFeatureUsage/wk_ayla/days/${day}`).set({counts:{speech:499}});
await job(ayla,'speech',undefined,{size:5});
await assert.rejects(job(ayla,'speech',undefined,{size:5}),{code:'resource-exhausted'});

// ---- two tabs, eight presses: only what fits is let in
const berk=await make('wk_berk','teacher',{plan:'teacher'});
await db.doc(`aiWeeks/wk_berk/weeks/${weekId()}`).set({week:weekId(),usedMicroUsd:1150000-2*estimateMicroUsd('taskMake')-1000,heldMicroUsd:0});
const context=await usageContext(db,berk);
const raced=await Promise.allSettled(Array.from({length:8},()=>db.runTransaction(tx=>chargeFeature(tx,db,context,'lessonActivities'))));
assert.equal(raced.filter(r=>r.status==='fulfilled').length,2);
for(const r of raced.filter(r=>r.status==='rejected'))assert.equal(r.reason.details?.weekly,true);
w=await week('wk_berk');assert.ok(w.usedMicroUsd+w.heldMicroUsd<=1150000);
// What belongs to something already running is never refused, and takes only what is left.
await db.runTransaction(tx=>chargeFeature(tx,db,context,'lessonImage',{job:'taskPicture',finish:true}));
w=await week('wk_berk');assert.equal(w.usedMicroUsd+w.heldMicroUsd,1150000);
await db.runTransaction(tx=>chargeFeature(tx,db,context,'lessonAudio',{size:900,finish:true}));
assert.equal((await week('wk_berk')).heldMicroUsd,w.heldMicroUsd);
await assert.rejects(reserveFeature(db,berk,'lyrics'),e=>/all of this week’s AI/.test(e.message)&&/Monday/.test(e.message));
// Lost jobs give it back, once their time is up.
assert.equal(await releaseLost(db,{uid:'wk_berk'}),0);
assert.equal(await releaseLost(db,{uid:'wk_berk',now:Date.now()+3*3600000}),4);
assert.equal((await week('wk_berk')).heldMicroUsd,0);

// ---- a job that stopped and carries on is one job
const cem=await make('wk_cem','teacher',{plan:'teacher'}),meta={operationId:'wk_cem:lessonAssistant:r1'};
await assert.rejects(job(cem,'lessonActivities',async()=>{await spend(1000);throw Error('timeout');},{job:'lessonTasks'},meta));
await withCosts({uid:'wk_cem',...meta},async()=>{const c=await usageContext(db,cem);await db.runTransaction(tx=>resumeFeature(tx,db,c,'lessonActivities',{job:'lessonTasks'}));await spend(400);});
w=await week('wk_cem');assert.equal(w.usedMicroUsd,14000,'what the first try had done counts too');assert.equal(w.heldMicroUsd,0);
// ---- a job that runs over Sunday night stays in the week it began
const last=weekId(weekStart()-1),est=estimateMicroUsd('lyrics');
await db.doc(`aiWeeks/wk_cem/weeks/${last}`).set({week:last,usedMicroUsd:100,heldMicroUsd:est});
await db.doc('aiWeekHolds/wk_over').set({uid:'wk_cem',actorUid:'wk_cem',week:last,feature:'lyrics',job:'lyrics',microUsd:est,generationId:null,since:0,status:'held',createdAt:weekStart()-1,lostAt:Date.now()+1e6});
assert.equal(await settleHold(db,'wk_over',true),true);
assert.equal((await db.doc(`aiWeeks/wk_cem/weeks/${last}`).get()).get('usedMicroUsd'),100+est);
assert.equal((await week('wk_cem')).usedMicroUsd,14000,'the new week is untouched');assert.equal((await db.doc('aiWeekUse/wk_cem').get()).get('week'),weekId());
// ---- work another function does: held when asked, settled by its cost when done
await withCosts({uid:'wk_cem'},async()=>{const c=await usageContext(db,cem);await db.runTransaction(tx=>chargeFeature(tx,db,c,'coach',{later:'learning-report:x'}));});
assert.equal((await week('wk_cem')).heldMicroUsd,estimateMicroUsd('coach'));
await withCosts({uid:'wk_cem',feature:'coach',operationId:'learning-report:x'},()=>spend(300));
await settleGeneration(db,generationOf('learning-report:x','coach'),true);
w=await week('wk_cem');assert.equal(w.heldMicroUsd,0);assert.equal(w.jobs.coach,3000);

// ---- whose week: learners' speaking and a co-teacher's work are the class owner's
const deniz=await make('wk_deniz','teacher',{plan:'teacher'}),ece=await make('wk_ece','teacher',{plan:'teacher'}),kid=await make('wk_kid','learner'),stranger=await make('wk_stranger','teacher',{plan:'teacher'});
await db.doc('classes/wk_class').set({teacherId:'wk_deniz',coTeachers:{wk_ece:{role:'co'}}});await db.doc('classes/wk_class/members/wk_kid').set({name:'Kid'});await db.doc('users/wk_kid').update({classId:'wk_class'});
const inClass={classId:'wk_class'};
await job(kid,'speakingPractice',()=>spend(200),{size:60},inClass);
await job(ece,'lyrics',()=>spend(100),{},inClass);
await job(stranger,'lyrics',()=>spend(100),{},inClass);
w=await week('wk_deniz');assert.equal(w.usedMicroUsd,3000);assert.deepEqual(await week('wk_kid'),{});assert.deepEqual(await week('wk_ece'),{});
assert.equal((await week('wk_stranger')).usedMicroUsd,1000,'naming somebody’s class never spends their week');
await db.doc(`aiWeeks/wk_deniz/weeks/${weekId()}`).update({usedMicroUsd:1150000});
await assert.rejects(job(kid,'speakingPractice',undefined,{size:60},inClass),e=>e.message==='Your teacher’s AI help has run out for this week. Your work is safe. Your teacher can tell you what to do next.'&&!/%/.test(e.message));
await job(kid,'speakingFeedback',()=>spend(100),{finish:true},inClass);
await job(kid,'speakingPractice',()=>spend(100),{size:60,finish:true},inClass);
await db.doc(`aiFeatureUsage/wk_kid/days/${day}`).set({counts:{speakingPractice:10}});
await assert.rejects(job(kid,'speakingPractice',undefined,{size:60,finish:true},inClass),/tomorrow/);

// ---- nobody who hasn't said yes to AI has anything held, counted or sent, whatever starts it
const fatma=await make('wk_fatma','teacher',{plan:'teacher'}),yes=(uid,answer)=>answer?db.doc('aiAgreements/'+uid).set({answer}):db.doc('aiAgreements/'+uid).delete();
const tried=async uid=>(await db.collection('aiCostAttempts').where('actorUid','==',uid).get()).size,traces=async uid=>[await week(uid),await holds(uid),(await db.doc('aiWeekUse/'+uid).get()).exists,(await db.doc(`aiFeatureUsage/${uid}/days/${day}`).get()).exists,await tried(uid)];
const monthNow=await spent('aiBudgets');
for(const answer of ['','later'])for(const start of [()=>job(fatma,'song',()=>spend(5)),()=>job(fatma,'lessonActivities',()=>spend(5)),()=>job(fatma,'lessonImage',()=>spend(5),{job:'taskPicture',finish:true}),()=>withCosts({uid:fatma.uid},()=>draftFlashcards({auth:fatma,data:CARDS},{db,generateImpl:slow}))]){await yes('wk_fatma',answer);made=0;await assert.rejects(start(),e=>e.details?.reason==='ai-permission');assert.equal(made,0);}
assert.deepEqual(await traces('wk_fatma'),[{},[],false,false,0]);
// A learner whose teacher hasn't, and one who turned AI off: nothing is held from the teacher's week either.
await db.doc(`aiFeatureUsage/wk_kid/days/${day}`).delete();const ofDeniz=[await week('wk_deniz'),(await holds('wk_deniz')).length],byKid=await tried('wk_kid');
for(const [teacherSays,kidSays] of [['','told'],['later','told'],['yes','later'],['yes','']]){await yes('wk_deniz',teacherSays);await yes('wk_kid',kidSays);for(const feature of ['speakingPractice','speakingFeedback'])await assert.rejects(job(kid,feature,()=>spend(5),{size:60,finish:true},inClass),e=>e.details?.reason==='ai-permission');}
assert.deepEqual([await week('wk_deniz'),(await holds('wk_deniz')).length],ofDeniz);assert.equal(await tried('wk_kid'),byKid);await yes('wk_deniz','yes');await yes('wk_kid','told');
// The yes taken back while something runs: nothing more is sent, and all of it goes back, to the week and to the month.
await yes('wk_fatma','yes');
await assert.rejects(job(fatma,'song',async()=>{assert.equal((await week('wk_fatma')).heldMicroUsd,estimateMicroUsd('song'));await yes('wk_fatma','later');await spend(5);}),e=>e.details?.reason==='ai-permission');
w=await week('wk_fatma');assert.equal(w.heldMicroUsd,0);assert.equal(w.usedMicroUsd,0);assert.equal(await spent('aiBudgets'),monthNow);assert.equal(await tried('wk_fatma'),0);

// ---- what each person is told: percentages, never money; and no field a browser sends moves the week
const view=await teacherWeek(db,ayla,{uid:'wk_boss',timeZone:'Pacific/Kiritimati',week:'2020-01-06',weekStart:0});
assert.equal(view.on,true);assert.ok(view.usedPercent>0&&view.usedPercent<100);assert.equal(view.startsAgainAt,weekStart()+7*86400000);
assert.ok(!/usd|micro|amount|\$/i.test(JSON.stringify(view)));
assert.equal(view.kinds,undefined,'teachers are not told what used it');
const shown=async uid=>(await db.doc('aiWeekUse/'+uid).get()).data();
assert.deepEqual(await shown('wk_ayla'),{week:weekId(),percent:Math.max(1,Math.floor(view.usedPercent))});
assert.equal(await shown('wk_kid'),undefined);
assert.deepEqual((await db.doc('publicSettings/aiWeek').get()).data(),{on:true});
assert.ok((await call(boss,{action:'get',uid:'wk_ayla'})).week.kinds.some(k=>k.kind==='Tasks'&&k.microUsd>0));
assert.ok(view.jobs.videoScene[1]*10>100,'the page knows before anything starts that ten seconds is more than a week');
assert.deepEqual(await teacherWeek(db,boss),{on:true,noLimit:true});
await assert.rejects(teacherWeek(db,kid),{code:'permission-denied'});
await assert.rejects(teacherWeek(db,{...ayla,token:{...ayla.token,proxyBy:'x'}}),{code:'unauthenticated'});
await assert.rejects(job(berk,'videoScene',undefined,{size:10}),/more than a whole week/);
// ---- one teacher's own amount; and none
let one=await call(boss,{action:'get',uid:'wk_berk'});assert.equal(one.week.planMicroUsd,1150000);assert.equal(one.week.ownMicroUsd,null);
one=await call(boss,{action:'save',uid:'wk_berk',version:one.version,limits:one.limits,weeklyMicroUsd:3000000});assert.equal(one.week.amountMicroUsd,3000000);
one=await call(boss,{action:'save',uid:'wk_berk',version:one.version,limits:one.limits});assert.equal(one.week.ownMicroUsd,3000000,'saving something else keeps it');
await job(berk,'videoScene',undefined,{size:10});
one=await call(boss,{action:'save',uid:'wk_berk',version:one.version,limits:one.limits,weeklyMicroUsd:null});assert.equal(one.week.ownMicroUsd,null);
await assert.rejects(call(boss,{action:'save',uid:'wk_berk',version:one.version,limits:one.limits,weeklyMicroUsd:-5}),{code:'invalid-argument'});
const free=await make('wk_free');await assert.rejects(job(free,'lyrics'),/plan doesn’t include/);
for(let i=0;i<30;i++)await reserveFeature(db,boss,'song');assert.equal((await holds('wk_boss')).length,0,'super admins have no limit');

// ---- finished holds are cleared away after two months, running ones never
await db.doc('aiWeekHolds/wk_old').set({uid:'wk_ayla',status:'settled',endedAt:Date.now()-61*86400000});
await db.doc('aiWeekHolds/wk_open').set({uid:'wk_ayla',status:'held',createdAt:0,lostAt:Date.now()+1e6});
assert.equal(await tidyHolds(db),1);assert.equal((await db.doc('aiWeekHolds/wk_open').get()).exists,true);await db.doc('aiWeekHolds/wk_open').delete();

// ---- the look back
const past=weekStart()-3*86400000,row=(teacherUid,costMicroUsd,startedAt=past,status='success',feature='lyrics')=>db.collection('aiCostAttempts').add({teacherUid,feature,costMicroUsd,startedAt,status});
await Promise.all([row('wk_ayla',900000),row('wk_ayla',400000),row('wk_berk',200000),row('wk_cem',100000),row('wk_cem',9e6,past,'failed'),row('wk_cem',9e6,past,'success','voiceNotes'),row('wk_cem',null),row('wk_cem',500000,past-7*86400000)]);
const look=await lookBack(db);
assert.equal(look.complete,true);assert.equal(look.unknown,1);assert.equal(look.weeks.length,4);
assert.deepEqual(look.weeks[3],{week:weekId(past),teachers:3,over:1,highestMicroUsd:1300000,typicalMicroUsd:200000});
assert.equal(look.weeks[2].teachers,1);assert.equal(look.weeks[0].teachers,0);
settings=await call(boss,{action:'weekGet'});await call(boss,{action:'weekSave',on:false,plans:settings.plans,version:settings.version});
console.log('Weekly allowance: PASS');
