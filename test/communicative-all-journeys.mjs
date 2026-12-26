import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const BASE='http://localhost:5197';
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})}),ctx=await browser.newContext({viewport:{width:1440,height:1000}});
const t=await ctx.newPage(),a=await ctx.newPage(),b=await ctx.newPage(),errors=[];
for(const p of [t,a,b])p.on('pageerror',e=>errors.push(e.message));
mkdirSync('outputs/communicative',{recursive:true});
let current='setup',checks=0;
try{
 await t.goto(BASE+'/dev.html?seed&as=teacher');await t.waitForFunction(()=>{if (!window.__mockDone) return false;return !!localStorage.getItem('mockdemo');},null,{timeout:180000});await t.waitForLoadState('networkidle');
 const d=await t.evaluate(async()=>{
  const d=JSON.parse(localStorage.getItem('mockdemo')),fs=await import('/test/mock/firestore.ts'),{addTask}=await import('/src/lib/tasks.ts'),{communicativeFixture,ACTIVITY_KINDS}=await import('/test/communicative-fixtures.ts');
  const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`,store=JSON.parse(localStorage.getItem('mockfs'));
  for(const k of Object.keys(store))if(k.startsWith(prefix))await fs.deleteDoc(fs.doc({},k));
  const roster=Object.entries(store).filter(([k])=>k.startsWith(`classes/${d.classId}/learners/`));
  for(const [k] of roster.slice(2))await fs.deleteDoc(fs.doc({},k));
  d.activities={};for(const [n,kind] of ACTIVITY_KINDS.entries())d.activities[kind]=await addTask(d.classId,d.itemId,n,'task',{title:'Verify '+kind,instructions:'Work with your partner.',content:{type:'doc',content:[communicativeFixture(kind)]}});
  return d;
 });
 await Promise.all([t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`),a.goto(`${BASE}/learn/${d.itemId}?as=Mia`),b.goto(`${BASE}/learn/${d.itemId}?as=Leo`)]);
 await t.locator('.mode-btn').click();await t.getByRole('menuitemradio',{name:/Teaching/}).click();
 async function open(kind){current=kind;for(const p of [t,a,b])await p.getByRole('button',{name:new RegExp('Verify '+kind+'(?:$|\\s)')}).first().click();await t.locator('.ca-live-host .ca-stage-main, .ca-live-host .ca-inline').first().waitFor({timeout:60000});await a.locator('.ca-kind-'+kind).waitFor();await b.locator('.ca-kind-'+kind).waitFor();await a.locator('.ca-wait').waitFor({state:'hidden'});}
 async function pass(){assert.deepEqual(errors,[]);await t.screenshot({path:`outputs/communicative/${current}-teacher.png`});await a.screenshot({path:`outputs/communicative/${current}-learner.png`});console.log('PASS',current,'teacher and learner usable result (mock Firebase)');checks++;}
 async function stable(p){await p.waitForFunction(()=>![...document.querySelectorAll('.ca button')].some(x=>x.textContent==='Starting…'));await p.waitForTimeout(150);}
 await open('board');for(let n=0;n<40&&!await t.getByText('This activity has ended.',{exact:true}).count();n++){/* The die is the button now; the board's side says who finished first. */await t.getByRole('button',{name:/^Roll the die/}).click();await stable(t);}await a.getByText('This activity has ended.',{exact:true}).waitFor();await a.getByText('finished first',{exact:false}).waitFor();await pass();
 await open('bingo');for(let n=0;n<10;n++){await t.getByRole('button',{name:'Draw a call',exact:true}).click();await stable(t);}for(let n=0;n<3;n++){await a.locator('.ca-bingo .ca-cell').nth(n).click();await stable(a);}await a.getByRole('button',{name:'Bingo',exact:true}).click();await t.getByText('Bingo checked',{exact:false}).waitFor();await pass();
 for (const [kind, labels] of [
  ['dominoes', ['harbour', 'tram', 'market']],
  ['strips', ['First, choose a place.', 'Next, buy a ticket.', 'Finally, enjoy the trip.']],
 ]) {
  await open(kind);
  const activity = a.locator('.ca-kind-' + kind);
  const partner = b.locator('.ca-kind-' + kind);
  const rowSelector = kind === 'dominoes' ? '.ca-domino' : '.ca-strip';
  for (const [target, label] of labels.entries()) {
   const row = activity.locator(rowSelector).filter({hasText: label}).first();
   const start = await row.evaluate(element => [...element.parentElement.children].indexOf(element));
   for (let position = start; position > target; position--) {
    if (kind === 'dominoes') await row.getByRole('button', {name: /Move .* up/}).click();
    // With the keyboard: Enter picks it up, the arrow moves it, Enter puts it down (src/lib/gameKeys.ts).
    else { const on = row.and(a.locator('[tabindex="0"]')); await on.press('Enter'); await on.press('ArrowUp'); await on.press('Enter'); }
    // The learner's own screen moves optimistically. Wait for the shared order.
    await partner.locator(rowSelector).nth(position - 1).filter({hasText: label}).waitFor();
   }
  }
  await activity.getByRole('button', {name: 'Check the order', exact: true}).click();
  await activity.getByText('The order is correct.', {exact: true}).waitFor();
  await pass();
 }
 await open('memory');const memory=await a.evaluate(({classId,taskId})=>Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k])=>k===`classes/${classId}/activities/${taskId}_fixture-memory/rooms/class`)[1].state,{classId:d.classId,taskId:d.activities.memory});for(let n=0;n<3;n++)for(const half of ['a','b']){await a.locator('.ca-mcard').nth(memory.deck.indexOf(Object.entries(memory.deckMap).find(([,face])=>face.itemId===`item-${n}`&&face.side===half)[0])).click();await stable(a);}await b.getByText('This activity has ended.',{exact:true}).waitFor();await pass();
 await open('cue');assert.equal(await a.locator('.ca-cues .ca-private').count(),1);await t.getByRole('button',{name:'Compare versions',exact:true}).click();await a.waitForFunction(()=>document.querySelectorAll('.ca-cues .ca-private').length===3);await pass();
 await open('survey');assert.equal(await a.locator('.ca-bar').count(),0);await Promise.all([a.getByRole('radio',{name:'Bus',exact:true}).click(),b.getByRole('radio',{name:'Walk',exact:true}).click()]);await a.locator('.ca-bar').first().waitFor();await t.locator('.ca-bar').filter({hasText:'Bus'}).locator('b').getByText('1',{exact:true}).waitFor();await t.locator('.ca-bar').filter({hasText:'Walk'}).locator('b').getByText('1',{exact:true}).waitFor();await a.getByLabel('Your summary').fill('Bus is the most common answer. One person chose it.');await a.getByLabel('Your summary').blur();await t.getByText('Mia Chan: Bus is the most common answer. One person chose it.',{exact:false}).waitFor();/* A learner's own response opens in place when the teacher presses their row in the right-hand pane. */await t.locator('.live-panel .lr-row',{hasText:'Mia'}).click();await t.locator('.live-panel .lr-detail').getByText('Bus is the most common answer. One person chose it.',{exact:true}).waitFor();await pass();
 await open('findSomeone');await a.getByRole('button',{name:'Add a name',exact:true}).first().click();await a.getByRole('option',{name:/Leo Wong/}).click();await t.getByRole('button',{name:'View a learner’s grid'}).click();await t.getByRole('listbox',{name:'View a learner’s grid'}).getByRole('option',{name:/Mia/}).click();await t.locator('.ca-fsw-name').first().getByText('Leo Wong',{exact:true}).waitFor();await t.locator('.ca-class-summary').getByText('Leo Wong',{exact:false}).waitFor();await pass();
 // A box is never switched off while the one before it saves: whoever types on loses nothing.
 await open('formFill');const boxes=a.locator('.ca-form input[type=text],.ca-form textarea');await boxes.nth(0).click();await a.keyboard.type('Mia');await a.keyboard.press('Tab');for(const key of 'Chan'){await a.keyboard.press(key);await a.waitForTimeout(40);}assert.equal(await boxes.nth(1).inputValue(),'Chan');await boxes.nth(1).blur();await a.waitForFunction(()=>Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k,v])=>k.includes('fixture-formFill/rooms/')&&Object.values(v.state.answers).some(x=>['Mia','Chan'].every(y=>Object.values(x).includes(y)))));assert.equal(await boxes.nth(1).inputValue(),'Chan');await pass();
 await open('ranking');await Promise.all([a.getByRole('button',{name:'We agree',exact:true}).click(),b.getByRole('button',{name:'We agree',exact:true}).click()]);await t.getByRole('status').getByText('Everyone has agreed.',{exact:true}).waitFor();await pass();
 await open('opinion');const pinA=a.getByRole('slider',{name:'Your pin on the line'}),pinB=b.getByRole('slider',{name:'Your pin on the line'});for(const [pin,value] of [[pinA,20],[pinB,80]]){const box=await pin.boundingBox();await pin.click({position:{x:box.width*value/100,y:box.height/2}});}await a.getByRole('button',{name:'Save my position',exact:true}).click();await stable(a);await b.getByRole('button',{name:'Save my position',exact:true}).click();await stable(b);assert.equal(await a.locator('.ca-mark').count(),1);await t.getByRole('button',{name:'Reveal positions',exact:true}).click();await a.waitForFunction(()=>document.querySelectorAll('.ca-mark').length===2);await t.getByRole('button',{name:'Activity commands'}).click();await t.getByRole('menuitem',{name:'Pair opposite views',exact:true}).click();await t.waitForFunction(()=>Object.values(JSON.parse(localStorage.getItem('mockfs'))).some(v=>v.name==='Opposite views'&&v.groups?.[0]?.members.length===2));await pass();
 await open('spot');assert.equal(await a.locator('.ca-spot img').count(),1);await a.locator('.ca-spot-interactive').focus();await a.keyboard.press('Enter');await a.getByRole('button',{name:'Remove mark 1',exact:true}).waitFor();await a.locator('.ca-found').getByText(/^1 mark · \d+ differences? found$/).waitFor();await t.getByRole('button',{name:'Compare versions',exact:true}).click();await a.locator('.ca-ring.answer').first().waitFor();await pass();
 await open('taboo');for(let n=0;n<3;n++){await a.getByRole('button',{name:'Got it',exact:true}).click();await stable(a);}await b.getByText('This activity has ended.',{exact:true}).waitFor();await t.locator('.as-scores').getByText('3',{exact:true}).first().waitFor();await pass();
 // The timer is a tool, not an activity: it stands alone, with no live host. The whole class's timer is the
 // teacher's: every learner's screen follows it, and has no buttons of its own once the teacher has started it.
 current='speaking';for(const p of [t,a,b]){await p.getByRole('button',{name:/Verify speaking(?:$|\s)/}).first().click();await p.locator('.ca-kind-speaking').waitFor({timeout:60000});}assert.equal(await t.locator('.ca-live-host').count(),0,'the timer starts nothing for the class');assert.equal(await a.locator('.ca-timer [role="timer"]').innerText(),'0:30');await t.locator('.ca-timer').getByRole('button',{name:'Start',exact:true}).click();
 for(const p of [a,b]){await p.waitForFunction(()=>/^0:[12]\d$/.test(document.querySelector('.ca-timer [role="timer"]').innerText));assert.equal(await p.locator('.ca-timer button').count(),0,'the learner follows the teacher’s timer');}
 await t.locator('.ca-timer').getByRole('button',{name:'Pause',exact:true}).click();await a.waitForTimeout(1500);const stopped=await a.locator('.ca-timer [role="timer"]').innerText();await a.waitForTimeout(1500);assert.equal(await a.locator('.ca-timer [role="timer"]').innerText(),stopped);await t.locator('.ca-timer').getByRole('button',{name:'Carry on',exact:true}).click();await a.getByText('Time’s up.',{exact:true}).waitFor({timeout:40000});await t.locator('.ca-timer').getByRole('button',{name:'Reset',exact:true}).click();await a.waitForFunction(()=>document.querySelector('.ca-timer [role="timer"]').innerText==='0:30');await pass();
 console.log(`${checks} of 14 complete local journeys passed.`);
}catch(e){await t.screenshot({path:`outputs/communicative/failure-${current}-teacher.png`}).catch(()=>{});await a.screenshot({path:`outputs/communicative/failure-${current}-learner.png`}).catch(()=>{});console.error(errors);throw e;}finally{await browser.close();}
