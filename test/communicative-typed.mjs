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
  for(const [n,kind] of d.kinds.entries()){const node=communicativeFixture(kind);d.words[kind]=node.content.map(card=>card.attrs.title);d.counts[kind]=node.content.length;if(kind==='taboo'){const t=node.content[0].attrs.taboo;d.taboo=Array.isArray(t)?t:String(t??'').split(/,|;|\n/).map(x=>x.trim()).filter(Boolean);}await addTask(d.classId,d.itemId,n,'task',{title:'Typed '+kind,instructions:'Work with your partner.',content:{type:'doc',content:[node]}});}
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
 for(const kind of d.kinds.filter(k=>!process.env.KINDS||process.env.KINDS.split(',').includes(k))){
  if(kind==='speaking'){
   // A timer has no words of its own: its time is what is typed, where it is.
   const row=p.locator('.task-row:not(.variant-row):not(.half-row)',{hasText:'Typed '+kind});await row.getByRole('button').first().click();await p.locator('.ca-typing-look:visible').first().waitFor();if(!await rest.isVisible())await row.getByRole('button').first().click();
   const still=rest.locator('.ca-typing-look');await still.waitFor();await p.waitForTimeout(500);const at=await rectOf(still,'0:30'),before=await still.boundingBox();assert.ok(at,'speaking: the time is not on the look at rest');
   await p.mouse.click(at.x+at.width/2,at.y+at.height/2);await box.waitFor();assert.equal(await box.inputValue(),'0:30');const after=await node.locator('.ca-typing-look').boundingBox();
   assert.ok(Math.abs(before.x-after.x)<=1&&Math.abs(before.y-after.y)<=2.5&&Math.abs(before.width-after.width)<=1&&Math.abs(before.height-after.height)<=1,'speaking: the look moved or changed size when editing began: '+JSON.stringify({before,after}));
   await box.fill('1:15');await box.press('Escape');await box.waitFor({state:'detached'});assert.ok((await doc()).includes('"seconds":75'),'speaking: the typed time is not in the lesson');await shows('1:15');
   await win.waitFor();const parts=await win.locator('.el-sec').evaluateAll(list=>list.map(sec=>sec.getAttribute('aria-label')??''));assert.equal(parts[0],'The whole activity');assert.equal(parts[1],'More settings');for(const name of ['As a learner','See it on paper'])assert.equal(await win.getByRole('button',{name,exact:true}).count(),1);
   await p.locator('.task-editor .ProseMirror').first().focus();await p.keyboard.press(UNDO);await node.locator('.ca-typing-look').filter({hasText:'0:30'}).waitFor();assert.ok(!(await doc()).includes('"seconds":75'),'speaking: undo did not take the typing back');
   console.log('PASS speaking looks the same at rest and while editing; its time is typed where it is, and undone');continue;
  }
  if(kind==='spot'){
   // Pictures, not words: the look is learner A's picture, and the differences are marked on picture B at the right.
   const row=p.locator('.task-row:not(.variant-row):not(.half-row)',{hasText:'Typed '+kind});await row.getByRole('button').first().click();await p.locator('.ca-typing-look:visible').first().waitFor();if(!await rest.isVisible())await row.getByRole('button').first().click();
   const still=rest.locator('.ca-typing-look');await still.locator('.ca-spot img').waitFor();await p.waitForTimeout(500);const before=await still.boundingBox(),pic=await still.locator('.ca-spot').first().boundingBox();
   await p.mouse.click(pic.x+pic.width/2,pic.y+pic.height/2);await win.waitFor();const after=await node.locator('.ca-typing-look').boundingBox(),picAfter=await node.locator('.ca-spot').first().boundingBox();
   assert.ok(['x','y','width','height'].every(k=>Math.abs(before[k]-after[k])<=2.5&&Math.abs(pic[k]-picAfter[k])<=2.5),'spot: the look moved or changed size when editing began: '+JSON.stringify({before,after,pic,picAfter}));
   const marks=()=>p.evaluate(()=>{let out=[];document.querySelector('.task-editor .ProseMirror').editor.state.doc.descendants(n=>{if(n.type.name==='communicativeActivity')out=n.attrs.settings.differences??[];});return out;});
   assert.equal((await marks()).length,1,'spot: clicking the picture only selects it');
   const surface=win.getByRole('group',{name:/^Picture B\./});await surface.scrollIntoViewIfNeeded();const at=await surface.boundingBox();await p.mouse.click(at.x+at.width*0.25,at.y+at.height*0.25);await p.waitForTimeout(200);
   let now=await marks();assert.equal(now.length,2);assert.ok(Math.abs(now[1].x-25)<=1&&Math.abs(now[1].y-25)<=1&&now[1].radius===5,'spot: the mark is where the picture was pressed: '+JSON.stringify(now[1]));
   await surface.focus();for(let i=0;i<4;i++)await p.keyboard.press('ArrowRight');await p.keyboard.press('Enter');await p.waitForTimeout(200);now=await marks();assert.equal(now.length,3);assert.deepEqual([now[2].x,now[2].y],[70,50],'spot: the keyboard marks a point too');
   await win.getByRole('textbox',{name:'Name of difference 3',exact:true}).fill('A new tree');assert.equal((await marks())[2].label,'A new tree');
   await surface.getByRole('button',{name:'Remove mark 2',exact:true}).click();await p.waitForTimeout(200);assert.equal((await marks()).length,2,'spot: a ring takes its mark away');
   await win.getByRole('textbox',{name:'Description of picture A',exact:true}).fill('A square');assert.equal((await marks()).length,2,'spot: a description keeps the marks');
   await p.waitForTimeout(700); // a change of its own to undo: quick ones in a row are undone together
   await win.getByRole('button',{name:/^Fit and print/}).first().click();await win.getByRole('radio',{name:'Show the whole picture',exact:true}).click();await p.waitForTimeout(200);assert.equal((await marks()).length,0,'spot: another fit clears the marks');
   await p.locator('.task-editor .ProseMirror').first().focus();await p.keyboard.press(UNDO);await p.waitForTimeout(300);assert.equal((await marks()).length,2,'spot: undo brings the marks back');
   for(const name of ['As a learner','See it on paper'])assert.equal(await win.getByRole('button',{name,exact:true}).count(),1);
   console.log('PASS spot looks the same at rest and while editing; differences are marked, named, removed and undone at the right');continue;
  }
  const noun=d.nouns[kind],one=d.oneCard.includes(kind);let word=d.words[kind][one?0:1];
  // At rest: the task shows what a learner sees, not a form and not the try-out.
  const row=p.locator('.task-row:not(.variant-row):not(.half-row)',{hasText:'Typed '+kind});
  await row.getByRole('button').first().click();await p.locator('.ca-typing-look:visible').first().waitFor();
  if(!await rest.isVisible()){await row.getByRole('button').first().click();}
  await rest.locator('.ca-typing-look').waitFor();
  assert.equal(await rest.getByText('Activity preview',{exact:false}).count(),0,kind+': the task at rest shows the try-out');
  assert.equal(await rest.locator('.ca-editor, .ig').count(),0,kind+': the task at rest shows a form');
  // What is on the look: its buttons, whether it shows a page at a time, and how large it is drawn. The same at rest and while editing.
  const drawn=look=>look.evaluate(el=>({buttons:[...el.querySelectorAll('.ca-stage-main button, .as-side button')].filter(b=>!b.closest('.fb-pager')&&b.getBoundingClientRect().width>0).map(b=>b.textContent.trim()).join(' | '),pager:el.querySelectorAll('.fb-pager').length,size:Number(el.style.getPropertyValue('--look-z')||1).toFixed(2),tall:el.style.getPropertyValue('--look-tall'),inner:[...el.querySelectorAll('.fb-inner')].map(i=>(i.style.zoom||'1')+' '+i.offsetHeight+' in '+i.parentElement.clientHeight).join(', ')}));
  const settled=async look=>{let was='';for(let i=0;i<20;i++){const now=JSON.stringify(await drawn(look));if(now===was)return JSON.parse(now);was=now;await p.waitForTimeout(250);}return JSON.parse(was);};
  const drawnAtRest=await settled(rest.locator('.ca-typing-look'));
  const atRest=await rest.locator('.ca-typing-look').boundingBox(),none=null;
  // The second one, or the first where there is one only or the second is on a later page.
  let target=word?await rectOf(rest.locator('.ca-typing-look'),word):none;if(!target||target.x>atRest.x+atRest.width||target.y>atRest.y+atRest.height){word=d.words[kind][0];target=await rectOf(rest.locator('.ca-typing-look'),word);}
  assert.ok(target,kind+': “'+word+'” is not on the look at rest');
  // One click on a word starts typing on it, and nothing moves (the chosen block lifts by 2 px, as every element does).
  await p.mouse.click(target.x+target.width/2,target.y+target.height/2);
  await box.waitFor();assert.equal(await box.inputValue(),word,kind+': the typing box does not hold the word that was clicked');
  const editing=await node.locator('.ca-typing-look').boundingBox();
  assert.ok(Math.abs(editing.x-atRest.x)<=1&&Math.abs(editing.y-atRest.y)<=2.5&&Math.abs(editing.width-atRest.width)<=1&&Math.abs(editing.height-atRest.height)<=1,kind+': the look moved or changed size when editing began: '+JSON.stringify({atRest,editing}));
  assert.equal(await node.locator('.ca-editor, .ig').count(),0,kind+': editing shows the older form');
  assert.deepEqual(await settled(node.locator('.ca-typing-look')),drawnAtRest,kind+': the look is not the same at rest and while editing');
  // These samples fit on one screen. Longer ones (ten prompts, nine things to rank) show a page at a time, never smaller than six tenths.
  if(['bingo','taboo','dominoes','memory','cue','strips'].includes(kind))assert.equal(drawnAtRest.pager,0,kind+': the sample activity shows a page at a time, though all of it fits');
  assert.ok(Number(drawnAtRest.size)>=0.6,kind+': the look is drawn too small: '+drawnAtRest.size);
  // The typing box is inside its card, over the words it replaces: never past the look, and no wider than the card.
  {let b=await box.boundingBox();for(let i=0;i<12;i++){await p.waitForTimeout(200);const n=await box.boundingBox();if(Math.abs(n.x-b.x)<0.5&&Math.abs(n.y-b.y)<0.5&&Math.abs(n.width-b.width)<0.5){b=n;break;}b=n;}
   assert.ok(b.x>=editing.x-1&&b.x+b.width<=editing.x+editing.width+1&&b.y>=editing.y-3,kind+': the typing box leaves the look: '+JSON.stringify(b));
   assert.ok(b.x<=target.x+1&&b.x+b.width>=target.x+target.width-1&&Math.abs((b.y+b.height/2)-(target.y+target.height/2-(atRest.y-editing.y)))<=Math.max(6,b.height/2),kind+': the typing box is not over its words: '+JSON.stringify({b,target,now:await node.locator('.ca-typing-look').evaluate((el,w)=>[...el.querySelectorAll('*')].filter(e=>e.children.length===0&&e.textContent.trim()===w).map(e=>{const r=e.getBoundingClientRect();return e.tagName+'.'+e.className+' '+Math.round(r.x)+','+Math.round(r.y)+' '+Math.round(r.width)+'x'+Math.round(r.height)+' '+getComputedStyle(e).fontSize+' vis '+getComputedStyle(e).visibility+' op '+getComputedStyle(e).opacity}),word),part:await p.locator('.ca-part').evaluateAll(l=>l.map(e=>e.dataset.part+' '+e.style.left+','+e.style.top+' '+e.style.width)).then(l=>l.slice(0,4))}));
   // A card is a small part of the look. A strip, a question or a thing to rank is a row of the activity's own column: the box stays inside that row, beside the side column, never across it.
   if(['findSomeone','survey','strips','ranking','opinion','sealedBids','passWrite'].includes(kind)){const view=await node.locator('.ca-typing-look .fb-view').first().boundingBox();assert.ok(b.x>=view.x-1&&b.x+b.width<=view.x+view.width+1,kind+': the typing box is wider than its row: '+JSON.stringify({b,view}));}
   else assert.ok(b.width<=editing.width*0.6,kind+': the typing box is wider than a card: '+JSON.stringify(b));}
  // All of the activity is on show: nothing is cut and nothing scrolls inside the look (the owner's rule for every activity).
  {const cut=await node.locator('.ca-typing-look').evaluate(look=>{const a=look.getBoundingClientRect(),f=look.querySelector('.ca-typing-frame');const out=[...look.querySelectorAll('.ca-stage-main *, .as-side *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&!e.closest('[hidden], details:not([open]) > :not(summary)')&&(r.bottom>a.bottom+1||(r.right>a.right+1&&!e.closest('.fb-paged')));}).slice(0,3).map(e=>e.className.toString().slice(0,40)+' '+Math.round(e.getBoundingClientRect().bottom-a.bottom));return {out,scroll:f?f.scrollHeight-f.clientHeight:0,pages:look.querySelectorAll('.fb-pages, .fb-pager').length};});
   assert.deepEqual(cut.out,[],kind+': part of the activity is cut off: '+JSON.stringify(cut));assert.ok(cut.scroll<=1,kind+': the look scrolls: '+JSON.stringify(cut));}
  console.log('PASS',kind,'looks the same at rest and while editing; one click on a word starts typing');
  // The edit window: beside it, on the screen, the chosen part first, and it never says who sees it.
  await win.waitFor();const w=await win.boundingBox(),view=p.viewportSize();
  assert.ok(w.x>=0&&w.y>=0&&w.x+w.width<=view.width&&w.y+w.height<=view.height,kind+': the edit window leaves the screen: '+JSON.stringify(w));
  // Where there is room beside the activity (a pane next to the task), the window stands there and not on the activity.
  if(view.width-(editing.x+editing.width)>=312)assert.ok(w.x>=editing.x+editing.width-1,kind+': the edit window covers the activity: '+JSON.stringify({w,editing}));
  for(const name of ['As a learner','See it on paper'])assert.equal(await win.getByRole('button',{name,exact:true}).count(),1,kind+': the edit window has no “'+name+'”');
  const sections=await win.locator('.el-sec').evaluateAll(list=>list.map(sec=>sec.getAttribute('aria-label')??sec.querySelector('.el-more-toggle')?.textContent?.trim()??''));
  assert.equal(sections[0],'This '+noun,kind+': the chosen part is not first: '+sections.join(' | '));assert.equal(sections[1],'The whole activity');assert.equal(sections[2],'More settings');assert.match(sections[3]??'',/as a list$/,kind+': no list');
  assert.equal(await win.getByText(/Only you (can )?see this/).count(),0,kind+': the edit window says “Only you see this”');
  // Typing, with the keyboard only: Escape leaves the words, Enter types on them again, Tab goes to the next.
  await box.fill(word+' two');await box.press('Escape');await box.waitFor({state:'detached'});
  assert.ok((await doc()).includes(word+' two'),kind+': the typed words are not in the lesson');
  await shows(word+' two');
  const focused=()=>p.evaluate(()=>document.activeElement?.getAttribute('data-part')??document.activeElement?.className??'');
  // (Escape hands the keyboard back to the words a frame later.)
  const onPart=()=>p.evaluate(()=>!!document.activeElement?.hasAttribute('data-part'));
  for(let i=0;i<40&&!await onPart();i++)await p.waitForTimeout(50);
  const part=await focused();assert.match(part,/^\d+:\w+$/,kind+': after Escape the words do not have the keyboard: '+part);
  // Tab goes on in reading order; from the last words on the look (a story's strips are shuffled) Shift+Tab goes back.
  const order=await node.locator('.ca-part').evaluateAll(l=>l.map(e=>e.dataset.part)),last=order.length>1&&order[order.length-1]===part;
  await p.keyboard.press('Enter');await box.waitFor();assert.equal(await box.inputValue(),word+' two');
  if(await node.locator('.ca-part').count()){await box.press(last?'Shift+Tab':'Tab');await box.waitFor();assert.notEqual(await box.inputValue(),word+' two',kind+': Tab did not go to the next words');}
  await box.press('Escape');await box.waitFor({state:'detached'});
  // Escape hands the keyboard back to the words a frame later: wait for that, so it cannot land after the next step and take the keyboard from the lesson.
  for(let i=0;i<40&&!await onPart();i++)await p.waitForTimeout(50);
  assert.ok(await onPart(),kind+': after Escape the words do not have the keyboard: '+await focused());
  // One undo in the lesson takes the typing back.
  await p.locator('.task-editor .ProseMirror').first().focus();await p.keyboard.press(UNDO);
  await node.locator('.ca-typing-look').filter({hasNotText:word+' two'}).waitFor();assert.ok(!(await doc()).includes(word+' two'),kind+': undo did not take the typing back');
  console.log('PASS',kind,'edit window on the screen with the chosen part first; keyboard typing and undo');
  // Everything as a list: the table, in the edit window.
  await node.locator('.ca-typing').click({position:{x:4,y:4}});await win.locator('.ca-panel-foot').waitFor();
  // Everything as a list: its own larger window, opened from the tab (the tab is too narrow for it).
  const toggle=win.locator('.ca-panel-list .el-more-toggle'),listWin=p.locator('.ca-list-win');await toggle.click();await listWin.locator('.ig').waitFor();
  {const r=await listWin.boundingBox(),v=p.viewportSize();assert.ok(r.width>=560&&r.x>=0&&r.y>=0&&r.x+r.width<=v.width&&r.y+r.height<=v.height,kind+': the list’s window is small or off the screen: '+JSON.stringify(r));}
  assert.equal(await listWin.locator('.ig-row:not(.ig-head):not(.ig-ghost)').count(),d.counts[kind],kind+': the list does not hold every '+noun);
  // A click in a line of the list puts the cursor there: what is typed next goes in the list, not in the lesson.
  await listWin.locator('.ig [data-cell="0:0"]').click();
  assert.ok(await p.evaluate(()=>!!document.activeElement?.closest('.ca-list-win .ig')),kind+': a click in the list does not put the cursor in it');
  await p.keyboard.press('End');await p.keyboard.type(' x');await node.locator('.ca-typing-look').waitFor();
  assert.equal(await p.locator('.ca-editor-node.ca-editing-'+kind).count(),1,kind+': typing in the list replaced the activity');
  await p.keyboard.press('Backspace');await p.keyboard.press('Backspace');
  const w2=await win.boundingBox();assert.ok(w2.x>=0&&w2.x+w2.width<=view.width&&w2.y+w2.height<=view.height,kind+': the edit window leaves the screen with the list open');
  await listWin.getByRole('button',{name:'Done',exact:true}).click();await listWin.waitFor({state:'detached'});
  if(kind==='taboo'){
   // The words not to say are typed where they are, one a line, in their own type: Enter goes on to the next or adds one, and an empty word goes away.
   const words=d.taboo;const first=node.locator('[data-part="0:taboo:0"]');await first.waitFor();
   assert.equal(await node.locator('[data-part^="0:taboo:"]').count(),words.length,'taboo: each word should take typing on its own line');
   const line=await first.boundingBox(),size=await node.locator('.ca-taboo li').first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize)*(e.getBoundingClientRect().height/e.offsetHeight));
   await first.click();await box.waitFor();assert.equal(await box.inputValue(),words[0]);
   const tb=await box.boundingBox(),ts=await box.evaluate(e=>parseFloat(getComputedStyle(e).fontSize));
   assert.ok(Math.abs(tb.y-line.y)<=2&&Math.abs(tb.height-line.height)<=3,'taboo: the typing box is not on its word’s line: '+JSON.stringify({tb,line}));assert.ok(Math.abs(ts-size)<=0.6,'taboo: the typing box is not in the word’s size: '+ts+' and '+size);
   await box.press('Enter');assert.equal(await box.inputValue(),words[1],'taboo: Enter did not go to the next word');
   for(let i=2;i<words.length;i++)await box.press('Enter');
   assert.equal(await box.inputValue(),words[words.length-1]);
   if(words.length<5){await box.press('Enter');assert.equal(await box.inputValue(),'','taboo: Enter on the last word did not start a new one');await box.fill('visa');await box.press('Escape');await box.waitFor({state:'detached'});await node.locator('[data-part="0:taboo:'+words.length+'"]').waitFor();assert.ok((await doc()).includes('visa'),'taboo: the added word is not in the lesson');
    await node.locator('[data-part="0:taboo:'+words.length+'"]').click();await box.waitFor();await box.fill('');await box.press('Escape');await box.waitFor({state:'detached'});await node.locator('[data-part="0:taboo:'+words.length+'"]').waitFor({state:'detached'});assert.ok(!(await doc()).includes('visa'),'taboo: an emptied word did not go away');}
   else{await box.press('Escape');await box.waitFor({state:'detached'});}
   console.log('PASS taboo words are typed one a line, where they are');
  }
  if(one&&d.counts[kind]>1){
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
