// “A click only selects.” In the lesson editor a task shows what learners see; clicking an element in it must
// not swap that for a form, a table or an editing grid: the element keeps its size and what it shows, and its
// settings open in the tab on the right. This goes through every element a teacher can add (the import
// fixture makes one of each, the communicative fixtures the activities), records the task's size and visible
// words before the click and compares them after it. The selection outline and the small bar are allowed.
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/element-look.mjs
// LOOK_ONLY=gap,radio runs some kinds; LOOK_SHOTS=dir saves a before and after picture of each that differs.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fsn from 'node:fs';
import {STILL_SWITCHES,BAR_NOT_CHECKED} from './element-look-known.mjs';
import {snapShape,shapeSteps,shapeFaults} from './shape.mjs';
const HOST='.lesson-task-surface__preview, .lesson-task-surface__editor .ProseMirror';
const BASE=process.env.BASE_URL??'http://localhost:5197',ONLY=process.env.LOOK_ONLY?.split(',').filter(Boolean),SHOTS=process.env.LOOK_SHOTS;
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})}),p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:Number(process.env.LOOK_SCALE??1)}),errors=[];
p.on('pageerror',e=>{errors.push(e.message);if(process.env.LOOK_STACK)console.log(String(e.stack).split('\n').slice(0,6).join('\n'));});
try {
 await p.goto(BASE+'/dev.html?seed&as=teacher');await p.waitForFunction(()=>{if (!window.__mockDone) return false;return !!localStorage.mockdemo},null,{timeout:180000});await p.waitForLoadState('networkidle');
 const d=await p.evaluate(async(ONLY)=>{
  const d=JSON.parse(localStorage.mockdemo),fs=await import('/test/mock/firestore.ts'),{addTask}=await import('/src/lib/tasks.ts'),{communicativeFixture}=await import('/test/communicative-fixtures.ts');
  const {importElements}=await import('/test/ai/import-types-fixture.mjs'),{nativeImportedElements}=await import('/functions/ai/import-elements.js'),parts=await import('/src/communicative/activityParts.ts');const {flattenTask}=await import('/src/lib/worksheet.ts');const {mergeKey}=await import('/src/lib/questions.ts');
  const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`;const clear0=async()=>{for(const k of Object.keys(JSON.parse(localStorage.getItem('mockfs'))))if(k.startsWith(prefix))await fs.deleteDoc(fs.doc({},k));};
  const made=[];
  for(const [kind,el] of Object.entries(importElements)){
   if(kind.startsWith('ca-'))continue; // the activities come from their own fixtures, below
   let out;try{out=nativeImportedElements([structuredClone(el)],'look_'+kind.replace(/\W/g,''),{addBank:false});}catch(e){made.push({kind,skip:String(e.message||e)});continue;}
   // The import gives the learners' copy and the answers apart, as a task is stored: the editor shows them joined.
   const stored=Array.isArray(out)?out:out.content;if(!stored?.length){made.push({kind,skip:'the import makes nothing for it'});continue;}
   const content=Array.isArray(out)?stored:mergeKey({type:'doc',content:stored},out.key??{}).content;
   // What the fixture makes must at least lay out (the lesson reads every task): one that cannot is named, not clicked.
   try{flattenTask({title:'Look',instruction:'',content:{type:'doc',content}});}catch(e){made.push({kind,skip:'the fixture’s element cannot be laid out: '+String(e.message||e)});continue;}
   made.push({kind,content});
  }
  for(const kind of ['board',...parts.TYPED_KINDS])made.push({kind:'activity '+kind,content:[communicativeFixture(kind)]});
  // One of each registered kind the import does not make (test/element-look-extra.mjs).
  for(const x of await (await import('/test/element-look-extra.mjs')).extraElements())if(x.only!=='collab')made.push(x);
  const list=made.filter(m=>!ONLY||ONLY.includes(m.kind));
  await clear0();
  await addTask(d.classId,d.itemId,0,'task',{title:'Look start',instructions:'Read.',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'A line of words.'}]}]}});
  // Every registered kind of element, and those the fixtures make (for the small bar's check, below).
  await import('/src/pages/LessonEditor.tsx');const types=n=>[n.type,...(n.content??[]).flatMap(types)];
  d.registered=(await import('/src/editor/elementKinds.ts')).elementKinds().map(([t])=>t);d.types=Object.fromEntries(list.filter(m=>m.content).map(m=>[m.kind,[...new Set(m.content.flatMap(types))]]));
  d.kinds=list.map(m=>({kind:m.kind,skip:m.skip,at:m.at}));d.made=Object.fromEntries(list.filter(m=>m.content).map(m=>[m.kind,m.content]));
  return d;
 },ONLY??null);
 console.log(`${d.kinds.filter(k=>!k.skip).length} elements to click`);
 // One lesson at a time holds a plain task and one element, so an element that stops the page is known by name.
 const lesson=async()=>{
  await p.goto(`${BASE}/dev.html?as=teacher`);await p.waitForFunction(()=>!!window.__mockDone,null,{timeout:60000});
  await p.evaluate(async({d})=>{const fs=await import('/test/mock/firestore.ts');const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`;
   for(const [k,v] of Object.entries(JSON.parse(localStorage.getItem('mockfs'))))if(k.startsWith(prefix)&&k.split('/').length===6&&v.title!=='Look start')await fs.deleteDoc(fs.doc({},k));},{d:{classId:d.classId,itemId:d.itemId}});
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);await p.locator('.task-row').first().waitFor({timeout:20000});
  await p.evaluate(async({d,made})=>{const fs=await import('/test/mock/firestore.ts'),{addTask}=await import('/src/lib/tasks.ts');const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`;
   window.__look=async kind=>{for(const [k,v] of Object.entries(JSON.parse(localStorage.getItem('mockfs'))))if(k.startsWith(prefix)&&k.split('/').length===6&&v.title!=='Look start')await fs.deleteDoc(fs.doc({},k));
    // Each one under its own name, so the row clicked is never the one before it, on its way out.
    window.__lookN=(window.__lookN??0)+1;const title='Look here '+window.__lookN;// Every task starts with a plain line: the place a click goes to when it leaves the element.
    const first=made[kind][0],plain=first?.type==='paragraph'&&first.content?.length===1&&first.content[0].text==='Complete the source activity.';
    await addTask(d.classId,d.itemId,1,'task',{title,instructions:'Do this.',content:{type:'doc',content:plain?made[kind]:[{type:'paragraph',content:[{type:'text',text:'Complete the source activity.'}]},...made[kind]]}});return title;};},{d:{classId:d.classId,itemId:d.itemId},made:d.made});
 };
 const rows=[],skipped=[];const controls=[];
 // What the task shows: its box and its words, as a teacher reads them.
 const measure=which=>p.evaluate((which)=>{
  const host=document.querySelector(which==='rest'?'.lesson-task-surface__preview':'.lesson-task-surface__editor .ProseMirror');if(!host)return null;
  const kids=[...host.children].filter(e=>!e.matches('.lesson-task-surface__edit, .ProseMirror-separator, .ProseMirror-trailingBreak')&&e.getClientRects().length);
  let top=Infinity,bottom=-Infinity,left=Infinity,right=-Infinity;for(const k of kids){const r=k.getBoundingClientRect();if(!r.width&&!r.height)continue;top=Math.min(top,r.top);bottom=Math.max(bottom,r.bottom);left=Math.min(left,r.left);right=Math.max(right,r.right);}
  const shown=e=>{const s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>0.05;};
  const words=[],boxes=[];const walk=n=>{if(n.nodeType===3){const t=n.textContent.replace(/[\u200b\ufeff]/g,'').trim();if(t)words.push(t);return;}if(n.nodeType!==1||!shown(n)||n.matches('.lesson-task-surface__edit, .sr-only, svg, .ProseMirror-gapcursor'))return;
   // An activity's typing box stands over the words it holds, which are still on the page under it: it is read apart (boxes).
   if(n.matches('.ca-part-edit')){boxes.push((n.value||'').trim());return;}
   if(n.matches('input, textarea')){const v=n.value||'';if(v.trim())words.push(v.trim());return;}for(const c of n.childNodes)walk(c);};
  for(const k of kids)walk(k);
  return {top:Math.round(top),height:Math.round(bottom-top),width:Math.round(right-left),text:words.join(' ').replace(/\s+/g,' ').trim(),boxes};
 },which);
 await lesson();
 // The page as it stands once it has stopped changing (an element can take a moment to draw itself).
 const settled=async()=>{let last=null;for(let i=0;i<40;i++){const which=await p.locator('.lesson-task-surface__preview').isVisible()?'rest':'edit',m=await measure(which);if(m&&last&&m.text===last.text&&m.height===last.height&&m.top===last.top&&i>=3)return m;last=m;await p.waitForTimeout(250);}return last;};
 for(const {kind,skip,at} of d.kinds){
  if(skip){skipped.push(`${kind} (${skip})`);continue;}
  const safe=kind.replace(/\W+/g,'-');
  const errs=errors.length,stopped=()=>{const crash=[...new Set(errors.slice(errs))].join(' | ');errors.length=errs;return crash;};
  // Back to a page that always loads, to make this element's lesson.
  if(!await p.locator('.task-row').filter({hasText:'Look start'}).count()||!await p.evaluate(()=>typeof window.__look==='function').catch(()=>false))await lesson();
  // The task before is saved before it is taken away (an element may change its task as its settings open): a save
  // that lands on a task that is gone leaves the lesson “Not saved”, and no other task opens.
  for(let i=0;i<60&&await p.locator('.save-state:is(.saving, .unsaved)').count();i++)await p.waitForTimeout(250);
  const title=await p.evaluate(k=>window.__look(k),kind);
  const made=p.locator('.task-row').filter({hasText:title}).first();
  try{await p.locator('.task-row').filter({hasText:'Look start'}).first().click({timeout:8000});await made.click({timeout:8000});}catch{rows.push({kind,fault:'the page stops: '+(stopped().slice(0,200)||'the lesson does not show')});await lesson().catch(()=>{});continue;}
  // A task opens ready to edit, drawn as it is with nothing chosen: that is the look a click must keep.
  const page=p.locator('.lesson-task-surface__editor .ProseMirror').first(),rest=p.locator('.lesson-task-surface__preview');
  try{await page.waitFor({timeout:8000});}catch{const crash=stopped();rows.push({kind,fault:crash?'the page stops: '+crash.slice(0,200):'the task does not open'});if(crash)await lesson().catch(()=>{});continue;}
  // Nothing of the element is chosen to begin with: the cursor goes in the task's plain first line, when it has one.
  const plain=page.locator(':scope > p').first();
  if(await plain.count()&&(await plain.innerText()).trim()==='Complete the source activity.'&&await plain.evaluate(e=>!e.querySelector('.react-renderer, img'))){const r=await plain.boundingBox();await p.mouse.click(r.x+6,r.y+r.height/2);await p.waitForTimeout(300);}
  const docOf=()=>p.evaluate(()=>JSON.stringify(document.querySelector('.lesson-task-surface__editor .ProseMirror')?.editor?.getJSON()??null));
  await p.mouse.move(700,890);
  const before=await settled(),docBefore=await docOf(),shape0=await p.evaluate(snapShape,HOST);
  if(!before||!Number.isFinite(before.height)){rows.push({kind,fault:'nothing shows'});continue;}
  // It is this element's task that is open (not the one before it, or the first).
  if(!docBefore||docBefore.includes('A line of words.')){rows.push({kind,fault:'its task did not open: the lesson shows '+String(docBefore).slice(0,120)+' | tasks: '+(await p.locator('.task-row').allInnerTexts()).join(' / ').replace(/\s+/g,' ')+' | wanted '+title});if(SHOTS)await p.screenshot({path:`${SHOTS}/${safe}-notopen.png`});continue;}
  // Click the element itself: the first thing of it on the page, a little inside its top left corner.
  // A dialogue is clicked on a speaker's name (it used to give the line to the next speaker).
  // An element named by its node (one in a line of words): the node itself, found in the lesson by its type.
  // (The task opens a moment after its row is clicked: look until its element is there.)
  const findNode=()=>p.evaluate((type)=>{const e=document.querySelector('.lesson-task-surface__editor .ProseMirror')?.editor;let pos=-1;e?.state.doc.descendants((n,at)=>{if(pos<0&&n.type.name===type)pos=at;return pos<0;});const dom=pos<0?null:e.view.nodeDOM(pos);const r=dom?.getBoundingClientRect?.();return r&&r.width>0?{x:r.left+Math.min(r.width/2,40),y:r.top+Math.min(r.height/2,16)}:{why:!e?'no editor':pos<0?'its task holds '+JSON.stringify(e.getJSON()).slice(0,160):'it has no size'};},at);
  let nodePoint=null;if(at)for(let i=0;i<40;i++){nodePoint=await findNode();if(!nodePoint.why)break;await p.waitForTimeout(200);}
  if(at&&nodePoint.why){rows.push({kind,fault:'the lesson does not show a '+at+': '+nodePoint.why});continue;}
  const point=nodePoint??(kind==='dialogue'?await p.locator('.lesson-task-surface__editor .dl-who').first().boundingBox().then(r=>({x:r.x+r.width/2,y:r.y+r.height/2})):await p.evaluate(()=>{
   const host=document.querySelector('.lesson-task-surface__preview')?.getClientRects().length?document.querySelector('.lesson-task-surface__preview'):document.querySelector('.lesson-task-surface__editor .ProseMirror');
   const kids=[...host.children].filter(e=>!e.matches('.lesson-task-surface__edit')&&e.getClientRects().length);
   const ok=r=>r&&r.width>3&&r.height>3&&r.top>=0&&r.bottom<=innerHeight;
   for(const k of kids)for(const e of [...(k.matches('.react-renderer')?[k]:[]),...k.querySelectorAll('.react-renderer, img, svg, canvas, table, input, select, textarea, button, [role="button"], [class*="chip"], [class*="card"]')])if(ok(e.getBoundingClientRect())){const r=e.getBoundingClientRect();return {x:r.left+Math.min(r.width/2,40),y:r.top+Math.min(r.height/2,16)};}
   const last=kids[kids.length-1]?.getBoundingClientRect();return last?{x:last.left+Math.min(last.width/2,60),y:last.top+Math.min(last.height/2,20)}:null;
  }));
  if(!point){rows.push({kind,fault:'nothing to click'});continue;}
  if(SHOTS)await p.screenshot({path:`${SHOTS}/${safe}-1.png`});
  await p.mouse.click(point.x,point.y);await p.waitForTimeout(400);await p.mouse.move(700,890);
  const after=await settled(),shape1=await p.evaluate(snapShape,HOST),bar=await p.locator('.el-quick').count(),tab=await p.locator('.el-tabs [role="tab"][aria-selected="true"], .el-win .el-name').first().innerText({timeout:500}).catch(()=>'');
  if(!after){rows.push({kind,fault:'nothing shows after the click'});continue;}
  // LOOK_CONTROLS=file lists the choices each chosen element still shows on the page itself (a sweep, not a check).
  if(process.env.LOOK_CONTROLS){const found=await p.evaluate((PAGE)=>{const out=[];const seen=root=>{for(const e of root.querySelectorAll('select, [role="radiogroup"], [role="combobox"], input[type="checkbox"], input[type="radio"], .seg, .nsel, [aria-haspopup="listbox"]')){if(!e.getClientRects().length||e.closest('.pf-paper'))continue;if(e.parentElement?.closest('[role="radiogroup"], .seg'))continue;out.push((e.getAttribute('aria-label')||e.closest('label')?.innerText||e.innerText||e.className||e.tagName).replace(/\s+/g,' ').trim().slice(0,50));}};const host=document.querySelector(PAGE);if(host)seen(host);return out;},'.lesson-task-surface__editor .ProseMirror');controls.push({kind,found});}
  const row={kind,dTop:after.top-before.top,dHeight:after.height-before.height,dWidth:after.width-before.width,sameWords:after.text===before.text&&after.boxes.every(b=>!b||before.text.includes(b.replace(/\s+/g,' '))),bar:!!bar,tab:tab.trim()};
  if(!row.sameWords){let i=0;while(i<before.text.length&&before.text[i]===after.text[i])i++;row.was=before.text.slice(Math.max(0,i-20),i+50);row.now=after.text.slice(Math.max(0,i-20),i+50);}
  // The lift is 2 px and the ring stands outside the element: nothing else may move or change size.
  row.moved=Math.abs(row.dTop)>3||Math.abs(row.dHeight)>4||Math.abs(row.dWidth)>4;
  // A click chooses: it never changes what the lesson holds.
  row.changed=await docOf()!==docBefore;
  // The firm check: nothing in the task moves, changes size or appears, to half a pixel: at the click, at a second
  // click, at a click on a gap or an option inside it, and after a click away (test/shape.mjs).
  row.shape=shapeFaults(await shapeSteps(p,{host:HOST,rest:shape0,first:shape1,point,settled,away:async()=>{
   const r=await p.locator('.lesson-task-surface__editor .ProseMirror > p').first().boundingBox();return r?{x:r.x+6,y:r.y+r.height/2}:null;}}));
  row.changed=row.changed||await docOf()!==docBefore;
  row.switches=row.moved||!row.sameWords||row.changed||row.shape.length>0;
  // The small bar offers nothing the settings lack: each of its choices is there too, in the same words.
  if(bar){
   const quick=await p.locator('.el-quick > :not(.el-more):not(.el-settings)').evaluateAll(list=>list.map(e=>(e.textContent||'').replace(/\s+/g,' ').trim()).filter(Boolean));
   const opener=p.locator('.el-quick').getByRole('button',{name:'Settings',exact:true});
   if(!await p.locator('.el-win').count()&&await opener.count()&&await opener.isVisible()){await opener.click();await p.locator('.el-win').first().waitFor({timeout:5000}).catch(()=>{});}
   const inTab=await p.locator('.el-win').first().evaluate(el=>[...el.querySelectorAll('button, .el-label, [role="combobox"]')].map(e=>(e.textContent||'').replace(/\s+/g,' ').trim()),null,{timeout:3000}).catch(()=>null);
   row.quick=quick;row.chosen=await p.evaluate(()=>{const e=document.querySelector('.lesson-task-surface__editor .ProseMirror')?.editor,s=e?.state.selection;return s?.node?.type.name??null;});
   if(quick.length>2)row.barFault=`the small bar has ${quick.length} choices`;
   else if(quick.length&&!inTab)row.barFault='the small bar shows, but its settings do not open';
   else{const lacks=quick.filter(q=>!inTab.includes(q));if(lacks.length)row.barFault=`on the small bar but not in the settings: ${lacks.join(', ')}`;}
  }
  if(SHOTS){if(row.switches||process.env.LOOK_KEEP)await p.screenshot({path:`${SHOTS}/${safe}-2.png`});if(process.env.LOOK_KEEP){const b=p.locator('.el-quick').getByRole('button',{name:'Settings',exact:true});if(await b.count()){await b.click();await p.waitForTimeout(500);await p.screenshot({path:`${SHOTS}/${safe}-3.png`});}}if(!row.switches)fsn.rmSync(`${SHOTS}/${safe}-1.png`,{force:true});}
  rows.push(row);
  await p.keyboard.press('Escape');await p.keyboard.press('Escape');
 }
 const line=r=>r.fault?`${r.kind}: ${r.fault}`:`${r.kind}: ${r.moved?`moves or changes size (top ${r.dTop}, height ${r.dHeight}, width ${r.dWidth}) `:''}${r.changed?'the click changes the lesson ':''}${r.sameWords?'':`words change (“${r.was}” → “${r.now}”) `}${(r.shape??[]).join(' | ')} ${r.bar?'':'[no small bar] '}${r.tab?`[${r.tab}]`:'[no settings]'}`;
 const bad=rows.filter(r=>r.fault||r.switches),good=rows.filter(r=>!r.fault&&!r.switches);
 console.log(`\n${good.length} of ${rows.length} elements keep their look when clicked:`);console.log(good.map(r=>r.kind).join(', '));
 console.log(`\n${bad.length} still switch view:`);for(const r of bad)console.log('  '+line(r));
 if(skipped.length)console.log('\nNot made: '+skipped.join('; '));
 if(process.env.LOOK_JSON)fsn.writeFileSync(process.env.LOOK_JSON,JSON.stringify(rows,null,1));
 if(process.env.LOOK_CONTROLS)fsn.writeFileSync(process.env.LOOK_CONTROLS,JSON.stringify(controls,null,1));
 const barFaults=rows.filter(r=>r.barFault);
 console.log(`\nThe small bar offers nothing the settings lack: ${rows.filter(r=>r.bar&&!r.barFault).length} of ${rows.filter(r=>r.bar).length} elements with a small bar`);for(const r of barFaults)console.log('  '+r.kind+': '+r.barFault);
 assert.deepEqual(barFaults.map(r=>r.kind+': '+r.barFault),[],'The small bar and the settings differ');
 // Which registered kinds the fixtures made, so each one's bar was compared with its settings.
 const madeTypes=new Set(Object.values(d.types).flat()),unmade=d.registered.filter(t=>!madeTypes.has(t)).sort();
 console.log('\nRegistered kinds no fixture makes (their bar is not compared here): '+(unmade.join(', ')||'none'));
 if(!ONLY){
  assert.deepEqual(unmade,[...BAR_NOT_CHECKED].sort(),'The registered kinds no fixture makes differ from BAR_NOT_CHECKED (test/element-look-known.mjs)');
  // The list of those known to switch may only shrink: a new one fails, and one that is put right must leave the list.
  const known=new Set(STILL_SWITCHES),now=new Set(bad.map(r=>r.kind));
  const fresh=[...now].filter(k=>!known.has(k)),mended=[...known].filter(k=>!now.has(k)&&rows.some(r=>r.kind===k));
  assert.deepEqual(fresh,[],'These elements switch view when clicked, and are not on the known list:\n'+bad.filter(r=>fresh.includes(r.kind)).map(line).join('\n'));
  assert.deepEqual(mended,[],'These keep their look now: take them out of STILL_SWITCHES (test/element-look-known.mjs): '+mended.join(', '));
 }
 assert.deepEqual(errors,[],'page errors: '+errors.join(' | '));
 console.log(`\nPASS element look${STILL_SWITCHES.length&&!ONLY?` (${STILL_SWITCHES.length} known to switch view still)`:''}`);
} catch(e) { if(errors.length)console.log('Page errors: '+errors.slice(0,5).join(' | ')); if(SHOTS)await p.screenshot({path:SHOTS+'/fail.png'}).catch(()=>{}); throw e; } finally { await browser.close(); }
