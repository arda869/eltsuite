// Spot the difference, compare two accounts and paired crossword are made as learner A's and learner B's
// halves at once. One saved activity holds both; the task's version switcher shows and chooses the half.
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/communicative-halves.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const BASE=process.env.BASE_URL??'http://localhost:5197';
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})}),p=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
try {
 await p.goto(BASE+'/dev.html?seed&as=teacher');await p.waitForFunction(()=>{if (!window.__mockDone) return false;return !!localStorage.mockdemo},null,{timeout:180000});await p.waitForLoadState('networkidle');
 // Activities as they were saved before the switcher: nothing in them says "halves".
 const d=await p.evaluate(async()=>{
  const d=JSON.parse(localStorage.mockdemo),fs=await import('/test/mock/firestore.ts'),{addTask}=await import('/src/lib/tasks.ts'),{communicativeFixture}=await import('/test/communicative-fixtures.ts');
  const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`;for(const k of Object.keys(JSON.parse(localStorage.getItem('mockfs'))))if(k.startsWith(prefix))await fs.deleteDoc(fs.doc({},k));
  d.ids={};for(const [n,kind] of ['spot','compareAccounts','pairedCrossword','cue'].entries())d.ids[kind]=await addTask(d.classId,d.itemId,n,'task',{title:'Older '+kind,instructions:'Work with your partner.',content:{type:'doc',content:[communicativeFixture(kind)]}});
  d.blank=await addTask(d.classId,d.itemId,9,'task',{title:'New pair work',content:{type:'doc',content:[{type:'paragraph'}]}});
  return d;
 });
 const saved=()=>p.evaluate(d=>{const store=JSON.parse(localStorage.getItem('mockfs'));return Object.fromEntries(Object.entries(d.ids).map(([kind,id])=>[kind,JSON.stringify(store[`classes/${d.classId}/items/${d.itemId}/tasks/${id}`].content)]));},d);
 // The half on show: in the task as it opens, or in the activity once it is being edited.
 const half=l=>p.locator(`.ca-half[data-half="${l}"]:visible, .ca-editor-node[data-half="${l}"]:visible`).first();
 const before=await saved();
 await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);await p.locator('.task-row').first().waitFor();
 for(const kind of ['spot','compareAccounts','pairedCrossword']){
  await p.getByRole('button',{name:'Older '+kind,exact:false}).first().click();
  // Two rows under the task, never fewer, and no way to remove one of them.
  await p.locator('.task-row.on:not(.half-row) + .half-row').waitFor();
  await p.locator('.task-row.on:not(.half-row)').evaluate(row=>row.nextElementSibling.querySelector('button').click());
  const labels=await p.locator('.task-row.on:not(.half-row)').evaluate(row=>{const out=[];let el=row.nextElementSibling;while(el&&el.classList.contains('half-row')){out.push(el.textContent.replace('↳','').trim());el=el.nextElementSibling;}return out;});
  assert.deepEqual(labels,['Learner A','Learner B'],kind+' shows learner A and learner B under its task');
  await half('A').waitFor();
  const lookA=await p.locator('[data-half]:visible').first().innerHTML();
  await p.locator('.task-row.on:not(.half-row)').evaluate(row=>row.nextElementSibling.nextElementSibling.querySelector('button').click());
  await half('B').waitFor();
  const lookB=await p.locator('[data-half]:visible').first().innerHTML();
  // The first one is still as it opened: learner B's picture is not learner A's. (The others open in their form.)
  if(kind==='spot')assert.notEqual(lookA,lookB,kind+': learner B’s half is not learner A’s');
  assert.equal(await p.locator('.half-row [aria-label*="emove"], .half-row [aria-label*="elete"]').count(),0,'a half can’t be removed alone');
  console.log('PASS '+kind+': an older activity opens with learner A and learner B in the task list');
 }
 // The choice is the lesson's: another activity made as halves opens on learner B too.
 await p.getByRole('button',{name:'Older spot',exact:false}).first().click();await half('B').waitFor();
 // Cue cards keep their own cards: no halves.
 await p.getByRole('button',{name:'Older cue',exact:false}).first().click();await p.locator('.ca-editor-node:visible, .lesson-task-surface__preview .ca-local').first().waitFor();
 assert.equal(await p.locator('.task-row.on:not(.half-row) + .half-row').count(),0,'cue cards show no halves');
 assert.equal(await p.locator('[data-half]:visible').count(),0);
 console.log('PASS cue cards are not shown as halves');
 // Editing keeps the half: the activity in the editor is learner B's too.
 await p.getByRole('button',{name:'Older spot',exact:false}).first().click();await half('B').waitFor();const edit=p.getByRole('button',{name:'Edit task',exact:true});if(await edit.isVisible())await edit.click();await p.locator('.ca-editor-node[data-half="B"]:visible').waitFor();
 console.log('PASS the half stays while editing');
 // Nothing was rewritten by looking.
 assert.deepEqual(await saved(),before,'older activities are saved exactly as they were');
 console.log('PASS looking at the halves rewrites nothing');
 // A new one: adding it makes learner B's half by itself.
 await p.getByRole('button',{name:'New pair work',exact:false}).first().click();await p.locator('.task-editor .ProseMirror:visible').first().waitFor();
 assert.equal(await p.locator('.task-row.on:not(.half-row) + .half-row').count(),0);
 await p.locator('.task-editor .ProseMirror').first().focus();
 const trigger=p.locator('.lesson-tools-row .tb-add').first(),dialog=p.getByRole('dialog',{name:'Add to the task'});await trigger.click();if(!await dialog.isVisible())await trigger.click();
 await dialog.getByRole('searchbox',{name:'Search what you can add'}).fill('spot the difference');await dialog.getByRole('option',{name:'Add spot the difference',exact:true}).click();
 await p.locator('.task-row.on:not(.half-row) + .half-row').waitFor({timeout:30000});
 assert.equal(await p.locator('.task-row.on:not(.half-row) + .half-row + .half-row').count(),1,'a new spot the difference has learner B as soon as it is added');
 console.log('PASS adding one makes learner B by itself');
 assert.deepEqual(errors,[]);
 console.log('PASS communicative halves');
} catch(e) { if(process.env.SHOTS_DIR) await p.screenshot({path:process.env.SHOTS_DIR+'/halves-fail.png'}).catch(()=>{}); throw e; } finally { await browser.close(); }
