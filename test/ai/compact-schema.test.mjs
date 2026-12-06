import test from 'node:test';
import assert from 'node:assert/strict';
import {compactSchema} from '../../functions/ai/compact-schema.js';
import {activitySchema} from '../../functions/ai/activities.js';
import {generationSchema} from '../../functions/ai/contract.js';
import {stageContract} from '../../functions/ai/sequence.js';
import {importModelSchema} from '../../functions/ai/import-model.js';
function expand(node,root=node){if(!node||typeof node!=='object')return node;if(node.$ref)return expand(root.$defs[node.$ref.slice(8)],root);return Array.isArray(node)?node.map(v=>expand(v,root)):Object.fromEntries(Object.entries(node).filter(([k])=>k!=='$defs').map(([k,v])=>[k,expand(v,root)]));}
test('compact activity schemas preserve every constraint including named stage references',()=>{
 const approved={stages:Array.from({length:9},(_,i)=>({id:String(i),title:'Stage',aim:'Use language',minutes:10,interaction:'pairs'}))};
 for(const source of [activitySchema,stageContract('activities',generationSchema(activitySchema),approved).schema]){
  const before=structuredClone(source),after=compactSchema(source);
  assert.deepEqual(expand(after),expand(source));assert.deepEqual(source,before);
  assert.ok(JSON.stringify(after).length<JSON.stringify(source).length*0.6);
  assert.deepEqual(expand(compactSchema(after)),expand(source));
 }
});
test('import schemas keep property maps literal when an inline tool has a field named type',()=>{
 for(const training of [false,true]){
  const source=generationSchema(importModelSchema(training)),compact=compactSchema(source);
  const visit=node=>{if(!node||typeof node!=='object')return;if(node.type==='object'){
   assert.equal(Object.hasOwn(node.properties,'$ref'),false,'properties must be a map of field schemas, not a reference');
   assert.deepEqual([...node.required].sort(),Object.keys(node.properties).sort());
   assert.equal(node.additionalProperties,false);
  }for(const child of Object.values(node))visit(child);};
  visit(compact);assert.deepEqual(expand(compact),expand(source));
 }
});

test('complete task creation schemas share repeated short constraints without dropping native tools', async () => {
 const {taskCreationSchema}=await import('../../functions/ai/activities.js');
 const schema=taskCreationSchema(false);
 schema.$defs.importElement.anyOf=schema.$defs.importElement.anyOf.filter(branch=>!branch.properties.kind.enum[0].startsWith('ca-'));
 const source=generationSchema(schema),compact=compactSchema(source);
 assert.deepEqual(expand(compact),expand(source));
 assert.deepEqual(source.$defs.importElement.anyOf.map(branch=>branch.properties.kind.enum[0]),compact.$defs.importElement.anyOf.map(branch=>branch.properties.kind.enum[0]));
 assert.ok(Buffer.byteLength(JSON.stringify(compact))<47000,'large creation contracts must fit the direct-provider input allowance alongside instructions');
 assert.deepEqual(expand(compactSchema(compact)),expand(source));
});

test('short repeated constraints do not replace existing definition names',()=>{
 const text={type:'string',minLength:1,maxLength:5000};
 const schema={type:'object',properties:Object.fromEntries(Array.from({length:12},(_,i)=>['field'+i,text])),required:[],additionalProperties:false,$defs:{s1:{type:'string',enum:['reserved']}}};
 const compact=compactSchema(schema);
 assert.deepEqual(compact.$defs.s1,schema.$defs.s1);
 assert.deepEqual(expand(compact),expand(schema));
 assert.ok(JSON.stringify(compact).length<JSON.stringify(schema).length);
});

test('standalone question answer and explanation bounds survive generation and compaction unchanged', async () => {
 const {fileTaskCreationContract}=await import('../../functions/ai/file-task-tools.js');
 const {validate}=await import('../../functions/ai/contract.js');
 const original=fileTaskCreationContract().schema;
 const source=generationSchema(original),compact=compactSchema(source),expanded=expand(compact);
 assert.deepEqual(expanded,expand(source));
 for(const task of [expanded.properties.tasks.items, expanded.properties.tasks.items.properties.subTasks.items]) {
  for(const field of ['answer','explanation']) {
   const constraint=task.properties.questions.items.properties[field];
   assert.deepEqual(constraint,{type:'string',minLength:1,maxLength:12000});
   for(const invalid of ['', '   ', null, [], 'x'.repeat(12001)]) assert.throws(()=>validate(constraint,invalid));
   assert.equal(validate(constraint,'A relevant response with supporting reasons.'),'A relevant response with supporting reasons.');
  }
 }
});
