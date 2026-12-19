import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base='http://localhost:5197',browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})}),p=await browser.newPage({viewport:{width:1440,height:1000}});
try{
 await p.goto(base+'/dev.html?seed&as=teacher');await p.waitForFunction(async()=>{if(!window.__mockReady)return false;await window.__mockReady;return !!localStorage.mockdemo},null,{timeout:180000});await p.waitForLoadState('networkidle');
 const d=await p.evaluate(async()=>{const d=JSON.parse(localStorage.mockdemo),{addTask}=await import('/src/lib/tasks.ts'),{doc,setDoc}=await import('/test/mock/firestore.ts');await addTask(d.classId,d.itemId,100,'task',{title:'Slash tools verification',content:{type:'doc',content:[{type:'paragraph'}]}});await setDoc(doc({},'chats','communicative-slash'),{members:['teacher1'],names:{teacher1:'Synthetic teacher'},roles:{teacher1:'teacher'},kind:'dm',createdBy:'teacher1',at:Date.now(),lastAt:Date.now()});return d});
 await p.goto(`${base}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);await p.getByRole('button',{name:'Slash tools verification',exact:false}).first().click();const editor=p.getByRole('textbox',{name:'Task',exact:true});await editor.fill('/gap');await p.getByRole('option',{name:/^Gap fill/}).first().waitFor();await editor.fill('/activity-board');await p.getByRole('option',{name:/Board game/}).click();await p.locator('.ca-editor-node').waitFor();assert.equal(await p.locator('.ca-rich-items .pick-card-node').count(),12);console.log('PASS class slash menu retains legacy gap tools and inserts a native board activity');
 await p.goto(base+'/messages?c=communicative-slash');const message=p.getByRole('textbox',{name:'Message',exact:true});await message.fill('/activity-board');await p.waitForTimeout(150);assert.equal(await p.getByRole('option',{name:/Board game/}).count(),0);
 const insert=p.getByRole('listbox',{name:'Insert',exact:true});
 const corpus=p.getByRole('option',{name:/Corpus Explorer/});
 await message.fill('/gap');
 await p.getByRole('option',{name:/^Gap fill/}).first().waitFor();
 await message.fill('/corpus');
 await insert.waitFor({state:'hidden'});
 assert.equal(await corpus.count(),0);
 await message.fill('/gap');
 await p.getByRole('option',{name:/^Gap fill/}).first().waitFor();
 console.log('PASS chat slash menu retains gap tools and excludes retired investigations and class-only live activities');
 await message.fill('communicativeActivity');await p.getByRole('button',{name:'Send',exact:true}).click();await p.waitForFunction(()=>document.querySelector('[aria-label="Message"]')?.textContent==='');await p.reload();await p.getByText('communicativeActivity',{exact:true}).waitFor();console.log('PASS ordinary text remains sendable and persists even when it names an activity type');
}finally{await browser.close()}
