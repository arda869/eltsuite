import test from 'node:test';
import assert from 'node:assert/strict';
import {materialSource,checkRebuild,RIGHTS_VERSION,rebuildSchema} from '../../functions/ai/material-contract.js';
import {nativeTask} from '../../functions/ai/activities.js';
import {generate} from '../../functions/ai/provider.js';
import {importKindSchema,importModelSchema} from '../../functions/ai/import-model.js';
import {IMPORT_TYPES} from '../../functions/ai/import-types.js';
import {rebuilt} from './material-fixture.mjs';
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
