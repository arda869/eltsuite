import {chromium} from 'playwright';
import {onDevice} from './as-learner.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const BASE=process.env.BASE_URL??'http://localhost:5197';
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})}),p=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
try {
 await p.goto(BASE+'/dev.html?seed&as=teacher');await p.waitForFunction(()=>{if (!window.__mockDone) return false;return !!localStorage.mockdemo},null,{timeout:180000});await p.waitForLoadState('networkidle');
 const d=await p.evaluate(async()=>{const d=JSON.parse(localStorage.mockdemo),{addTask}=await import('/src/lib/tasks.ts');d.authorTask=await addTask(d.classId,d.itemId,100,'task',{title:'Authoring verification',content:{type:'doc',content:[{type:'paragraph'}]}});d.questionTask=await addTask(d.classId,d.itemId,101,'task',{title:'Question settings verification',content:{type:'doc',content:[{type:'paragraph'}]}});const canvas=document.createElement('canvas');canvas.width=120;canvas.height=80;const ctx=canvas.getContext('2d');ctx.fillStyle='teal';ctx.fillRect(0,0,120,80);ctx.fillStyle='white';ctx.fillRect(40,20,40,40);d.png=canvas.toDataURL('image/png');return d;});
 const pictureFile={name:'spot.png',mimeType:'image/png',buffer:Buffer.from(d.png.split(',')[1],'base64')};
 const route=`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`;
 async function open(title='Authoring verification'){await p.goto(route);await p.getByRole('button',{name:title,exact:false}).first().click();await p.waitForLoadState('networkidle');/* A task already open comes to rest when its row is clicked: Edit task opens it again. */await p.locator('.lesson-task-surface').first().waitFor();if(await p.locator('.lesson-task-surface:not(.is-editing)').count())await p.getByRole('button',{name:'Edit task',exact:true}).click();await p.locator('.task-editor').first().waitFor();}
 async function pasteGrid(cell, value){await cell.evaluate((el,text)=>{const clipboardData=new DataTransfer();clipboardData.setData('text/plain',text);el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData}));},value);}
 const gridCell=(node,row,col=0)=>node.locator(`.ig [data-cell="${row}:${col}"]`);
 // Word cells use the card editor (an editable field, not an input); choice cells are still selects.
 const cellValue=cell=>cell.evaluate(e=>e instanceof HTMLInputElement||e instanceof HTMLSelectElement||e instanceof HTMLTextAreaElement?e.value:e.innerText.replace(/\n+$/,''));
 const cards=node=>node.locator('.ig-row:not(.ig-head):not(.ig-ghost)');
 // “As a learner” of an activity: the lesson's devices, Learner A and Learner B (src/devices). Escape comes back to the lesson.
 async function preview(node){await choose(node);await p.locator('.el-win').getByRole('button',{name:'As a learner',exact:true}).click();return onDevice(p);}
 async function leave(){await p.locator('.as-learner-btn').click();await p.locator('.dv-desk').waitFor({state:'detached'});await p.locator('.task-editor .ProseMirror').first().waitFor();await p.locator('.task-editor .ProseMirror').first().evaluate(el=>el.editor.commands.focus('end'));}
 // Kinds edited on their own look (TYPED_KINDS, src/communicative/activityParts.ts): the words are typed on the activity, and the
 // table is “See all … as a list” in the edit window. The same table checks as before run there.
 const TYPED=['bingo','taboo','dominoes','memory','findSomeone','survey','cue','strips','ranking'];
 // The list is a window of its own over the page: Done closes it before anything on the page is used.
 const shut=async()=>{const done=p.locator('.ca-list-win').getByRole('button',{name:'Done',exact:true});if(await done.count()){await done.click();await p.locator('.ca-list-win').waitFor({state:'detached'});}};
 const choose=async node=>{await shut();if(!await p.locator('.el-win .ca-panel-foot').isVisible().catch(()=>false)||!await node.evaluate(e=>e.classList.contains('ProseMirror-selectednode')||!!e.closest('.ProseMirror-selectednode'))){await node.locator('.ca-typing').click({position:{x:4,y:4}});}await p.locator('.el-win .ca-panel-foot').waitFor();};
 const tableOf=async node=>{if(!await node.locator('.ca-typing').count())return node;const list=p.locator('.ca-list-win'),toggle=p.locator('.el-win .ca-panel-list .el-more-toggle');if(!await list.count()){await choose(node);await toggle.click();}await list.locator('.ig').waitFor();return list;};
 await open();
 // The Add window (SOW-016) names things from one catalogue, and look-alikes are one card with kinds:
 // the search words for each thing this journey adds, and the name of the match that adds it.
 const ADD_AS={'Board game':['board game','Add board game'],'Bingo':['bingo','Add bingo'],'Dominoes':['dominoes','Add dominoes'],'Pelmanism':['pelmanism','Add pelmanism'],'Order and rank':['put a story in order','Add order and rank · put a story in order'],'Cue cards':['cue cards','Add cue cards'],'Class survey':['class survey','Add class survey'],'Find someone who':['find someone who','Add find someone who'],'Ranking':['rank by opinion','Add order and rank'],'Opinion line':['opinion line','Add opinion line'],'Spot the difference':['spot the difference','Add spot the difference'],'Taboo cards':['taboo','Add taboo'],'Timer':['timer','Add timer'],'Gap fill':['gap','Add gap'],'Multiple choice, as a list':['multiple choice','Add multiple choice'],'Find and fix the mistake':['find and fix the mistake','Add find and fix the mistake'],'Long answer':['writing','Add writing']};
 async function insert(label){await shut();const selector=label==='Gap fill'?'.gap-node':label==='Multiple choice, as a list'?'.choice-node':['Find and fix the mistake','Long answer'].includes(label)?'.ar-rest':'.ca-editor-node';const previous=await p.locator(selector).count();await p.locator('.task-editor .ProseMirror').first().focus();const trigger=p.locator('.lesson-tools-row .tb-add').first(),dialog=p.getByRole('dialog',{name:'Add to task'});await trigger.click();/* The window may still be loading when the button says it is open. */if(await trigger.getAttribute('aria-expanded')!=='true')await trigger.click();await dialog.waitFor();const [words,option]=ADD_AS[label];await dialog.getByRole('searchbox', { name: 'Search items to add' }).fill(words);await dialog.getByRole('option',{name:option,exact:true}).click();await p.waitForFunction(({selector,previous})=>document.querySelectorAll(selector).length>previous,{selector,previous});}
 if(!process.env.QUESTION_SETTINGS_ONLY){
 // A board game (SOW-029 item 12) is typed on the board itself; who plays, its size, shape and rules are in
 // its edit window. A new board starts from a filled example, never empty, so it can be played at once.
 await insert('Board game');const ca=p.locator('.ca-editor-node').last();await ca.waitFor();const squares=ca.locator('[data-sq]');assert.equal(await squares.count(),12);await ca.locator('[data-sq="1"]').getByText('Your favourite food').waitFor();assert.equal(await ca.locator('.ca-rest-missing').count(),0);console.log('PASS a new board starts filled and ready to play');
 const win=p.locator('.el-win');const typeOn=async(n,text)=>{await ca.locator(`[data-sq="${n}"]`).click();const f=ca.locator('.ca-sq-edit');await f.waitFor();await f.fill(text);return f;};
 if(!await ca.locator('.ca-board-typing.is-active').count())await ca.locator('.ca-board-typing').click();await ca.locator('.ca-board-typing.is-active').waitFor();
 let f=await typeOn(1,'Question 1');await f.press('Enter');await ca.getByRole('textbox',{name:'Words on square 3'}).waitFor();await ca.locator('.ca-sq-edit').fill('Question 2');await ca.locator('.ca-sq-edit').press('Escape');await ca.locator('.ca-sq-edit').waitFor({state:'detached'});
 assert.equal((await ca.locator('[data-sq="1"] .ca-sq-text').innerText()).trim(),'Question 1');assert.equal((await ca.locator('[data-sq="2"] .ca-sq-text').innerText()).trim(),'Question 2');console.log('PASS board squares are typed where they are, Enter goes to the next square');
 await typeOn(5,'Lose a turn here');assert.equal(await ca.locator('.ca-sq-bar').count(),0,'no bar stands over the square: its kind is set in the tab');await win.getByRole('group',{name:'Square 6'}).getByRole('radiogroup',{name:'Kind of square'}).getByRole('radio',{name:'Miss a turn'}).click();await ca.locator('[data-sq="5"].miss').waitFor();await ca.locator('.ca-sq-edit').press('Escape');console.log('PASS a square’s kind is set on the board');
 await p.locator('.el-tabs [role="tab"][aria-selected="true"]').getByText('Board game',{exact:true}).waitFor();await win.getByRole('button',{name:'One square more'}).click();assert.equal(await squares.count(),13);assert.ok((await ca.locator('[data-sq="12"]').getAttribute('class')).includes('finish'));await p.locator('.task-editor .ProseMirror').first().focus();
 await p.keyboard.press(process.platform==='darwin'?'Meta+Z':'Control+Z');await p.waitForTimeout(200);assert.equal(await squares.count(),12);
 const size=win.getByLabel('Number of squares');await size.fill('16');await size.press('Enter');await p.waitForTimeout(100);assert.equal(await squares.count(),16);
 await win.getByLabel('Number of squares').fill('100');await win.getByLabel('Number of squares').press('Enter');assert.equal(await squares.count(),100);await win.getByLabel('Number of squares').fill('101');await win.getByLabel('Number of squares').press('Enter');await win.getByText('This board style takes 4 to 100 squares.').waitFor();
 await win.getByLabel('Number of squares').fill('12');await win.getByLabel('Number of squares').press('Enter');assert.equal(await squares.count(),12);
 // The whole board fits in the task at its fixed size: no scrolling inside it.
 const fits=await ca.locator('.ca-board-typing').evaluate(e=>{const r=e.getBoundingClientRect();return {h:r.height,w:r.width,scroll:e.scrollHeight-e.clientHeight,over:e.scrollWidth-e.clientWidth};});assert.ok(fits.scroll<=1&&fits.over<=1&&fits.h<=700,'The board does not fit: '+JSON.stringify(fits));
 /* Who plays is the task's Interaction now (Teach live), not a choice in the board's edit window. */assert.equal(await win.getByRole('radiogroup',{name:'Who plays'}).count(),0,'The edit window still asks who plays');await win.getByRole('button',{name:/^Rules:/}).click();await win.getByRole('radiogroup',{name:'How learners move'}).getByRole('radio',{name:'Flip a coin'}).click();/* The panel beside the board (Start, die or coin) is for playing: while typing it stays out of the way of the last squares. */await ca.locator('.ca-coin').first().waitFor({state:'attached'});assert.equal(await ca.locator('.as-side').first().isVisible(),false,'The side panel lies beside the board while it is being typed');assert.equal(await ca.locator('.bp-die').count(),0,'The die is still drawn after choosing the coin');
 console.log('PASS board resize, undo and rules in the edit window; who plays is not asked there');
 await p.waitForTimeout(1600);await open();const again=p.locator('.ca-editor-node').first();assert.equal(await again.locator('[data-sq]').count(),12);assert.equal((await again.locator('[data-sq="1"] .ca-sq-text').innerText()).trim(),'Question 1');console.log('PASS board saved and reopened');

 const cases=[['bingo','Bingo',18],['dominoes','Dominoes',3],['memory','Pelmanism',3],['strips','Order and rank',4],['cue','Cue cards',2],['survey','Class survey',1],['findSomeone','Find someone who',6],['ranking','Ranking',4],['opinion','Opinion line',1],['spot','Spot the difference',2],['taboo','Taboo cards',3],['speaking','Timer',1]];
 for(const [kind,label,count] of cases){
  console.log('CHECK',kind);
  await insert(label);const node=p.locator('.ca-editor-node').last();await node.waitFor();
  // A strip story is the “Right order” choice of Order and rank.
  // It is chosen in the edit window now, and the list there is then named for strips.
  if(kind==='strips'){await choose(node);const w=p.locator('.el-win');await w.getByLabel('Order and rank').click();await p.getByRole('option',{name:'Right order'}).click();await w.locator('.ca-panel-list .el-more-toggle',{hasText:/strips as a list/}).waitFor();await p.locator('.ca-editor-node.ca-editing-strips').last().waitFor();}
  if(kind!=='spot'&&kind!=='speaking'){
   const table=await tableOf(node);
   const first=gridCell(table,0),lines=Array.from({length:kind==='survey'?3:count},(_,n)=>['dominoes','memory'].includes(kind)?`Word ${n+1}\tMeaning ${n+1}`:kind==='survey'?`Prompt ${n+1}\tBus; Tram`:`Prompt ${n+1}`);
   if(lines.length===1 && !lines[0].includes('\t'))await first.fill(lines[0]);else await pasteGrid(first,lines.join('\n'));
   assert.equal(await cards(table).count(),Math.max(count,kind==='bingo'?18:kind==='findSomeone'?6:kind==='ranking'||kind==='strips'?4:['cue','opinion'].includes(kind)?1:3),kind+' keeps or extends starter cards');
  }
  if(kind==='strips')await gridCell(await tableOf(node),0).fill('Edited opening strip');
  if(kind==='spot'){
   // Learner A's and learner B's pictures are chosen in the task's version switcher: its tab shows the chosen half's.
   for(let n=0;n<2;n++){await p.locator('.task-row.on:not(.half-row) ~ .half-row').nth(n).getByRole('button').click();await p.locator(`.task-row.on.half-row:has-text("Learner ${n?'B':'A'}")`).waitFor();{const edit=p.getByRole('button',{name:'Edit task',exact:true});if(await edit.isVisible())await edit.click();}await node.and(p.locator(`[data-half="${n?'B':'A'}"]`)).waitFor();await node.locator('.ca-typing').click({position:{x:4,y:4}});const win=p.locator('.el-win'),half=win.getByRole('region',{name:n?'Learner B’s picture':'Learner A’s picture'});await half.waitFor();assert.equal(await win.getByRole('region',{name:/^Learner [AB]’s picture$/}).count(),1);/* The one picture window adds it, and it stays private to the activity: learners never get the other half’s. */const kept=()=>p.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter(k=>/^classes\/[^/]+\/activityMedia\/[^/]+$/.test(k)).length);const had=await kept();await half.getByRole('button',{name:'Add a picture',exact:true}).click();const pictures=p.getByRole('dialog',{name:'Add a picture',exact:true});await pictures.getByRole('tab',{name:'Upload',exact:true}).click();await pictures.locator('input[type="file"]').setInputFiles(pictureFile);await pictures.waitFor({state:'detached'});assert.equal(await kept(),had+1,'the picture is kept with the activity, not with the class’s own');await half.getByLabel(`Description of picture ${n?'B':'A'}`,{exact:true}).fill(n?'Second white square':'First white square');}
   const win=p.locator('.el-win'),surface=win.locator('.ca-pane-spot .ca-spot');await win.getByRole('button',{name:/^Fit and print/}).click();await win.getByLabel('Horizontal framing',{exact:true}).fill('40');await win.getByLabel('Vertical framing',{exact:true}).fill('50');await surface.focus();await p.keyboard.press('Enter');assert.equal(await surface.locator('.ca-ring').count(),1);
   // Choosing a half left the editor and came back: put the caret at the end again, where the next activity is added.
   await p.locator('.task-editor .ProseMirror').first().evaluate(el=>el.editor.commands.focus('end'));
  }
  const activityPreview=await preview(node);await activityPreview.locator('.ca-kind-'+kind).waitFor();await leave();
  console.log('PASS',kind,kind==='spot'?'gallery insertion, pictures, keyboard difference marker and local learner preview':'gallery insertion, list replacement and local learner preview; optional fields blank');
  if(kind!=='spot'&&kind!=='speaking'){
   const table=await tableOf(node);
   const before=await cards(table).count(),first=gridCell(table,0),columns=await table.locator('.ig-head .ig-h').count();
   await first.focus();await first.press('ArrowDown');assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-cell')),'1:0',kind+' ArrowDown');await gridCell(table,1).press('ArrowUp');assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-cell')),'0:0',kind+' ArrowUp');await first.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-cell')),columns>1?'0:1':'1:0',kind+' Tab');await first.focus();await first.press('Enter');assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-cell')),'1:0',kind+' Enter');
   await gridCell(table,before).fill('Extra entry');assert.equal(await cards(table).count(),before+1,kind+' adds a row');assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-cell')),`${before}:0`,kind+' keeps the caret');
   await p.waitForTimeout(700);await first.focus();await first.click(); // the new row’s floating bar covers the row above it, as designed: go back to the first cell first
   await (columns>1?gridCell(table,0,1):gridCell(table,1)).click({modifiers:['Shift']});const copied=await table.locator('.ig').evaluate(el=>{const clipboardData=new DataTransfer();el.dispatchEvent(new ClipboardEvent('copy',{bubbles:true,cancelable:true,clipboardData}));return clipboardData.getData('text/plain');});assert.ok(copied.includes(columns>1?'\t':'\n'),kind+' copies a TSV selection');const original=await cellValue(first);await p.keyboard.press('Delete');assert.equal(await cellValue(first),'',kind+' Delete');await p.locator('.task-editor .ProseMirror').first().focus();await p.keyboard.press(process.platform==='darwin'?'Meta+Z':'Control+Z');await tableOf(node);assert.equal(await cellValue(first),original,kind+' selection Delete undoes');
   await table.getByRole('button',{name:`Remove row ${before+1}`}).click();assert.equal(await cards(table).count(),before,kind+' removes its added row');
   await p.waitForTimeout(700);await pasteGrid(gridCell(table,0),'Grid A\tGrid B\nGrid C\tGrid D\nGrid E\tGrid F');assert.equal(await cards(table).count(),Math.max(before,3),kind+' 3×2 paste');await p.locator('.task-editor .ProseMirror').first().focus();await p.keyboard.press(process.platform==='darwin'?'Meta+Z':'Control+Z');await tableOf(node);assert.equal(await cards(table).count(),before,kind+' paste undo');
   console.log('PASS',kind,'grid typing, caret, arrows, Tab/Enter, TSV copy, Delete, 3×2 paste and one-step undo');
  }
 }
 await p.waitForTimeout(1600);await open();assert.equal(await p.locator('.ca-editor-node').count(),13);
 for(let n=0;n<13;n++){const node=p.locator('.ca-editor-node').nth(n);if(n===0){/* The board game shows the learners’ board in the editor itself: no preview to open. */assert.equal(await node.locator('.ca-board-typing [data-sq]').count(),12);continue;}const device=await preview(node);await device.locator('[data-at]').first().waitFor();await leave();}
 assert.equal(await cellValue((await tableOf(p.locator('.ca-editor-node').nth(2))).locator('.ig [data-cell="0:1"]')),'Meaning 1');console.log('PASS all 13 activities saved, reopened and previewed again with persisted grid cells and spot pictures');
 await p.setViewportSize({width:768,height:1000});await p.locator('.ca-editor-node').first().waitFor();const sizes=await p.locator('.ca-editor-node').evaluateAll(nodes=>nodes.map(n=>({kind:n.querySelector('.block-label')?.textContent??(n.className.match(/ca-editing-(\w+)/)||[])[1],wide:[...n.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>n.getBoundingClientRect().right+2).slice(0,4).map(e=>e.className+' '+Math.round(e.getBoundingClientRect().width)).join(' | '),width:n.getBoundingClientRect().width,scroll:n.scrollWidth})));assert.equal(sizes.length,13);const overflow=sizes.filter(n=>n.scroll>n.width+2);assert.deepEqual(overflow,[]);console.log('PASS768px authoring: all13 activities fit without horizontal overflow');
 await p.addScriptTag({content:readFileSync(require.resolve('axe-core/axe.min.js'),'utf8')});const violations=await p.evaluate(async()=>{const r=await window.axe.run('.ca-editor-node',{runOnly:['wcag2a','wcag2aa']});return r.violations.map(v=>({id:v.id,impact:v.impact,count:v.nodes.length,targets:v.nodes.slice(0,3).map(n=>n.target)}))});assert.deepEqual(violations,[]);console.log('PASS scoped activity axe WCAG2A/2AA: no violations');await p.setViewportSize({width:390,height:844});await p.locator('.ca-editor-node').first().waitFor({state:'hidden'});await p.locator('.ca-kind-board').first().waitFor();console.log('PASS390px uses the app’s phone preview; authoring remains a computer/tablet feature');await p.setViewportSize({width:1440,height:1000});

 }
 // “No correct answer” is a tick box in each question's bar (the bar shows for the element that is selected or being typed in).
 const barToggle=()=>p.locator('.el-bar').getByRole('checkbox',{name:'No correct answer',exact:true});
 // A question whose settings are in the pane has it there, under Marking (PMarking, src/editor/PackPanel.tsx).
 const paneToggle=()=>p.locator('.el-win').getByRole('checkbox',{name:'No correct answer',exact:true});
 const toggleOf=type=>type==='pq'?paneToggle():barToggle();
 const pick=async(type,node)=>{if(type==='pq'){await node.getByRole('button',{name:'Question. Click to choose it',exact:true}).click();const fold=p.locator('.el-win').getByRole('button',{name:/^Marking/});await fold.waitFor();if(await fold.getAttribute('aria-expanded')!=='true')await fold.click();await paneToggle().waitFor();return;}if(type==='gap')await node.locator('.gap-chip').click();else if(type==='choice')await node.locator('.choice-chip').click();else await node.click({position:{x:4,y:4}});await barToggle().waitFor();};
 await open('Question settings verification');
 for(const [label,type,selector] of [['Gap fill','gap','.gap-node'],['Multiple choice, as a list','choice','.choice-node'],['Find and fix the mistake','pq','.ar-rest']]){
  await insert(label);const node=p.locator(selector).last();await pick(type,node);if(type==='choice'){await node.getByLabel('Option a',{exact:true}).fill('Bus');await node.getByLabel('Option b',{exact:true}).fill('Tram');}
  await toggleOf(type).click();assert.equal(await toggleOf(type).isChecked(),true);if(type==='choice')assert.equal(await node.getByText('Mark the correct option.',{exact:true}).count(),0);
  await p.keyboard.press('Escape');
  console.log('PASS',type,'No correct answer set in actual editor');
 }
 // A long answer is the one the teacher marks: its bar has no “No correct answer”.
 await insert('Long answer');await p.locator('.ar-rest').last().getByRole('button',{name:/Click to choose it$/}).click();await p.locator('.el-tabs [role="tab"][aria-selected="true"]').getByText('Writing',{exact:true}).waitFor();assert.equal(await barToggle().count()+await paneToggle().count(),0);await p.keyboard.press('Escape');
 console.log('PASS writing has no No correct answer');
 await p.waitForTimeout(1600);await open('Question settings verification');
 for(const [type,selector] of [['gap','.gap-node'],['choice','.choice-node'],['pq','.ar-rest:has([aria-label^="Question."])']]){const node=p.locator(selector).last();await pick(type,node);assert.equal(await toggleOf(type).isChecked(),true,type+' persisted');await p.keyboard.press('Escape');}
 console.log('PASS gap, choice and pack No correct answer settings saved and reopened');


 assert.deepEqual(errors,[]);
} catch(e){console.log('AUTHOR FAILURE', (await p.locator('body').innerText()).slice(-18000));throw e;} finally {await browser.close();}
