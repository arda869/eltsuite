import {readFileSync} from 'node:fs';
import {importLesson,importElements,asImportModel} from './import-types-fixture.mjs';
// Real callable + Firestore emulator; model HTTP is stubbed and never billed.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {rebuilt} from './material-fixture.mjs';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Firestore emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
initializeApp({projectId:'demo-material-import'});process.env.ELT_AI_ENABLED='true';process.env.ELT_AI_MODEL='gpt-6.1-sol';process.env.OPENAI_API_KEY='test-only';
const db=getFirestore(),uid='import-teacher',classId='import-class';
await Promise.all([db.doc(`users/${uid}`).set({role:'teacher'}),db.doc(`accounts/${uid}`).set({}),db.doc(`aiAgreements/${uid}`).set({answer:'yes'}),db.doc(`classes/${classId}`).set({teacherId:uid}),db.doc(`aiPilot/${uid}`).set({enabled:true})]);
const {lessonAssistant}=await import('../../functions/ai/assistant.js');
const jpeg='data:image/jpeg;base64,'+readFileSync('test/fixtures/import-shapes.jpg').toString('base64');let imageCalls=0,imageChecks=0,tokenCounts=0;let calls=0,generations=0,modelOutput=rebuilt;const oldFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
 const endpoint=String(url);
 assert.ok(['https://api.openai.com/v1/responses','https://api.openai.com/v1/responses/input_tokens','https://api.openai.com/v1/images/edits'].includes(endpoint),'Unexpected external request: '+endpoint);
 assert.equal(options.method,'POST');
 const body=JSON.parse(options.body);
 if(endpoint.endsWith('/input_tokens')){
  tokenCounts++;assert.equal(body.truncation,'disabled');assert.equal(body.model,'gpt-6.1-sol');
  if(Array.isArray(body.input))assert.deepEqual(body.input[0].content.filter(part=>part.type==='input_image').map(part=>part.image_url),body.text.format.name==='importPictureCheck'?[jpeg,jpeg]:[jpeg]);
  return {ok:true,json:async()=>({object:'response.input_tokens',input_tokens:1000})};
 }
 if(endpoint.endsWith('/images/edits')){
  imageCalls++;assert.equal(body.images[0].image_url,jpeg);assert.ok(body.prompt.includes('x=10%'));assert.equal(body.output_format,'jpeg');
  return {ok:true,json:async()=>({data:[{b64_json:jpeg.split(',')[1]}],usage:{input_tokens:600,output_tokens:272,input_tokens_details:{text_tokens:100,image_tokens:500}}})};
 }
 calls++;assert.equal(body.store,false);if(body.text.format.name==='rebuild')assert.ok(body.instructions.includes('Do not guess unreadable content'));if(body.text.format.name==='rebuild')generations++;
 const input=typeof body.input==='string'?JSON.parse(body.input):JSON.parse(body.input[0].content[0].text);if(body.text.format.name==='importPictureCheck')imageChecks++;
 const value=body.text.format.name==='importPictureCheck'?{passed:imageChecks>1,summary:imageChecks>1?'Object counts and positions match.':'The blue square moved.',issues:imageChecks>1?[]:['Restore the blue square on the right.']}:body.text.format.name==='importSenseCheck'?{tasks:input.tasks.map(t=>({stageId:t.stageId,summary:'Instructions, interactions and keys compared against original.',issues:[]}))}:asImportModel(modelOutput);
 return {ok:true,json:async()=>({status:'completed',usage:{input_tokens:1000,output_tokens:1000},output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]})};
};
const call=d=>lessonAssistant.run({auth:{uid,token:{}},data:{classId,...d}});
const source={name:'Original worksheet.txt',text:'Would you like to come on Saturday? Which day?',images:[],warnings:['No recording included.']};
const base={action:'rebuild',requestId:'one',scope:'item',creationType:'lesson',rightsAccepted:true,rightsVersion:'materials-2026-11-01',source};
try{
 await assert.rejects(call({...base,rightsAccepted:false}));assert.equal(calls,0);
 await assert.rejects(lessonAssistant.run({data:{classId,...base}}));assert.equal(calls,0);
 await db.doc('classes/other').set({teacherId:'someone-else'});await assert.rejects(call({...base,classId:'other'}));assert.equal(calls,0);
 // Import makes a lesson, homework or self-practice. Exams are no longer made: a page left open from before can
 // still ask for one, and gets self-practice with the same tasks and no exam settings.
 const madeAs={lesson:'lesson',homework:'homework',exam:'practice',practice:'practice'};
 for(const type of Object.keys(madeAs)){
  const requestId='mode_'+type,first=await call({...base,requestId,creationType:type}),again=await call({...base,requestId,creationType:type});assert.deepEqual(first,again);assert.ok(first.rebuilt.warnings.includes('No recording included.'));
  await assert.rejects(call({action:'importCreate',requestId,scope:'item',rebuilt:first.rebuilt,reviewed:false}));
  const reviewed=structuredClone(first.rebuilt);reviewed.title='Reviewed '+type;reviewed.tasks[0].instructions='Read the email carefully.';
  const rechecked=await call({action:'importCreate',requestId,scope:'item',rebuilt:reviewed,reviewed:true});assert.equal(rechecked.needsReview,true,'edits trigger source check and return to preview before saving');assert.ok(rechecked.checks.every(c=>c.status==='passed'));
  const saved=await call({action:'importCreate',requestId,scope:'item',rebuilt:reviewed,reviewed:true}),retry=await call({action:'importCreate',requestId,scope:'item',rebuilt:reviewed,reviewed:true});assert.deepEqual(saved,retry);
  const item=db.doc(`classes/${classId}/items/${saved.createdItemId}`),snap=await item.get();assert.equal(snap.get('type'),madeAs[type]);assert.equal(snap.get('hidden'),true);assert.equal(snap.get('title'),'Reviewed '+type);assert.equal(snap.get('examReleased'),undefined);assert.equal(snap.get('exam'),undefined);
  const tasks=await item.collection('tasks').get();assert.equal(tasks.size,1);const t=tasks.docs[0];assert.equal(t.get('hidden'),true);assert.equal(t.get('afterCheck'),'retry');assert.equal(t.get('instructions'),'Read the email carefully.');assert.ok(t.get('content').content.some(n=>n.type==='table'));assert.ok(!JSON.stringify(t.get('content')).includes('Teacher key'));assert.ok(Object.values((await t.ref.collection('private').doc('key').get()).data()).some(k=>k.kind==='gap'&&k.answers.includes('Saturday')));
  const status=await call({action:'rebuildStatus',requestId});assert.equal(status.createdItemId,saved.createdItemId);
 }
 assert.equal(generations,4,'Retry must reuse generated results');assert.equal(calls,16,'Each import selects kinds, generates once and reviews the original and edited task once; retries do not rebill.');
 const target=db.doc(`classes/${classId}/items/existing`);await target.set({title:'Existing lesson',type:'homework',taskCount:1});await target.collection('tasks').doc('original').set({title:'Keep me',order:5,content:{type:'doc',content:[]}});
 const r=await call({...base,requestId:'task',scope:'task',creationType:'homework'});const saved=await call({action:'importCreate',requestId:'task',scope:'task',itemId:'existing',rebuilt:r.rebuilt,reviewed:true});await call({action:'importCreate',requestId:'task',scope:'task',itemId:'existing',rebuilt:r.rebuilt,reviewed:true});assert.equal((await target.collection('tasks').get()).size,2);assert.equal((await target.collection('tasks').doc('original').get()).get('title'),'Keep me');assert.equal((await target.collection('tasks').doc(saved.taskId).get()).get('order'),6);assert.equal((await target.collection('tasks').doc(saved.taskId).get()).get('hidden'),true);
 await assert.rejects(call({action:'importCreate',requestId:'task',scope:'item',rebuilt:r.rebuilt,reviewed:true}));
 const job=(await db.doc(`aiPrivate/${uid}/jobs/task`).get()).data();assert.equal(job.rightsVersion,base.rightsVersion);assert.ok(job.rightsAcceptedAt);assert.ok(!Object.hasOwn(job,'source'));const retainedSource=await db.doc('aiPrivate/'+uid+'/jobs/task/source/original').get();assert.equal(JSON.parse(retainedSource.get('sourceJson')).instructions,'');
 await db.doc('classes/'+classId).update({kind:'training'});
 modelOutput=importLesson();
 const advanced=await call({...base,requestId:'all_native_types'});
 assert.equal(advanced.rebuilt.tasks[0].inlineElements.length+advanced.rebuilt.tasks[0].subTasks.reduce((count,part)=>count+part.inlineElements.length,0),Object.keys(importElements).length);
 const allSaved=await call({action:'importCreate',requestId:'all_native_types',scope:'item',rebuilt:advanced.rebuilt,reviewed:true});
 const allTasks=await db.collection('classes/'+classId+'/items/'+allSaved.createdItemId+'/tasks').get(),allTask=allTasks.docs[0],nodes=[];
 const walk=n=>{nodes.push(n);for(const child of n.content??[])walk(child);};walk(allTask.get('content'));
 for(const type of ['gap','choice','match','dropgap','order','writing','reflect','upload','board','drawBoard','collab','pq','survey','randomPick','speakingPractice','tt'])assert.ok(nodes.some(n=>n.type===type),type+' saved as a real native node');
 assert.deepEqual(new Set(nodes.filter(n=>n.type==='pq').map(n=>n.attrs.kind)), new Set(Object.keys(importElements).filter(kind=>kind.startsWith('pq-')).map(kind=>kind.slice(3))));
 assert.ok(!JSON.stringify(allTask.get('content')).includes('successful'));
 const allKeys=(await allTask.ref.collection('private').doc('key').get()).data();assert.ok(Object.keys(allKeys).length>=25);assert.ok(JSON.stringify(allKeys).includes('successful'));
 assert.equal(allTask.get('hidden'),true,'required Classroom setup is never silently published');
 const allRetry=await call({action:'importCreate',requestId:'all_native_types',scope:'item',rebuilt:advanced.rebuilt,reviewed:true});assert.deepEqual(allRetry,allSaved);
 await db.doc('classes/'+classId).update({kind:'language'});
 modelOutput=importLesson([{...importElements['pq-label'],data:{...importElements['pq-label'].data,image:''}}]);
 const needsImage=await call({...base,requestId:'missing_picture',scope:'task'});
 assert.match(needsImage.rebuilt.warnings.join(' '),/attach.*picture/);
 const imageTask=await call({action:'importCreate',requestId:'missing_picture',scope:'task',itemId:'existing',rebuilt:needsImage.rebuilt,reviewed:true});
 assert.equal((await target.collection('tasks').doc(imageTask.taskId).get()).get('hidden'),true);
 assert.equal((await target.collection('tasks').doc('original').get()).get('title'),'Keep me');
 modelOutput=importLesson([importElements.picture,importElements.gap]);
 const countsBeforePicture=tokenCounts;
 const pictureImport=await call({...base,requestId:'source_picture',source:{...source,images:[jpeg]}});assert.equal(pictureImport.checks[0].status,'needsReview');
 assert.ok(tokenCounts>countsBeforePicture,'source-image imports must run the non-billable input-token preflight');
 const sharedBudget=db.doc('aiBudgets/'+new Date().toISOString().slice(0,7)),beforePicture=(await sharedBudget.get()).get('committedMicroUsd');
 const picture=await call({action:'rebuildPicture',requestId:'source_picture',picture:importElements.picture.data});assert.equal(picture.status,'ready');assert.equal(picture.qualityPassed,true);assert.equal(imageCalls,2,'one bounded correction after source comparison');assert.equal(imageChecks,2);
 // Two pictures and two checks: what they cost stays in the month's budget, and the rest of what was kept back is given back.
 const madeTwice=2*(100*5+500*8+272*30),checkedTwice=2*(1000*2+1000*10);assert.equal((await sharedBudget.get()).get('committedMicroUsd')-beforePicture,madeTwice+checkedTwice);
 assert.equal((await db.collection('aiPrivate/'+uid+'/jobs/source_picture/pictures').get()).docs[0].get('reservedMicroUsd'),madeTwice);
 const pictureAgain=await call({action:'rebuildPicture',requestId:'source_picture',picture:importElements.picture.data});assert.deepEqual(pictureAgain,picture);assert.equal(imageCalls,2,'cached picture is not generated or billed again');
 pictureImport.rebuilt.tasks[0].inlineElements[0].data.asset=picture.pictureId;
 const pictureReview=await call({action:'importCreate',requestId:'source_picture',scope:'item',reviewed:true,rebuilt:pictureImport.rebuilt});assert.equal(pictureReview.needsReview,true);assert.equal(pictureReview.checks[0].status,'passed');
 const pictureSaved=await call({action:'importCreate',requestId:'source_picture',scope:'item',reviewed:true,rebuilt:pictureReview.rebuilt});
 const pictureTask=await db.doc('classes/'+classId+'/items/'+pictureSaved.createdItemId+'/tasks/'+pictureSaved.taskId).get();let mediaRef='';const findImage=n=>{if(n.type==='picture')mediaRef=n.attrs.src;for(const c of n.content??[])findImage(c);};findImage(pictureTask.get('content'));assert.match(mediaRef,/^media:import_/);assert.equal(pictureTask.get('hidden'),true);
 const copiedMedia=await db.doc('classes/'+classId+'/media/'+mediaRef.slice(6)).get();assert.equal(copiedMedia.get('data'),jpeg);assert.equal(copiedMedia.get('public'),false);
 await db.recursiveDelete(db.doc('aiPrivate/'+uid+'/jobs/source_picture'));assert.equal((await copiedMedia.ref.get()).exists,true,'saved class image survives temporary import cleanup');
 // A lesson file in My Files: the same import, for its owner alone. Its answers are in the task, its notes and pictures are the owner's.
 const fileId='import-file',file=db.doc('sharedDocs/'+fileId),callFile=(d,who=uid)=>lessonAssistant.run({auth:{uid:who,token:{}},data:{fileId,...d}});
 await Promise.all([file.set({kind:'lesson',owner:uid,title:'My lesson',members:{'file-editor':{role:'edit'}},memberIds:['file-editor']}),file.collection('tasks').doc('start').set({kind:'task',title:'Keep me too',order:3,content:{type:'doc',content:[]}}),
  db.doc('users/file-editor').set({role:'teacher'}),db.doc('aiPilot/file-editor').set({enabled:true}),db.doc('aiAgreements/file-editor').set({answer:'yes'}),db.doc('sharedDocs/not-a-lesson').set({kind:'doc',owner:uid}),db.doc('sharedDocs/in-the-bin').set({kind:'lesson',owner:uid,deletedAt:5})]);
 const before=calls,fileImport={...base,requestId:'into_file',scope:'task',source:{...source,images:[jpeg]}};
 await assert.rejects(callFile(fileImport,'file-editor'),/own this lesson file/);await assert.rejects(callFile({...fileImport,fileId:'not-a-lesson'}),/own this lesson file/);await assert.rejects(callFile({...fileImport,fileId:'in-the-bin'}),/own this lesson file/);await assert.rejects(callFile({...fileImport,fileId:'missing'}),/own this lesson file/);await assert.rejects(callFile({...fileImport,fileId:'a/b'}));
 await assert.rejects(callFile({...fileImport,requestId:'whole_into_file',scope:'item'}),/up to 6 tasks at a time/);assert.equal(calls,before,'nothing is sent for a file the teacher may not use');
 const inFile=await callFile(fileImport);await assert.rejects(callFile({...fileImport,fileId:'other-file'}));
 const filePicture=await callFile({action:'rebuildPicture',requestId:'into_file',picture:importElements.picture.data});assert.equal(filePicture.status,'ready');
 inFile.rebuilt.tasks[0].inlineElements[0].data.asset=filePicture.pictureId;
 const fileReview=await callFile({action:'importCreate',requestId:'into_file',scope:'task',reviewed:true,rebuilt:inFile.rebuilt});assert.equal(fileReview.needsReview,true);
 await assert.rejects(call({action:'importCreate',requestId:'into_file',scope:'task',itemId:'existing',reviewed:true,rebuilt:fileReview.rebuilt}),undefined,'an import for a file can’t be put in a class');
 const fileSaved=await callFile({action:'importCreate',requestId:'into_file',scope:'task',reviewed:true,rebuilt:fileReview.rebuilt});assert.deepEqual(await callFile({action:'importCreate',requestId:'into_file',scope:'task',reviewed:true,rebuilt:fileReview.rebuilt}),fileSaved);
 assert.equal(fileSaved.createdItemId,fileId);assert.equal((await file.collection('tasks').get()).size,2);assert.equal((await file.collection('tasks').doc('start').get()).get('title'),'Keep me too');
 const fileTask=await file.collection('tasks').doc(fileSaved.taskId).get();assert.equal(fileTask.get('order'),4);assert.equal(fileTask.get('hidden'),false,'a file has no learners to hide it from');
 const fileNodes=[];const walkFile=n=>{fileNodes.push(n);for(const c of n.content??[])walkFile(c);};walkFile(fileTask.get('content'));assert.ok(fileNodes.some(n=>n.type==='gap'&&n.attrs.answers?.length),'the answers are in the task');
 assert.match((await file.collection('taskNotes').doc(fileSaved.taskId).get()).get('text'),/Imported from/);assert.equal((await fileTask.ref.collection('private').get()).size,0);
 const fileMedia=fileNodes.find(n=>n.type==='picture').attrs.src;assert.match(fileMedia,/^media:import_/);assert.equal((await db.doc('users/'+uid+'/media/'+fileMedia.slice(6)).get()).get('data'),jpeg);
 modelOutput=importLesson(Object.entries(importElements).filter(([kind])=>kind.startsWith('ca-')).slice(0,1).map(([,element])=>element));
 const cards=await callFile({...base,requestId:'cards_into_file',scope:'task'}),cardsSaved=await callFile({action:'importCreate',requestId:'cards_into_file',scope:'task',reviewed:true,rebuilt:cards.rebuilt});
 const cardsNode=(await file.collection('tasks').doc(cardsSaved.taskId).get()).get('content').content.find(n=>n.type==='communicativeActivity');assert.ok(cardsNode?.content?.length,'an activity keeps its cards');
 // A worksheet with several exercises: as many tasks, added in order in one go, and the teacher can join two or start a new
 // one at a part first. Doing that again on the server gives the same tasks, so nothing is checked or paid for twice.
 const three=importLesson([]),[one]=three.tasks,line=n=>({instructions:'Step '+n+'.',blocks:[],definitions:[],structures:[],visuals:[],input:'',questions:[],inlineElements:[{...importElements.gap}]});
 modelOutput={...three,tasks:[{...one,stageId:'a',title:'Reading',instructions:'Read and answer.',subTasks:[line(1),line(2),line(3)]},{...one,stageId:'b',title:'Grammar',instructions:'Complete.',inlineElements:[{...importElements.gap}]},{...one,stageId:'c',title:'Speaking',instructions:'Finish.',inlineElements:[{...importElements.gap}]}]};
 await db.doc('aiAllowances/'+uid).set({limits:{materialImport:40}},{merge:true});
 const {splitInList,joinInList}=await import('../../functions/ai/task-scope.js');
 for(const [where,send] of [['class',d=>call({itemId:'existing',...d})],['file',callFile]]){
  const requestId='several_'+where,home=where==='class'?db.doc(`classes/${classId}/items/existing`):file,had=(await home.collection('tasks').get()).size,last=Math.max(...(await home.collection('tasks').get()).docs.map(t=>t.get('order')));
  const got=await send({...base,requestId,scope:'task'});assert.deepEqual(got.rebuilt.tasks.map(t=>t.title),['Reading','Grammar','Speaking']);
  const moves=[{split:[0,2]},{join:2}],moved={...got.rebuilt,tasks:joinInList(splitInList(got.rebuilt.tasks,0,2),2)},sentBefore=calls;
  const put=await send({action:'importCreate',requestId,scope:'task',reviewed:true,rebuilt:moved,moves});assert.equal(put.needsReview,undefined);assert.equal(calls,sentBefore,'moving parts asks nobody');
  assert.equal(put.taskIds.length,3);const rows=(await home.collection('tasks').orderBy('order').get()).docs;assert.equal(rows.length,had+3);assert.deepEqual(rows.slice(-3).map(t=>[t.id,t.get('order')]),put.taskIds.map((id,i)=>[id,last+1+i]));assert.equal(rows.at(-1).get('title'),'Speaking');
  assert.deepEqual((await send({action:'importCreate',requestId,scope:'task',reviewed:true,rebuilt:moved,moves})).taskIds,put.taskIds);
  // A word changed as well: that is checked against the source, as ever.
  const again='edited_'+where,second=await send({...base,requestId:again,scope:'task'}),edited={...second.rebuilt,tasks:joinInList(second.rebuilt.tasks,1)};edited.tasks[0].title='My own title';
  assert.equal((await send({action:'importCreate',requestId:again,scope:'task',reviewed:true,rebuilt:edited,moves:[{join:1}]})).needsReview,true);
 }
 await db.doc(`aiPilot/${uid}`).update({enabled:false});await assert.rejects(call({action:'rebuildStatus',requestId:'task'}));await assert.rejects(callFile({action:'rebuildStatus',requestId:'into_file'}),/can’t use the lesson assistant/);
 console.log('PASS: lesson, homework and self-practice (a request for an exam makes self-practice), blank optional instructions, rights enforcement, access checks, reviewed native output, private keys, atomic/idempotent saves, append-only task import, recovery and revoked access. All native response types, private advanced keys, scoped shared-tool IDs and missing-picture/setup visibility verified. Source-image reference edits, bounded correction, cached recovery, comparison verdict, private class-media copy and survival after temporary-source cleanup verified. Model and image calls stubbed.');
}finally{globalThis.fetch=oldFetch;await db.terminate();}
