import test from 'node:test';
import assert from 'node:assert/strict';
import {materialSource,checkRebuild,RIGHTS_VERSION,rebuildSchema} from '../../functions/ai/material-contract.js';
import {nativeTask} from '../../functions/ai/activities.js';
import {generate} from '../../functions/ai/provider.js';
import {importKindSchema,importModelSchema} from '../../functions/ai/import-model.js';
import {IMPORT_TYPES} from '../../functions/ai/import-types.js';
import {rebuilt} from './material-fixture.mjs';
import {importElements,importLesson} from './import-types-fixture.mjs';
import {importTaskHash} from '../../functions/ai/import-review.js';
const input={rightsAccepted:true,rightsVersion:RIGHTS_VERSION,creationType:'homework',scope:'item',source:{name:'Worksheet',text:'Which day?',images:[]}};
test('source-only import accepts blank optional instructions but enforces consent, format, bounds and no remote images',()=>{
 assert.equal(materialSource(input).instructions,'');
 assert.equal(materialSource({...input,source:{...input.source,answerKeyImageStart:0}}).answerKeyImageStart,0);
 for(const badStart of [-1,1,0.5,'0'])assert.throws(()=>materialSource({...input,source:{...input.source,answerKeyImageStart:badStart}}));
 for(const patch of [{rightsAccepted:false},{rightsVersion:'old'},{creationType:'code'},{scope:'replace'}, {instructions:'x'.repeat(2001)},{source:{...input.source,text:'x'.repeat(30001)}},{source:{...input.source,text:'',images:[]}},{source:{...input.source,images:['https://private.example/image.jpg']}}])assert.throws(()=>materialSource({...input,...patch}));
});
test('rebuilt output has valid native tasks and private keys; validates review edits',()=>{
 assert.equal(checkRebuild({...rebuilt,warnings:Array.from({length:50},(_,i)=>'Review note '+i)},'task').warnings.length,50);
 assert.deepEqual(checkRebuild(rebuilt,'task'),rebuilt);const legacy=structuredClone(rebuilt);delete legacy.tasks[0].inlineElements;assert.deepEqual(checkRebuild(legacy,'task').tasks[0].inlineElements,[]);const n=nativeTask(rebuilt.tasks[0],0);assert.equal(n.key.q0_0.answers[0],'Saturday');assert.ok(!JSON.stringify(n.content).includes('Teacher key'));assert.ok(n.content.content.some(x=>x.type==='table'));assert.equal(n.content.content[0].attrs.style,'email');
 const two={...rebuilt,tasks:[rebuilt.tasks[0],{...rebuilt.tasks[0],stageId:'source2'}]};checkRebuild(two,'item');assert.throws(()=>checkRebuild(two,'task'));
 for(const change of [{questions:[{...rebuilt.tasks[0].questions[0],format:'choice',options:['A','B'],answer:'C'}]},{visuals:[{title:'Bad table',headers:['A','B'],rows:[['Only one']]}]},{roles:[{label:'A',input:'Hidden'}]},{format:'listening'}])assert.throws(()=>checkRebuild({...rebuilt,tasks:[{...rebuilt.tasks[0],...change}]},'item'));
});
test('multimodal rebuild counts the same source images before non-stored structured generation',async()=>{
 const calls=[];const result=await generate({apiKey:'test',model:'gpt-6.1-sol',schema:rebuildSchema,name:'rebuild',input:{text:'Read the page'},sourceImages:['data:image/jpeg;base64,/9j/'],fetchImpl:async(url,o)=>{const body=JSON.parse(o.body);calls.push({url,body});return {ok:true,json:async()=>url.endsWith('/input_tokens')?{object:'response.input_tokens',input_tokens:100}:({status:'completed',usage:{input_tokens:100,output_tokens:100},output:[{content:[{type:'output_text',text:JSON.stringify(rebuilt)}]}]})};}});
 assert.equal(calls.length,2);assert.match(calls[0].url,/responses\/input_tokens$/);assert.match(calls[1].url,/responses$/);
 for(const key of ['model','input','instructions','reasoning','text'])assert.deepEqual(calls[0].body[key],calls[1].body[key]);
 const body=calls[1].body;
 assert.equal(body.store,false);assert.equal(body.max_output_tokens,24000);assert.equal(body.input[0].content[1].type,'input_image');assert.equal(body.input[0].content[0].type,'input_text');assert.equal(result.value.title,rebuilt.title);
});
test('import type selection can choose every native kind and narrows the generation schema',async()=>{
 const all=IMPORT_TYPES.filter(t=>!t.kind.startsWith('tt-')).map(t=>t.kind);
 assert.deepEqual(importKindSchema(false).properties.kinds.items.enum,all);
 const focused=importModelSchema(false,['dialogue','pq-highlight']);
 assert.deepEqual(focused.$defs.importElement.anyOf.map(t=>t.properties.kind.enum[0]),['dialogue','pq-highlight']);
 let body;
 const result=await generate({apiKey:'test',model:'gpt-6.1-sol',schema:importKindSchema(false),name:'importKinds',input:{text:'STUDENT: Hello.'},fetchImpl:async(_,o)=>{body=JSON.parse(o.body);return {ok:true,json:async()=>({status:'completed',usage:{input_tokens:100,output_tokens:10},output:[{content:[{type:'output_text',text:JSON.stringify({kinds:['dialogue']})}]}]})};}});
 assert.equal(body.max_output_tokens,2000);
 assert.deepEqual(result.value.kinds,['dialogue']);
});
// Import drafts are kept for 24 hours, so one made before a kind or shape was retired can still be added afterwards.
const oldCase={kind:'ca-caseConference',prompt:'Read the case.',reason:'From the source.',feedback:'',example:false,needs:[],data:{instruction:'Agree on one decision.',caseQuestion:'Who should get the job?',caseOptions:['Hire Maya','Hire Tom'],cards:[['Interview notes','Maya has café work. Tom speaks three languages.','evidence'],['Café owner','You need weekend staff.','role'],['Head chef','You want someone calm.','role']].map(([title,text,cardType])=>({title,text,picture:'',alt:'',cardType}))}};
// A ring takes 8 to 24 squares, so the example's four are used twice.
const oldBoard=(boardStyle,times=2)=>{const board=structuredClone(importElements['ca-board']);board.data={...board.data,boardStyle,cards:Array.from({length:times},()=>structuredClone(board.data.cards)).flat()};return board;};
const oldCue=()=>{const cue=structuredClone(importElements['ca-cue']);cue.data.cards=cue.data.cards.slice(0,1);return cue;};
const twoCues=()=>{const cue=oldCue();cue.data.cards.push({...cue.data.cards[0],title:'Card 2'});return cue;};
const made=task=>Object.values(nativeTask(task,0,'old').activities);
// The draft goes back as it was sent, so the hashes kept by its source check still match and no second check is needed.
const added=draft=>{const sent=structuredClone(draft),checked=checkRebuild(draft,'item',{training:false});assert.deepEqual(checked.tasks,sent.tasks);assert.equal(importTaskHash(checked.tasks[0]),importTaskHash(sent.tasks[0]));return checked;};
test('a draft with a board shape from before the three shapes is added with the nearest shape',()=>{
 for(const [old,now] of [['spiral','snake'],['track','ring'],['circles','ring'],['border','ring']]){
  const checked=added(importLesson([importElements.gap,oldBoard(old)]));
  assert.deepEqual(checked.warnings,[],old);
  const [board]=made(checked.tasks[0]);
  assert.deepEqual([board.attrs.kind,board.attrs.settings.boardStyle,board.content.length],['board',now,importElements['ca-board'].data.cards.length*2],old);
 }
 // Too few squares for a ring: a winding path instead.
 assert.equal(made(added(importLesson([oldBoard('track',1)])).tasks[0])[0].attrs.settings.boardStyle,'snake');
 for(const shape of ['snake','ring','ladders'])assert.equal(made(added(importLesson([oldBoard(shape)])).tasks[0])[0].attrs.settings.boardStyle,shape);
 for(const bad of ['zigzag','constructor','',['spiral'],7])assert.throws(()=>checkRebuild(importLesson([oldBoard(bad)]),'item',{training:false}),/boardStyle/,String(bad));
});
test('a draft with one cue card keeps its one card, the same for everyone',()=>{
 const checked=added(importLesson([importElements.gap,oldCue()]));
 assert.deepEqual(checked.warnings,[]);
 const [cue]=made(checked.tasks[0]);
 assert.equal(cue.attrs.kind,'cue');
 assert.deepEqual(cue.content.map(card=>card.attrs.title),['Card 1']);
 // A set with two cards or more is left as it is, and a set with none is still refused.
 const two=added(importLesson([twoCues()]));
 assert.deepEqual(two.warnings,[]);
 assert.equal(made(two.tasks[0])[0].content.length,2);
 const none=oldCue();none.data.cards=[];
 assert.throws(()=>checkRebuild(importLesson([none]),'item',{training:false}),/cards has an invalid number of entries/);
});
test('a draft with a case conference is added as cue cards, with its evidence and question kept',()=>{
 const checked=added(importLesson([importElements.gap,oldCase]));
 assert.deepEqual(checked.warnings,[]);
 assert.equal(checked.tasks[0].inlineElements[1].kind,'ca-caseConference');
 const native=nativeTask(checked.tasks[0],0,'old'),[cue]=Object.values(native.activities),text=JSON.stringify(native.content);
 assert.equal(cue.attrs.kind,'cue');
 assert.deepEqual(cue.content.map(card=>card.attrs.title),['Café owner','Head chef']);
 for(const kept of ['Read the case.','Interview notes: Maya has café work. Tom speaks three languages.','Who should get the job? Options: Hire Maya, Hire Tom.'])assert.ok(text.includes(kept),kept);
 assert.ok(!text.includes('caseConference'));
 // Any other kind that isn't offered is still refused.
 assert.throws(()=>checkRebuild(importLesson([{...oldCase,kind:'ca-somethingElse'}]),'item',{training:false}),/supported inline task type/);
});
test('old shapes inside a sub-task and in a one-task import are accepted too',()=>{
 const lesson=importLesson([importElements.gap]);
 lesson.tasks[0].subTasks=[{instructions:'Play the game, then hold the meeting.',input:'',blocks:[],definitions:[],visuals:[],structures:[],questions:[],inlineElements:[oldBoard('spiral'),oldCue(),structuredClone(oldCase)]}];
 const sent=structuredClone(lesson),checked=checkRebuild(lesson,'task',{training:false});
 assert.deepEqual(checked.tasks,sent.tasks);
 assert.deepEqual(checked.warnings,['Task 1: Complete the empty communicative cards before starting.']);
 assert.deepEqual(made(checked.tasks[0]).map(a=>[a.attrs.kind,a.content.length]),[['board',importElements['ca-board'].data.cards.length],['cue',2],['cue',2]]);
});
