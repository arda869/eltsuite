// The server works out how an activity is done from the task's Interaction and grouping, and starts it by
// itself in a lesson taught live. Run in the communicative emulator (firebase.communicative.json, port 8097).
import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {build} from 'esbuild';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8097')throw Error('Use the disposable communicative emulator on port 8097.');
const require=createRequire(new URL('../functions/package.json',import.meta.url));const {initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore,FieldValue}=require('firebase-admin/firestore');
const {runCommunicativeActivity:run}=await import('../functions/communicative/service.js');
const bundle=await build({entryPoints:['test/communicative-fixtures.ts'],bundle:true,write:false,format:'esm',platform:'node'});const {communicativeFixture}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const app=initializeApp({projectId:'demo-communicative-interaction'}),db=getFirestore(app),teacher={uid:'teacher',token:{}};
const root=db.doc('classes/ways'),item=root.collection('items').doc('lesson'),names={a:'Amina',b:'Ben',c:'Chen',d:'Dara'},auth=uid=>({uid,token:{}});
let checks=0,n=0;const check=label=>{checks++;console.log('PASS',label);};
// A fresh task for each case, holding one activity; `task` is the task's own record (its Interaction, grouping, hidden).
async function make(kind,task={},edit=()=>{}){const node=communicativeFixture(kind);edit(node);const taskId='task'+(++n),ref=item.collection('tasks').doc(taskId);await ref.set({hidden:false,locked:false,...task});await ref.collection('private').doc('activities').set({nodes:{[node.attrs.id]:node}});return {classId:'ways',itemId:'lesson',taskId,activityId:node.attrs.id,ref};}
const call=(d,actor,extra)=>{const {ref,...ids}=d;return run(db,actor,{...ids,...extra});};
const runOf=d=>root.collection('activities').doc(`${d.taskId}_${d.activityId}`);
const rooms=async d=>(await runOf(d).collection('rooms').get()).docs.map(s=>({id:s.id,...s.data()}));
const view=async(d,uid)=>(await runOf(d).collection('views').doc(uid).get()).data();
try{
 await root.set({teacherId:'teacher',coTeachers:{}});await item.set({type:'lesson',hidden:false,locked:false});
 for(const [id,name] of Object.entries(names)){await root.collection('members').doc(id).set({learnerId:'l'+id});await root.collection('learners').doc('l'+id).set({authUid:id,displayName:name});}
 await root.collection('groupSets').doc('tables').set({name:'Tables',groups:[{id:'t1',name:'Table 1',members:['la','lb']},{id:'t2',name:'Table 2',members:['lc','ld']}],createdAt:FieldValue.serverTimestamp()});
 await root.collection('groupSets').doc('other').set({name:'Other',groups:[{id:'o1',name:'Everyone',members:['la','lb','lc','ld']}],createdAt:FieldValue.serverTimestamp()});
 await root.collection('live').doc('state').set({groupSetId:'other'});

 // No Start step: the first learner to open the task starts it for the class.
 const board=await make('board',{interaction:'groups',grouping:'tables'});
 assert.equal((await runOf(board).get()).exists,false);
 assert.deepEqual(await call(board,auth('a'),{op:'open'}),{started:true,auto:true});
 let made=await rooms(board);
 assert.deepEqual(made.map(r=>[r.id,r.name,r.state.people.map(p=>p.id)]),[['t1','Table 1',['a','b']],['t2','Table 2',['c','d']]]);
 assert.ok(made.every(r=>r.state.phase==='running'&&r.config.settings.mode==='groups'&&r.config.settings.way==='groups'));
 assert.equal((await view(board,'c')).roomId,'t2');
 check('A board game starts when the first learner opens it, in the groups of the task’s grouping (not the Teach live one)');
 const seq=made[0].state.seq;await call(board,auth('b'),{op:'open'});await call(board,teacher,{op:'open'});
 assert.equal((await rooms(board))[0].state.seq,seq);check('Opening a running activity again changes nothing: later learners and the teacher join the same run');

 const bingo=await make('bingo',{interaction:'own'});await call(bingo,teacher,{op:'open'});made=await rooms(bingo);
 assert.equal(made.length,1);assert.equal(made[0].id,'class');assert.deepEqual(Object.keys(made[0].state.cards).sort(),['a','b','c','d']);
 assert.equal(new Set(Object.values(made[0].state.cards).map(card=>card.join('|'))).size,4);assert.equal(made[0].config.settings.way,'own');
 check('Bingo is on their own in one room: every learner has a card of their own and the teacher calls for all');

 for(const [interaction,ids] of [['own',['solo-la','solo-lb','solo-lc','solo-ld']],['groups',['t1','t2']],['class',['class']]]){
  const hangman=await make('hangman',{interaction,grouping:'tables'},node=>{node.attrs.id='hangman-'+interaction;});await call(hangman,auth('d'),{op:'open'});
  assert.deepEqual((await rooms(hangman)).map(r=>r.id).sort(),[...ids].sort(),interaction);
 }
 check('Hangman is done all three ways: a room a learner, a room a group, one room for the class');

 // A saved way the kind can't be done falls back; an older lesson with only its own mode keeps it.
 const soloBoard=await make('board',{interaction:'own'},node=>{node.attrs.settings.mode='class';});await call(soloBoard,auth('a'),{op:'open'});
 assert.deepEqual((await rooms(soloBoard)).map(r=>r.id),['class']);
 const lostBoard=await make('board',{interaction:'own',grouping:'tables'},node=>{node.attrs.settings.mode='individual';});await call(lostBoard,auth('a'),{op:'open'});
 assert.deepEqual((await rooms(lostBoard)).map(r=>r.id),['t1','t2']);
 check('A way a board game can’t be done falls back: to what the activity saved, else to the way it starts with');
 const old=await make('strips',{},node=>{node.attrs.settings.mode='individual';});await call(old,auth('a'),{op:'open'});
 assert.equal((await rooms(old)).length,4);assert.ok((await rooms(old)).every(r=>r.config.settings.mode==='individual'));
 const oldGroups=await make('survey',{},node=>{node.attrs.settings.mode='groups';});await call(oldGroups,auth('a'),{op:'open'});
 assert.deepEqual((await rooms(oldGroups)).map(r=>r.id),['o1']);
 check('A lesson saved before this runs as it did: its own mode, and the Teach live grouping when the task has none');

 // A hidden task is the hold-back: a learner cannot start it, the teacher can, and unhiding lets learners in.
 const held=await make('survey',{hidden:true});
 await assert.rejects(()=>call(held,auth('a'),{op:'open'}),/not available/);assert.equal((await runOf(held).get()).exists,false);
 await held.ref.update({hidden:false,locked:true});await assert.rejects(()=>call(held,auth('a'),{op:'open'}),/not available/);
 await held.ref.update({locked:false});assert.deepEqual(await call(held,auth('a'),{op:'open'}),{started:true,auto:true});
 check('A hidden or locked task does not start for a learner; it starts once the teacher shows it');
 await assert.rejects(()=>call(board,{uid:'stranger',token:{}},{op:'open'}),/not available/);
 const exam=await make('survey',{exam:true});await assert.rejects(()=>call(exam,auth('a'),{op:'open'}),/not available/);
 check('Someone outside the class, and a learner in an exam task, cannot start an activity');

 // No grouping at all: random pairs, made on the spot, kept as a class grouping and as the task's own.
 await root.collection('live').doc('state').set({groupSetId:null});
 const pairs=await make('spot');await call(pairs,auth('b'),{op:'open'});made=await rooms(pairs);
 assert.equal(made.length,2);assert.deepEqual(made.flatMap(r=>r.state.people.map(p=>p.id)).sort(),['a','b','c','d']);assert.ok(made.every(r=>r.state.people.length===2));
 const groupingId=(await pairs.ref.get()).get('grouping'),saved=await root.collection('groupSets').doc(groupingId).get();
 assert.equal(saved.get('name'),'Pairs');assert.ok(saved.get('createdAt'));assert.deepEqual(saved.get('groups').map(g=>g.id),['pair1','pair2']);
 assert.deepEqual(saved.get('groups').flatMap(g=>g.members).sort(),['la','lb','lc','ld']);assert.equal((await runOf(pairs).get()).get('autoPairs'),true);
 await call(pairs,teacher,{op:'prepare',replace:true});assert.deepEqual((await rooms(pairs)).map(r=>r.state.people.map(p=>p.id).sort()),made.map(r=>r.state.people.map(p=>p.id).sort()));
 check('With no grouping an activity in pairs still starts: random pairs, saved as the class’s “Pairs” and as the task’s grouping, kept on Restart');
 // Only the learners in the lesson now are paired; the next one to arrive is the odd one out, and after that
 // a late learner opens a new pair and the next one joins them there. A pair never grows past three.
 for(const id of ['a','b','c'])await root.collection('presence').doc(id).set({itemId:'lesson',learnerId:'l'+id,at:FieldValue.serverTimestamp()});
 const here=await make('spot',{},node=>{node.attrs.id='spot-here';});await call(here,auth('a'),{op:'open'},Date.now()+1000);made=await rooms(here);
 assert.deepEqual(made.map(r=>r.state.people.length),[3]);assert.equal((await view(here,'d')).pending,true);
 const pairBefore=JSON.stringify(made[0].state);await call(here,auth('d'),{op:'open'});made=await rooms(here);assert.deepEqual(made.map(r=>[r.id,r.name,r.state.people.map(p=>p.id).sort()]),[['pair1','Pair 1',['a','b','c']],['pair2','Pair 2',['d']]]);assert.equal(JSON.stringify(made[0].state),pairBefore,'the pair already working is untouched');assert.equal((await view(here,'d')).roomId,'pair2');
 assert.deepEqual((await root.collection('groupSets').doc((await here.ref.get()).get('grouping')).get()).get('groups').map(g=>[...g.members].sort()),[['la','lb','lc'],['ld']]);assert.equal((await call(here,teacher,{op:'regroup'})).regrouped,false);
 check('Pairs on the spot are made from the learners present; after a pair of three a later learner opens a new pair, which is added to the grouping');

 // Later learners in the other layouts, and with the teacher's own grouping.
 await root.collection('members').doc('e').set({learnerId:'le'});await root.collection('learners').doc('le').set({authUid:'e',displayName:'Eda'});
 await call(bingo,auth('e'),{op:'open'});assert.ok((await rooms(bingo))[0].state.cards.e);
 const own=await make('strips',{interaction:'own'},node=>{node.attrs.id='strips-own';});await root.collection('learners').doc('le').delete();await call(own,auth('a'),{op:'open'});await root.collection('learners').doc('le').set({authUid:'e',displayName:'Eda'});
 await call(own,auth('e'),{op:'open'});assert.equal((await view(own,'e')).roomId,'solo-le');
 const later=await make('board',{interaction:'groups',grouping:'tables'},node=>{node.attrs.id='board-later';});await call(later,teacher,{op:'open'});assert.equal((await view(later,'e')).pending,true);
 await call(board,auth('e'),{op:'open'});assert.equal((await view(board,'e')).roomId,'t1');assert.deepEqual((await rooms(board)).map(r=>r.state.people.length),[3,2]);
 assert.deepEqual((await root.collection('groupSets').doc('tables').get()).get('groups')[0].members,['la','lb'],'the teacher’s own groups stay as they made them');
 await root.collection('groupSets').doc('tables').update({groups:[{id:'t1',name:'Table 1',members:['la','lb']},{id:'t2',name:'Table 2',members:['lc','ld','le']}]});
 await call(later,auth('e'),{op:'open'});assert.equal((await view(later,'e')).roomId,'t2');
 check('A learner who joins late gets their card, their own room or their group’s room; with no group in the teacher’s grouping they join the smallest, so nobody waits');

 // Partners who haven't come: whoever is here plays with somebody who is here, as long as nobody has played.
 await root.collection('groupSets').doc('tables').update({groups:[{id:'t1',name:'Table 1',members:['la','lb']},{id:'t2',name:'Table 2',members:['lc','ld']},{id:'t3',name:'Table 3',members:['le']}]});
 const present=async(...ids)=>{for(const id of ['a','b','c','d','e'])if(ids.includes(id))await root.collection('presence').doc(id).set({itemId:'lesson',learnerId:'l'+id,at:FieldValue.serverTimestamp()});else await root.collection('presence').doc(id).delete();};
 const seats=async d=>(await rooms(d)).map(r=>[r.id,r.state.people.map(p=>p.id).sort()]);
 await present();const alone=await make('spot',{grouping:'tables'},node=>{node.attrs.id='spot-alone';});await call(alone,teacher,{op:'open'});
 await present('a');await call(alone,auth('a'),{op:'open'});assert.deepEqual(await seats(alone),[['t1',['a','b']],['t2',['c','d']],['t3',['e']]],'nobody else is here yet');
 await present('a','c');await call(alone,auth('c'),{op:'open'});assert.deepEqual(await seats(alone),[['t1',['a','c']],['t2',['b','d']],['t3',['e']]]);
 assert.equal((await view(alone,'a')).roomId,'t1');assert.equal((await view(alone,'c')).roomId,'t1');assert.equal((await view(alone,'b')).roomId,'t2');assert.equal((await call(alone,teacher,{op:'regroup'})).regrouped,false,'the teacher is not told that anything changed');
 await present('a','c','e');await call(alone,auth('e'),{op:'open'});assert.deepEqual(await seats(alone),[['t1',['a','c','e']],['t2',['b','d']]],'a learner alone makes a pair a three');
 check('In the teacher’s own groups, learners whose partners aren’t here play with each other, and one left alone joins a pair');
 const begun=await make('board',{grouping:'tables',interaction:'groups'},node=>{node.attrs.id='board-begun';});await present('a','b','c');await call(begun,auth('a'),{op:'open'});
 let table=(await rooms(begun)).find(r=>r.id==='t2');await call(begun,teacher,{op:'command',roomId:'t2',expectedSeq:table.state.seq,command:{type:'roll'}});
 await call(begun,auth('c'),{op:'open'});assert.deepEqual((await seats(begun))[1],['t2',['c','d']],'a game that has begun is left alone');
 await call(begun,auth('a'),{op:'open'});assert.deepEqual((await seats(begun))[0],['t1',['a','b']]);
 check('A game somebody has played, and a pair that is all here, stay as they are');
 await assert.rejects(()=>call(begun,auth('c'),{op:'seat',learnerUid:'c'}),/not available/);
 assert.deepEqual(await call(begun,teacher,{op:'seat',learnerUid:'c'}),{seated:true});assert.deepEqual(await seats(begun),[['t1',['a','b','c']],['t2',['d']],['t3',['e']]]);assert.equal((await view(begun,'c')).roomId,'t1');
 assert.deepEqual(await call(begun,teacher,{op:'seat',learnerUid:'a'}),{seated:false},'a learner with company stays');
 check('When a partner has gone from a game that has begun, the teacher’s button puts the learner with others who are here');
 await present('a','b','c');

 // Teams in a game played as a class come from the task's grouping; a learner in no team scores alone.
 const teams=await make('taboo',{interaction:'class',grouping:'tables'},node=>{node.attrs.settings.teamScoring=true;});await root.collection('groupSets').doc('tables').update({groups:[{id:'t1',name:'Table 1',members:['la','lb']},{id:'t2',name:'Table 2',members:['lc','ld']}]});
 await call(teams,teacher,{op:'open'});made=await rooms(teams);assert.deepEqual(made[0].state.people.map(p=>p.teamId??null),['t1','t1','t2','t2',null]);assert.equal(made[0].config.settings.teamNames.t2,'Table 2');
 const noTeams=await make('taboo',{interaction:'groups',grouping:'tables'},node=>{node.attrs.id='taboo-groups';node.attrs.settings.teamScoring=true;});await call(noTeams,teacher,{op:'open'});
 assert.ok((await rooms(noTeams)).every(r=>r.config.settings.teamScoring===false&&r.state.people.every(p=>!p.teamId)));
 check('Teams are the task’s groups when the class plays one game; in pairs or groups there are no teams inside a group');

 // A maze, a logic grid and a form: on their own in one room, or in the task's groups, each learner's work their own.
 for(const kind of ['languageMaze','logicGrid','formFill']){
  const own=await make(kind,{},node=>{node.attrs.id='own-'+kind;});await call(own,auth('a'),{op:'open'});made=await rooms(own);
  assert.deepEqual(made.map(r=>[r.id,r.config.settings.way,r.state.people.length]),[['class','own',5]],kind);
  const grouped=await make(kind,{interaction:'groups',grouping:'tables'},node=>{node.attrs.id='groups-'+kind;});await call(grouped,auth('a'),{op:'open'});made=await rooms(grouped);
  assert.deepEqual(made.map(r=>[r.id,r.config.settings.way,r.state.people.map(p=>p.id)]),[['t1','groups',['a','b']],['t2','groups',['c','d']]],kind);
  assert.deepEqual((await view(grouped,'a')).state.people.map(p=>p.name),['Amina','Ben'],kind);
 }
 check('A maze, a logic grid and a form start on their own in one room, and in the task’s groups when it says pairs or groups; a learner sees who is in their group');
 let gridRoom;const grid=await make('logicGrid',{interaction:'groups',grouping:'tables'},node=>{node.attrs.id='grid-same';});await call(grid,auth('a'),{op:'open'});gridRoom=(await rooms(grid))[0];
 await call(grid,auth('a'),{op:'command',roomId:'t1',expectedSeq:gridRoom.state.seq,command:{type:'logicMark',row:0,col:0}});gridRoom=(await rooms(grid))[0];
 assert.deepEqual(gridRoom.state.logicMarks,{a:{'0:0':'x'}});assert.deepEqual((await view(grid,'a')).state.logicMarks,{a:{'0:0':'x'}});assert.deepEqual((await view(grid,'b')).state.logicMarks,{});
 await assert.rejects(()=>call(grid,auth('c'),{op:'command',roomId:'t1',expectedSeq:gridRoom.state.seq,command:{type:'logicMark',row:0,col:1}}));
 check('In a group with the same version each learner keeps a grid of their own: a partner’s marks never reach them, and another group cannot write there');
 // Different versions: each version is a task only its learners have. Amina and Chen have A, Ben and Dara have B.
 const mark=(node,word)=>{node.attrs.instruction=word+' version';};
 const versionA=await make('logicGrid',{interaction:'groups',grouping:'tables',restricted:true,allowed:['la','lc']},node=>{node.attrs.id='grid-a';mark(node,'ALPHA');});
 const versionB=await make('logicGrid',{interaction:'groups',grouping:'tables',restricted:true,allowed:['lb','ld']},node=>{node.attrs.id='grid-b';mark(node,'BRAVO');});
 await call(versionA,auth('a'),{op:'open'});await call(versionB,auth('b'),{op:'open'});
 await assert.rejects(()=>call(versionA,auth('b'),{op:'open'}),/not available/);await assert.rejects(()=>call(versionB,auth('a'),{op:'open'}),/not available/);
 made=await rooms(versionA);assert.deepEqual(made.map(r=>[r.id,r.state.people.map(p=>p.id)]),[['t1',['a']],['t2',['c']]]);
 assert.deepEqual((await rooms(versionB)).map(r=>[r.id,r.state.people.map(p=>p.id)]),[['t1',['b']],['t2',['d']]]);
 const seen=async(d,uid)=>JSON.stringify((await view(d,uid))??null);
 assert.match(await seen(versionA,'a'),/ALPHA/);assert.match(await seen(versionB,'b'),/BRAVO/);
 for(const uid of ['b','d'])assert.equal(await seen(versionA,uid),'null');for(const uid of ['a','c'])assert.equal(await seen(versionB,uid),'null');
 const every=[];for(const d of [versionA,versionB])for(const s of (await runOf(d).collection('views').get()).docs)every.push([d===versionA?'A':'B',s.id,JSON.stringify(s.data())]);
 for(const [version,uid,text] of every){assert.ok(!text.includes(version==='A'?'BRAVO':'ALPHA'));assert.ok((version==='A'?['a','c']:['b','d']).includes(uid),uid+' was given version '+version);}
 gridRoom=(await rooms(versionA))[0];await assert.rejects(()=>call(versionA,auth('b'),{op:'command',roomId:'t1',expectedSeq:gridRoom.state.seq,command:{type:'logicMark',row:0,col:0}}),/not available/);
 check('With a different version each, a learner is given only their own version: no view of another version is written for them, and they cannot open or answer it');

 // Homework and practice keep the teacher's Start; nothing starts by itself there.
 await item.update({type:'homework'});const home=await make('survey');
 assert.deepEqual(await call(home,auth('a'),{op:'open'}),{started:false,auto:false});assert.deepEqual(await call(home,teacher,{op:'open'}),{started:false,auto:false});assert.equal((await runOf(home).get()).exists,false);
 await assert.rejects(()=>call(home,auth('a'),{op:'prepare'}),/not available/);await call(home,teacher,{op:'prepare'});assert.equal((await rooms(home)).length,1);
 assert.deepEqual(await call(home,auth('a'),{op:'open'}),{started:true,auto:false});
 // A timer is a tool with nothing shared to hold back, and the teacher's own timer has no Start: in self-practice
 // it starts for the first learner who opens it, where every other activity still waits for the teacher.
 const clock=await make('speaking');
 assert.deepEqual(await call(clock,auth('a'),{op:'open'}),{started:true,auto:true});assert.equal((await runOf(clock).get()).exists,true);
 assert.equal((await view(clock,'a')).config.kind,'speaking');
 assert.deepEqual(await call(clock,auth('b'),{op:'open'}),{started:true,auto:false});assert.equal((await view(clock,'b')).config.kind,'speaking');
 const still=await make('survey');assert.deepEqual(await call(still,auth('a'),{op:'open'}),{started:false,auto:false});assert.equal((await runOf(still).get()).exists,false);
 await item.update({type:'practice'});const drill=await make('speaking');assert.deepEqual(await call(drill,auth('c'),{op:'open'}),{started:true,auto:true});
 check('A timer in self-practice starts for the learner who opens it; other activities there still wait for the teacher');
 await item.update({type:'lesson'});
 check('Outside a lesson taught live nothing starts by itself: the teacher starts it, as before');

 // The teacher changes the turn order while the game runs.
 const turns=await make('board',{interaction:'class'},node=>{node.attrs.id='board-turns';});await call(turns,teacher,{op:'open'});let room=(await rooms(turns))[0];
 assert.deepEqual(room.state.people.map(p=>p.id),['a','b','c','d','e']);
 await call(turns,teacher,{op:'command',roomId:'class',expectedSeq:room.state.seq,command:{type:'turnOrder',ids:['e','d','c','b','a']}});room=(await rooms(turns))[0];
 assert.deepEqual(room.state.people.map(p=>p.id),['e','d','c','b','a']);assert.equal(room.state.people[room.state.turn].id,'a');
 await assert.rejects(()=>call(turns,auth('a'),{op:'command',roomId:'class',expectedSeq:room.state.seq,command:{type:'turnOrder',ids:['a','b','c','d','e']}}),/teacher/i);
 check('The turn order starts as the class list and the teacher changes it while the game runs; a learner cannot');
 // The teacher changes the Interaction or the groups after the activity has started by itself.
 const moved=await make('board',{interaction:'class'},node=>{node.attrs.id='board-moved';});await call(moved,auth('a'),{op:'open'});
 assert.deepEqual((await rooms(moved)).map(r=>r.id),['class']);
 await assert.rejects(()=>call(moved,auth('a'),{op:'regroup'}),/teacher|not available|permission/i);
 assert.deepEqual(await call(moved,teacher,{op:'regroup'}),{regrouped:false,same:true});
 await moved.ref.update({interaction:'groups',grouping:'tables'});
 assert.deepEqual(await call(moved,teacher,{op:'regroup'}),{regrouped:true});
 assert.deepEqual((await rooms(moved)).map(r=>[r.id,r.state.people.map(p=>p.id)]),[['t1',['a','b']],['t2',['c','d']]]);assert.equal((await view(moved,'c')).roomId,'t2');
 await root.collection('groupSets').doc('tables').update({groups:[{id:'t1',name:'Table 1',members:['la','lc']},{id:'t2',name:'Table 2',members:['lb','ld']}]});
 assert.deepEqual(await call(moved,teacher,{op:'regroup'}),{regrouped:true});
 assert.deepEqual((await rooms(moved)).map(r=>[r.id,r.state.people.map(p=>p.id)]),[['t1',['a','c']],['t2',['b','d']]]);
 // A learner who joins late is not a move: the groups still follow the teacher.
 await root.collection('groupSets').doc('tables').update({groups:[{id:'t1',name:'Table 1',members:['la','lc','le']},{id:'t2',name:'Table 2',members:['lb','ld']}]});
 await call(moved,auth('e'),{op:'open'});assert.equal((await view(moved,'e')).roomId,'t1');
 await moved.ref.update({interaction:'class'});assert.deepEqual(await call(moved,teacher,{op:'regroup'}),{regrouped:true});
 assert.deepEqual((await rooms(moved)).map(r=>r.id),['class']);
 check('While nobody has played, the activity regroups by itself when the teacher changes the Interaction or the groups');
 let played=(await rooms(moved))[0];const first=played.state.people[played.state.turn%played.state.people.length].id;
 await call(moved,auth(first),{op:'command',roomId:'class',expectedSeq:played.state.seq,command:{type:'roll',die:0}});played=(await rooms(moved))[0];
 await moved.ref.update({interaction:'groups',grouping:'tables'});
 assert.deepEqual(await call(moved,teacher,{op:'regroup'}),{regrouped:false,played:true});
 assert.deepEqual((await rooms(moved)).map(r=>[r.id,r.state.seq]),[['class',played.state.seq]]);assert.deepEqual((await rooms(moved))[0].state.positions,played.state.positions);
 await call(moved,teacher,{op:'prepare',replace:true});
 assert.deepEqual((await rooms(moved)).map(r=>r.id),['t1','t2']);assert.ok((await rooms(moved)).every(r=>Object.values(r.state.positions).every(x=>x===0)));
 assert.deepEqual(await call(moved,teacher,{op:'regroup'}),{regrouped:false,same:true});
 check('Once someone has played the game is kept; the teacher restarts it with the new groups, which clears the answers so far');
 // A run saved before runs kept what they were made from (no `basis`, no `startSeqs`): opening it again says
 // nothing has changed, offers no restart and leaves the rooms, the answers and the views exactly as they were,
 // whatever the task's Interaction says now.
 const legacy=await make('board',{interaction:'class'},node=>{node.attrs.id='board-old';});await call(legacy,auth('a'),{op:'open'});
 let kept=(await rooms(legacy))[0];const mover=kept.state.people[kept.state.turn%kept.state.people.length].id;
 await call(legacy,auth(mover),{op:'command',roomId:'class',expectedSeq:kept.state.seq,command:{type:'roll',die:0}});
 await runOf(legacy).update({basis:FieldValue.delete(),startSeqs:FieldValue.delete()});
 const before=JSON.stringify(await rooms(legacy)),viewBefore=JSON.stringify(await view(legacy,'a')),metaBefore=JSON.stringify((await runOf(legacy).get()).data());
 assert.deepEqual(await call(legacy,teacher,{op:'regroup'}),{regrouped:false,same:true});
 await legacy.ref.update({interaction:'groups',grouping:'tables'});
 assert.deepEqual(await call(legacy,teacher,{op:'regroup'}),{regrouped:false,same:true});
 assert.equal(JSON.stringify(await rooms(legacy)),before);assert.equal(JSON.stringify(await view(legacy,'a')),viewBefore);assert.equal(JSON.stringify((await runOf(legacy).get()).data()),metaBefore);
 assert.deepEqual(await call(legacy,auth('b'),{op:'open'}),{started:true,auto:true});assert.equal((await view(legacy,'b')).roomId,'class');
 assert.equal(JSON.stringify((await rooms(legacy))[0].state.positions),JSON.stringify(JSON.parse(before)[0].state.positions));
 check('A run started before this release carries on untouched: no notice that the groups changed, nothing cleared, and learners can still open it and play');
 console.log(`${checks} Interaction and auto-start checks passed against real Firestore transactions.`);
}finally{await db.recursiveDelete(root);await deleteApp(app);}
