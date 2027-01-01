// Emulator + mock provider: no paid generation and no production writes.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Firestore emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
initializeApp({projectId:'demo-ai-access'});
process.env.ELT_AI_ENABLED='true';process.env.ELT_AI_MODEL='gpt-6.1-sol';process.env.OPENAI_API_KEY='test-only';
const {lessonAssistant}=await import('../../functions/ai/assistant.js');
const db=getFirestore(),uid='tools-teacher',classId='tools-class',itemId='lesson';
await db.doc('users/'+uid).set({role:'teacher'});await db.doc('accounts/'+uid).set({});await db.doc('aiAgreements/'+uid).set({answer:'yes'});await db.doc('aiPilot/'+uid).set({enabled:true});
// This combined regression suite intentionally exercises more than the default daily allowance.
await db.doc('aiAllowances/'+uid).set({limits:{lessonActivities:100}});
await db.doc('classes/'+classId).set({teacherId:uid,level:'A2'});
const item=db.doc(`classes/${classId}/items/${itemId}`);await item.set({title:'Yesterday',type:'lesson',taskCount:1});
const source=item.collection('tasks').doc('first');const content={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Yesterday I '},{type:'gap',attrs:{id:'missing',answers:[]}},{type:'text',text:' to the park.'}]},{type:'paragraph',content:[{type:'gap',attrs:{id:'kept',answers:[]}}]}]};
await source.set({kind:'task',title:'Complete',instructions:'Complete the sentence.',content,order:0,hidden:false,locked:false});await source.collection('private').doc('key').set({missing:{kind:'gap',answers:[]},kept:{kind:'gap',answers:['already correct']}});
const call=data=>lessonAssistant.run({auth:{uid,token:{}},data:{classId,itemId,taskId:'first',direction:'',step:'generate',mode:'answers',...data}});
let capturedInput,answerWith=null;let calls=0;const fetchOriginal=globalThis.fetch;
const body={blocks:[],definitions:[],structures:[],subTasks:[],visuals:[],input:'Yesterday we visited a park.',questions:[{format:'choice',acceptedAnswers:[],prompt:'Yesterday I ___ to the park.',options:['went','go'],answer:'went',explanation:'Yesterday is in the past.'}]};
const activity={stageId:'tool',title:'Yesterday in the park',format:'choice',mediaPlan:[],layout:'stacked',imageLayout:'row',teacherOnlyInput:'',roles:[],minutes:10,instructions:'Choose the correct word.',...body,inlineElements:[],versions:[],teacherNotes:'Check the past form.',support:'',challenge:''};
const mockedActivity=mode=>{const result={...activity};if(mode!=='next')delete result.inlineElements;return result;};
globalThis.fetch=async(url,options)=>{if(String(url).endsWith('/responses/input_tokens'))return {ok:true,json:async()=>({object:'response.input_tokens',input_tokens:100})};calls++;const req=JSON.parse(options.body);capturedInput=JSON.parse(req.input);let value;if(req.text.format.name==='task_edit'&&!answerWith)value={summary:'Updated the task title.',changes:[{path:'title',before:capturedInput.sourceTasks[0].title,after:'A memorable day'}],answers:[]};else if(req.text.format.name==='task_keys')value={entries:[{taskId:'first',questionId:'missing',answerJson:JSON.stringify({answers:['went']}),reason:'The sentence refers to yesterday.'}],issues:[]};else if(req.text.format.name==='task_ideas')value={ideas:[{title:'Add choices',reason:'Recognition reduces recall demand.',direction:'Change the gap to two choices.',kind:'support'},{title:'Remove support',reason:'Recall the form independently.',direction:'Use an open gap.',kind:'challenge'}]};else if(answerWith)value=answerWith(req);else value={title:'Yesterday',rationale:'Practice',differentiation:'Recognition',recycling:'Past time',tasks:[mockedActivity(capturedInput.mode)]};return {ok:true,json:async()=>({status:'completed',usage:{input_tokens:100,output_tokens:100},output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]})};};
try {
 const result=await call({action:'taskTools',requestId:'keys'});assert.equal(result.result.entries.length,1);
 await call({action:'taskToolsApply',requestId:'keys'});await call({action:'taskToolsApply',requestId:'keys'});
 assert.deepEqual((await source.collection('private').doc('key').get()).get('kept.answers'),['already correct']);assert.deepEqual((await source.collection('private').doc('key').get()).get('missing.answers'),['went']);assert.deepEqual((await source.get()).get('content'),content);assert.equal(calls,1);
 const ideas=await call({action:'taskTools',mode:'differentiate',step:'ideas',requestId:'ideas'});assert.equal(ideas.result.ideas.length,2);
 const beforeVariant=calls;await call({action:'taskTools',mode:'differentiate',requestId:'variant',variantLabel:'Supported',direction:'Add choices.'});assert.equal(calls,beforeVariant+1,'a version is one call, also when a field is missing');
 await db.doc('aiPrivate/'+uid+'/jobs/variant/media/image-proof').set({kind:'image',title:'Reference image',alt:'A park',credit:'Original photographer · CC BY 4.0',mediaId:'stored-test',status:'ready'});
 const preview=await call({action:'taskToolsStatus',requestId:'variant'});assert.ok(JSON.stringify(preview.result.native.content).includes('Original photographer · CC BY 4.0'));
 const applied=await call({action:'taskToolsApply',requestId:'variant'});assert.equal(applied.taskId,'tool_variant');
 const variant=await item.collection('tasks').doc(applied.taskId).get();assert.equal(variant.get('family'),'first');assert.equal(variant.get('restricted'),true);assert.equal(variant.get('content'),null);assert.equal((await variant.ref.collection('private').doc('key').get()).get('q0_0.correct'),0);
 await call({action:'taskToolsApply',requestId:'variant'});assert.equal((await item.collection('tasks').get()).size,2);
 await call({action:'taskTools',mode:'next',requestId:'next',direction:'Another practice activity.'});await call({action:'taskToolsApply',requestId:'next'});assert.equal((await item.collection('tasks').doc('tool_next').get()).get('order'),1);
 await call({action:'taskTools',mode:'differentiate',requestId:'stale',direction:'Add choices.'});await source.update({instructions:'New teacher instruction'});await assert.rejects(call({action:'taskToolsApply',requestId:'stale'}),/changed/);
 await db.doc('classes/other-tools-class').set({teacherId:'other'});await assert.rejects(call({action:'taskTools',requestId:'denied',classId:'other-tools-class'}));
 const empty=item.parent.doc('empty');await empty.set({title:'A day out',type:'lesson',taskCount:0});
 const first=await call({action:'taskTools',itemId:'empty',taskId:'',mode:'next',requestId:'first-activity',direction:'Practise simple past questions about a day out.'});
 assert.equal(first.status,'completed');assert.ok(first.result.native);assert.equal(first.result.more,undefined);
 await call({action:'taskToolsApply',itemId:'empty',requestId:'first-activity'});
 await call({action:'taskToolsApply',itemId:'empty',requestId:'first-activity'});
 assert.equal((await empty.collection('tasks').get()).size,1);
 assert.equal((await empty.collection('tasks').doc('tool_first-activity').get()).get('order'),0);
 assert.equal((await empty.get()).get('taskCount'),1);
 const blank=item.parent.doc('blank');await blank.set({title:'Blank',type:'lesson',taskCount:0});
 await assert.rejects(call({action:'taskTools',itemId:'blank',taskId:'',mode:'answers',scope:'lesson',requestId:'blank-keys'}),/Add an activity/);
 await assert.rejects(call({action:'taskTools',itemId:'blank',taskId:'',mode:'differentiate',requestId:'blank-variant'}),/Select an activity/);
 const beforeIdeas=calls;
 const warm=await Promise.all(Array.from({length:3},()=>call({action:'taskToolsIdeas',itemId:'blank',taskId:'',direction:'',background:true})));
 assert.equal(calls,beforeIdeas+1,'concurrent warmups generate only one pair of ideas');
 assert.equal(new Set(warm.map(r=>r.requestId)).size,1);
 const cached=await call({action:'taskToolsIdeas',itemId:'blank',taskId:'',direction:''});
 assert.equal(cached.result.ideas.length,2);assert.equal(calls,beforeIdeas+1,'opening the panel reuses prepared ideas');
 await blank.update({title:'A new learning objective'});
 const fresh=await call({action:'taskToolsIdeas',itemId:'blank',taskId:'',direction:''});
 assert.notEqual(fresh.requestId,cached.requestId);assert.equal(calls,beforeIdeas+2,'changed lesson context invalidates ideas');
 // Several tasks from one request: one call, in order, between the same two neighbours, each with its own key and notes.
 const set=item.parent.doc('set');await set.set({title:'A set',type:'lesson',taskCount:2});for(const [id,order] of [['a',0],['z',1]])await set.collection('tasks').doc(id).set({kind:'task',title:id,instructions:'',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Read.'}]}]},order,hidden:false,locked:false});
 const beforeSet=calls;
 answerWith=()=>({title:'Set',rationale:'P',differentiation:'D',recycling:'R',tasks:['One','Two','Three'].map(title=>({...activity,title}))});
 const many=await call({action:'taskTools',itemId:'set',taskId:'a',mode:'next',requestId:'many',direction:'Three tasks about the past.',howMany:3,taskFor:'grammar',level:'B1',grouping:'Pairs or small groups',evidence:'Learners mixed up went and gone.'});assert.match(capturedInput.teacherDirection,/Three tasks about the past\.[\s\S]*Pairs or small groups[\s\S]*went and gone|Three tasks about the past\.[\s\S]*went and gone[\s\S]*Pairs or small groups/);
 assert.equal(many.status,'completed',many.error);assert.equal(calls,beforeSet+1,'three tasks, one call');assert.deepEqual([capturedInput.howMany,capturedInput.level,capturedInput.taskFor],[3,'B1','grammar']);assert.deepEqual(many.result.more.map(t=>t.activity.title),['Two','Three']);assert.ok(many.result.more.every(t=>t.native.key.q0_0));
 for(const [doc,taskIndex] of [['p0',0],['p2',2]])await db.doc('aiPrivate/'+uid+'/jobs/many/media/'+doc).set({kind:'image',title:'Picture '+doc,alt:'',credit:'',mediaId:'stored-'+doc,status:'ready',taskIndex});
 const shown=await call({action:'taskToolsStatus',itemId:'set',requestId:'many'}),text=t=>JSON.stringify(t.native.content);assert.ok(text(shown.result).includes('stored-p0')&&!text(shown.result).includes('stored-p2'));assert.ok(!text(shown.result.more[0]).includes('stored-p'));assert.ok(text(shown.result.more[1]).includes('stored-p2'),'each picture goes to the task that asked for it');
 const addedSet=await call({action:'taskToolsApply',itemId:'set',requestId:'many',afterTaskId:'a'});assert.deepEqual(addedSet.taskIds,['tool_many','tool_many_1','tool_many_2']);assert.deepEqual((await call({action:'taskToolsApply',itemId:'set',requestId:'many',afterTaskId:'a'})).taskIds,addedSet.taskIds);
 assert.deepEqual((await set.collection('tasks').orderBy('order').get()).docs.map(t=>t.id),['a',...addedSet.taskIds,'z']);assert.equal((await set.get()).get('taskCount'),5);
 for(const id of addedSet.taskIds){assert.equal((await set.collection('tasks').doc(id).collection('private').doc('key').get()).get('q0_0.correct'),0);assert.match((await set.collection('tasks').doc(id).collection('private').doc('notes').get()).get('text'),/past form/);}
 await call({action:'taskTools',itemId:'set',taskId:'a',mode:'next',requestId:'many-again',direction:'Make them easier.',basedOn:'many'});assert.deepEqual(capturedInput.previousDraft.map(t=>t.title),['One','Two','Three']);
 // A task the teacher left out stays out.
 await assert.rejects(call({action:'taskToolsApply',itemId:'set',requestId:'many-again',leaveOut:[0,1,2]}),/at least one/);
 const some=await call({action:'taskToolsApply',itemId:'set',requestId:'many-again',leaveOut:[0]});assert.deepEqual(some.taskIds,['tool_many-again','tool_many-again_1']);assert.deepEqual(await Promise.all(some.taskIds.map(async id=>(await set.collection('tasks').doc(id).get()).get('title'))),['Two','Three']);assert.equal((await set.get()).get('taskCount'),7);
 await assert.rejects(call({action:'taskTools',itemId:'set',taskId:'a',mode:'next',requestId:'x1',howMany:5}),/up to 4/);await assert.rejects(call({action:'taskTools',itemId:'set',taskId:'a',mode:'next',requestId:'x2',direction:'x',basedOn:'nothing'}),/find this draft/);
 // One wrong question is asked for again by itself.
 const sentNames=[],five=[1,2,3,4,5].map(n=>({...activity.questions[0],prompt:`On day ${n} we ___ out.`}));answerWith=req=>{sentNames.push(req.text.format.name);return req.text.format.name==='task_edit'?{piece_1:{...activity.questions[0],prompt:'In the end we ___ home.'}}:{title:'One',rationale:'P',differentiation:'D',recycling:'R',tasks:[{...activity,questions:[...five,{...activity.questions[0],answer:'flew'}]}]};};
 const mended=await call({action:'taskTools',itemId:'set',taskId:'a',mode:'next',requestId:'mended',direction:'Past simple.'});assert.equal(mended.status,'completed');assert.match(JSON.stringify(mended.result.native.content),/In the end we/);
 assert.deepEqual(sentNames,['activities','task_edit']);
 // In the lesson itself (src/lessons/taskHelp.ts): each is one call, counts as one use, and is put in by the page.
 const day=new Date().toISOString().slice(0,10),uses=async()=>(await db.doc(`aiFeatureUsage/${uid}/days/${day}`).get()).get('counts.lessonActivities');
 const near=item.parent.doc('near'),words=text=>({type:'doc',content:[{type:'paragraph',content:[{type:'text',text}]}]});await near.set({title:'Two weekends',type:'lesson',taskCount:3});
 await near.collection('tasks').doc('read').set({kind:'task',title:'Two weekends away',instructions:'Read.',content:words('Mina drove to a lake.'),order:0});await near.collection('tasks').doc('none').set({kind:'task',title:'New task',instructions:'',content:{type:'doc',content:[{type:'paragraph'}]},order:1});
 await near.collection('tasks').doc('talk').set({kind:'task',title:'My weekend',instructions:'Tell your partnr about a weekend.',content:words('Where did you go?'),order:2});
 const inPlace=async(data,value)=>{const from=[calls,await uses()],sent=[];answerWith=req=>{sent.push(req);return value;};const reply=await call({action:'taskTools',itemId:'near',...data});assert.equal(reply.status,'completed',reply.error);assert.equal(calls,from[0]+1,data.requestId+' is one call');assert.equal(await uses(),from[1]+1,data.requestId+' is one use');assert.equal((await db.doc('aiPrivate/'+uid+'/jobs/'+data.requestId).get()).get('inPlace'),data.mode==='differentiate'?undefined:true);return {reply,sent:sent[0]};};
 const ownPage=requestId=>assert.rejects(call({action:'taskToolsApply',itemId:'near',requestId}),/Keep this change/);
 const oneTask=title=>({title:'One',rationale:'P',differentiation:'D',recycling:'R',tasks:[{...activity,title}]});
 const idea=await inPlace({taskId:'none',mode:'next',requestId:'idea',direction:'Matching. Six words.',inPlace:true,howMany:1},oneTask('Idea'));
 assert.equal(idea.sent.text.format.name,'activities');assert.deepEqual(capturedInput.sourceTasks.map(t=>[t.title,t.where]),[['Two weekends away','before'],['My weekend','after']]);assert.equal(capturedInput.howMany,1);assert.match(idea.sent.instructions,/PLACE: sourceTasks are the tasks around this one/);assert.match(idea.sent.instructions,/ONE PASS/);await ownPage('idea');
 await inPlace({taskId:'none',mode:'next',requestId:'idea-2',direction:'Easier words.',inPlace:true,howMany:1,basedOn:'idea'},oneTask('Idea'));assert.deepEqual(capturedInput.previousDraft.map(t=>t.title),['Idea']);
 // A page that says nothing about how many still gets one: there is one place for it.
 await inPlace({taskId:'none',mode:'next',requestId:'idea-3',direction:'Matching.',inPlace:true},oneTask('Idea'));assert.equal(capturedInput.howMany,1);
 const rest=await inPlace({taskId:'talk',mode:'finish',requestId:'finish'},{texts:[],add:[{kind:'text',instead:'',prompt:'',data:{text:'Who were you with?'}}]});assert.equal(rest.sent.text.format.name,'task_edit');assert.match(JSON.stringify(rest.reply.result.help.to.content),/Where did you go\?.*Who were you with\?/);assert.ok(!('sourceTasks' in capturedInput));await ownPage('finish');
 const found=await inPlace({taskId:'talk',mode:'check',requestId:'check'},{fixes:[{path:'instructions',find:'partnr',put:'partner',why:'Spelling'}],remarks:[]});assert.equal(found.reply.result.help.to.instructions,'Tell your partner about a weekend.');await ownPage('check');
 await inPlace({taskId:'talk',mode:'edit',requestId:'check-more',direction:'Change the title.',basedOn:'check'},{summary:'New title.',changes:[{path:'title',before:'My weekend',after:'A weekend I remember'}],answers:[]});assert.match(JSON.stringify(capturedInput.editableFields),/partner/,'the draft in front of the teacher is what is changed');await ownPage('check-more');
 await assert.rejects(call({action:'taskTools',itemId:'near',taskId:'talk',mode:'finish',requestId:'mixed',direction:'More.',basedOn:'check'}),/find this draft/);await assert.rejects(call({action:'taskTools',itemId:'near',taskId:'none',mode:'next',requestId:'mixed',direction:'More.',basedOn:'finish'}),/find this draft/);
 // A version of a listening keeps the recording it has, and asks for no new one.
 await near.collection('tasks').doc('listen').set({kind:'task',title:'At the lake',instructions:'Listen to the recording and choose.',content:{type:'doc',content:[{type:'media',attrs:{id:'m1',kind:'audio',media:'marketAudio'}},...content.content]},order:3});
 const version=await inPlace({taskId:'listen',mode:'differentiate',requestId:'easier',direction:'Make an easier version.',variantLabel:'Supported',inPlace:true},{...oneTask('At the lake'),tasks:[{...activity,title:'At the lake',instructions:'Listen to the recording and choose.'}]});
 assert.equal(version.reply.result.activity.instructions,'Listen to the recording and choose.');assert.ok(JSON.stringify(version.reply.result.native.content).includes('marketAudio'));assert.match(version.sent.instructions,/ITS PICTURES AND RECORDINGS/);assert.doesNotMatch(version.sent.instructions,/PLACE: sourceTasks/);
 const keptVersion=await call({action:'taskToolsApply',itemId:'near',requestId:'easier'});assert.equal((await near.collection('tasks').doc(keptVersion.taskId).get()).get('family'),'listen');
 answerWith=null;
 // A recording elsewhere in the class is usable even in a brand new activity.
 const classRef=db.doc('classes/'+classId);
 await classRef.collection('media').doc('marketAudio').set({kind:'audio',title:'Market recording',script:[{who:'Sam',text:'The oranges cost seven coins.'}]});
 await db.doc('users/'+uid+'/archive/poster').set({kind:'image',name:'Market poster',home:{classId:'user:'+uid,mediaId:'posterBytes'}});
 const bytes='data:image/png;base64,aW1hZ2U=';
 await db.doc('users/'+uid+'/media/posterBytes').set({data:bytes,type:'image/png',size:5,credit:'Test artist'});
 activity.mediaPlan=[
  {kind:'image',sourceRef:'image:poster',style:'',title:'Poster',alt:'Fruit at the market',prompt:'',lines:[]},
  {kind:'audio',sourceRef:'recording:marketAudio',style:'',title:'Market',alt:'',prompt:'',lines:[]},
 ];
 const draft=await call({action:'taskTools',itemId:'blank',taskId:'',mode:'next',requestId:'media-test'});
 assert.equal(draft.status,'completed');assert.equal(capturedInput.classMedia.recordings[0].script,'Sam: The oranges cost seven coins.');
 assert.ok(draft.media.every(a=>a.status==='ready'));await call({action:'taskToolsApply',itemId:'blank',requestId:'media-test'});
 const reopened=(await blank.collection('tasks').doc('tool_media-test').get()).get('content').content;
 assert.ok(reopened.some(n=>n.type==='media'&&n.attrs.media==='marketAudio'));
 const image=reopened.flatMap(n=>n.content??[]).find(n=>n.type==='picture');
 assert.equal((await classRef.collection('media').doc(image.attrs.src.slice(6)).get()).get('data'),bytes);
 assert.ok(JSON.stringify(reopened).includes('Test artist'));
 // Full edit transaction, recovery, idempotent application and conflict handling.
 const original=(await source.get()).data();
 const edit=await call({action:'taskTools',mode:'edit',direction:'Change the title to A memorable day.',requestId:'edit-title'});
 assert.equal(edit.status,'completed');assert.equal(edit.result.activity.title,'A memorable day');
 assert.equal((await source.get()).get('title'),original.title,'draft leaves source untouched');
 const recovered=await call({action:'taskToolsStatus',requestId:'edit-title'});assert.equal(recovered.result.native.content.type,'doc');
 const countBefore=(await item.collection('tasks').get()).size;
 for(let i=0;i<2;i++)assert.equal((await call({action:'taskToolsApply',requestId:'edit-title'})).taskId,'first');
 assert.equal((await source.get()).get('title'),'A memorable day');assert.deepEqual((await source.get()).get('content'),original.content);
 assert.equal((await item.collection('tasks').get()).size,countBefore,'edit does not append a task');
 assert.equal((await source.collection('versions').doc('before_edit-title').get()).get('title'),original.title);
 const undone=await call({action:'taskToolsUndo',requestId:'edit-title'});assert.equal(undone.undone,true);assert.equal((await source.get()).get('title'),original.title);assert.deepEqual((await source.get()).get('content'),original.content);
 await call({action:'taskToolsUndo',requestId:'edit-title'});assert.equal((await source.get()).get('title'),original.title,'undo is idempotent');
 await call({action:'taskTools',mode:'edit',direction:'Change the title.',requestId:'edit-undo-conflict'});await call({action:'taskToolsApply',requestId:'edit-undo-conflict'});await source.update({instructions:'A teacher edit after AI'});await assert.rejects(call({action:'taskToolsUndo',requestId:'edit-undo-conflict'}),/changed since/);assert.equal((await source.get()).get('instructions'),'A teacher edit after AI');
 await call({action:'taskTools',mode:'edit',direction:'Change the title.',requestId:'edit-conflict'});
 await source.update({title:'My manual title'});
 await assert.rejects(call({action:'taskToolsApply',requestId:'edit-conflict'}),/changed/);
 await assert.rejects(call({action:'taskTools',mode:'edit',direction:'',requestId:'edit-empty'}),/Describe/);

 // Communicative cards stay private through AI edits. Normal question keys must
 // remain unchanged while activity virtual keys hydrate the teacher-only draft.
 const privateTask=item.collection('tasks').doc('private-roles'),privateActivities=privateTask.collection('private').doc('activities');
 const roleNode={type:'communicativeActivity',attrs:{id:'travel-cue',kind:'cue',instruction:'Ask your partner for the missing information.',settings:{mode:'class'}},content:[{type:'pickCard',attrs:{activityItemId:'role-a',title:'Museum organiser'},content:[{type:'paragraph',content:[{type:'text',text:'Your private budget is 37 tokens.'}]}]},{type:'pickCard',attrs:{activityItemId:'role-b',title:'Gallery organiser'},content:[{type:'paragraph',content:[{type:'text',text:'Your private budget is 59 tokens.'}]}]}]};
 const sealedRole={type:'communicativeActivity',attrs:{id:'travel-cue',kind:'cue',instruction:roleNode.attrs.instruction,sealed:true},content:[]},sealedContent={type:'doc',content:[sealedRole]},originalNodes={'travel-cue':roleNode};
 await privateTask.set({kind:'task',title:'Private travel cards',instructions:'Talk to your partner.',content:sealedContent,order:10,hidden:false,locked:false});await privateActivities.set({nodes:originalNodes});await privateTask.collection('private').doc('key').set({});
 const privateDraft=await call({action:'taskTools',taskId:privateTask.id,mode:'edit',direction:'Change the title to A memorable day.',requestId:'edit-private-title'});
 assert.equal(privateDraft.status,'completed');assert.deepEqual(capturedInput.sourceTasks[0].content.content[0],roleNode,'teacher draft hydrates private cards');assert.equal((await privateTask.get()).get('title'),'Private travel cards','draft leaves title untouched');assert.deepEqual((await privateTask.get()).get('content'),sealedContent,'draft leaves public cards sealed');assert.deepEqual((await privateActivities.get()).get('nodes'),originalNodes,'draft preserves private source');
 for(let n=0;n<2;n++)assert.equal((await call({action:'taskToolsApply',taskId:privateTask.id,requestId:'edit-private-title'})).taskId,privateTask.id);
 assert.equal((await privateTask.get()).get('title'),'A memorable day');assert.deepEqual((await privateTask.get()).get('content'),sealedContent,'applying title edit preserves the sealed public placeholder');assert.deepEqual((await privateActivities.get()).get('nodes'),originalNodes,'applying title edit preserves every private node');assert.deepEqual((await privateTask.collection('private').doc('key').get()).data(),{},'activity virtual keys never enter ordinary question keys');
 await privateTask.update({title:'Private title before concurrent edit'});
 await call({action:'taskTools',taskId:privateTask.id,mode:'edit',direction:'Change the title.',requestId:'edit-private-stale'});
 const revisedNode=structuredClone(roleNode);revisedNode.content[0].content[0].content[0].text='Teacher changed this private budget to 81 tokens.';await privateActivities.set({nodes:{'travel-cue':revisedNode}});
 await assert.rejects(call({action:'taskToolsApply',taskId:privateTask.id,requestId:'edit-private-stale'}),/changed/);assert.equal((await privateTask.get()).get('title'),'Private title before concurrent edit');assert.deepEqual((await privateActivities.get()).get('nodes'),{'travel-cue':revisedNode});
 // Change only private content after the preflight read, immediately before the
 // real transaction, to exercise its independent conflict snapshot as well.
 await call({action:'taskTools',taskId:privateTask.id,mode:'edit',direction:'Change the title.',requestId:'edit-private-race'});
 const racedNode=structuredClone(revisedNode);racedNode.content[1].attrs.title='Teacher changed this private role';let raced=false;const runTransaction=db.runTransaction;
 db.runTransaction=async function(...args){if(!raced){raced=true;await privateActivities.set({nodes:{'travel-cue':racedNode}});}return runTransaction.apply(this,args);};
 try{await assert.rejects(call({action:'taskToolsApply',taskId:privateTask.id,requestId:'edit-private-race'}),/changed/);}finally{db.runTransaction=runTransaction;}
 assert.equal(raced,true);assert.equal((await privateTask.get()).get('title'),'Private title before concurrent edit');assert.deepEqual((await privateTask.get()).get('content'),sealedContent);assert.deepEqual((await privateActivities.get()).get('nodes'),{'travel-cue':racedNode});
 console.log('Communicative AI edits: sealed title draft/apply, private source preservation, idempotency and preflight/transaction private-edit conflicts passed (real emulator, mocked provider).');
 const budgetBefore=(await db.doc('aiBudgets/'+new Date().toISOString().slice(0,7)).get()).get('committedMicroUsd');
 globalThis.fetch=async()=>({ok:false,status:429,json:async()=>({error:{code:'credit_balance_exhausted',message:'PRIVATE PROVIDER DATA'}})});
 const unavailable=await call({action:'taskTools',mode:'next',step:'ideas',requestId:'no-credit'});
 assert.equal(unavailable.status,'failed');assert.match(unavailable.error,/our account with the AI service has run out/);assert.equal(unavailable.error.includes('PRIVATE'),false);
 assert.equal((await db.doc('aiPrivate/'+uid+'/jobs/no-credit').get()).get('reason'),'billing');
 assert.equal((await db.doc('aiBudgets/'+new Date().toISOString().slice(0,7)).get()).get('committedMicroUsd'),budgetBefore);
 console.log('Lesson tools: private missing keys, preserved existing keys/content, linked variants, append ordering, idempotency, stale-edit protection and class access passed (mock provider).');
} finally {globalThis.fetch=fetchOriginal;}
