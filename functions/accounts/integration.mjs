import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { requestDeletion, processDeletion } from './service.js';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
initializeApp({ projectId: 'demo-account-deletion' });
const db = getFirestore(), now = Math.floor(Date.now()/1000);
const login = uid => ({uid, token:{email:uid+'@example.com',email_verified:true,auth_time:now}});
const identitiesMap = new Map(['teacher','other','learner','trainee','admin','owner'].map(uid=>[uid,{uid,email:uid==='owner'?'ardanurioglu@gmail.com':uid+'@example.com'}]));
const deleted = [], realRemoved = [];
const identities = {getUser:async uid=>identitiesMap.get(uid),updateUser:async()=>{},revokeRefreshTokens:async()=>{},deleteUser:async uid=>{deleted.push(uid);identitiesMap.delete(uid);}};
const realKept = {};
const realtime = {ref:path=>({remove:async()=>realRemoved.push(path),get:async()=>({val:()=>realKept[path]??null}),transaction:async fn=>{realKept[path]=fn(realKept[path]??null)??realKept[path];}})};
for(const uid of ['teacher','other','trainee'])await db.doc('users/'+uid).set({role:'teacher'});
await db.doc('users/learner').set({role:'learner',classId:'owned'});
await db.doc('superAdmins/admin@example.com').set({});
for(const uid of ['teacher','other'])await db.doc('teacherNotes/'+uid).set({note:'Met in Leeds',by:'admin'}); // a super admin's note goes with the account, and only with it
await db.doc('classes/owned').set({teacherId:'teacher',classCode:'OWN'});
await db.doc('classes/owned/learners/l').set({authUid:'learner'});
await db.doc('classes/owned/learners/t').set({authUid:'trainee',teacherUid:'trainee'});
await db.doc('classes/owned/items/i/tasks/t/versions/v').set({content:'private'});
await db.doc('classCodes/OWN').set({teacherId:'teacher'});
await db.doc('classes/elsewhere').set({teacherId:'other',teacherIds:['other','teacher'],coTeachers:{teacher:{role:'co'}}});
await db.doc('classes/elsewhere/privateNotes/mine').set({uid:'teacher',text:'Mine'}); await db.doc('classes/elsewhere/privateNotes/theirs').set({uid:'other',text:'Theirs'});
await db.doc('sharedDocs/mine').set({owner:'teacher',docKey:'owned.doc'});
await db.doc('sharedDocs/theirs').set({owner:'other',docKey:'their-words'});
// A second record with the key of somebody else's document: its words stay when this one goes.
await db.doc('sharedDocs/second').set({owner:'teacher',docKey:'their-words'});
await db.doc('users/teacher/media/m').set({data:'bytes'});await db.doc('users/teacher/learning/elsewhere').set({learnerId:'l',learnerUid:'u'}); // a class they were a learner in
await db.doc('teachingCoach/teacher/conversations/c/turns/t').set({text:'private'});
// Lessons taught live: a hidden class with its code, and a run from before there was one.
await db.doc('classes/live').set({teacherId:'teacher',status:'session',classCode:'session-x',session:{fileId:'mine',code:'111111'}});
await db.doc('classes/live/learners/g').set({displayName:'Mia',authUid:'guest'});
await db.doc('users/guest').set({role:'learner',classId:'live'}); identitiesMap.set('guest',{uid:'guest'});
await db.doc('resourceLessonCodes/111111').set({classId:'live'});
await db.doc('resourceLessonRuns/old').set({owner:'teacher',code:'222222'});
await db.doc('resourceLessonRuns/old/participants/p').set({name:'Ken'});
await db.doc('resourceLessonCodes/222222').set({runId:'old'});
await db.doc('resourceLessonRuns/reused').set({owner:'teacher',code:'333333'});
await db.doc('resourceLessonCodes/333333').set({runId:'someone-else'});
await db.doc('resourceLessonRuns/theirs').set({owner:'other'});
const submit=(auth,uid='teacher',confirmation='DELETE')=>requestDeletion(db,identities,auth,{uid,confirmation});
await assert.rejects(submit(null));
await assert.rejects(submit(login('other')));
await assert.rejects(submit({...login('teacher'),token:{...login('teacher').token,proxyBy:'admin'}}));
await assert.rejects(submit({...login('teacher'),token:{...login('teacher').token,auth_time:now-600}}));
await assert.rejects(submit(login('teacher'),'teacher',''));
await assert.rejects(submit(login('admin'),'owner'));
await assert.rejects(submit(login('admin'),'admin'));
assert.equal((await db.doc('classes/owned').get()).exists,true);
await db.doc('orgs/o').set({adminEmails:['teacher@example.com'],teachers:{teacher:{}}});
await assert.rejects(submit(login('teacher')));
await db.doc('orgs/o').update({adminEmails:['teacher@example.com','other@example.com']});
assert.equal((await submit(login('teacher'))).accepted,true);
assert.equal((await db.doc('accounts/teacher').get()).get('suspended'),true);
// Inject an interruption; a new attempt must resume rather than report success.
await assert.rejects(processDeletion(db,{...identities,updateUser:async()=>{throw Error('transient');}},realtime,'teacher'));
assert.equal((await db.doc('accountDeletions/teacher').get()).get('status'),'pending');
const originalDelete = db.recursiveDelete.bind(db);
let interrupted = false;
db.recursiveDelete = async ref => {
 if(ref.path === 'classes/owned' && !interrupted){ interrupted=true; await ref.delete(); throw Error('interrupted after parent removal'); }
 return originalDelete(ref);
};
// The emails with news and tips: what this teacher was sent, and the secret in their links.
for(const u of ['teacher','other']){await db.doc(`ownEmails/e/people/${u}`).set({uid:u});await db.doc(`emailNews/${u}`).set({key:'k'})}await db.doc('ownEmails/e').set({name:'News'});
await assert.rejects(processDeletion(db,identities,realtime,'teacher'));
assert.equal((await db.doc('classes/owned').get()).exists,false);
assert.equal((await db.doc('classes/owned/items/i/tasks/t/versions/v').get()).exists,true);
await processDeletion(db,identities,realtime,'teacher');
for(const [u,there] of [['teacher',false],['other',true]])assert.deepEqual([(await db.doc(`ownEmails/e/people/${u}`).get()).exists,(await db.doc(`emailNews/${u}`).get()).exists],[there,there]);
assert.equal((await db.doc('accountDeletions/teacher').get()).get('status'),'complete');
assert.deepEqual(deleted.sort(),['guest','learner','teacher']);
for(const path of ['teacherNotes/teacher','classes/live','classes/live/learners/g','users/guest','resourceLessonCodes/111111','resourceLessonRuns/old','resourceLessonRuns/old/participants/p','resourceLessonCodes/222222','resourceLessonRuns/reused','users/teacher','users/teacher/media/m','users/teacher/learning/elsewhere','classes/owned','classes/owned/items/i/tasks/t/versions/v','classCodes/OWN','sharedDocs/mine','teachingCoach/teacher/conversations/c/turns/t'])assert.equal((await db.doc(path).get()).exists,false,path);
for(const path of ['teacherNotes/other','resourceLessonCodes/333333','resourceLessonRuns/theirs','users/trainee','users/other','classes/elsewhere','sharedDocs/theirs'])assert.equal((await db.doc(path).get()).exists,true,path);
assert.equal((await db.doc('classes/elsewhere').get()).get('coTeachers.teacher'),undefined);
assert.deepEqual([(await db.doc('classes/elsewhere/privateNotes/mine').get()).exists,(await db.doc('classes/elsewhere/privateNotes/theirs').get()).exists],[false,true]);
assert.deepEqual((await db.doc('orgs/o').get()).get('adminEmails'),['other@example.com']);
assert.ok(realRemoved.includes('collab/owned_doc'));
assert.equal(realRemoved.includes('collab/their-words'),false);
await processDeletion(db,identities,realtime,'teacher');
for(const [u,there] of [['teacher',false],['other',true]])assert.deepEqual([(await db.doc(`ownEmails/e/people/${u}`).get()).exists,(await db.doc(`emailNews/${u}`).get()).exists],[there,there]);
assert.equal(deleted.length,3);
await assert.rejects(submit(login('admin'),'other'));
await db.doc('orgs/o').update({adminEmails:['other@example.com','admin@example.com']});
assert.equal((await submit(login('admin'),'other')).accepted,true);
console.log('PASS: real Firestore cleanup and retry; simulated Auth/Realtime adapters; self/admin access, stale sign-in, preview, owner/super-admin protection, organisation admin guard, recursive cleanup, retained unrelated classes and training teachers.');
