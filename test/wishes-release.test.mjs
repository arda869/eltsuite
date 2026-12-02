import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { BOARD_RULE, boardMoverOf, initialActivity, stateForLearner, transition, withRoll } from '../functions/communicative/engine.js';
import * as server from '../functions/ai/import-question-core.js';
import { checkImageBrief, imagePrompt } from '../functions/ai/brief-image.js';

const modules = ['suiteScript', 'suiteScriptGuide', 'questions', 'snake', 'pack', 'textformat'];
const bundle = await build({ stdin: { contents: modules.map(m => `export * from './src/lib/${m}.ts'`).join('\n'), resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'node', write: false, plugins: [{ name: 'offline-task-id', setup(b) {
  b.onResolve({ filter: /^\.\/tasks$/ }, a => a.importer.endsWith('/textformat.ts') ? {path:'task-id',namespace:'fixture'} : null);
  b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const newId = () => crypto.randomUUID()'}));
} }] });
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const guide = api.suiteScriptGuide([]);
const parse = body => {
  const result = api.parseSuiteScript('SuiteScript v1\n' + body);
  assert.deepEqual(result.errors, [], body);
  return result.content;
};
const roundTrip = body => {
  const content = parse(body);
  assert.deepEqual(api.parseSuiteScript(api.toSuiteScript(content)), { content, errors: [] });
  return content;
};
const snippets = name => [...guide.matchAll(new RegExp('^@' + name + '\\((?:[^\\n]*\\)$|[\\s\\S]*?^\\))','gm'))].map(m => m[0]);
const calendar = fields => '@calendar(' + fields + ')';
const slots = 'mode: "slots", slots: [{day:"Monday", time:"09:00", blank:true, options:["Free","Busy"], teacherOnly:{answers:["Free","Available"]}}, {day:"Tuesday", time:"10:00", blank:true, example:true, teacherOnly:{answers:["Lunch","Meal"]}}]';
const create = 'mode:"create", slots:[], teacherOnly:{agreed:[{at:[{day:"Monday", time:"09:00"},{day:"Friday",time:"14:00"}],answers:["Rehearse","Practise"]},{at:[{day:"Tuesday",time:"10:00"}]}]}';

test('guide figures and every calendar view survive copy and paste', () => {
  for (const type of ['chart','map']) { const examples=snippets(type); assert.ok(examples.length); examples.forEach(roundTrip); }
  for (const fields of [slots, create, 'shared:true, review:true, '+create, 'view:"week",start:"2026-03-02", slots:[{day:"2026-03-03",time:"10:00",text:"Meet"}]', 'view:"day",weekday:"Thursday",slots:[{day:"Thursday",time:"09:00",text:"Lunch"}]','view:"month",slots:[{day:12,text:"Concert"}]']) roundTrip(calendar(fields));
});

test('bad calendar slots identify their source command and the cause', () => {
  for (const [fields, problem] of [
    ['slots:[{day:"Sunday",time:"10:00",text:"Meet"}]', /not on this calendar/],
    ['slots:[{day:"Monday",time:"10:15",text:"Meet"}]', /time/],
    ['mode:"slots", slots:[{day:"Monday",time:"10:00",teacherOnly:{answers:["Tea"]}}]', /blank/],
    ['mode:"read", slots:[{day:"Monday",time:"10:00",blank:true}]', /blank/],
  ]) {
    const {errors}=api.parseSuiteScript('SuiteScript v1\nFirst line.\n\n'+calendar(fields));
    assert.equal(errors.length,1);assert.match(errors[0],/^Line 4:/);assert.match(errors[0],problem);
  }
});

test('calendar public copies, server splitting, teacher restoration and scoring agree', () => {
  const [slot, event, review] = [slots, create, create+', review:true'].map(fields=>parse(calendar(fields))[0]);
  for(const node of [slot,event,review]) {
    node.attrs.feedback='';node.attrs.hint='';
    const doc={type:'doc',content:[node]};
    const split=api.splitKey(doc);
    assert.deepEqual(server.splitKey(doc),split);
    const attrs=split.content.content[0].attrs;
    assert.deepEqual(attrs.expect,[]);
    assert.ok(attrs.slots.filter(s=>s.blank).every(s=>!('answers' in s)));
    assert.deepEqual(api.mergeKey(split.content,split.key),doc);
    assert.deepEqual(server.mergeKey(split.content,split.key),doc);
    const entry=split.key[attrs.id];
    const response={cal:{s:{[attrs.slots[0]?.id]:'aVAilable'},e:[{day:4,time:'14:00',text:'practise'},{day:1,time:'10:00',text:'Group lunch'}]}};
    assert.deepEqual(api.scoreQuestion(entry,response),{got:entry.review?0:node===slot?1:2,max:entry.review?0:node===slot?1:2});
    if(node===slot) assert.equal(attrs.slots[1].text,'Lunch');
  }
});

test('media briefs round trip, stay in the key and have no score',()=>{
  const examples=snippets('make');assert.equal(examples.length,4);
  for(const example of examples){
    const content=roundTrip(example), brief=content[0].content[0];assert.equal(brief.type,'mediaBrief');
    const doc={type:'doc',content};const {content:pub,key}=server.splitKey(doc);
    assert.deepEqual(pub.content[0].content[0].attrs,{id:brief.attrs.id});
    assert.equal(key[brief.attrs.id].kind,'brief');assert.deepEqual(server.mergeKey(pub,key),doc);
    assert.deepEqual(api.scoreQuestion(key[brief.attrs.id],null),{got:0,max:0});
  }
  assert.deepEqual(roundTrip('Listen to '+examples.at(-1)+' in pairs.')[0].content.map(x=>x.type),['text','mediaBrief','text']);
  assert.match(api.parseSuiteScript('SuiteScript v1\nText\n@make(kind:"video")').errors[0],/^Line 3:.*video/i);
});

test('snake layout, released puzzle and exact ring scores agree',()=>{
  const words=[{word:'river',clue:'Water'},{word:'forest',clue:'Trees'},{word:'island',clue:'Land'}];
  const {letters,placed}=api.layoutSnake(words,'door, sunlight','demo');
  for(const {start,word} of placed){assert.equal(letters.indexOf(word),start);assert.equal(letters.lastIndexOf(word),start);}
  assert.equal(placed.length,words.length);
  const {pub,key}=api.splitPack('snake',{words,decoys:'door, sunlight'},'demo');
  assert.deepEqual(Object.keys(pub).sort(),['clues','count','letters']);assert.equal(pub.letters,letters);
  const entry={kind:'pack',t:'snake',k:key},rings=placed.map(p=>p.start+','+p.word.length);
  assert.deepEqual(api.scorePack(entry,rings),{got:3,max:3});
  assert.deepEqual(api.scorePack(entry,[placed[0].start+','+(placed[0].word.length-1)]),{got:0,max:3});
  const lesson=api.importLesson('# Word snake\n\n## Task 1: Find the places\n[[snake decoys="door"]]\nriver = Water\nforest = Trees\n[[/snake]]');
  assert.deepEqual(lesson.errors,[]);const copy=api.importLesson(api.exportLesson(lesson.title,lesson.tasks));assert.deepEqual(copy.errors,[]);
  assert.deepEqual(copy.tasks[0].content.content[0].attrs.data,lesson.tasks[0].content.content[0].attrs.data);
});

const people=['a','b','c'].map(id=>({id,name:id})), teacher={teacher:true,id:'teacher'};
const config=(kind,settings)=>({id:'demo',kind,instruction:'Take turns.',settings:{mode:'class',...settings},items:Array.from({length:12},(_,i)=>({id:'i'+i,title:'Prompt '+i}))});
const start=c=>transition(c,initialActivity(c,people),{type:'start'},teacher,1);
test('server coin and legacy die produce exactly the moves in the rules',()=>{
  for(const mover of ['coin',undefined]){
    const c=config('board',mover?{mover}:{}),s=start(c),sides=mover?2:6;
    assert.equal(boardMoverOf(mover),mover??'die');assert.ok(BOARD_RULE[mover??'die']);
    for(let i=0;i<sides;i++){
      const action=withRoll(c,{type:'roll',die:99},n=>{assert.equal(n,sides);return i});
      assert.equal(action.die,i+1);if(mover)assert.equal(action.coin,['heads','tails'][i]);
      assert.equal(transition(c,s,action,teacher,2).positions.a,i+1);
      if(mover)assert.throws(()=>transition(c,s,{...action,die:6},teacher,2),/coin/);
    }
  }
});

test('consecutive identical rolls get distinct animation keys even when both tokens land back at the start', () => {
  const c = config('board', {});
  c.items[1] = {...c.items[1], special:'back', move:1};
  const first = transition(c, start(c), {type:'roll',die:1}, teacher, 2);
  const second = transition(c, first, {type:'roll',die:1}, teacher, 3);
  assert.equal(second.die, first.die);
  assert.deepEqual(second.positions, first.positions);
  assert.ok(second.lastRollSeq > first.lastRollSeq);
});

test('Guess my answers shows the assigned chart and incoming guesses after swapping',()=>{
  const c=config('guessChart',{});let s=start(c);
  assert.equal(s.round,0);
  for(const {id} of people)s=transition(c,s,{type:'answer',itemId:'i0',value:'Answer '+id},{id},2);
  assert.deepEqual(Object.keys(stateForLearner(c,s,'a').answers),['a']);
  assert.deepEqual(Object.keys(stateForLearner(c,s,'a').cards),['a']);
  assert.throws(()=>transition(c,s,{type:'guess',itemId:'i0',value:'i0'},{id:'a'},3),/swap/);
  s=transition(c,s,{type:'swap'},teacher,4);s=transition(c,s,{type:'guess',itemId:'i0',value:'i1'},{id:'c'},5);
  const mine=stateForLearner(c,s,'a');
  assert.deepEqual(mine.cards.b,s.cards.b);assert.deepEqual(mine.answers.b,{i0:'Answer b'});assert.deepEqual(mine.details.c,{i0:'i1'});assert.equal(mine.answers.c,undefined);
});

test('image briefs validate required fields and keep both sides of the picture brief',()=>{
  const brief={style:'Suite Ink',scene:'A station',alt:'Two passengers',variant:'B',same:'A clock above the door',only:'An open suitcase'};
  for(const bad of [{style:'unknown'},{scene:' '},{alt:''}])assert.throws(()=>checkImageBrief({brief:{...brief,...bad}}),e=>e.code==='invalid-argument');
  const prompt=imagePrompt(checkImageBrief({brief}));for(const text of [brief.scene,brief.same,brief.only,'Learner B'])assert.ok(prompt.includes(text));
});
