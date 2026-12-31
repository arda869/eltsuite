// A drawing board in a lesson taught live follows the task's way of working: chosen once, from the task's menu.
// On their own, the learner draws on their own board, and the teacher who opens that learner's copy sees that board.
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/follow-way-live.mjs   (WAY_SHOTS=dir saves pictures)
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const BASE=process.env.BASE_URL??'http://localhost:5197',SHOTS=process.env.WAY_SHOTS;
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})});
const ctx=await browser.newContext({viewport:{width:1440,height:900}}),T=await ctx.newPage(),errors=[];T.setDefaultTimeout(15000);T.on('pageerror',e=>errors.push(e.message));
let L;
const until=async(what,f)=>{for(let i=0;i<60;i++){if(await f())return;await T.waitForTimeout(150);}assert.fail(what);};
try {
 await T.goto(BASE+'/dev.html?seed&as=teacher');await T.waitForFunction(()=>window.__mockDone&&!!localStorage.mockdemo,null,{timeout:60000});
 const d=await T.evaluate(()=>{const d=JSON.parse(localStorage.mockdemo),fs=JSON.parse(localStorage.mockfs),R=`classes/${d.classId}/items/${d.itemId}/tasks/`;
  for(const k of Object.keys(fs))if(k.startsWith(R)||k.startsWith(`classes/${d.classId}/answers/`))delete fs[k];
  fs[R+'draw']={kind:'task',title:'Our street',instructions:'Draw your street.',order:0,hidden:false,locked:false,content:{type:'doc',content:[{type:'drawBoard',attrs:{id:'bdl',prompt:'Our street',scope:'class',display:'expand'}}]}};
  localStorage.mockfs=JSON.stringify(fs);return d;});
 await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=draw`);
 await T.locator('.mode-btn').click();await T.getByRole('menuitemradio',{name:/Teaching/}).click();await T.locator('.live-panel').waitFor();
 L=await ctx.newPage();L.setDefaultTimeout(15000);L.on('pageerror',e=>errors.push('learner: '+e.message));
 await L.goto(`${BASE}/dev.html?as=Mia`);await L.waitForFunction(()=>window.__mockDone&&sessionStorage.getItem('mockuid')!=='teacher1');await L.goto(`${BASE}/learn/${d.itemId}?task=draw`);
 const board=p=>p.locator('.task-frame .board-cd').first(),head=p=>board(p).locator('.cd-for');
 await board(T).waitFor();await board(L).waitFor();
 assert.match(await T.locator('.cp-way').first().innerText(),/Whole class/,'a board for the class does not open as Whole class');
 assert.equal(await head(L).count(),0,'Whole class: the learner has a board of their own');
 const way=async n=>{await T.locator('.cp-way').first().click();await T.getByRole('radio',{name:new RegExp('^' + n.replace(/^In (groups|pairs)$/, 'In (groups|pairs)'))}).first().click();};
 await way('On their own');
 await until('the learner does not get their own board',async()=>/Your own board/.test(await head(L).innerText().catch(()=>'')));
 console.log('PASS On their own, from the task’s menu, gives the learner their own board');
 // The learner draws; the teacher opens that learner's copy and the drawing is on the board there.
 const canvas=board(L).locator('.wb-canvas'),b=await canvas.boundingBox();
 await L.mouse.move(b.x+80,b.y+80);await L.mouse.down();await L.mouse.move(b.x+160,b.y+120,{steps:6});await L.mouse.up();
 await T.locator('.task-list, .tasks, nav').getByText('Mia',{exact:false}).first().click();
 await until('the teacher in Mia’s copy still has a menu to look for the board',async()=>await board(T).count()===1&&await board(T).locator('.cd-pick').count()===0);
 if(SHOTS){await T.waitForTimeout(600);await T.screenshot({path:SHOTS+'/way-teacher.png'});await L.screenshot({path:SHOTS+'/way-learner.png'});}
 const ink=p=>board(p).locator('.wb-canvas').innerHTML().then(h=>(h.match(/<path|<polyline/g)??[]).length);
 await until('the teacher in Mia’s copy does not see what Mia drew: '+JSON.stringify([await ink(L),await ink(T)]),async()=>{const l=await ink(L),t=await ink(T);return l>0&&l===t;});
 console.log('PASS the teacher in a learner’s copy sees that learner’s board, with no second menu to find it');
 await T.locator('.task-row',{hasText:'Our street'}).first().click();await way('Whole class');await until('back to Whole class, the learner keeps a board of their own',async()=>await head(L).count()===0);
 console.log('PASS Whole class again: one board');
 assert.deepEqual(errors,[]);console.log('PASS follow way live');
} catch(e){if(SHOTS){await T.screenshot({path:SHOTS+'/way-fail-t.png'}).catch(()=>{});await L?.screenshot({path:SHOTS+'/way-fail-l.png'}).catch(()=>{});}throw e;} finally{await browser.close();}
