import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import ts from 'typescript';
import { accessMediaScript, issueMediaQrGrantForTeacher, savedMediaMode } from '../functions/media/script-access.js';

if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('A disposable Firestore emulator is required.');
const projectId=process.env.GCLOUD_PROJECT || 'demo-ordinary-media-script-privacy';
const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync('firestore.rules','utf8')}});
const deps=createRequire(new URL('../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=deps('firebase-admin/app');
const {getFirestore}=deps('firebase-admin/firestore');
const app=initializeApp({projectId});
const admin=getFirestore(app);
const classId='script-class',itemId='lesson',mediaId='recording';
const teacherId='script-teacher',recipientId='script-recipient',learnerId='script-learner',outsiderId='script-outsider';
const teacher=env.authenticatedContext(teacherId,{email:'teacher@example.com'}).firestore();
const recipient=env.authenticatedContext(recipientId,{email:'recipient@example.com'}).firestore();
const learner=env.authenticatedContext(learnerId,{email:'learner@learners.lesson-lit.firebaseapp.com'}).firestore();
const visitor=env.unauthenticatedContext().firestore();
const auth=uid=>({uid,token:{}});
const input=(taskId,extra={})=>({classId,itemId,taskId,mediaId,...extra});
const node=mode=>({type:'doc',content:[{type:'media',attrs:{media:mediaId,scriptMode:mode}}]});
const script=[{t:0,e:2,text:'The answer is the blue lantern.'}];
const seedTask=async (taskId,mode,extra={})=>admin.doc(`classes/${classId}/items/${itemId}/tasks/${taskId}`).set({kind:'task',hidden:false,locked:false,content:node(mode),...extra});
const denies=async promise=>assert.rejects(promise,error=>error?.code==='permission-denied');

try{
  await env.withSecurityRulesDisabled(async context=>{
    const db=context.firestore();
    await setDoc(doc(db,'users',teacherId),{role:'teacher'});
    await setDoc(doc(db,'users',recipientId),{role:'teacher'});
    await setDoc(doc(db,'users',learnerId),{role:'learner',classId});
    await setDoc(doc(db,'classes',classId),{teacherId,status:'active'});
    await setDoc(doc(db,'classes',classId,'members',learnerId),{learnerId:'L1'});
    await setDoc(doc(db,'classes',classId,'items',itemId),{hidden:false,locked:false,type:'lesson'});
  });
  await Promise.all(['karaoke','button','none','after'].map(mode=>seedTask(mode,mode)));
  await seedTask('locked','karaoke',{locked:true});
  await seedTask('hidden-print','karaoke',{hidden:true});
  await admin.doc(`classes/${classId}/media/${mediaId}`).set({kind:'audio',title:'Recording',size:0,public:true,duration:2,parts:1});
  await admin.doc(`classes/${classId}/media/${mediaId}_p0`).set({part:0,data:'YXVkaW8=',size:5,public:true});
  await admin.doc(`classes/${classId}/mediaScripts/${mediaId}`).set({script,aiGenerated:false,updatedAt:Date.now()});
  const publicManifest=await assertSucceeds(getDoc(doc(learner,`classes/${classId}/media/${mediaId}`)));
  assert.equal(publicManifest.data().script,undefined,'learner-readable manifest has no script');
  assert.ok((await assertSucceeds(getDoc(doc(visitor,`classes/${classId}/media/${mediaId}_p0`)))).data().data,'unsigned QR still loads audio bytes');
  await assertFails(getDoc(doc(learner,`classes/${classId}/mediaScripts/${mediaId}`)));
  await assertFails(getDoc(doc(visitor,`classes/${classId}/mediaScripts/${mediaId}`)));
  assert.deepEqual((await assertSucceeds(getDoc(doc(teacher,`classes/${classId}/mediaScripts/${mediaId}`)))).data().script,script);
  await assertFails(setDoc(doc(teacher,`classes/${classId}/media/new-public`),{kind:'audio',size:0,public:true,script}));
  // Pause points: the class's teacher writes them, fifty at most; learners only read them.
  const points=n=>Array.from({length:n},(_,i)=>({t:i,name:`Marker ${i+1}`}));
  const paused=who=>doc(who,`classes/${classId}/media/paused`),sound={kind:'audio',size:0,public:true};
  await assertSucceeds(setDoc(paused(teacher),{...sound,pauses:points(50)}));
  await assertFails(setDoc(paused(teacher),{...sound,pauses:points(51)}));
  await assertFails(setDoc(doc(teacher,`classes/${classId}/media/paused-new`),{...sound,pauses:points(51)}));
  await assertFails(setDoc(paused(teacher),{...sound,pauses:'7 seconds'}));
  await assertFails(setDoc(paused(learner),{pauses:points(1)},{merge:true}));
  await assertFails(setDoc(paused(visitor),{pauses:points(1)},{merge:true}));
  assert.equal((await assertSucceeds(getDoc(paused(learner)))).data().pauses.length,50);
  await assertSucceeds(setDoc(paused(teacher),sound)); // none again, as every sound was before

  await denies(accessMediaScript(admin,null,input('karaoke')));
  await denies(accessMediaScript(admin,auth(outsiderId),input('karaoke')));
  await denies(accessMediaScript(admin,{uid:teacherId,token:{proxyBy:'administrator'}},input('karaoke')));
  await denies(issueMediaQrGrantForTeacher(admin,auth(outsiderId),input('karaoke')));
  assert.deepEqual((await accessMediaScript(admin,auth(learnerId),input('karaoke'))).script,script);
  assert.deepEqual((await accessMediaScript(admin,auth(learnerId),input('button'))).script,script);
  assert.deepEqual((await accessMediaScript(admin,auth(learnerId),input('none'))).script,[]);
  await denies(accessMediaScript(admin,auth(learnerId),input('locked')));
  assert.equal(savedMediaMode({type:'doc',content:[node('karaoke'),node('none')]},mediaId),'none','strictest duplicate placement wins');

  const now=Date.now();
  const started=await accessMediaScript(admin,auth(learnerId),input('after',{action:'start'}),now);
  assert.ok(started.session);
  assert.equal(started.waitMs,2000);
  await assertFails(getDoc(doc(learner,`mediaScriptSessions/${started.session}`)));
  assert.deepEqual((await accessMediaScript(admin,auth(learnerId),input('after',{session:started.session,scriptMode:'karaoke'}),now+100)).script,[],'a changed requested mode cannot bypass the delay');
  assert.deepEqual((await accessMediaScript(admin,auth(learnerId),input('after',{session:started.session}),now+2100)).script,script);
  await denies(accessMediaScript(admin,auth(outsiderId),input('after',{session:started.session}),now+2100));
  // A learner whose teachers keep the script on for them (classes/{c}/support) has it at once, hidden or after listening.
  const helps=on=>on?admin.doc(`classes/${classId}/support/L1`).set({script:true}):admin.doc(`classes/${classId}/support/L1`).delete();
  const asked=async task=>{const x=await accessMediaScript(admin,auth(learnerId),input(task));return [x.mode,x.script.length];};
  await admin.doc(`classes/${classId}/support/L2`).set({script:true}); // a classmate's changes nothing
  assert.deepEqual(await asked('none'),['none',0]);
  await helps(true);
  assert.deepEqual(await asked('none'),['button',1]); assert.deepEqual(await asked('after'),['button',1]); assert.deepEqual(await asked('karaoke'),['karaoke',1]);
  await denies(accessMediaScript(admin,auth(learnerId),input('locked')));
  // Not in a test until this learner has handed it in and its results are out, unless the teacher allows it there.
  const T=admin.doc(`classes/${classId}/items/${itemId}/tasks/none`),I=admin.doc(`classes/${classId}/items/${itemId}`),run=id=>admin.doc(`classes/${classId}/examRuns/${id}_${learnerId}`);
  await T.update({exam:{minutes:10}}); assert.deepEqual(await asked('none'),['none',0]);
  await T.update({exam:{minutes:10,scripts:true}}); assert.deepEqual(await asked('none'),['button',1]);
  await T.update({exam:{minutes:10,scripts:false},examReleased:true}); assert.deepEqual(await asked('none'),['none',0],'it can still be taken');
  await run('t_none').set({submittedMs:5,held:true}); assert.deepEqual(await asked('none'),['none',0],'opened again for this learner');
  await run('t_none').set({submittedMs:5}); assert.deepEqual(await asked('none'),['button',1]);
  const {FieldValue}=deps('firebase-admin/firestore'); await T.update({exam:FieldValue.delete(),examReleased:FieldValue.delete()});
  await I.update({type:'exam'}); assert.deepEqual(await asked('none'),['none',0]);
  await I.update({exam:{minutes:null,scripts:true}}); assert.deepEqual(await asked('none'),['button',1]);
  await I.update({type:'lesson',exam:FieldValue.delete()}); await helps(false); assert.deepEqual(await asked('none'),['none',0]);
  // A task that uses only a part of the recording gives out the script of that part, and waits only as long as the part.
  const long=[0,10,20,30].map((t,i)=>({t,text:`Line ${i+1}.`})), parted=(...parts)=>({type:'doc',content:parts.map(part=>({type:'media',attrs:{media:'talk',scriptMode:'after',part}}))}), said=x=>x.script.map(l=>l.text).join(' ');
  await admin.doc(`classes/${classId}/media/talk`).set({kind:'audio',title:'Talk',size:0,public:true,duration:40,parts:1});
  await admin.doc(`classes/${classId}/mediaScripts/talk`).set({script:long});
  await seedTask('parted','after',{content:parted({a:10,b:20},{a:30,b:38})});
  const talk=extra=>({classId,itemId,taskId:'parted',mediaId:'talk',...extra}), first=await accessMediaScript(admin,auth(learnerId),talk({action:'start',part:{a:10,b:20}}),now);
  assert.equal(first.waitMs,10000);
  assert.equal(said(await accessMediaScript(admin,auth(learnerId),talk({session:first.session,part:{a:10,b:20}}),now+10100)),'Line 2.');
  assert.equal(said(await accessMediaScript(admin,auth(learnerId),talk({session:first.session,part:{a:0,b:40}}),now+10100)),'Line 2. Line 4.','asking for more than the task has gives no more');
  assert.equal(said(await accessMediaScript(admin,auth(teacherId),talk({}),now)),'Line 1. Line 2. Line 3. Line 4.');

  const grant=(await issueMediaQrGrantForTeacher(admin,auth(teacherId),input('karaoke'))).grant;
  assert.ok(grant);
  await assertFails(getDoc(doc(learner,`mediaQrGrants/${grant}`)));
  assert.deepEqual((await accessMediaScript(admin,null,input('karaoke',{grant}))).script,script,'teacher-issued QR releases the saved visible mode');
  await denies(accessMediaScript(admin,null,input('button',{grant})));
  await admin.doc(`classes/${classId}/items/${itemId}/tasks/karaoke`).update({content:node('none')});
  assert.deepEqual((await accessMediaScript(admin,null,input('karaoke',{grant}))).script,[],'changing the task to Hidden revokes script access');
  await admin.doc(`classes/${classId}/items/${itemId}`).update({locked:true});
  const lockedGrant=(await issueMediaQrGrantForTeacher(admin,auth(teacherId),input('button'))).grant;
  assert.ok(lockedGrant,'a teacher can print a locked lesson before showing it');
  await denies(accessMediaScript(admin,null,input('button',{grant:lockedGrant})));
  await denies(accessMediaScript(admin,null,input('karaoke',{grant})));
  await admin.doc(`classes/${classId}/items/${itemId}`).update({locked:false});
  assert.deepEqual((await accessMediaScript(admin,null,input('button',{grant:lockedGrant}))).script,script,'the preprinted code releases its script after the lesson is unlocked');
  const hiddenGrant=(await issueMediaQrGrantForTeacher(admin,auth(teacherId),input('hidden-print'))).grant;
  assert.ok(hiddenGrant,'a teacher can print a hidden task before showing it');
  await denies(accessMediaScript(admin,null,input('hidden-print',{grant:hiddenGrant})));
  await admin.doc(`classes/${classId}/items/${itemId}/tasks/hidden-print`).update({hidden:false});
  assert.deepEqual((await accessMediaScript(admin,null,input('hidden-print',{grant:hiddenGrant}))).script,script,'a preprinted code becomes usable only when its task is shown');
  await admin.doc(`classes/${classId}/items/${itemId}/tasks/hidden-print`).update({hidden:true});
  await denies(accessMediaScript(admin,null,input('hidden-print',{grant:hiddenGrant})));
  await admin.doc(`classes/${classId}/members/${learnerId}`).delete();
  await denies(accessMediaScript(admin,auth(learnerId),input('button')));
  await admin.doc(`classes/${classId}/members/${learnerId}`).set({learnerId:'L1'});
  await admin.doc(`accounts/${learnerId}`).set({suspended:true});
  await denies(accessMediaScript(admin,auth(learnerId),input('button')));
  await admin.doc(`accounts/${learnerId}`).delete();

  const offlineSource=readFileSync('src/offline/scriptPolicy.ts','utf8');
  const compiled=ts.transpileModule(offlineSource,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
  const {offlineLearnerScript,offlineMediaModes}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
  assert.deepEqual(offlineLearnerScript('none',script),[],'offline Hidden payload contains no script');
  assert.deepEqual(offlineLearnerScript('after',script),[],'offline After payload contains no script before playback');
  assert.deepEqual(offlineLearnerScript('karaoke',script),script,'intentionally visible karaoke still works offline');
  assert.deepEqual(offlineLearnerScript('unexpected',script),[],'unknown offline modes fail closed');
  const mixed=offlineMediaModes([{content:node('karaoke')},{content:node('none')}],classId);
  assert.equal(mixed.get(`${classId}/${mediaId}`),'none','a Hidden placement keeps the same recording out of the whole offline payload');
  assert.deepEqual(offlineLearnerScript(mixed.get(`${classId}/${mediaId}`),script),[]);
  await admin.doc('shares/teacher-share').set({owner:teacherId,mode:'link',people:[],kind:'media',title:'Shared recording'});
  await admin.doc('shares/teacher-share/media/recording').set({kind:'audio',public:true,size:0,script});
  await assertFails(getDoc(doc(learner,'shares/teacher-share/media/recording')));
  await assertFails(getDoc(doc(visitor,'shares/teacher-share/media/recording')));
  assert.deepEqual((await assertSucceeds(getDoc(doc(teacher,'shares/teacher-share/media/recording')))).data().script,script,'teacher-to-teacher copies retain the editable transcript');
  assert.deepEqual((await assertSucceeds(getDoc(doc(recipient,'shares/teacher-share/media/recording')))).data().script,script,'a signed-in teacher can receive the shared transcript');

  const legacy=admin.doc(`classes/${classId}/media/legacy`);
  await legacy.set({kind:'link',size:0,public:true,script});
  const migrate=(...args)=>{
    const result=spawnSync(process.execPath,['scripts/migrate-class-media-scripts.mjs',...args],{env:{...process.env,GCLOUD_PROJECT:projectId},encoding:'utf8',timeout:30000});
    if(result.error)throw result.error;
    return {...JSON.parse(result.stdout),exitCode:result.status};
  };
  assert.equal(migrate().totals.legacyScripts,1);
  assert.deepEqual((await legacy.get()).get('script'),script,'dry run does not change production-shaped data');
  assert.equal(migrate('--apply','--expected-legacy-count=2').exitCode,1,'changed preflight count blocks migration');
  const applied=migrate('--apply','--expected-legacy-count=1');
  assert.equal(applied.exitCode,0);
  assert.equal(applied.totals.migrated,1);
  assert.equal((await legacy.get()).get('script'),undefined);
  assert.deepEqual((await admin.doc(`classes/${classId}/mediaScripts/legacy`).get()).get('script'),script);
  assert.equal(migrate().totals.legacyScripts,0,'migration is idempotent');
  const malformed=admin.doc(`classes/${classId}/media/legacy-malformed`);
  await malformed.set({kind:'link',public:true,size:0,script:'Old free-text transcript'});
  const invalid=migrate();
  assert.equal(invalid.exitCode,1);
  assert.equal(invalid.totals.invalidScripts,1,'unexpected legacy formats are counted, never discarded');
  assert.equal(migrate('--apply','--expected-legacy-count=1').exitCode,1,'unrecognized transcript blocks destructive migration');
  assert.equal((await malformed.get()).get('script'),'Old free-text transcript');
  console.log('Class scripts: anonymous and nonmember denial, QR audio and grant, delayed release, revocation, offline payload and migration passed.');
}finally{
  await admin.terminate();
  await deleteApp(app);
  await env.cleanup();
}
