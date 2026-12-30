// An element's settings are a tab in the right-hand pane, beside “Teach live”. A small bar by the chosen
// element holds its one or two most used choices and ⋯; everything the bar and ⋯ offer is in the tab too.
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/element-tab.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const BASE=process.env.BASE_URL??'http://localhost:5197';
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})}),p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
const PIC='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#c9a777"/><circle cx="90" cy="80" r="40" fill="#b5533c"/></svg>');
try {
 await p.goto(BASE+'/dev.html?seed&as=teacher');await p.waitForFunction(()=>{if (!window.__mockDone) return false;return !!localStorage.mockdemo},null,{timeout:180000});await p.waitForLoadState('networkidle');
 const d=await p.evaluate(async(PIC)=>{
  const d=JSON.parse(localStorage.mockdemo),fs=await import('/test/mock/firestore.ts'),{addTask}=await import('/src/lib/tasks.ts'),{communicativeFixture}=await import('/test/communicative-fixtures.ts');
  const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`;for(const k of Object.keys(JSON.parse(localStorage.getItem('mockfs'))))if(k.startsWith(prefix))await fs.deleteDoc(fs.doc({},k));
  const t=text=>({type:'text',text}),P=(...c)=>({type:'paragraph',content:c}),G=(id,...a)=>({type:'gap',attrs:{id,answers:a}});
  const tasks=[
   {title:'Tab gaps',instructions:'Complete the message.',content:{type:'doc',content:[P(t('I '),G('g1','have been'),t(' to Portugal three times.')),P(t('Last summer we '),G('g2','took'),t(' the slow train along the river.')),P(t('It '),G('g3','stopped'),t(' for two hours.'))]}},
   {title:'Tab picture',instructions:'Look at the picture.',content:{type:'doc',content:[P({type:'picture',attrs:{src:PIC,alt:'A red circle on sand',size:'m',id:'pic1'}}),P(t('Write three sentences about it.'))]}},
   {title:'Tab board',instructions:'Roll and move.',content:{type:'doc',content:[communicativeFixture('board')]}},
   {title:'Tab bingo',instructions:'Listen and mark.',content:{type:'doc',content:[communicativeFixture('bingo')]}},
   {title:'Tab choice',instructions:'Choose.',content:{type:'doc',content:[P(t('Yesterday we '),{type:'choice',attrs:{id:'c1',options:['went','goes','gone'],correct:0,multi:false,display:'radio'}},t(' to school.'))]}},
   {title:'Tab table',instructions:'Read.',content:{type:'doc',content:[{type:'table',content:[['Verb','Past'],['go','went']].map(r=>({type:'tableRow',content:r.map(c=>({type:'tableCell',content:[P(t(c))]}))}))},P(t('Use two of the verbs.'))]}},
  ];
  let n=0;for(const task of tasks)await addTask(d.classId,d.itemId,n++,'task',task);
  return d;
 },PIC);
 await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);await p.locator('.task-row').first().waitFor();
 const tab=p.locator('.el-tabs [role="tab"][aria-selected="true"]'),win=p.locator('.el-win'),bar=p.locator('.el-quick'),side=p.locator('.task-side.folds');
 const open=async title=>{await p.locator('.task-row',{hasText:title}).first().click();await p.locator('.task-frame').first().waitFor();await p.waitForTimeout(600);
  await edit();};
 // A task at rest shows its answers: a click on it goes back to editing.
 const edit=async()=>{const rest=p.locator('.lesson-task-surface__preview');if(await rest.isVisible())await rest.click({position:{x:8,y:8}});await p.waitForTimeout(400);};
 const box=async l=>{const r=await l.boundingBox();assert.ok(r,'not on the page');return r;};
 const clickMid=async l=>{const r=await box(l);await p.mouse.click(r.x+r.width/2,r.y+r.height/2);};
 const steady=async l=>{let last='';for(let i=0;i<30;i++){const r=await l.boundingBox().catch(()=>null),now=r?[r.x,r.y,r.width,r.height].map(Math.round).join():'';if(now&&now===last)return r;last=now;await p.waitForTimeout(100);}return box(l);};
 // The words of a control, as a teacher reads them.
 const words=l=>l.evaluateAll(list=>list.map(e=>(e.getAttribute('aria-label')||e.textContent||'').replace(/\s+/g,' ').trim()).filter(Boolean));

 // What every element's tab and small bar must be.
 // A task with nothing to set keeps its pane, which says so: its elements' settings are a tab there like any other
 // (they stood by themselves in the page's margin before the pane stayed).
 async function wholeTab(name,what){
  await tab.waitFor();assert.equal((await tab.innerText()).trim(),name,what+': the tab is named after the element');
  assert.deepEqual(await words(p.locator('.el-tabs [role="tab"]')),['Teach live',name],what+': the pane has two tabs');
  await p.locator('.task-side.folds .el-win.in-tab').waitFor();
  assert.equal(await p.locator('.el-win.el-sheet').count(),0,what+': the settings also stand by themselves, outside the pane');
  const pane=await steady(side),b=await steady(bar),view=p.viewportSize();
  assert.ok(pane.width>=299.5,`${what}: the pane is ${pane.width} px, under 300`);
  assert.ok(b.x>=0&&b.y>=0&&b.x+b.width<=view.width&&b.y+b.height<=view.height,what+': the small bar is outside the screen');
  const b2=await steady(bar);assert.ok(b2.x+b2.width<=pane.x+1,what+': the small bar is under the settings');
  assert.ok(Math.abs(b.height-36)<=1,`${what}: the small bar is ${b.height} px high`);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,what+': the page scrolls sideways');
  // The bar: one or two choices, then ⋯. Each is in the tab, in the same words.
  const quick=await bar.locator(':scope > :not(.el-more):not(.el-settings)').evaluateAll(list=>list.map(e=>(e.textContent||'').replace(/\s+/g,' ').trim()));
  assert.ok(quick.length>=1&&quick.length<=2,`${what}: the small bar has ${quick.length} choices (${quick.join(', ')})`);
  assert.equal(await bar.locator('.el-settings').count(),0,what+': “Settings” shows although the tab is open');
  const inTab=await win.evaluate(el=>[...el.querySelectorAll('button, .el-label, [role="combobox"]')].map(e=>(e.textContent||'').replace(/\s+/g,' ').trim()));
  for(const q of quick)assert.ok(inTab.includes(q),`${what}: “${q}” is on the small bar but not in the tab (${inTab.join(' | ')})`);
  await bar.locator('.el-more').click();const menu=p.locator('.block-menu:not(.is-inline)');await menu.waitFor();
  const acts=(await menu.getByRole('menuitem').evaluateAll(list=>list.map(e=>[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join(''))));
  assert.deepEqual(acts,['Duplicate','Copy','Cut','Delete'],what+': the ⋯ menu');
  const listed=await win.locator('.block-menu.is-inline button').evaluateAll(list=>list.map(e=>[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join('')));
  assert.deepEqual(listed,acts,what+': everything in ⋯ is in the tab, in the same order');
  await p.keyboard.press('Escape');await menu.waitFor({state:'detached'});
  assert.equal(await p.getByText('Only you see this').count(),0,what+': “Only you see this” is back');
  // Rows are 36 px (30 px on the small bar).
  const heights=await win.locator('.el-btns .ne-btn, .el-bseg, .sel.el-bsel, .block-menu.is-inline button').evaluateAll(list=>list.map(e=>Math.round(e.getBoundingClientRect().height)));
  assert.ok(heights.every(h=>h===36),`${what}: a row in the tab is not 36 px (${heights.join(', ')})`);
  const small=await bar.locator('button, .sel').evaluateAll(list=>list.map(e=>Math.round(e.getBoundingClientRect().height)));
  assert.ok(small.every(h=>h===30),`${what}: a button on the small bar is not 30 px (${small.join(', ')})`);
  // The pane scrolls inside itself; nothing of it leaves the screen.
  const w=await box(win);assert.ok(w.x>=pane.x-1&&w.x+w.width<=view.width&&w.y+w.height<=view.height+1,what+': the tab leaves the screen');
  return quick;
 }
 const gone=async what=>{await p.locator('.el-tabs').waitFor({state:'detached'});assert.equal(await win.count(),0,what+': the settings stay after the element is left');assert.equal(await bar.count(),0,what+': the small bar stays');};

 // 1. A gap.
 await open('Tab gaps');
 const gap=p.locator('.gap-chip:visible').nth(1);
 await clickMid(gap);await p.waitForTimeout(400);if(!await bar.count())await clickMid(p.locator('.task-editor .gap-chip').nth(1));
 const chip=p.locator('.task-editor .gap-chip').nth(1);
 assert.deepEqual(await wholeTab('Gap','gap'),['Add a gap','Word box']);
 assert.ok(await p.evaluate(()=>!document.activeElement?.closest('.task-side')),'gap: a click on the gap puts the cursor in the pane');
 // The page does not move when the tab comes and goes.
 // Ticks one under another are 36 px rows.
 {const ys=await win.locator('.el-sec-body > .el-check').evaluateAll(l=>l.map(e=>Math.round(e.getBoundingClientRect().top)));assert.ok(ys.length>=2,'gap: two ticks');assert.equal(ys[1]-ys[0],36,`gap: the ticks are ${ys[1]-ys[0]} px apart`);}
 const before=await steady(chip);
 await p.keyboard.press('Escape');await gone('gap, Escape');
 const after=await steady(chip);/* (a chosen element is lifted 2 px, like a card picked up) */assert.ok(Math.abs(before.x-after.x)<1&&Math.abs(before.y-after.y)<=2.5,`gap: the page moved when the tab closed (${before.x},${before.y} → ${after.x},${after.y})`);
 assert.ok(await p.evaluate(()=>!!document.activeElement?.closest('.task-editor .ProseMirror')),'gap: Escape does not return to the task');
 console.log('PASS a gap: its tab, its small bar, and Escape back to the page');
 // Typing hides the small bar; moving the pointer brings it back.
 await clickMid(chip);await bar.waitFor();await steady(bar);
 await p.keyboard.type('x');assert.equal(await bar.evaluate(e=>getComputedStyle(e).visibility),'hidden','gap: the small bar stays while typing');
 await p.mouse.move(300,700);await p.mouse.move(320,720);await p.waitForFunction(()=>getComputedStyle(document.querySelector('.el-quick')).visibility==='visible');
 console.log('PASS the small bar hides while typing');
 // Add a gap, from the bar: one more gap, chosen.
 const gaps=()=>p.locator('.task-editor .gap-chip').count(),had=await gaps();
 await bar.getByRole('button',{name:'Add a gap',exact:true}).click();await p.waitForFunction(n=>document.querySelectorAll('.task-editor .gap-chip').length===n+1,had);
 await tab.waitFor();assert.equal((await tab.innerText()).trim(),'Gap');
 // Word box, from the tab: the same button, the same result.
 await win.getByRole('button',{name:'Word box',exact:true}).click();await p.locator('.task-editor .tbox-node, .task-editor [data-text-box]').first().waitFor();
 {const boxText=await p.locator('.task-editor .tbox-node, .task-editor [data-text-box]').first().innerText();assert.match(boxText,/have been/,'the word box holds the gaps’ answers: '+boxText);}
 console.log('PASS Add a gap and Word box work from the bar and from the tab');
 // A click off the element puts “Teach live” back.
 await p.locator('.task-row',{hasText:'Tab gaps'}).first().click();await gone('gap, a click away');

 // 2. A picture.
 await open('Tab picture');
 const img=p.locator('img[alt^="A red circle"]:visible').first();await clickMid(img);await p.waitForTimeout(500);
 if(!await bar.count())await clickMid(p.locator('.task-editor img[alt^="A red circle"]').first());
 assert.deepEqual(await wholeTab('Picture','picture'),['Size','Replace']);
 // One Size group in the tab: the named size, then the exact one for screen and paper. A size typed by hand reads “Custom”.
 {const look=await win.locator('.el-sec').filter({has:p.locator('.pic-size-preset')}).evaluate(el=>[...el.querySelectorAll('.el-label')].map(e=>e.textContent.trim()));
  assert.deepEqual(look.slice(0,2),['Size','Exact size'],'picture: the size is not one group: '+look.join(', '));
  assert.equal(await win.locator('.el-choice',{hasText:'Size'}).count(),0,'picture: Size is still a row of its own above the settings');
  const width=win.getByRole('group',{name:'Size on screen'}).getByRole('spinbutton',{name:'Width'});await width.fill('233');await width.press('Enter');
  await p.waitForFunction(()=>document.querySelector('.el-win .pic-size-preset .sel')?.textContent.includes('Custom'));}
 await bar.locator('.sel').click();await p.getByRole('option',{name:'Large',exact:true}).click();
 await p.waitForFunction(()=>document.querySelector('.el-win .pic-size-preset .sel')?.textContent.includes('Large'));
 await bar.getByRole('button',{name:'Replace',exact:true}).click();const add=p.getByRole('dialog',{name:'Replace the picture'});await add.waitFor();await p.keyboard.press('Escape');await add.waitFor({state:'detached'});
 console.log('PASS a picture: Size and Replace on the bar, and in the tab');
 await p.keyboard.press('Escape');
 // On a wide screen too they are the pane's tab, and nothing of the task is covered.
 await p.setViewportSize({width:1900,height:900});await p.waitForTimeout(500);
 await clickMid(p.locator('.task-editor img[alt^="A red circle"]').first());await wholeTab('Picture','picture, wide screen');
 await p.keyboard.press('Escape');await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(500);

 // 3. A board game: the chosen square first, then the whole board. No bar stands over the square.
 await open('Tab board');
 const sq=p.locator('[data-sq="4"]:visible').first();await clickMid(sq);await p.waitForTimeout(600);
 if(!await bar.count())await clickMid(p.locator('.ca-editor-node [data-sq="4"]').first());
 await tab.waitFor();
 const part=win.getByRole('group',{name:'Square 5'});await part.waitFor();
 assert.deepEqual(await words(part.getByRole('radio')),['Talk','Go back','Miss a turn','Roll again']);
 assert.equal(await p.locator('.ca-editor-node .ca-sq-bar').count(),0,'board game: a bar stands over the square');
 const order=await win.evaluate(el=>[...el.querySelectorAll('.ca-sq-bar .el-sec-title, .el-sec-title, .el-more-toggle, .ca-panel-foot, .block-menu.is-inline')].map(e=>e.matches('.ca-panel-foot')?'foot':e.matches('.block-menu')?'actions':e.textContent.trim().replace(/:.*/,'')));
 assert.deepEqual(order,['Square 5','The whole board','Rules','foot','actions'],'board game: the tab’s order');
 assert.deepEqual(await wholeTab('Board game','board game'),['Add a square','Shape']);
 const count=()=>p.locator('.ca-editor-node [data-sq]').count(),squares=await count();
 await bar.getByRole('button',{name:'Add a square',exact:true}).click();await p.waitForFunction(n=>document.querySelectorAll('.ca-editor-node [data-sq]').length===n+1,squares);
 await win.getByRole('button',{name:'Add a square',exact:true}).click();await p.waitForFunction(n=>document.querySelectorAll('.ca-editor-node [data-sq]').length===n+2,squares);
 console.log('PASS a board game: Square 5, the whole board, Try it and See it on paper, in that order');
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');

 // 4. A card activity: Add a card and As a learner.
 await open('Tab bingo');
 await p.locator('.ca-editor-node').first().click({position:{x:40,y:40}});await p.waitForTimeout(600);
 const quick=await wholeTab('Bingo','bingo');assert.equal(quick[1],'As a learner');assert.match(quick[0],/^Add an? /);
 console.log('PASS a card activity: '+quick.join(' and '));
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');

 // 4a. The other kinds have their two most used choices too: multiple choice and a table.
 await open('Tab choice');
 await clickMid(p.locator('.task-editor .choice-node').first());await bar.waitFor();
 assert.deepEqual(await wholeTab(await tab.innerText().then(x=>x.trim()),'multiple choice'),['Add an option','Mark the answer']);
 {const had=await p.evaluate(()=>document.querySelector('.task-editor .ProseMirror').editor.getJSON().content[0].content.find(n=>n.type==='choice').attrs);
  await bar.locator('.sel').click();await p.getByRole('option',{name:'gone',exact:true}).click();
  await p.waitForFunction(()=>document.querySelector('.task-editor .ProseMirror').editor.getJSON().content[0].content.find(n=>n.type==='choice').attrs.correct===2);
  await bar.getByRole('button',{name:'Add an option',exact:true}).click();
  await p.waitForFunction(n=>document.querySelector('.task-editor .ProseMirror').editor.getJSON().content[0].content.find(x=>x.type==='choice').attrs.options.length===n+1,had.options.length);}
 await p.keyboard.press('Escape');
 await open('Tab table');
 await p.locator('.task-editor td').first().click();await bar.waitFor();
 assert.deepEqual(await wholeTab('Table','table'),['Add a row','Add a column']);
 {const rows=await p.locator('.task-editor tr').count();await bar.getByRole('button',{name:'Add a row',exact:true}).click();await p.waitForFunction(n=>document.querySelectorAll('.task-editor tr').length===n+1,rows);}
 console.log('PASS multiple choice (Add an option, Mark the answer) and a table (Add a row, Add a column)');
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');

 // 4b. The small bar stands where nothing is written: not on a line of words, a picture or a square, and the
 // six dots keep off the handles that fold the panes away.
 const covered=()=>p.evaluate(()=>{
  const bar=document.querySelector('.el-quick').getBoundingClientRect(),pm=document.querySelector('.lesson-task-surface__editor .ProseMirror, .task-editor .ProseMirror'),hit=[],range=document.createRange();
  /* touching counts: 3 px of air */const meets=b=>b.width>1&&b.height>1&&Math.min(bar.right,b.right+3)-Math.max(bar.left,b.left-3)>0&&Math.min(bar.bottom,b.bottom+3)-Math.max(bar.top,b.top-3)>0;
  const walk=el=>{const b=el.getBoundingClientRect();if(!b.width&&!b.height)return;
   if(el.matches('img, svg, canvas, video, input, select, textarea, button, [data-sq], .gap-chip')){if(meets(b))hit.push(el.className?.baseVal??el.className??el.tagName);return;}
   for(const c of el.childNodes){if(c.nodeType===1)walk(c);else if(c.nodeType===3&&c.textContent.trim()){range.selectNodeContents(c);for(const line of range.getClientRects())if(meets(line)){hit.push('“'+c.textContent.trim().slice(0,40)+'”');break;}}}};
  // the task's page, and its heading above it (title, instruction, its buttons)
  for(const c of (pm.closest('.task-frame')??pm).children)walk(c);
  const rail=document.querySelector('.el-rail')?.getBoundingClientRect(),handles=[...document.querySelectorAll('.panel-toggle')].map(e=>e.getBoundingClientRect()).filter(b=>b.width);
  return {hit,onHandle:!!rail&&handles.some(b=>b.left<rail.right&&b.right>rail.left&&b.top<rail.bottom&&b.bottom>rail.top),shown:getComputedStyle(document.querySelector('.el-quick')).visibility!=='hidden'};
 });
 const clear=async what=>{await steady(bar);await p.mouse.move(700,880);await p.waitForTimeout(200);const c=await covered();assert.ok(c.shown,what+': the small bar is hidden');assert.deepEqual(c.hit,[],what+': the small bar covers '+c.hit.join(', '));assert.equal(c.onHandle,false,what+': the six dots are on a pane’s handle');};
 // A board game fills the page, so no place on it is free. Its bar used to stand over the top edge of the page, on
 // the task's heading; nothing may stand above an activity, so it now stands at the bottom of the part of the page
 // that shows, at the right, inside the window (over the board's corner there). Still: shown, off the heading and
 // the words outside the board, and the six dots off the pane handles. test/bar-never-above.mjs follows it as the
 // page scrolls.
 const clearTall=async what=>{await steady(bar);await p.mouse.move(700,880);await p.waitForTimeout(200);const c=await covered();assert.ok(c.shown,what+': the small bar is hidden');assert.equal(c.onHandle,false,what+': the six dots are on a pane’s handle');
  const g=await p.evaluate(()=>{const q=document.querySelector('.el-quick').getBoundingClientRect(),el=document.querySelector('.ProseMirror .el-lift').getBoundingClientRect(),pm=document.querySelector('.lesson-task-surface__editor .ProseMirror, .task-editor .ProseMirror');let clip=pm;while(clip&&!/auto|scroll/.test(getComputedStyle(clip).overflowY))clip=clip.parentElement;const c=clip.getBoundingClientRect(),pg=pm.getBoundingClientRect();
   // words outside the board: the lines before and after it, and the task's heading
   const out=[],range=document.createRange(),lift=document.querySelector('.ProseMirror .el-lift'),walker=document.createTreeWalker(pm.closest('.task-frame')??pm,NodeFilter.SHOW_TEXT);for(let n=walker.nextNode();n;n=walker.nextNode()){if(lift.contains(n)||!n.textContent.trim())continue;range.selectNodeContents(n);for(const r of range.getClientRects())if(r.width>1&&r.left<q.right+3&&r.right>q.left-3&&r.top<q.bottom+3&&r.bottom>q.top-3){out.push(n.textContent.trim().slice(0,40));break;}}
   return {q:{top:q.top,bottom:q.bottom,left:q.left,right:q.right},el:{top:el.top,bottom:el.bottom},clipBottom:Math.min(c.bottom,innerHeight-8),pageRight:pg.right,out,w:innerWidth,h:innerHeight};});
  assert.ok(g.el.bottom+6+(g.q.bottom-g.q.top)>g.clipBottom,what+': the fixture leaves room under it, so this is not the tall case');
  assert.ok(g.q.top>=g.el.top-1,what+': the small bar stands above the board: '+JSON.stringify(g));
  assert.ok(Math.abs(g.clipBottom-g.q.bottom)<=16&&Math.abs(g.pageRight-g.q.right)<=16,what+': the small bar is not at the bottom right of the part of the page that shows: '+JSON.stringify(g));
  assert.ok(g.q.left>=0&&g.q.top>=0&&g.q.right<=g.w&&g.q.bottom<=g.h,what+': the small bar is outside the window');
  assert.deepEqual(g.out,[],what+': the small bar covers words outside the board: '+g.out.join(', '));};
 await open('Tab gaps');
 {const lines=await p.locator('.task-editor p:has(.gap-chip)').count();assert.ok(lines>=3,'the gap task has three lines');
  for(const [n,name] of [[0,'first'],[1,'middle'],[lines-1,'last']]){await clickMid(p.locator('.task-editor p:has(.gap-chip)').nth(n).locator('.gap-chip').first());await bar.waitFor();await clear(`a gap on the ${name} line`);await p.keyboard.press('Escape');}}
 await open('Tab picture');await clickMid(p.locator('.task-editor img[alt^="A red circle"]').first());await bar.waitFor();await clear('a picture');await p.keyboard.press('Escape');
 await open('Tab board');await clickMid(p.locator('.ca-editor-node [data-sq="4"]').first());await bar.waitFor();await clearTall('a board game');await p.keyboard.press('Escape');await p.keyboard.press('Escape');
 console.log('PASS the small bar covers nothing written, and the six dots keep off the pane handles');

 // 5. The teacher closed the pane: it stays closed, and the bar has “Settings”, which opens it.
 await open('Tab gaps');
 await p.getByRole('button',{name:/the task settings/i}).first().click();await side.waitFor({state:'hidden'});await edit();
 await clickMid(p.locator('.gap-chip:visible').first());await p.waitForTimeout(400);if(!await bar.count())await clickMid(p.locator('.task-editor .gap-chip').first());
 await bar.waitFor();await p.waitForTimeout(300);
 assert.equal(await side.isVisible(),false,'the closed pane opened by itself');assert.equal(await win.count(),0,'settings show although the pane is closed');
 await bar.getByRole('button',{name:'Settings',exact:true}).click();await p.locator('.task-side.folds .el-win.in-tab').waitFor();
 assert.equal((await tab.innerText()).trim(),'Gap');assert.equal(await bar.locator('.el-settings').count(),0);
 console.log('PASS a closed pane stays closed until “Settings”');
 await p.keyboard.press('Escape');

 // 6. A narrow screen: the settings are a sheet, inside the screen.
 for(const [w,h] of [[900,700],[700,800]]){
  await p.setViewportSize({width:w,height:h});await p.waitForTimeout(500);
  await edit();const chips=p.locator('.gap-chip:visible');
  if(!await chips.count()){throw Error(`${w} px: the task cannot be edited at this width`);}
  await clickMid(chips.first());await p.waitForTimeout(400);if(!await bar.count())await clickMid(p.locator('.task-editor .gap-chip').first());
  await bar.waitFor();const b=await steady(bar);assert.ok(b.x>=0&&b.x+b.width<=w&&b.y>=0&&b.y+b.height<=h,`${w} px: the small bar is outside the screen`);
  if(await bar.locator('.el-settings').count()){
   await bar.locator('.el-settings').click();const sheet=p.locator('.el-win.el-sheet, .el-win.in-tab');await sheet.waitFor();
   const r=await steady(sheet);assert.ok(r.x>=-0.5&&r.y>=-0.5&&r.x+r.width<=w+0.5&&r.y+r.height<=h+0.5,`${w} px: the settings leave the screen (${JSON.stringify(r)})`);
   if(w<=720&&await p.locator('.el-win.el-sheet').count())assert.ok(Math.abs(r.y+r.height-h)<=1&&r.width>=w-1,`${w} px: the sheet is not at the bottom, full width`);
  }
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,`${w} px: the page scrolls sideways`);
  await p.keyboard.press('Escape');await p.keyboard.press('Escape');
  console.log(`PASS ${w} px: the settings stay inside the screen`);
 }
 assert.deepEqual(errors,[],'page errors: '+errors.join(' | '));
 console.log('PASS element tab');
} catch(e) { if(process.env.SHOTS_DIR)await p.screenshot({path:process.env.SHOTS_DIR+'/element-tab-fail.png'}).catch(()=>{}); console.log('STATE',await p.evaluate(()=>{const r=e=>{const x=e?.getBoundingClientRect();return x&&[x.x,x.y,x.width,x.height].map(Math.round).join()};return JSON.stringify({quick:document.querySelector('.el-quick')?.innerText,tabs:document.querySelector('.el-tabs')?.innerText,win:document.querySelector('.el-win')?.className,winAt:r(document.querySelector('.el-win')),frame:r(document.querySelector('.task-frame')),body:r(document.querySelector('.frame-body')),side:r(document.querySelector('.task-side.folds')),w:innerWidth})}).catch(()=>'')); throw e; } finally { await browser.close(); }
