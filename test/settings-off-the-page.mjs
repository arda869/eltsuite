// A diagram, a timeline and a drawing board keep their settings beside the page, not above themselves on it:
// the kind of diagram and “Add a branch”, a timeline's marks, NOW and its ends, and how a
// board shows. Who draws together on a board is the task's choice, under Teach live. Each still does its job from the settings.
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/settings-off-the-page.mjs
// OFF_SHOTS=dir saves pictures.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const BASE=process.env.BASE_URL??'http://localhost:5197',SHOTS=process.env.OFF_SHOTS;
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})}),p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
const shot=async name=>{if(SHOTS)await p.screenshot({path:`${SHOTS}/${name}.png`});};
try {
 await p.goto(BASE+'/dev.html?seed&as=teacher');await p.waitForFunction(()=>{if (!window.__mockDone) return false;return !!localStorage.mockdemo},null,{timeout:180000});await p.waitForLoadState('networkidle');
 const d=await p.evaluate(async()=>{
  const d=JSON.parse(localStorage.mockdemo),fs=await import('/test/mock/firestore.ts'),{addTask}=await import('/src/lib/tasks.ts');
  const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`;for(const k of Object.keys(JSON.parse(localStorage.getItem('mockfs'))))if(k.startsWith(prefix))await fs.deleteDoc(fs.doc({},k));
  const para=t=>({type:'paragraph',content:[{type:'text',text:t}]}),cell=t=>({type:'diagramCell',content:[para(t)]});
  const task=(i,title,node)=>addTask(d.classId,d.itemId,i,'task',{title,instructions:'Look.',content:{type:'doc',content:[para('A line before.'),node,para('A line after.')]}});
  await task(0,'Warm up',para('Words.'));
  await task(1,'Off diagram',{type:'diagram',attrs:{id:'dg1',kind:'flow',title:'Making tea'},content:[cell('Boil the water'),cell('Add the tea')]});
  await task(2,'Off timeline',{type:'timeline',attrs:{id:'tl1',title:'Past simple',sentence:'I went home.',now:600,showNow:true,ends:true,items:[]}});
  await task(3,'Off board',{type:'drawBoard',attrs:{id:'bd1',prompt:'Draw your street',scope:'class',display:'expand'}});
  return d;
 });
 await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);await p.locator('.task-row').first().waitFor();
 const PAGE='.lesson-task-surface__editor .ProseMirror',page=p.locator(PAGE).first(),win=p.locator('.el-win').first(),bar=p.locator('.el-quick');
 const attrs=type=>page.evaluate((el,type)=>{let a=null;el.editor.state.doc.descendants(n=>{if(!a&&n.type.name===type)a={...n.attrs,children:n.childCount};return !a;});return a;},type);
 const until=async(what,f)=>{for(let i=0;i<60;i++){if(await f())return;await p.waitForTimeout(100);}assert.fail(what);};
 // The settings' own controls that stand on the page, in the element: there must be none.
 const onPage=type=>page.evaluate((el,type)=>{let pos=-1;el.editor.state.doc.descendants((n,at)=>{if(pos<0&&n.type.name===type)pos=at;return pos<0;});const dom=el.editor.view.nodeDOM(pos);
  return [...dom.querySelectorAll('.dg-ed-head [role="combobox"], .dg-ed-head .sel, .dg-ed-head .btn, .tl-add, .tl-opt, .co-settings, .md-set')].filter(e=>e.getClientRects().length).map(e=>(e.getAttribute('aria-label')||e.textContent||'').replace(/\s+/g,' ').trim().slice(0,40));},type);
 const choose=async(title,type,at)=>{
  await p.locator('.task-row',{hasText:title}).first().click();await until(title+' does not open',async()=>!!(await attrs(type)));await p.waitForTimeout(600);
  assert.deepEqual(await onPage(type),[],`${title}: settings stand on the page, at rest`);
  const box=await page.evaluate((el,type)=>{let pos=-1;el.editor.state.doc.descendants((n,a)=>{if(pos<0&&n.type.name===type)pos=a;return pos<0;});const r=el.editor.view.nodeDOM(pos).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};},type);
  const pt=at(box);await p.mouse.click(pt.x,pt.y);await p.waitForTimeout(500);await bar.waitFor();
  if(!await win.count())await bar.getByRole('button',{name:'Settings',exact:true}).click();
  await win.waitFor();assert.deepEqual(await onPage(type),[],`${title}: settings stand on the page, chosen`);
 };
 // A select in the settings, by the label over it.
 const pick=async(label,option)=>{await win.locator('.el-choice, .el-field',{hasText:label}).locator('.sel, [aria-haspopup="listbox"], [role="combobox"]').first().click();await p.getByRole('option',{name:option}).first().click();};

 // 1. The diagram: its kind and “Add a step” are in the settings; the title is typed where it shows.
 await choose('Off diagram','diagram',b=>({x:b.x+b.width/2,y:b.y+b.height-30}));
 assert.equal((await p.locator('.el-tabs [role="tab"][aria-selected="true"]').innerText()).trim(),'Flow chart');
 await win.getByRole('button',{name:'Add a step',exact:true}).click();await until('Add a step adds no box',async()=>(await attrs('diagram')).children===3);
 await pick('Kind of diagram','Cline');await until('the kind does not change',async()=>(await attrs('diagram')).kind==='cline');
 assert.equal((await attrs('diagram')).children,3,'changing the kind loses a box');
 await shot('diagram');console.log('PASS a diagram: its kind and Add a step are in its settings, not above it');
 await p.keyboard.press('Escape');

 // 2. The timeline: marks are added from the settings; NOW and the ends are ticked there.
 await choose('Off timeline','timeline',b=>({x:b.x+b.width/2,y:b.y+b.height/2}));
 await pick('Add a mark',/^Event/);await until('Add a mark adds none',async()=>(await attrs('timeline')).items.length===1);
 assert.equal((await attrs('timeline')).items[0].kind,'event');
 await win.getByRole('checkbox',{name:'NOW',exact:true}).uncheck();await until('NOW stays',async()=>(await attrs('timeline')).showNow===false);
 await win.getByRole('checkbox',{name:'Show Past and Future at the ends'}).uncheck();await until('the ends stay',async()=>(await attrs('timeline')).ends===false);
 assert.deepEqual(await onPage('timeline'),[]);
 await shot('timeline');console.log('PASS a timeline: Add a mark, NOW and the ends are in its settings, not above it');
 await p.keyboard.press('Escape');

 // 3. The drawing board: how it shows; who draws together is under Teach live.
 await choose('Off board','drawBoard',b=>({x:b.x+b.width-6,y:b.y+6}));
 assert.equal((await p.locator('.el-tabs [role="tab"][aria-selected="true"]').innerText()).trim(),'Drawing board');
 // Who draws together is the task's own choice, under Teach live: the board's settings have no second one.
 assert.equal(await win.getByRole('radiogroup',{name:'One board for'}).count(),0,'the board asks who draws together beside Teach live');
 await pick('Shows','Full screen');await until('how it shows does not change',async()=>(await attrs('drawBoard')).display==='full');
 assert.deepEqual(await onPage('drawBoard'),[]);
 await p.locator('.el-tabs [role="tab"]',{hasText:'Teach live'}).click();
 for(const [way,scope] of [['In groups','group'],['On their own','solo'],['Whole class','class']]){const who=p.locator('.task-pane [data-setting="who"]');await who.getByRole('button',{name:/^Interaction/}).or(who.getByRole('combobox',{name:/Interaction/})).first().click();await p.getByRole('option',{name:new RegExp('^'+way)}).first().click();await until('the board does not follow '+way,async()=>p.evaluate(scope=>{const t=Object.values(JSON.parse(localStorage.mockfs)).find(v=>v?.title==='Off board'&&v.kind==='task');return JSON.stringify(t?.content??null).includes(`"scope":"${scope}"`);},scope));}
 console.log('PASS a drawing board: who draws together is chosen under Teach live, and the board follows it');
 await shot('board');console.log('PASS a drawing board: how it shows is in its settings, not above it');
 assert.deepEqual(errors,[],'page errors: '+errors.join(' | '));
 console.log('PASS settings off the page');
} catch(e){ if(SHOTS)await p.screenshot({path:`${SHOTS}/fail.png`}).catch(()=>{}); throw e; } finally { await browser.close(); }
