// Random pick (Draw a card, Spin the wheel, Open a box) is managed from its settings beside the page. The page
// shows only what learners see: nothing about how it's played, its card back or its list of cards stands above
// the cards, in a lesson or a document, for one already there or one just added.
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/random-pick-ui.mjs
// PICK_SHOTS=dir saves pictures (light, dark, phone).
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const BASE=process.env.BASE_URL??'http://localhost:5197',SHOTS=process.env.PICK_SHOTS;
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})}),p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:Number(process.env.PICK_SCALE)||1}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
const shot=async name=>{if(SHOTS)await p.screenshot({path:`${SHOTS}/${name}.png`});};
// What must not stand on the page: the words of its settings, and its table of cards.
const SETTINGS=['Each card once','Cards can repeat','Each learner plays alone','Each learner alone','Together','On their own','In groups','Only I draw','Motif','Pattern','Colour','How it’s played','Card back'];
try {
 await p.goto(BASE+'/dev.html?seed&as=teacher');await p.waitForFunction(()=>{if (!window.__mockDone) return false;return !!localStorage.mockdemo},null,{timeout:180000});await p.waitForLoadState('networkidle');
 const d=await p.evaluate(async()=>{
  const d=JSON.parse(localStorage.mockdemo),fs=await import('/test/mock/firestore.ts'),{addTask}=await import('/src/lib/tasks.ts');
  const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`;for(const k of Object.keys(JSON.parse(localStorage.getItem('mockfs'))))if(k.startsWith(prefix))await fs.deleteDoc(fs.doc({},k));
  const card=(title,words)=>({type:'pickCard',attrs:{title},content:[{type:'paragraph',content:[{type:'text',text:words}]}]});
  d.pick={type:'randomPick',attrs:{id:'pk1',mode:'cards',repeat:false,play:'own',whoDraws:'teacher'},content:[card('A','Describe a favourite place.'),card('B','Describe a favourite meal.'),card('C','Describe a good friend.')]};
  await addTask(d.classId,d.itemId,0,'task',{title:'Warm up',instructions:'Read.',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'A line of words.'}]}]}});
  await addTask(d.classId,d.itemId,1,'task',{title:'Card pack',instructions:'Draw a card and talk.',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Talk for one minute.'}]},d.pick,{type:'paragraph',content:[{type:'text',text:'Then change partner.'}]}]}});
  const {newSharedDoc}=await import('/src/lib/sharedDocs.ts'),{saveStart}=await import('/src/lib/fileStore.ts');
  d.doc=await newSharedDoc({uid:'teacher1',name:'Test teacher'},'doc','Card pack');await saveStart(d.doc,'<p>Talk for one minute.</p>');
  return d;
 });
 const check=async(PAGE,where)=>{
  const page=p.locator(PAGE).first(),attrs=()=>page.evaluate(el=>{let a=null;el.editor.state.doc.descendants(n=>{if(!a&&n.type.name==='randomPick')a={...n.attrs,cards:n.childCount};return !a;});return a;});
  // What stands on the page, in and around the element (the settings window is not the page).
  const onPage=()=>page.evaluate(el=>{const words=[];const walk=n=>{if(n.nodeType===3){words.push(n.textContent);return;}if(n.nodeType!==1)return;const cs=getComputedStyle(n);if(cs.display==='none'||cs.visibility==='hidden'||n.hidden)return;if(n.shadowRoot)walk(n.shadowRoot);for(const c of n.childNodes)walk(c);};walk(el);return {words:words.join(' ').replace(/\s+/g,' '),tables:[...el.querySelectorAll('.ig, .pick-settings, .pick-tools')].filter(e=>e.getClientRects().length).length,cards:[...el.querySelectorAll('.pick-card-node')].filter(e=>e.getClientRects().length).length};});
  const clean=async when=>{const now=await onPage();for(const w of SETTINGS)assert.ok(!now.words.includes(w),`${where}, ${when}: “${w}” stands on the page`);assert.equal(now.tables,0,`${where}, ${when}: a settings row or the table of cards stands on the page`);return now;};
  const pickBox=()=>page.evaluate(el=>{let pos=-1;el.editor.state.doc.descendants((n,at)=>{if(pos<0&&n.type.name==='randomPick')pos=at;return pos<0;});const r=el.editor.view.nodeDOM(pos).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});
  // At rest: only what learners see.
  const rest=await clean('at rest');assert.equal(rest.cards,0,where+', at rest: the cards’ editors show');
  const before=await pickBox();
  // A click only chooses it.
  await p.mouse.click(before.x+40,before.y+Math.min(40,before.height/2));await p.waitForTimeout(500);await p.mouse.move(700,890);
  const quick=p.locator('.el-quick');await quick.waitFor();
  const chosen=await clean('chosen');assert.equal(chosen.cards,0,where+', chosen: the cards’ editors show');
  const after=await pickBox();assert.ok(Math.abs(after.height-before.height)<=4&&Math.abs(after.width-before.width)<=4,where+': the element changes size when chosen: '+JSON.stringify({before,after}));
  await shot(where+'-chosen');
  // No line of its own down its left edge beside the chosen ring.
  assert.equal(await page.locator('.pick-node, .ar-rest').first().evaluate(e=>getComputedStyle(e).borderLeftWidth),'0px',where+': the element has a line of its own at its left edge');
  // The small bar stays on the page's side of the settings, and inside the window.
  const win=p.locator('.el-win');
  if(!await win.count()){await quick.getByRole('button',{name:'Settings',exact:true}).click();}
  await win.waitFor();await p.waitForTimeout(400);
  {const q=await quick.boundingBox(),w=await win.boundingBox();if(q){assert.ok(q.x>=0&&q.x+q.width<=1440,where+': the small bar leaves the window: '+JSON.stringify(q));assert.ok(q.x+q.width<=w.x+1||q.x>=w.x+w.width-1||q.y+q.height<=w.y||q.y>=w.y+w.height,where+': the small bar and the settings overlap: '+JSON.stringify({q,w}));}}
  // Everything is in the settings, in short labelled groups.
  for(const g of ['How it’s played','Card back','Cards'])await win.getByRole('region',{name:g,exact:true}).or(win.locator(`section[aria-label="${g}"]`)).first().waitFor();
  const played=win.locator('section[aria-label="How it’s played"]'),back=win.locator('section[aria-label="Card back"]');
  await played.getByRole('radio',{name:'Cards can repeat',exact:true}).click();assert.equal((await attrs()).repeat,true,where+': Cards can repeat is not kept');
  assert.equal(await played.getByRole('radio',{name:'Only I draw'}).count(),0,where+': who can draw shows while each learner plays alone');
  if(where==='lesson'){
   // In a lesson, who plays is under Teach live with every other task's Interaction, never in the pack's own settings.
   const tab=n=>p.getByRole('tab',{name:n,exact:true});
   for(const old of ['Each learner alone','Together','On their own','Whole class','Only I draw','Any learner'])assert.equal(await win.getByRole('radio',{name:old,exact:true}).count(),0,`${where}: “${old}” stands in the pack's settings`);
   assert.equal(await win.getByText('Who plays',{exact:true}).count(),0,where+': who plays is still in the pack’s settings');
   const find=()=>p.evaluate(()=>Object.values(JSON.parse(localStorage.mockfs)).find(v=>v&&v.title==='Card pack'&&v.kind==='task'));
   await tab('Teach live').click();
   const way=p.locator('.task-pane [data-setting="who"]');await way.waitFor();
   assert.match(await way.innerText(),/On their own/,where+': an older pack that says each learner alone is not On their own');
   assert.equal(await way.getByRole('radio',{name:'Any learner'}).count(),0,where+': who can draw shows while each learner plays alone');
   await way.getByRole('button',{name:/^Interaction/}).or(way.getByRole('combobox',{name:/Interaction/})).first().click();
   await p.getByRole('option',{name:/^Whole class/}).first().click();
   for(let i=0;i<40&&(await find())?.interaction!=='class';i++)await p.waitForTimeout(150);
   assert.equal((await find())?.interaction,'class',where+': Whole class is not kept on the task');
   assert.equal((await attrs()).play,'own',where+': choosing who plays rewrote the pack');
   await way.getByRole('radio',{name:'Any learner',exact:true}).click();
   for(let i=0;i<40&&(await attrs()).whoDraws!=='anyone';i++)await p.waitForTimeout(150);
   assert.equal((await attrs()).whoDraws,'anyone',where+': who can draw is not kept');
   await shot("teach-live");
   {const b=await pickBox();await p.mouse.click(b.x+40,b.y+Math.min(40,b.height/2));await p.waitForTimeout(500);if(!await win.count())await quick.getByRole('button',{name:'Settings',exact:true}).click();await win.waitFor();}
  } else {
   await played.getByRole('radio',{name:'Whole class',exact:true}).click();assert.equal((await attrs()).play,'class',where+': Whole class is not kept');
   await played.getByRole('radio',{name:'Any learner',exact:true}).click();assert.equal((await attrs()).whoDraws,'anyone',where+': who can draw is not kept');
  }
  const patterns=back.getByRole('radiogroup',{name:'Pattern'}).getByRole('radio'),colours=back.getByRole('radiogroup',{name:'Colour'}).getByRole('radio');
  assert.ok(await patterns.count()>=2&&await colours.count()>=2,where+': the card back has no patterns or colours to choose');
  await patterns.nth(1).click();await colours.nth(2).click();
  {const a=await attrs();assert.ok(a.motif&&a.look,where+': the card back’s pattern and colour are not kept: '+JSON.stringify(a));}
  assert.ok(await win.getByRole('radiogroup',{name:'Show as'}).or(win.getByText('Show as')).count(),where+': Show as is not in the settings');
  assert.ok(await win.locator('section[aria-label="Cards"] .ig').count(),where+': the settings have no table of cards');
  await clean('with its settings open');
  await shot(where+'-settings');
  // Edit the cards opens them under it; leaving the element closes them.
  await win.getByRole('button',{name:'Edit the cards',exact:true}).or(quick.getByRole('button',{name:'Edit the cards',exact:true})).first().click();
  if(process.env.PICK_DEBUG){await p.waitForTimeout(800);console.log(where,'DEBUG',await page.evaluate(el=>{let pos=-1;el.editor.state.doc.descendants((n,at)=>{if(pos<0&&n.type.name==='randomPick')pos=at;return pos<0;});const dom=el.editor.view.nodeDOM(pos);const sel=el.editor.state.selection;return dom.className+' | '+[...dom.querySelectorAll('*')].slice(0,6).map(e=>e.tagName+'.'+e.className).join(' > ')+' | selection '+sel.constructor.name+' '+sel.from+' at '+pos;}));}
  await page.locator('.pick-card-node').first().waitFor();
  const open=await clean('with its cards open');assert.equal(open.cards,3,where+': Edit the cards does not show the three cards: '+await page.evaluate(el=>{let pos=-1;el.editor.state.doc.descendants((n,at)=>{if(pos<0&&n.type.name==='randomPick')pos=at;return pos<0;});const dom=el.editor.view.nodeDOM(pos);const sel=el.editor.state.selection;return dom.className+' | '+dom.firstElementChild?.className+' | selection '+sel.constructor.name+' '+sel.from+' at '+pos+' | cards '+[...dom.querySelectorAll('.pick-card-node')].map(c=>c.getClientRects().length+':'+getComputedStyle(c.parentElement).display+':'+c.parentElement.className+':'+(c.closest('[hidden]')?'hidden':'')).join(',');}));
  await shot(where+'-cards');
  await p.keyboard.press('Escape');
  const line=await page.locator(':scope > p').first().boundingBox();await p.mouse.click(line.x+8,line.y+line.height/2);await p.waitForTimeout(700);
  for(let i=0;i<20&&(await onPage()).cards;i++)await p.waitForTimeout(150);
  assert.equal((await clean('after leaving it')).cards,0,where+': the cards stay open after the element is left');
  // One just added: the same. Nothing of its settings on the page.
  await page.evaluate(async el=>{const {newRandomPick}=await import('/src/editor/RandomPick.tsx');const e=el.editor;e.chain().focus('end').insertContent(newRandomPick()).run();});
  await p.waitForTimeout(900);await p.mouse.move(700,890);
  await clean('with one just added');
  assert.equal(await page.evaluate(el=>{let n=0;el.editor.state.doc.descendants(x=>{if(x.type.name==='randomPick')n++;});return n;}),2,where+': the new one is not in the page');
  await shot(where+'-new');
  await p.keyboard.press('Escape');
 };
 // In a lesson.
 await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);await p.locator('.task-row',{hasText:'Warm up'}).first().click();await p.locator('.task-row',{hasText:'Card pack'}).first().click();
 await p.locator('.lesson-task-surface__editor .ProseMirror').first().waitFor();await p.waitForTimeout(1200);
 await check('.lesson-task-surface__editor .ProseMirror','lesson');
 console.log('PASS Random pick in a lesson: the page shows what learners see; how it’s played, the card back and the cards are in its settings');
 // In a document.
 await p.goto(`${BASE}/doc/${d.doc}`);await p.locator('.cd-doc .ProseMirror p').first().waitFor({timeout:40000});await p.waitForTimeout(800);
 await p.evaluate(pick=>{const e=document.querySelector('.cd-doc .ProseMirror').editor;e.commands.insertContentAt(e.state.doc.content.size,[pick,{type:'paragraph',content:[{type:'text',text:'Then change partner.'}]}]);},d.pick);
 await p.waitForTimeout(1200);{const r=await p.locator('.cd-doc .ProseMirror > p').first().boundingBox();await p.mouse.click(r.x+6,r.y+r.height/2);await p.waitForTimeout(600);}
 await check('.cd-doc .ProseMirror','document');
 console.log('PASS Random pick in a document: the same');
 // Dark, and a phone: the settings are a sheet from the bottom, and the page still shows only the cards.
 if(SHOTS){
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);await p.locator('.task-row',{hasText:'Warm up'}).first().click();await p.locator('.task-row',{hasText:'Card pack'}).first().click();await p.locator('.lesson-task-surface__editor .ProseMirror').first().waitFor();await p.waitForTimeout(1000);
  await p.evaluate(()=>document.documentElement.setAttribute('data-theme','dark'));
  const box=await p.locator('.lesson-task-surface__editor .ProseMirror .ar-rest, .lesson-task-surface__editor .ProseMirror .pick-node').first().boundingBox();await p.mouse.click(box.x+40,box.y+40);await p.waitForTimeout(500);
  if(!await p.locator('.el-win').count())await p.locator('.el-quick').getByRole('button',{name:'Settings',exact:true}).click();await p.waitForTimeout(600);await shot('lesson-settings-dark');
  await p.evaluate(()=>document.documentElement.removeAttribute('data-theme'));
 }
 assert.deepEqual(errors,[],'page errors: '+errors.join(' | '));
 console.log('PASS random pick');
} catch(e) { if(SHOTS)await p.screenshot({path:SHOTS+'/fail.png'}).catch(()=>{}); if(errors.length)console.log('Page errors: '+errors.slice(0,5).join(' | ')); throw e; } finally { await browser.close(); }
