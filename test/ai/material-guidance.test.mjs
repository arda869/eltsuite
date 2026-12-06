import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate } from '../../functions/ai/provider.js';
import { materialGuidanceFor, materialQualityGuidance } from '../../functions/ai/material-guidance.js';

const schema={type:'object',properties:{ok:{type:'string',maxLength:10}},required:['ok'],additionalProperties:false};
const materialJobs=['outline','plan','activities','review','editorial_repair','lesson_revision','task_ideas','task_edit','resource_adapt'];
async function request(name,input={}) {
 const calls=[];
 await generate({apiKey:'test',name,schema,input,instructions:'Keep this action and output contract.',fetchImpl:async(url,options)=>{
  calls.push({url,body:JSON.parse(options.body)});
  return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:'{"ok":"yes"}'}]}],usage:{input_tokens:10,output_tokens:10}})};
 }});
 assert.equal(calls.length,1,'guidance must not add a paid request');
 return calls[0].body;
}

test('updated guidance reaches every material job in the actual provider body',async()=>{
 for(const name of materialJobs) {
  const input={brief:{level:'B1',objectives:'Make a shared decision.'}};
  const sent=await request(name,input);
  assert.ok(sent.instructions.includes(materialQualityGuidance),name);
  assert.ok(sent.instructions.startsWith('Keep this action and output contract.'),name);
  assert.deepEqual(JSON.parse(sent.input),input,'guidance is not serialized as research input');
  if(name==='outline') assert.ok(sent.instructions.indexOf('OUTLINE ONLY')>sent.instructions.indexOf(materialQualityGuidance));
  assert.equal(sent.store,false);
 }
});

test('training, answer checking and coaching have narrower guidance',async()=>{
 for(const name of materialJobs) {
  const input={trainingProfile:{programme:'Teacher development'}};
  const sent=await request(name,input);
  assert.ok(materialGuidanceFor(name,input));
  assert.ok(sent.instructions.includes(materialGuidanceFor(name,input)));
  assert.ok(!sent.instructions.includes(materialQualityGuidance));
 }
 for(const name of ['task_keys','teaching_coach']) {
  const sent=await request(name);
  assert.ok(materialGuidanceFor(name,{}));
  assert.ok(sent.instructions.includes(materialGuidanceFor(name,{})));
  assert.ok(!sent.instructions.includes(materialQualityGuidance));
 }
});

test('faithful import, public research and unrelated jobs keep their own contracts',async()=>{
 for(const name of ['rebuild','importKinds','importSenseCheck','importRepair','importPictureCheck','research','research_review','help_selection','speaking_feedback']) {
  const sent=await request(name);
  assert.equal(materialGuidanceFor(name,{}),'');
  assert.equal(sent.instructions,'Keep this action and output contract.');
 }
});

test('private hub containers are rejected before token counting or provider delivery',async()=>{
 for(const name of [...materialJobs,'task_keys','teaching_coach','rebuild']) {
  const calls=[];
  await assert.rejects(generate({apiKey:'test',name,schema,instructions:'Action only.',input:{padding:'x'.repeat(130000),nested:[{knowledgeHub:{title:'PRIVATE-CANARY',url:'https://example.invalid/private'}}]},fetchImpl:async(...args)=>{calls.push(args);throw Error('Must never call provider');}}),error=>{
   assert.equal(error.reason,'guidance_privacy');
   assert.ok(!error.message.includes('PRIVATE-CANARY'));
   return true;
  });
  assert.deepEqual(calls,[]);
 }
 const source=readFileSync(new URL('../../functions/ai/provider.js',import.meta.url),'utf8');
 assert.ok(source.indexOf('assertNoPrivateKnowledge(input)')<source.indexOf('if (captureOn())'));
});

test('selected lesson evidence and required public attribution survive the boundary',async()=>{
 const input={sourceEvidence:[{title:'A public factual article',url:'https://example.org/article',extract:'Facts selected for this lesson.'}],sourceAttributions:[{title:'A public photo',url:'https://example.org/photo',licence:'CC BY-SA'}],sourceIds:['selected-task']};
 const sent=await request('activities',input);
 assert.deepEqual(JSON.parse(sent.input),input);
 assert.match(sent.instructions,/retain a short title, source URL and CC BY-SA attribution/);
});

test('runtime guidance is static and contains no research identifiers or origin claims',()=>{
 const all=[...materialJobs,'task_keys','teaching_coach'].flatMap(name=>[materialGuidanceFor(name,{}),materialGuidanceFor(name,{trainingProfile:{programme:'Development'}})]).join('\n');
 assert.doesNotMatch(all,/https?:\/\/|drive\.google|docs\.google|libfile_|ISBN|source[_-]?(?:id|title|book)|trained on|reference books inform|publisher samples/i);
 const module=readFileSync(new URL('../../functions/ai/material-guidance.js',import.meta.url),'utf8');
 assert.doesNotMatch(module,/\bimport\s|\bfetch\s*\(|readFile|knowledgeHub|sourceDossier/);
});
