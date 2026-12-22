// “Editing an activity should never change its look.” In the lesson editor an activity is drawn as a learner
// sees it, at rest and while editing: its words are typed where they are, and the rest is in the edit window
// beside it (the chosen part first, the whole activity, More settings, everything as a list).
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/communicative-typed.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const BASE=process.env.BASE_URL??'http://localhost:5197';
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})}),p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
const UNDO=process.platform==='darwin'?'Meta+Z':'Control+Z';
try {
 await p.goto(BASE+'/dev.html?seed&as=teacher');await p.waitForFunction(()=>{if (!window.__mockDone) return false;return !!localStorage.mockdemo},null,{timeout:180000});await p.waitForLoadState('networkidle');
 const d=await p.evaluate(async()=>{
  const d=JSON.parse(localStorage.mockdemo),fs=await import('/test/mock/firestore.ts'),{addTask}=await import('/src/lib/tasks.ts'),{communicativeFixture}=await import('/test/communicative-fixtures.ts');
  const parts=await import('/src/communicative/activityParts.ts'),local=await import('/src/communicative/LocalActivity.tsx');
  d.kinds=[...parts.TYPED_KINDS];d.restKinds=[...local.REST_LOOK_KINDS];d.oneCard=[...parts.ONE_CARD_KINDS];d.nouns=Object.fromEntries(d.kinds.map(k=>[k,parts.partNoun(k)]));
  const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`;for(const k of Object.keys(JSON.parse(localStorage.getItem('mockfs'))))if(k.startsWith(prefix))await fs.deleteDoc(fs.doc({},k));
  d.words={};d.counts={};
  for(const [n,kind] of d.kinds.entries()){const node=communicativeFixture(kind);d.words[kind]=node.content.map(card=>card.attrs.title);d.counts[kind]=node.content.length;await addTask(d.classId,d.itemId,n,'task',{title:'Typed '+kind,instructions:'Work with your partner.',content:{type:'doc',content:[node]}});}
  return d;
 });
 // Learners' pages name the kinds themselves, so they never load the editor: the two lists must agree.
 assert.deepEqual([...d.restKinds].sort(),[...d.kinds].sort(),'REST_LOOK_KINDS (LocalActivity.tsx) and TYPED_KINDS (activityParts.ts) differ');
 await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);await p.locator('.task-row').first().waitFor();
 const rest=p.locator('.lesson-task-surface__preview'),node=p.locator('.ca-editor-node').first(),win=p.locator('.el-win'),box=p.locator('.ca-part-edit');
 // Where some words are drawn, even when they share their element with a small label.
 const rectOf=(root,words)=>root.evaluate((el,words)=>{const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);for(let t=walk.nextNode();t;t=walk.nextNode()){if((t.textContent??'').trim()!==words)continue;const range=document.createRange();range.selectNodeContents(t);const r=range.getBoundingClientRect();if(r.width&&r.height)return {x:r.x,y:r.y,width:r.width,height:r.height};}return null;},words);
 const shows=(words)=>node.locator('.ca-typing-look').filter({hasText:words}).waitFor();
 const doc=()=>p.locator('.task-editor .ProseMirror').first().evaluate(el=>JSON.stringify(el.editor.getJSON()));
 for(const kind of d.kinds){
  const noun=d.nouns[kind],one=d.oneCard.includes(kind),word=d.words[kind][one?0:1];
  // At rest: the task shows what a learner sees, not a form and not the try-out.
  const row=p.locator('.task-row:not(.variant-row):not(.half-row)',{hasText:'Typed '+kind});
  await row.getByRole('button').first().click();await p.locator('.ca-typing-look:visible').first().waitFor();
  if(!await rest.isVisible()){await row.getByRole('button').first().click();}
  await rest.locator('.ca-typing-look').waitFor();
  assert.equal(await rest.getByText('Activity preview',{exact:false}).count(),0,kind+': the task at rest shows the try-out');
  assert.equal(await rest.locator('.ca-editor, .ig').count(),0,kind+': the task at rest shows a form');
  const atRest=await rest.locator('.ca-typing-look').boundingBox(),target=await rectOf(rest.locator('.ca-typing-look'),word);
  assert.ok(target,kind+': “'+word+'” is not on the look at rest');
  // One click on a word starts typing on it, and nothing moves (the chosen block lifts by 2 px, as every element does).
  await p.mouse.click(target.x+target.width/2,target.y+target.height/2);
  await box.waitFor();assert.equal(await box.inputValue(),word,kind+': the typing box does not hold the word that was clicked');
  const editing=await node.locator('.ca-typing-look').boundingBox();
  assert.ok(Math.abs(editing.x-atRest.x)<=1&&Math.abs(editing.y-atRest.y)<=2.5&&Math.abs(editing.width-atRest.width)<=1&&Math.abs(editing.height-atRest.height)<=1,kind+': the look moved or changed size when editing began: '+JSON.stringify({atRest,editing}));
  assert.equal(await node.locator('.ca-editor, .ig').count(),0,kind+': editing shows the older form');
  console.log('PASS',kind,'looks the same at rest and while editing; one click on a word starts typing');
  // The edit window: beside it, on the screen, the chosen part first, and it never says who sees it.
  await win.waitFor();const w=await win.boundingBox(),view=p.viewportSize();
  assert.ok(w.x>=0&&w.y>=0&&w.x+w.width<=view.width&&w.y+w.height<=view.height,kind+': the edit window leaves the screen: '+JSON.stringify(w));
  const sections=await win.locator('.el-sec').evaluateAll(list=>list.map(sec=>sec.getAttribute('aria-label')??sec.querySelector('.el-more-toggle')?.textContent?.trim()??''));
  assert.equal(sections[0],'This '+noun,kind+': the chosen part is not first: '+sections.join(' | '));assert.equal(sections[1],'The whole activity');assert.equal(sections[2],'More settings');assert.match(sections[3]??'',/as a list$/,kind+': no list');
  assert.equal(await win.getByText(/Only you (can )?see this/).count(),0,kind+': the edit window says “Only you see this”');
  // Typing, with the keyboard only: Escape leaves the words, Enter types on them again, Tab goes to the next.
  await box.fill(word+' two');await box.press('Escape');await box.waitFor({state:'detached'});
  assert.ok((await doc()).includes(word+' two'),kind+': the typed words are not in the lesson');
  await shows(word+' two');
  const focused=()=>p.evaluate(()=>document.activeElement?.getAttribute('data-part')??document.activeElement?.className??'');
  const part=await focused();assert.match(part,/^\d+:\w+$/,kind+': after Escape the words do not have the keyboard: '+part);
  await p.keyboard.press('Enter');await box.waitFor();assert.equal(await box.inputValue(),word+' two');
  if(await node.locator('.ca-part').count()){await box.press('Tab');await box.waitFor();assert.notEqual(await box.inputValue(),word+' two',kind+': Tab did not go to the next words');}
  await box.press('Escape');await box.waitFor({state:'detached'});
  // One undo in the lesson takes the typing back.
  await p.locator('.task-editor .ProseMirror').first().focus();await p.keyboard.press(UNDO);
  await node.locator('.ca-typing-look').filter({hasNotText:word+' two'}).waitFor();assert.ok(!(await doc()).includes(word+' two'),kind+': undo did not take the typing back');
  console.log('PASS',kind,'edit window on the screen with the chosen part first; keyboard typing and undo');
  // Everything as a list: the table, in the edit window.
  await node.locator('.ca-typing').click({position:{x:4,y:4}});await win.locator('.ca-panel-all').waitFor();
  const toggle=win.locator('.ca-panel-list .el-more-toggle');await toggle.click();await win.locator('.ca-panel-list .ig').waitFor();
  assert.equal(await win.locator('.ig-row:not(.ig-head):not(.ig-ghost)').count(),d.counts[kind],kind+': the list does not hold every '+noun);
  const w2=await win.boundingBox();assert.ok(w2.x>=0&&w2.x+w2.width<=view.width&&w2.y+w2.height<=view.height,kind+': the edit window leaves the screen with the list open');
  if(one){
   // One card at a time: the next card is shown on the same look.
   await win.getByRole('button',{name:'The next '+noun,exact:true}).click();
   await shows(d.words[kind][1]);
   await win.getByRole('button',{name:'The '+noun+' before',exact:true}).click();
   await shows(word);
  }
  console.log('PASS',kind,'everything as a list'+(one?'; the next card is shown on the same look':''));
  await p.keyboard.press('Escape');
 }
 assert.deepEqual(errors,[]);
 console.log('PASS communicative typed editing');
} catch(e) { if(process.env.SHOTS_DIR) await p.screenshot({path:process.env.SHOTS_DIR+'/typed-fail.png'}).catch(()=>{}); throw e; } finally { await browser.close(); }
