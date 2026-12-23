// Nothing stands above an activity. The small bar of a chosen block goes under it; a block too tall to leave room
// there (a board game, a long table) has it at the bottom of the part of the page that shows, at the right, inside
// the window: never above the element, and never over the task's heading. Checked as the page scrolls too.
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/bar-never-above.mjs
// BAR_SHOTS=dir saves pictures.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const BASE=process.env.BASE_URL??'http://localhost:5197',SHOTS=process.env.BAR_SHOTS;
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})}),p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:SHOTS?2:1}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
try {
 await p.goto(BASE+'/dev.html?seed&as=teacher');await p.waitForFunction(()=>window.__mockDone&&!!localStorage.mockdemo,null,{timeout:180000});await p.waitForLoadState('networkidle');
 const d=await p.evaluate(async()=>{
  const d=JSON.parse(localStorage.mockdemo),fs=await import('/test/mock/firestore.ts'),{addTask}=await import('/src/lib/tasks.ts'),{communicativeFixture}=await import('/test/communicative-fixtures.ts');
  const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`;for(const k of Object.keys(JSON.parse(localStorage.getItem('mockfs'))))if(k.startsWith(prefix))await fs.deleteDoc(fs.doc({},k));
  const para=t=>({type:'paragraph',content:[{type:'text',text:t}]}),cell=(type,t)=>({type,content:[para(t)]});
  const table={type:'table',content:[{type:'tableRow',content:[cell('tableHeader','Verb'),cell('tableHeader','Past simple'),cell('tableHeader','Past participle')]},...Array.from({length:26},(_,i)=>({type:'tableRow',content:[cell('tableCell','verb '+(i+1)),cell('tableCell','past '+(i+1)),cell('tableCell','done '+(i+1))]}))]};
  const task=(i,title,node)=>addTask(d.classId,d.itemId,i,'task',{title,instructions:'Play the game with a partner.',content:{type:'doc',content:[para('A line before.'),node,para('A line after.')]}});
  await task(0,'Warm up',para('Words.'));
  await task(1,'Tall board',communicativeFixture('board'));
  await task(2,'Tall table',table);
  return d;
 });
 await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);await p.locator('.task-row').first().waitFor();
 const PAGE='.lesson-task-surface__editor .ProseMirror',page=p.locator(PAGE).first(),bar=p.locator('.el-quick');
 const look=type=>page.evaluate((el,type)=>{
  let pos=-1;el.editor.state.doc.descendants((n,a)=>{if(pos<0&&n.type.name===type)pos=a;return pos<0;});
  let dom=el.editor.view.nodeDOM(pos);if(type==='table')dom=dom.closest('.tableWrapper')??dom;
  const r=dom.getBoundingClientRect(),q=[...document.querySelectorAll('.el-quick')].find(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden')?.getBoundingClientRect();
  let clip=el;while(clip&&!/auto|scroll/.test(getComputedStyle(clip).overflowY))clip=clip.parentElement;
  const c=(clip??document.documentElement).getBoundingClientRect();
  // The task's heading: its title and instruction, above the page.
  const head=[...document.querySelectorAll('.lesson-task-surface__head, .task-head, .cp-head')].find(e=>e.getClientRects().length)?.getBoundingClientRect();
  const sq=b=>b&&{top:Math.round(b.top),bottom:Math.round(b.bottom),left:Math.round(b.left),right:Math.round(b.right)};
  return {el:sq(r),bar:sq(q),clip:sq(c),head:sq(head),canScroll:clip?clip.scrollHeight-clip.clientHeight:0,page:sq(el.getBoundingClientRect())};},type);
 const scrollBy=y=>page.evaluate((el,y)=>{let clip=el;while(clip&&!/auto|scroll/.test(getComputedStyle(clip).overflowY))clip=clip.parentElement;clip?.scrollBy(0,y);},y);
 const check=async(title,type,when)=>{
  const s=await look(type);
  assert.ok(s.bar,`${title}, ${when}: the small bar does not show`);
  assert.ok(s.bar.top>=s.el.top-1,`${title}, ${when}: the small bar stands above the element: ${JSON.stringify(s)}`);
  assert.ok(s.bar.left>=0&&s.bar.top>=0&&s.bar.right<=1440&&s.bar.bottom<=900,`${title}, ${when}: the small bar is outside the window: ${JSON.stringify(s.bar)}`);
  if(s.head)assert.ok(s.bar.top>=s.head.bottom-1||s.bar.left>=s.head.right||s.bar.right<=s.head.left,`${title}, ${when}: the small bar covers the task's heading: ${JSON.stringify(s)}`);
  // No room under it in the part of the page that shows: at the bottom of that part, at the right.
  if(s.el.bottom+6+(s.bar.bottom-s.bar.top)>Math.min(s.clip.bottom,892)){
   assert.ok(Math.abs(Math.min(s.clip.bottom,892)-s.bar.bottom)<=16,`${title}, ${when}: the small bar is not at the bottom of the part of the page that shows: ${JSON.stringify(s)}`);
   assert.ok(Math.abs(s.page.right-s.bar.right)<=16,`${title}, ${when}: the small bar is not at the right of the page: ${JSON.stringify(s)}`);
  } else assert.ok(s.bar.top>=s.el.bottom-1,`${title}, ${when}: there is room under the element, and the small bar is not there: ${JSON.stringify(s)}`);
  return s;
 };
 for(const [title,type] of [['Tall board','communicativeActivity'],['Tall table','table']]){
  await p.locator('.task-row',{hasText:title}).first().click();
  for(let i=0;i<60&&!(await page.evaluate((el,type)=>{let f=false;el.editor?.state.doc.descendants(n=>{if(n.type.name===type)f=true;return !f;});return f;},type));i++)await p.waitForTimeout(100);
  await p.waitForTimeout(700);
  const at=await look(type);
  assert.ok(at.el.bottom-at.el.top>at.clip.bottom-at.clip.top-80,`${title}: the fixture is not tall enough to fill the page (${at.el.bottom-at.el.top} px)`);
  await p.mouse.click(at.el.left+(type==='table'?40:30),Math.max(at.el.top,at.clip.top)+(type==='table'?16:60));await bar.first().waitFor();await p.waitForTimeout(500);
  await check(title,type,'chosen');
  if(SHOTS)await p.screenshot({path:`${SHOTS}/${title.toLowerCase().replace(' ','-')}.png`});
  // Scrolled down by parts, to its end: still never above it.
  for(let i=1;i<=6;i++){await scrollBy(220);await p.waitForTimeout(350);const s=await look(type);if(!s.bar||s.el.bottom<s.clip.top)break;await check(title,type,`scrolled ${i*220} px`);}
  if(SHOTS)await p.screenshot({path:`${SHOTS}/${title.toLowerCase().replace(' ','-')}-scrolled.png`});
  await p.keyboard.press('Escape');
  console.log(`PASS ${title.toLowerCase()}: the small bar is never above it`);
 }
 assert.deepEqual(errors,[],'page errors: '+errors.join(' | '));
 console.log('PASS bar never above');
} catch(e){ if(SHOTS)await p.screenshot({path:`${SHOTS}/bar-fail.png`}).catch(()=>{}); throw e; } finally { await browser.close(); }
