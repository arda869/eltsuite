import {chooseSelect} from './select.mjs';
// Actual React fields, TipTap and lesson UI; Firebase is simulated. No live AI calls.
import assert from 'node:assert/strict';import {chromium} from 'playwright';import {spawn} from 'node:child_process';
import { demoReady } from './demo-ready.mjs';
const base='http://127.0.0.1:5207',server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--config','test/vite.config.ts','--port','5207','--host','127.0.0.1'],{stdio:'ignore',detached:true});let browser,p;
try{for(let i=0;i<120;i++){
 if(await fetch(base).then(r=>r.ok,()=>false)){
  // Finish Vite's React/TipTap prebundle before opening the browser fixture.
  // A late optimizer reload can otherwise leave two React copies in the page.
  const editor=await fetch(base+'/test/document-tools-check.ts').then(r=>r.ok?r.text():'',()=> '');
  const spelling=await fetch(base+'/test/spelling-fixture.tsx').then(r=>r.ok?r.text():'',()=> '');
  if(editor.includes('@tiptap_core.js')&&spelling.includes('@tiptap_react.js'))break;
 }
 await new Promise(r=>setTimeout(r,500));
}browser=await chromium.launch({executablePath:process.env.SMOKE_BROWSER_PATH||undefined});p=await browser.newPage();p.setDefaultTimeout(30000);p.setDefaultNavigationTimeout(180000);p.on('pageerror',e=>console.log('Browser error',e.message));
// A fresh Vite cache can replace its React prebundle while the first page loads.
// Wait for the actual editable field, and retry a fresh navigation if that load was interrupted.
for(let attempt=0;attempt<3;attempt++){
 await p.goto(base+'/test/spelling-fixture.html');
 await p.waitForLoadState('networkidle');
 try{await p.getByRole('textbox',{name:'Writing',exact:true}).waitFor({timeout:10000});break;}
 catch(error){if(attempt===2)throw error;await new Promise(r=>setTimeout(r,1000));}
}
 const writing=p.getByRole('textbox',{name:'Writing',exact:true});await writing.click();await writing.pressSequentially('teh ');assert.equal(await writing.inputValue(),'the ');
 // The corrected value reaches this React-controlled output on the next render.
 await p.waitForFunction(()=>document.querySelector('[aria-label="Saved plain"]')?.textContent==='the ');
 await writing.press('Backspace');await p.waitForFunction(()=>document.querySelector('textarea')?.value==='teh');assert.equal(await writing.inputValue(),'teh');
 await chooseSelect(p, p.getByRole('button',{name:'Scope spell check'}), 'off');await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-spelling]').dataset.spelling)[0].enabled===false);await writing.fill('');await writing.pressSequentially('teh ');assert.equal(await writing.inputValue(),'teh ');await p.waitForFunction(()=>document.querySelector('textarea')?.getAttribute('spellcheck')==='false');assert.equal(await writing.getAttribute('spellcheck'),'false');
 await chooseSelect(p, p.getByRole('button',{name:'Scope spell check'}), 'on');await chooseSelect(p, p.getByRole('button',{name:'Scope autocorrect'}), 'off');await writing.fill('');await writing.pressSequentially('teh ');assert.equal(await writing.inputValue(),'teh ');
 await chooseSelect(p, p.getByRole('button',{name:'Scope English variant'}), 'en-US');await p.waitForFunction(()=>document.querySelector('[data-spelling]')?.getAttribute('data-spelling')?.includes('en-US'),null,{timeout:120000});await writing.fill('colour');await writing.blur();await writing.focus();await p.waitForTimeout(1000);await writing.evaluate(el=>el.setSelectionRange(3,3));await writing.click({button:'right'});await p.getByRole('group',{name:'Spelling of colour'}).waitFor({timeout:120000});assert.equal(await p.getByRole('menu').count(),1,'The suggestions are in the one right-click menu');await p.getByRole('menuitem',{name:'color',exact:true}).click();assert.equal(await writing.inputValue(),'color');assert.equal(await p.getByLabel('Saved plain').textContent(),'color');
 await chooseSelect(p, p.getByRole('button',{name:'Scope autocorrect'}), 'on');const rich=p.getByRole('textbox',{name:'Rich writing'});await rich.pressSequentially('teh ');assert.equal(await p.getByLabel('Saved rich').innerText(),'the ');await rich.press('ControlOrMeta+z');assert.equal(await p.getByLabel('Saved rich').innerText(),'teh');
 await rich.press('ControlOrMeta+a');await rich.pressSequentially('first');await rich.press('Enter');await rich.pressSequentially('teh ');assert.match(await p.getByLabel('Saved rich').innerText(),/first\s+the /);
 await p.getByLabel('Protected answer').pressSequentially('teh ');assert.equal(await p.getByLabel('Protected answer').inputValue(),'teh ');console.log('PASS controlled text fields, TipTap, dialect suggestions, scope off, autocorrect off, protected answers and undo.');
 await demoReady(p, base+'/dev.html?seed&as=teacher');await p.waitForFunction(()=>window.__mockReady);await p.waitForFunction(()=>!!window.__mockDone,null,{timeout:180000});const demo=await p.evaluate(()=>JSON.parse(localStorage.getItem('mockdemo')));await p.goto(base+'/class/'+demo.classId+'/lesson/'+demo.itemId);await p.getByRole('textbox',{name:'Lesson title'}).waitFor();
 const spacing=await p.locator('.task-list').evaluate(list=>{const rows=[...list.querySelectorAll(':scope > .task-row')];return {gaps:rows.slice(1).map((row,i)=>row.getBoundingClientRect().top-rows[i].getBoundingClientRect().bottom),expected:parseFloat(getComputedStyle(list).rowGap)};});
 // Tasks sit close together: 8 px at most, the same between every row, and a closed + takes no room of its own.
 assert.ok(spacing.gaps.length>0 && spacing.gaps.every(gap=>gap>=0&&gap<=8&&Math.abs(gap-spacing.gaps[0])<1),'Closed insertion controls preserve the teaching list spacing');
 const insertion=p.locator('.task-insert').first();await insertion.locator('summary').click();await p.getByRole('dialog',{name:'Add a task'}).getByRole('button',{name:'New task',exact:true}).click();const title=p.getByRole('textbox',{name:'Task title',exact:true});await title.fill('Inserted before first task');await title.blur();await p.waitForTimeout(1400);await p.reload();await p.getByRole('button',{name:/Inserted before first task/}).click();await title.waitFor();assert.match(await p.locator('.task-row').first().innerText(),/Inserted before first task/);assert.equal(await p.locator('.list-adds').count(),0);await p.getByRole('menubar',{name:'Lesson menus'}).getByRole('menuitem',{name:'Tools',exact:true}).click();const toolsMenu=p.getByRole('menu',{name:'Tools',exact:true});await toolsMenu.getByRole('menuitem',{name:'Fill in the answer key…',exact:true}).waitFor();await toolsMenu.getByRole('menuitem',{name:'Use your own AI…',exact:true}).waitFor();await p.keyboard.press('Escape');assert.equal(await p.getByRole('complementary',{name:'Listening design tip'}).count(),0);const gap=p.locator('.task-insert').first();await gap.locator('summary').click();await p.getByRole('dialog',{name:'Add a task'}).getByRole('button',{name:'Section',exact:true}).click();const section=p.getByRole('textbox',{name:'Section name',exact:true}).first();await section.fill('New opening section');await section.blur();await p.waitForTimeout(500);assert.equal(await title.inputValue(),'Inserted before first task');await p.reload();assert.equal(await p.getByRole('textbox',{name:'Section name',exact:true}).first().inputValue(),'New opening section');console.log('PASS inserted task saves and reopens in selected position; grouped planning tools; removed prompts.');
}catch(e){console.log(await p?.locator('body').innerText());throw e;}finally{await browser?.close();try{process.kill(-server.pid,'SIGTERM');}catch{}}
