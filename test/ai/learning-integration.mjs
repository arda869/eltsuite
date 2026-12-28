import assert from 'node:assert/strict';import {createRequire} from 'node:module';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));const {initializeApp}=require('firebase-admin/app'),{getFirestore,Timestamp}=require('firebase-admin/firestore');initializeApp({projectId:'demo-ai-access'});const db=getFirestore();
const {recordObservation}=await import('../../functions/learning/observations.js');const {prepareLearningReport,queueProgress,reportEndedLesson}=await import('../../functions/learning/reports.js');const {collectLearningEvidence}=await import('../../functions/learning/collect.js');
const cls=db.doc('classes/evidence-class');await cls.set({teacherId:'evidence-teacher'});await cls.collection('learners').doc('learner').set({authUid:'evidence-learner',displayName:'Test learner'});
const task=cls.collection('items').doc('lesson').collection('tasks').doc('task');await task.set({kind:'task',title:'Yesterday',instructions:'Complete the sentence.',content:{type:'doc',content:[{type:'paragraph',content:[{type:'gap',attrs:{id:'q',answers:[]}}]}]},order:0});await task.collection('private').doc('key').set({q:{kind:'gap',answers:['went']}});
const answer=cls.collection('answers').doc('task_evidence-learner');await answer.set({learnerUid:'evidence-learner',learnerId:'learner',itemId:'lesson',taskId:'task',responses:{q:'go'},checked:true,attempts:1,updatedAt:Timestamp.now()});const before=await answer.get();await answer.update({responses:{q:'went'},attempts:2,updatedAt:Timestamp.now()});const after=await answer.get();
const event={id:'event-once',params:{classId:cls.id,answerId:answer.id},data:{before,after}};await recordObservation(db,event);await recordObservation(db,event);const evidence=(await cls.collection('learningEvidence').doc(answer.id).get()).data();assert.equal(evidence.questions.q.savedRevisions,1);assert.equal(evidence.submissions,1);
const newer=db.batch();for(let n=0;n<305;n++)newer.set(cls.collection('answers').doc('newer-'+n),{learnerUid:'evidence-learner',learnerId:'learner',itemId:'other',taskId:'other',responses:{},updatedAt:Timestamp.fromMillis(Date.now()+n+1000)});await newer.commit();
const collected=await collectLearningEvidence(db,cls.id,{itemId:'lesson'});assert.equal(collected.learners[0].records[0].score,1);assert.equal(collected.learners[0].records[0].activeMs,null);assert.equal(collected.learners[0].summary.sufficientHistory,false);assert.equal(collected.sampleLimit,null,'a lesson report is not cut off by other lessons');
const live={teaching:true,itemId:'lesson',startedAt:Timestamp.fromMillis(Date.now()-60000)};await queueProgress(db,cls.id,live,Date.now());await queueProgress(db,cls.id,live,Date.now());await reportEndedLesson.run({params:{classId:cls.id},data:{before:{data:()=>live},after:{data:()=>({teaching:false})}}});const jobs=await cls.collection('learningReports').get();assert.equal(jobs.size,1);await prepareLearningReport(db,jobs.docs[0].ref,{apiKey:'test-only',model:'gpt-6.1-sol'});const report=(await jobs.docs[0].ref.get()).data();assert.equal(report.status,'completed');assert.equal(report.aiStatus,'unavailable');assert.equal(JSON.parse(report.reportsJson)[0].summary.correct,1);
await db.doc('users/evidence-teacher').set({role:'teacher'});await db.doc('accounts/evidence-teacher').set({});await db.doc('aiAgreements/evidence-teacher').set({answer:'yes'});await db.doc('aiPilot/evidence-teacher').set({enabled:true});const ref=cls.collection('learningReports').doc('mock-ai');await ref.set({kind:'progress',itemId:'lesson',teacherUid:'evidence-teacher',sessionStart:Date.now()-60000,sessionEnd:Date.now(),status:'queued'});await prepareLearningReport(db,ref,{apiKey:'test-only',model:'gpt-6.1-sol',resolveUser:async()=>({uid:'evidence-teacher',email:'teacher@example.test',emailVerified:true}),generateImpl:async({input})=>({value:{learners:input.learners.map(l=>({code:l.code,observation:'The submitted gap was correct.',likelyExperience:'',evidenceIds:[l.records[0].id],suggestions:[{text:'Consider another short retrieval task.',evidenceIds:[l.records[0].id]}]}))},usage:{inputTokens:100,outputTokens:100}})});assert.equal((await ref.get()).get('aiStatus'),'ready');
console.log('Learning evidence: deduplicated revisions, real scoring, missing timing, insufficient history, automatic report idempotency, persistent evidence and cited mock AI advice passed.');

const {loadLessonSource}=await import('../../functions/ai/lesson-context.js');
await cls.collection('items').doc('lesson').set({title:'A lesson to discuss'});
const chosen={classId:cls.id,itemId:'lesson',taskId:'task'};
const read=await loadLessonSource(db,'evidence-teacher',chosen);
assert.equal(read.context.tasks[0].title,'Yesterday');
assert.ok(!JSON.stringify(read).includes('Test learner'));
assert.ok(!JSON.stringify(read).includes('evidence-learner'));
assert.equal(read.sources.length,1);
await assert.rejects(()=>loadLessonSource(db,'other-teacher',chosen),e=>e.code==='permission-denied');
await cls.collection('items').doc('other').set({title:'Other lesson'});
// An activity is only read from its own lesson, and a lesson that has gone is refused.
for(const wrong of [{itemId:'other'},{itemId:'gone',taskId:''}])await assert.rejects(()=>loadLessonSource(db,'evidence-teacher',{...chosen,...wrong}),e=>e.code==='not-found');
await task.update({restricted:true,content:null});await task.collection('private').doc('body').set({content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Private teaching material'}]}]}});
assert.match((await loadLessonSource(db,'evidence-teacher',chosen)).context.tasks[0].material,/Private teaching material/);
console.log('Chosen lesson: teacher access and private task content passed.');

const {collectEvidence} = await import('../../functions/ai/context.js');
const briefClass = db.collection('classes').doc('lesson-brief-evidence');
const briefItem = briefClass.collection('items').doc('lesson');
const briefTask = briefItem.collection('tasks').doc('task');
const privateBriefs = Object.fromEntries(Array.from({length:12}, (_,i) => ['a' + i, {kind:'brief', brief:{scene:'Teacher-only image instructions'}}]));
await briefItem.set({title:'Evidence lesson',type:'lesson',createdAt:Timestamp.now()});
await briefTask.set({title:'One scored question',order:0});
await briefTask.collection('private').doc('key').set({...privateBriefs,z:{kind:'mcq',correct:1}});
await briefClass.collection('answers').doc('submission').set({itemId:'lesson',taskId:'task',submittedAt:Timestamp.now(),checked:true,responses:{z:1}});
const briefEvidence = await collectEvidence(db,briefClass.id);
assert.deepEqual(briefEvidence.recent[0].questionEvidence[0].questions,[{format:'mcq',attempts:1,correct:1}]);
assert.doesNotMatch(JSON.stringify(briefEvidence),/Teacher-only image instructions|"format":"brief"/);
console.log('PASS private briefs stay out of AI evidence and leave room for scored questions.');

// A long lesson of a large class is more than one record holds: its report is kept packed, and opens the same.
const {reportJson} = await import('../../src/ai/reportRows.ts');
const large = db.collection('classes').doc('large-report'), sat = Timestamp.now(), questions = Array.from({length:16},(_,i)=>'q'+i), save = db.bulkWriter();
save.set(large,{teacherId:'large-teacher'}); save.set(large.collection('items').doc('lesson'),{title:'A long lesson',type:'lesson'});
for (let t=0;t<8;t++) { const ref=large.collection('items').doc('lesson').collection('tasks').doc('t'+t); save.set(ref,{title:'Task '+t,instructions:'Write one word in each gap.',order:t,content:{type:'doc',content:[{type:'paragraph',content:questions.map(id=>({type:'gap',attrs:{id}}))}]}}); save.set(ref.collection('private').doc('key'),Object.fromEntries(questions.map(id=>[id,{kind:'gap',answers:['went']}]))); }
for (let l=0;l<90;l++) { save.set(large.collection('learners').doc('l'+l),{displayName:'Learner '+l,authUid:'u'+l}); for (let t=0;t<8;t++) save.set(large.collection('answers').doc(`t${t}_u${l}`),{learnerUid:'u'+l,learnerId:'l'+l,itemId:'lesson',taskId:'t'+t,checked:true,responses:Object.fromEntries(questions.map(id=>[id,'went'])),updatedAt:sat}); }
await save.close();
const largeReport = large.collection('learningReports').doc('ended'); await largeReport.set({kind:'progress',itemId:'lesson',teacherUid:'large-teacher',status:'queued',sessionStart:sat.toMillis()-1000,sessionEnd:Date.now()+1000});
await prepareLearningReport(db,largeReport,{model:'mock'});
const largeSaved = (await largeReport.get()).data(), opened = JSON.parse(await reportJson({...largeSaved,reportsZip:largeSaved.reportsZip&&{toUint8Array:()=>largeSaved.reportsZip}}));
assert.equal(largeSaved.error,undefined); assert.ok(JSON.stringify(opened).length>1048576,'larger than a record'); assert.equal(opened.length,90); assert.equal(opened[89].records.length,8); assert.equal(opened[89].records[0].score,16);
console.log('PASS the report of a large class and a long lesson is kept and opens whole.');
