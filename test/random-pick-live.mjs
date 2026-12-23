// Random pick while teaching live. Who plays is the task's own choice (Whole class, On their own, In groups), in
// the task's menu and the pane on the right, which always agree: an older pack that says “each learner alone” is one pile for the class when its task is
// Whole class, and each learner's own again when the task is On their own. Nothing about how it's played stands
// above the cards for the teacher or a learner, and a card already drawn is kept when the choice changes.
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/random-pick-live.mjs
// PICK_SHOTS=dir saves 2x pictures of the teacher's and a learner's screen.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const BASE=process.env.BASE_URL??'http://localhost:5197',SHOTS=process.env.PICK_SHOTS;
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})});
const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:SHOTS?2:1}),T=await ctx.newPage(),errors=[];
ctx.on('page',pg=>pg.on('pageerror',e=>errors.push(e.message)));T.on('pageerror',e=>errors.push(e.message));
const SETTINGS=['Each card once','Cards can repeat','Each learner alone','Only I draw','Any learner','How it’s played','Card back','Who plays'];
const until=async(what,f)=>{for(let i=0;i<80;i++){if(await f())return;await T.waitForTimeout(150);}assert.fail(what);};
let L;
try {
 await T.goto(BASE+'/dev.html?seed&as=teacher');await T.waitForFunction(()=>window.__mockDone&&!!localStorage.mockdemo,null,{timeout:180000});
 const d=await T.evaluate(()=>{
  const d=JSON.parse(localStorage.mockdemo),fs=JSON.parse(localStorage.mockfs),R=`classes/${d.classId}/items/${d.itemId}/tasks/`;
  for(const k of Object.keys(fs))if(k.startsWith(R)||k.startsWith(`classes/${d.classId}/answers/`))delete fs[k];
  const para=t=>({type:'paragraph',content:[{type:'text',text:t}]}),card=(title,words)=>({type:'pickCard',attrs:{title},content:[para(words)]});
  // An older pack: its own choice says each learner plays alone. The task says Whole class.
  fs[R+'pack']={kind:'task',title:'Card pack',instructions:'Draw a card and talk.',order:0,hidden:false,locked:false,interaction:'class',content:{type:'doc',content:[para('Talk for one minute.'),{type:'randomPick',attrs:{id:'pk1',mode:'cards',repeat:false,play:'own',whoDraws:'anyone'},content:[card('A','Describe a favourite place.'),card('B','Describe a favourite meal.'),card('C','Describe a good friend.')]},para('Then change partner.')]}};
  fs[R+'old']={kind:'task',title:'Old pack',instructions:'Draw a card.',order:1,hidden:false,locked:false,content:{type:'doc',content:[{type:'randomPick',attrs:{id:'pk2',mode:'cards',repeat:false,play:'class',whoDraws:'teacher'},content:[card('A','One.'),card('B','Two.')]}]}};
  localStorage.mockfs=JSON.stringify(fs);return d;});
 await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=pack`);
 await T.locator('.mode-btn').click();await T.getByRole('menuitemradio',{name:/Teaching/}).click();await T.locator('.live-panel').waitFor();
 L=await ctx.newPage();await L.goto(`${BASE}/dev.html?as=Mia`);await L.waitForFunction(()=>window.__mockDone&&sessionStorage.getItem('mockuid')!=='teacher1');
 await L.goto(`${BASE}/learn/${d.itemId}?task=pack`);
 const pile=p=>p.locator('.task-frame .pk-deck-label').first();
 await pile(T).waitFor();await pile(L).waitFor();
 // Nothing about how it's played stands on the page, for either of them.
 const clean=async(p,who)=>{const words=await p.locator('.task-frame').first().innerText();for(const w of SETTINGS)assert.ok(!words.includes(w),`${who}: “${w}” stands above or beside the cards`);};
 await clean(T,'teacher');await clean(L,'learner');
 // Whole class: one pile. The learner draws (the pack lets any learner draw); the teacher sees the same card.
 const drawn=p=>p.locator('.task-frame').first().innerText().then(t=>['place','meal','friend'].filter(w=>t.includes('favourite '+w)||t.includes('good '+w)));
 const draw=L.locator('.task-frame').getByRole('button',{name:'Draw a card'}).first();await draw.waitFor();await draw.click();
 await until('the learner’s card does not show',async()=>(await drawn(L)).length===1);
 const first=(await drawn(L))[0];
 await until('Whole class: the teacher does not see the card the learner drew (the pack’s own “each learner alone” still decides)',async()=>(await drawn(T)).includes(first));
 console.log('PASS Whole class: one pile, whatever the pack itself said; nothing above the cards');
 // How it's played is in the pane on the right while teaching, with the task's choice.
 const pane=T.locator('.live-panel section[aria-label="Card pack"]');await pane.waitFor();
 const who=pane.getByRole('radiogroup',{name:'Who plays'});
 assert.equal(await who.getByRole('radio',{name:'Whole class'}).getAttribute('aria-checked'),'true','the pane does not show Whole class');
 assert.match(await T.locator('.cp-way').first().innerText(),/Whole class/,'the task’s menu does not show Whole class');
 for(const old of ['Each learner alone','Together'])assert.equal(await T.getByRole('radio',{name:old,exact:true}).count(),0,`a second “${old}” choice shows beside the task’s`);
 const box=async l=>{const b=await l.boundingBox();return b&&b.x>=0&&b.y>=0&&b.x+b.width<=1440&&b.y+b.height<=900;};
 assert.ok(await box(pane),'the pack’s settings are not inside the window');
 // Cards can repeat, changed mid-lesson from the pane: the card drawn stays.
 await pane.getByRole('radio',{name:'Cards can repeat',exact:true}).click();
 const kept=()=>T.evaluate(()=>{const fs=JSON.parse(localStorage.mockfs);const t=Object.entries(fs).find(([k])=>k.endsWith('/tasks/pack'))?.[1];return t?.content?.content?.find(n=>n.type==='randomPick')?.attrs;});
 await until('Cards can repeat is not kept on the task',async()=>(await kept())?.repeat===true);
 assert.equal((await kept()).play,'own','the pane rewrote the pack’s own choice');
 await until('the drawn card is lost when the cards can repeat',async()=>(await drawn(L)).includes(first)&&(await drawn(T)).includes(first));
 // On their own, from the pane: each learner's pile is their own. The task's menu says the same.
 await who.getByRole('radio',{name:'On their own',exact:true}).click();
 await until('the task does not become On their own',async()=>T.evaluate(()=>{const fs=JSON.parse(localStorage.mockfs);return Object.entries(fs).some(([k,v])=>k.endsWith('/tasks/pack')&&v.interaction==='own');}));
 await until('the task’s menu does not follow the pane',async()=>/On their own/.test(await T.locator('.cp-way').first().innerText()));
 await until('On their own: the learner still sees the class pile',async()=>(await drawn(L)).length===0);
 assert.equal(await pane.getByRole('radio',{name:'Only I draw'}).count(),0,'who can draw shows while learners play on their own');
 // Back to Whole class from the task's menu: the pane follows, and the card drawn before is still there.
 await T.locator('.cp-way').first().click();await T.getByRole('option',{name:/^Whole class/}).first().click();
 await until('the pane does not follow the task’s menu',async()=>(await who.getByRole('radio',{name:'Whole class'}).getAttribute('aria-checked'))==='true');
 await until('the card drawn before is lost when the choice changes',async()=>(await drawn(L)).includes(first)&&(await drawn(T)).includes(first));
 await T.waitForTimeout(1200);
 if(SHOTS){await T.screenshot({path:`${SHOTS}/live-teacher-2x.png`});await L.screenshot({path:`${SHOTS}/live-learner-2x.png`});}
 // An older pack whose task has no choice saved: what the pack said is the task's way, so nothing contradicts it.
 await T.locator('.task-list, .lesson-left, nav').getByText('Old pack').first().click();
 await until('an older “Together” pack does not open as Whole class',async()=>/Whole class/.test(await T.locator('.cp-way').first().innerText().catch(()=>'')));
 await until('the pane does not show the older pack as Whole class',async()=>(await T.locator('.live-panel').getByRole('radiogroup',{name:'Who plays'}).getByRole('radio',{name:'Whole class'}).getAttribute('aria-checked').catch(()=>''))==='true');
 console.log('PASS how it’s played is changed mid-lesson from the pane and the task’s menu, the two agree, and the drawn card is kept');
 assert.deepEqual(errors,[],'page errors: '+errors.join(' | '));
 console.log('PASS random pick live');
} catch(e){ if(SHOTS){await T.screenshot({path:`${SHOTS}/live-fail-teacher.png`}).catch(()=>{});await L?.screenshot({path:`${SHOTS}/live-fail-learner.png`}).catch(()=>{});} throw e; } finally { await browser.close(); }
