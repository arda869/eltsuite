import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../../functions/ai/provider.js';
import { materialGuidanceFor, materialQualityGuidance } from '../../functions/ai/material-guidance.js';

const jobs = {
 teaching_dialogue: ['DIALOGUE QUALITY', 'Keep supplied speaker IDs and directions separate.', { speakers: [{id:'A'},{id:'B'}],turns:4,focus:'Clarification' }],
 teaching_definition: ['VOCABULARY EXPLANATION QUALITY', 'Keep the selected sense and compact fields.', {word:'bank',surroundingText:'We sat beside the river.',teacherFocus:'Meaning'}],
 classroom_game: ['GAME QUESTION QUALITY', 'Return only game questions in the specified answer shape.', {kind:'auction',objective:'Past actions'}],
 song_lyrics: ['LYRIC QUALITY', 'Return lyrics only with written repetitions.', {focus:'Requests',audience:'Teenagers'}],
 speaking_feedback: ['SPEAKING FEEDBACK QUALITY', 'Use learner quotes only and retain the selected feedback allocation.', {focus:'Clarification',turns:[{role:'learner',text:'What do you mean?'}]}],
};
const schema={type:'object',properties:{ok:{type:'string',maxLength:10}},required:['ok'],additionalProperties:false};

test('narrow feature requests receive only relevant guidance and preserve their contracts',async()=>{
 for(const [name,[heading,instructions,input]] of Object.entries(jobs)) {
  const calls=[];
  await generate({apiKey:'test',name,schema,input,instructions,fetchImpl:async(url,options)=>{
   calls.push({url,body:JSON.parse(options.body)});
   return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:'{"ok":"yes"}'}]}],usage:{input_tokens:10,output_tokens:10}})};
  }});
  assert.equal(calls.length,1);
  const {body}=calls[0];
  assert.equal(body.instructions,instructions+'\n'+materialGuidanceFor(name,input));
  assert.ok(body.instructions.includes(heading));
  assert.ok(!body.instructions.includes(materialQualityGuidance));
  assert.deepEqual(JSON.parse(body.input),input);
  assert.equal(body.text.format.name,name);
  assert.equal(body.text.format.strict,true);
  for(const [other,[otherHeading]] of Object.entries(jobs)) if(other!==name) assert.ok(!body.instructions.includes(otherHeading));
  assert.doesNotMatch(materialGuidanceFor(name,input),/https?:\/\/|ISBN|libfile_|trained on|reference books inform|publisher samples/i);
 }
});

test('narrow features reject private guidance containers before any external call',async()=>{
 for(const name of Object.keys(jobs)) {
  let calls=0;
  await assert.rejects(generate({apiKey:'test',name,schema,input:{privateKnowledge:{source:'PRIVATE-CANARY'}},fetchImpl:async()=>{calls++;throw Error('Unexpected provider call');}}),error=>error.reason==='guidance_privacy'&&!error.message.includes('PRIVATE-CANARY'));
  assert.equal(calls,0);
 }
});
