import test from 'node:test';import assert from 'node:assert/strict';
import {loadLessonSource,teachingExcerpt,pictureEvidence} from '../../functions/ai/lesson-context.js';
test('native activity excerpts preserve the task without image URLs or arbitrary attributes',()=>{const out=teachingExcerpt({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Yesterday I'},{type:'gap',attrs:{id:'q',answers:['went']}},{type:'text',text:'home.'}]},{type:'picture',attrs:{alt:'A park',url:'PRIVATE_URL'}}]});assert.match(out,/Yesterday I.*\[gap\].*home/);assert.match(out,/A park/);assert.doesNotMatch(out,/PRIVATE_URL|went/);assert.ok(teachingExcerpt({text:'x'.repeat(1000)},100).length<=100);});
test('picture evidence survives a long text excerpt without sharing image URLs',()=>{const body={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'x'.repeat(2000)}]},{type:'picture',attrs:{alt:'Three apples on a table',src:'PRIVATE_URL'}}]};assert.doesNotMatch(teachingExcerpt(body,900),/apples/);assert.deepEqual(pictureEvidence(body),[{description:'Three apples on a table'}]);assert.doesNotMatch(JSON.stringify(pictureEvidence(body)),/PRIVATE_URL/);});
test('picture evidence includes teacher labels without image URLs or coordinates',()=>{const body={type:'doc',content:[{type:'picture',attrs:{src:'PRIVATE_URL',alt:'',tags:[{id:'a',text:'Camping holiday',x:30,y:20},{id:'b',text:'Sea holiday',x:60,y:20}]}}]};assert.deepEqual(pictureEvidence(body),[{description:'Picture present; no written description available.',labels:['Camping holiday','Sea holiday']}]);assert.doesNotMatch(JSON.stringify(pictureEvidence(body)),/PRIVATE_URL|"x"|"y"/);});
test('a whole lesson reads its sequence and one activity stays focused',async()=>{
 const attached={classId:'class1',itemId:'lesson1',taskId:'listening'};
 const tasks=[{id:'lead',get:key=>({title:'Lead-in',instructions:'Introduce the topic',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Talk about holidays.'}]}]}}[key])},{id:'listening',get:key=>({title:'Listening',instructions:'Listen for the main idea',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Choose the holiday.'}]}]}}[key])}];
 const taskCollection={doc:id=>({get:async()=>({...tasks.find(t=>t.id===id),exists:true})}),orderBy:()=>({limit:()=>({get:async()=>({docs:tasks})})})};
 const item={exists:true,get:key=>({title:'Holidays'}[key])};
 const itemRef={get:async()=>item,collection:()=>taskCollection};
 const cls={exists:true,get:key=>({teacherId:'teacher1',kind:'language',level:'B1'}[key])};
 const db={doc:()=>({get:async()=>cls,collection:()=>({doc:()=>itemRef})})};
 const whole=await loadLessonSource(db,'teacher1',{...attached,taskId:''});
 assert.deepEqual(whole.context.tasks.map(task=>task.title),['Lead-in','Listening']);
 assert.equal(whole.sources[0].title,'Holidays');
 const focused=await loadLessonSource(db,'teacher1',attached);
 assert.deepEqual(focused.context.tasks.map(task=>task.title),['Listening']);
});
