import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as pedagogy from '../../functions/ai/pedagogy.js';
import { generate } from '../../functions/ai/provider.js';
import { materialGuidanceFor } from '../../functions/ai/material-guidance.js';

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

// Snapshots taken from c27978d (2 December), before the reported changes.
// The unchanged pedagogical contracts must survive removal of the new overlay.
// Other exports deliberately retain the source-neutral privacy wording.
test('established teaching, review, sequencing and age contracts match the historical baseline',()=>{
 const baseline={
  materialsPrinciples:'b33d595171588f32dfb8a07bc73188bf7a6597d8569bf784957af96e82bbc7dc',
  contentReviewStandard:'1a7ee334fa42e135b85a0d8a57e2845fd4d249d8c35dfb8102fb40713f8451c3',
  referenceLessonStandard:'63a6ee77a6ce1deee197800719bb62e255fcbd754e3beb1f96b5f444278131a5',
  schoolAgeAssessmentStandard:'c58260ce16918895d0a09084bc039bab2a542986a19222b23f8f622986f77bed',
  teenLearnerStandard:'c6d4cff11a4865048c250e474b071630731a0006793eb6b2eb17ec2a209a718d',
  youngLearnerStandards:'d184b123c729b161a24670cb7dd01fc0488831ee16311bbc1b7fc4091a24f1ae',
 };
 for(const [name,hash] of Object.entries(baseline)) assert.equal(createHash('sha256').update(pedagogy[name]).digest('hex'),hash,name);
 for(const value of Object.values(pedagogy)) if(typeof value==='string') assert.doesNotMatch(value,/reference books inform|publisher samples|reference-book text/i);
});

test('material jobs preserve their established action instructions without the broad guidance addition',async()=>{
 for(const name of materialJobs) for(const training of [false,true]) {
  const input={brief:{level:'B1',objectives:'Make a shared decision.'},...(training?{trainingProfile:{programme:'Teacher development'}}:{})};
  const sent=await request(name,input);
  assert.equal(materialGuidanceFor(name,input),'',name);
  assert.doesNotMatch(sent.instructions,/MATERIAL QUALITY GUIDANCE|PROFESSIONAL TRAINING QUALITY|Shortcut check|Information and role integrity/);
  assert.ok(sent.instructions.startsWith('Keep this action and output contract.'),name);
  assert.deepEqual(JSON.parse(sent.input),input,'guidance is not serialized as research input');
  if(name==='outline') assert.match(sent.instructions,/OUTLINE ONLY/);
  assert.equal(sent.store,false);
 }
});

test('answer checking and dialogue drafts retain only their narrow guidance',async()=>{
 for(const name of ['task_keys','teaching_dialogue']) {
  const sent=await request(name);
  assert.ok(materialGuidanceFor(name,{}));
  assert.equal(sent.instructions,'Keep this action and output contract.\n'+materialGuidanceFor(name,{}));
  assert.doesNotMatch(sent.instructions,/MATERIAL QUALITY GUIDANCE/);
 }
});

test('faithful import, public research and unrelated jobs keep their own contracts',async()=>{
 for(const name of ['rebuild','importKinds','importSenseCheck','importRepair','importPictureCheck','research','research_review','help_selection']) {
  const sent=await request(name);
  assert.equal(materialGuidanceFor(name,{}),'');
  assert.equal(sent.instructions,'Keep this action and output contract.');
 }
});

test('private hub containers are rejected before token counting or provider delivery',async()=>{
 for(const name of [...materialJobs,'task_keys','teaching_dialogue','rebuild']) {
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
 const all=[...materialJobs,'task_keys','teaching_dialogue'].flatMap(name=>[materialGuidanceFor(name,{}),materialGuidanceFor(name,{trainingProfile:{programme:'Development'}})]).join('\n');
 assert.doesNotMatch(all,/https?:\/\/|drive\.google|docs\.google|libfile_|ISBN|source[_-]?(?:id|title|book)|trained on|reference books inform|publisher samples/i);
 const module=readFileSync(new URL('../../functions/ai/material-guidance.js',import.meta.url),'utf8');
 assert.doesNotMatch(module,/\bimport\s|\bfetch\s*\(|readFile|knowledgeHub|sourceDossier/);
});

test('live routing preserves source-free guidance, selected evidence and cost metadata across all text adapters',async()=>{
 const name='task_ideas', input={brief:{objectives:'Compare journeys.'},sourceEvidence:[{title:'Public factual article',url:'https://example.org/article',extract:'Public facts selected by the teacher.'}]};
 const instructions='Keep this action and output contract.', guidance=materialGuidanceFor(name,input);
 const completed={status:'completed',output:[{type:'message',content:[{type:'output_text',text:'{"ok":"yes"}'}]}],usage:{input_tokens:100,output_tokens:10,total_tokens:110}};
 const reply=body=>({ok:true,status:200,json:async()=>body});
 for(const model of ['gpt-6.2-sol','gemini-3-flash-preview','deepseek-v4-pro','claude-sonnet-5-5']) {
  const calls=[],accesses=[];
  const secret=async provider=>{accesses.push(provider);return 'synthetic-provider-key';};
  const result=await generate({name,model:'gpt-6.1-sol',schema,input,instructions,forceTokenCount:true,
   routingDb:{doc:path=>{assert.equal(path,'aiRouting/settings');return {get:async()=>({exists:true,data:()=>({routes:{[name]:model},thinking:{[name]:'low'}})})};}},
   googleProject:'test-project',googleTokenProvider:async()=>{accesses.push('google');return 'synthetic-google-token';},
   openaiSecretProvider:secret,deepseekSecretProvider:secret,anthropicSecretProvider:secret,
   fetchImpl:async(url,options)=>{
    const body=JSON.parse(options.body);calls.push({url,body,metadata:options.costMetadata});
    if(url.endsWith('/input_tokens'))return reply({object:'response.input_tokens',input_tokens:100});
    if(url.endsWith('/count_tokens'))return reply({input_tokens:100});
    if(url.includes('aiplatform.googleapis.com'))return reply({choices:[{finish_reason:'stop',message:{content:'{"ok":"yes"}'}}],usage:{prompt_tokens:100,completion_tokens:10,total_tokens:110}});
    if(url.includes('api.anthropic.com'))return reply({model,stop_reason:'end_turn',content:[{type:'text',text:'{"ok":"yes"}'}],usage:{input_tokens:100,output_tokens:10}});
    return reply({...completed,model});
   },
  });
  assert.deepEqual(result.value,{ok:'yes'});
  const paid=calls.filter(call=>!/(?:input_tokens|count_tokens)$/.test(call.url));
  assert.equal(paid.length,1,model+' must make exactly one paid generation');
  const expectedHost=model.startsWith('gemini')?'aiplatform.googleapis.com':model.startsWith('deepseek')?'api.deepseek.com':model.startsWith('claude')?'api.anthropic.com':'api.openai.com';
  assert.ok(calls.every(call=>new URL(call.url).hostname===expectedHost),'routing must never fall back to another provider');
  for(const {body} of calls) {
   const system=body.instructions??body.system??body.messages?.find(message=>message.role==='system')?.content;
   const user=body.input??body.messages?.find(message=>message.role==='user')?.content;
   assert.ok(system.startsWith(instructions));assert.ok(system.includes(guidance));
   assert.match(system,/retain a short title, source URL and CC BY-SA attribution/);
   assert.deepEqual(JSON.parse(user),input,'public lesson evidence must remain intact during translation and token counting');
   assert.equal(body.costMetadata,undefined,'operational metadata must not enter provider JSON');
  }
  assert.deepEqual(paid[0].metadata,{action:name,thinkingLevel:'low'});
  assert.ok(accesses.length>0,'the routed provider must use its injected credential');
  assert.ok(accesses.every(provider=>provider===(model.startsWith('gemini')?'google':model.startsWith('deepseek')?'deepseek':model.startsWith('claude')?'anthropic':'openai')));
 }
});
