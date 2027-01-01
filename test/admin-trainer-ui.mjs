// Actual UI, file/task persistence and learner display; Firebase/model responses simulated.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import { demoReady } from './demo-ready.mjs';
const require=createRequire(import.meta.url),base='http://localhost:5199';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--config','test/vite.config.ts','--port','5199'],{stdio:'ignore',detached:true});
let browser,p;
try {
 for(let i=0;i<100;i++){if(await fetch(base).then(r=>r.ok,()=>false))break;await new Promise(r=>setTimeout(r,500));}
 browser=await chromium.launch({executablePath:process.env.SMOKE_BROWSER_PATH||undefined});p=await browser.newPage({viewport:{width:1300,height:900}});
 p.setDefaultTimeout(60000);
 const crashes=[];p.on('pageerror',e=>{crashes.push(e.message);console.log('Page error:',e.message);});p.on('console',m=>{if(m.type()==='error')console.log('Browser error:',m.text().slice(0,1000));});
 await demoReady(p, base+'/dev.html?seed&as=teacher');await p.waitForFunction(()=>!!window.__mockReady);await p.waitForFunction(()=>{if (!window.__mockDone) return false;return true;},null,{timeout:180000});await p.waitForLoadState('networkidle');
 await p.waitForFunction(()=>!!localStorage.getItem('mockdemo'));
 await p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('mockauth'));a.teacher1.email='ardanurioglu@gmail.com';localStorage.setItem('mockauth',JSON.stringify(a));});
 await p.goto(base+'/admin');await p.getByRole('heading',{name:'Overview',exact:true}).waitFor();console.log('Admin overview loaded');
 await p.locator('.hq-findt input').fill('Arda');await p.locator('.hq-findt input').press('Enter');await p.locator('.hq-table tbody tr').first().click();
 const trainer=p.getByRole('switch',{name:/can make teacher training classes$/}),isTrainer=on=>p.waitForFunction(on=>[...document.querySelectorAll('[role=switch]')].some(e=>/can make teacher training classes$/.test(e.getAttribute('aria-label')||'')&&e.getAttribute('aria-checked')===on),String(on));
 await trainer.waitFor();await isTrainer(false);await trainer.click();await isTrainer(true);await p.getByText('If you turn this setting off, the teacher keeps their training classes.',{exact:true}).waitFor();console.log('Grant saved');
 await p.reload();await trainer.waitFor();await isTrainer(true);
 await p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('mockauth'));a.teacher1.email='teacher@example.com';localStorage.setItem('mockauth',JSON.stringify(a));});
 await p.goto(base+'/classes');await p.getByRole('button',{name:'Make a class',exact:true}).click();
 const form=p.getByRole('dialog',{name:'Make a class',exact:true});await form.getByRole('radio',{name:/^Teacher training/}).click();await form.getByLabel('Class name',{exact:true}).fill('Independent trainer course');
 // Optional dates, trainee needs, experience, and other profile details stay blank/default.
 await form.getByRole('button',{name:'Make the class',exact:true}).click();await p.getByRole('heading',{name:'Independent trainer course',exact:true}).waitFor();
 await p.reload();await p.getByRole('heading',{name:'Independent trainer course',exact:true}).waitFor();assert((await p.locator('body').innerText()).includes('Trainees'));
 await p.getByRole('button',{name:'Add',exact:true}).or(p.getByRole('button',{name:'Make a lesson',exact:true})).first().click();await p.getByRole('menuitem',{name:'More…',exact:true}).click();await p.getByRole('menuitem',{name:'Topic',exact:true}).click();await p.getByPlaceholder('For example, Unit 4 · Present perfect').fill('Teaching vocabulary');await p.getByRole('button',{name:'Add topic',exact:true}).click();await p.locator('.topic-name',{hasText:'Teaching vocabulary'}).waitFor();
 await p.getByRole('button',{name:'Add',exact:true}).click();await p.getByRole('menuitem',{name:'Online lesson',exact:true}).click();await p.getByRole('textbox',{name:'Name',exact:true}).fill('Explain meaning');await p.getByRole('button',{name:'Add lesson',exact:true}).click();await p.waitForURL(/\/lesson\//); // a new lesson opens straight away
 await p.locator('.task-insert').last().locator('summary').click();
 await p.getByRole('dialog',{name:'Add a task'}).getByRole('button',{name:'New task',exact:true}).click();
 const taskTitle = 'Present perfect practice';
 await p.getByRole('textbox',{name:'Task title',exact:true}).fill(taskTitle);
 await p.locator('.lesson-tools-row .tb-add').first().click();
 const gallery = p.getByRole('dialog',{name:'Add to task',exact:true});
 await gallery.getByRole('searchbox', { name: 'Search items to add' }).fill('Language analysis');
 await gallery.getByRole('option',{name:/^Add language analysis/}).click();
 const target = p.getByRole('textbox',{name:'Target language',exact:true});
 const sentence = 'She has visited London.';
 // The field is the card editor (words with their marks): type into it as a teacher does.
 await target.click();await p.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Target language');
 await p.keyboard.type(sentence);
 await p.waitForFunction(text=>JSON.stringify(JSON.parse(localStorage.getItem('mockfs')||'{}')).includes(text),sentence,{timeout:30000});
 await p.reload();
 // A lesson opens again on the task it was left on, ready to edit or at rest. Pressing the row of a task that is open puts it to rest.
 const row = p.getByRole('navigation',{name:'Tasks',exact:true}).getByRole('button',{name:`2 ${taskTitle}`,exact:true});
 await row.waitFor();await p.locator('.task-title').first().waitFor();await p.waitForLoadState('networkidle');
 // On a slow computer it can open by itself just as the row is pressed, which puts it to rest: press again then.
 for (let i = 0; i < 4 && !await target.waitFor({timeout:8000}).then(()=>true,()=>false); i++) await row.click();
 await target.waitFor();
 assert.equal((await target.textContent()).trim(),sentence);
 console.log('Independent course and language-analysis activity reopened');
 await p.goto(base+'/admin');await p.getByText('Super Admin is only for the super admins of ELT Suite',{exact:true}).waitFor();
 await p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('mockauth'));a.teacher1.email='ardanurioglu@gmail.com';localStorage.setItem('mockauth',JSON.stringify(a));});
 await p.goto(base+'/admin?tab=teachers&f=trainers&t=teacher1');await trainer.click();await isTrainer(false);
 await p.goto(base+'/admin');await p.setViewportSize({width:390,height:844});await p.locator('.hq-nav-i',{hasText:/^Teachers/}).click();await p.getByRole('heading',{name:'Teachers',exact:true}).waitFor();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Admin must fit a phone');
 await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});const violations=await p.evaluate(async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa']});return r.violations.filter(v=>['serious','critical'].includes(v.impact)).map(v=>v.id);});assert.deepEqual(violations,[]);assert.deepEqual(crashes,[]);
 console.log('PASS: admin search → grant → reload; independent non-admin teacher creates and reopens training course with optional fields blank; revoke; mobile grouped navigation and accessibility. Firebase simulated.');
} catch(e){console.log((await p?.locator('body').innerText())?.slice(-5000));throw e;}
finally{await browser?.close();try{process.kill(-server.pid,'SIGTERM');}catch{}}
