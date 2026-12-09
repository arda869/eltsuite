import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewedTaskAnswers, taskInsertionOrder, sameReviewedTask } from '../../functions/ai/task-review.js';

const tasks=[{id:'task',content:{type:'doc',content:[{type:'gap',attrs:{id:'first'}},{type:'gap',attrs:{id:'second'}},{type:'choice',attrs:{id:'choice',options:['A','B']}}]},key:{}}];
const entries=[{taskId:'task',questionId:'first',key:{kind:'gap',answers:['went']},reason:'Past time'},{taskId:'task',questionId:'second',key:{kind:'gap',answers:['did']},reason:'Past auxiliary'},{taskId:'task',questionId:'choice',key:{kind:'mcq',correct:0},reason:'Matching answer'}];
test('review adds only checked suggestions and validates teacher-edited alternatives',()=>{
  const reviewed=reviewedTaskAnswers(entries,[{taskId:'task',questionId:'first',key:{answers:['walked',' went ','walked'],secret:'discard'}}],tasks);
  assert.deepEqual(reviewed,[{...entries[0],key:{kind:'gap',answers:['walked','went']}}]);
  assert.deepEqual(entries[0].key.answers,['went'],'the saved generation stays unchanged');
  assert.deepEqual(reviewedTaskAnswers(entries,undefined,tasks),entries,'legacy apply requests remain supported');
});
test('review rejects answers outside the generated draft, duplicates, existing answers and invalid choices',()=>{
  const review={taskId:'task',questionId:'first',key:{answers:['went']}};
  assert.throws(()=>reviewedTaskAnswers(entries,[],tasks));
  assert.throws(()=>reviewedTaskAnswers(entries,[{...review,taskId:'other'}],tasks));
  assert.throws(()=>reviewedTaskAnswers(entries,[review,review],tasks));
  assert.throws(()=>reviewedTaskAnswers(entries,[review],[{...tasks[0],key:{first:{kind:'gap',answers:['teacher answer']}}}]));
  assert.throws(()=>reviewedTaskAnswers(entries,[{taskId:'task',questionId:'choice',key:{correct:2}}],tasks));
});
test('insert after a task keeps its versions together and does not reorder existing tasks',()=>{
  const sequence=[{id:'first',order:0},{id:'version',order:0},{id:'section',order:1},{id:'last',order:2}];
  assert.equal(taskInsertionOrder(sequence,'first'),.5);
  assert.equal(taskInsertionOrder(sequence,'last'),3);
  assert.equal(taskInsertionOrder(sequence,''),3);
  assert.equal(taskInsertionOrder([],''),0);
  assert.throws(()=>taskInsertionOrder(sequence,'deleted'));
  assert.deepEqual(sequence.map(task=>task.order),[0,0,1,2]);
});
test('undo comparison ignores storage key ordering but rejects changed private content',()=>{
  assert.equal(sameReviewedTask({title:'A',key:{q:{answer:'x',kind:'drop'}}},{key:{q:{kind:'drop',answer:'x'}},title:'A'}),true);
  assert.equal(sameReviewedTask({key:{q:{answer:'x'}}},{key:{q:{answer:'y'}}}),false);
  assert.equal(sameReviewedTask({content:[1,2]},{content:[2,1]}),false);
});
