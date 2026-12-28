import {chooseSelect} from './select.mjs';
// Full browser admin journey with Firebase/provider data simulated.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import ExcelJS from 'exceljs';
import {AI_FEATURES} from '../functions/ai/features.js';
import { demoReady } from './demo-ready.mjs';
const require=createRequire(import.meta.url),base='http://localhost:5317';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--config','test/vite.config.ts','--port','5317'],{stdio:'inherit',detached:true});
let browser,p;
try{
 for(let i=0;i<120;i++){
  if(await fetch(base).then(r=>r.ok,()=>false)){
   // Let Vite finish its editor prebundle before a browser page begins seeding.
   // Otherwise Vite can reload the page between mockReady and its await.
   const editor=await fetch(base+'/test/document-tools-check.ts').then(r=>r.ok?r.text():'',()=> '');
   if(editor.includes('@tiptap_core.js'))break;
  }
  await new Promise(r=>setTimeout(r,500));
 }
 browser=await chromium.launch({executablePath:process.env.SMOKE_BROWSER_PATH||undefined});p=await browser.newPage({viewport:{width:1440,height:1000}});p.setDefaultTimeout(90000);const crashes=[];p.on('pageerror',e=>{crashes.push(e.message);console.log('Page error',e.message);});p.on('console',m=>{if(m.type()==='error')console.log('Browser error',m.text().slice(0,1000));});
 // Seed admin access in Firestore, rather than editing localStorage after the
 // seed. A late Vite prebundle reload can re-run ?seed and erase that edit.
 await demoReady(p, base+'/dev.html?seed&as=teacher&aiUsage');await p.waitForFunction(()=>!!window.__mockReady);await p.waitForFunction(()=>!!window.__mockDone,null,{timeout:180000});
 // Vite can finish optimizing a lazy admin dependency during this navigation and
 // replace the page once. Retry that interrupted navigation, then inspect the UI.
 for(let attempt=0;attempt<4;attempt++){
  try{await p.goto(base+'/admin?tab=ai-costs',{waitUntil:'domcontentloaded'});break;}
  catch(e){if(attempt===3||!String(e).includes('net::ERR_ABORTED'))throw e;await p.waitForLoadState('domcontentloaded').catch(()=>{});}
 }
 await p.getByRole('heading',{name:'AI costs',exact:true}).waitFor();
 // What was used comes first, dearest at the top; the features nobody used are named under it.
 await p.locator('.cost-table tbody tr').first().waitFor();assert.equal(await p.locator('.cost-table tbody tr').count(),1);assert.match(await p.locator('.cost-table tbody tr').innerText(),/Songs[\s\S]*1[\s\S]*\$0\.08/);
 await p.getByText(/AI cost \$0\.08 in the last 30 days/).waitFor();
 const fold=async name=>{const d=p.locator('.cost-folds details',{has:p.locator('summary',{hasText:name})});if(await d.getAttribute('open')===null)await d.locator('summary').click();return d;};
 await fold('Prices in AI credits');const field=p.getByLabel('Your price in credits: Songs',{exact:true}),save=p.getByRole('button',{name:'Save the prices',exact:true});
 await field.waitFor();assert.equal(await p.locator('.cost-prices tbody tr').count(),AI_FEATURES.filter(f=>!f.internal).length);
 // Every price is optional and blank: save, reload and it is still valid.
 await save.click();await p.getByText('Your changes are saved.',{exact:true}).waitFor();await p.reload();await fold('Prices in AI credits');await field.waitFor();assert.equal(await field.inputValue(),'');
 await field.fill('1.5');await p.getByText('Use whole numbers from 0 to 1,000,000, or leave it empty.',{exact:true}).waitFor();assert.equal(await save.isDisabled(),true);
 await field.fill('32');await save.click();await p.getByText('Your changes are saved.',{exact:true}).waitFor();await p.reload();await fold('Prices in AI credits');await field.waitFor();assert.equal(await field.inputValue(),'32');
 const songs=p.locator('.cost-prices tbody tr',{has:field});assert.equal((await songs.locator('[data-label="Suggested"]').innerText()).trim(),'32','three quarters of the price is kept');
 const calls100=await fold('The last 100 requests');await calls100.getByText('lyria-3.5').waitFor();await calls100.getByText('Worked',{exact:true}).waitFor();
 const split=await fold('By provider and model');for(const [name,has] of [['Provider','google'],['Model','lyria-3.5'],['Kind of request','unknown']]){const part=split.locator('section',{has:p.getByRole('heading',{name,exact:true})});await part.getByText(has).first().waitFor();}
 const downloaded=p.waitForEvent('download');await p.getByRole('button',{name:'More for AI costs',exact:true}).click();await p.getByRole('menuitem',{name:'Download everything for Excel',exact:true}).click();
 const file=await downloaded;assert.match(file.suggestedFilename(),/^AI-costs-1970-01-01-to-\d{4}-\d{2}-\d{2}\.xlsx$/);
 const workbook=new ExcelJS.Workbook();await workbook.xlsx.readFile(await file.path());
 const calls=workbook.getWorksheet('Calls');assert.equal(calls.rowCount,2);
 const headers=calls.getRow(1).values;assert.equal(calls.getRow(2).getCell(headers.indexOf('model')).value,'lyria-3.5');
 assert.equal(calls.getRow(2).getCell(headers.indexOf('costMicroUsd')).value,80000);
 assert.equal(calls.getRow(2).getCell(headers.indexOf('action')).value,'unknown');
 // Who it was for is in the file: a learner's request is their teacher's.
 assert.equal(calls.getRow(2).getCell(headers.indexOf('actorUid')).value,'learner-1');assert.equal(calls.getRow(2).getCell(headers.indexOf('teacherUid')).value,'teacher-1');
 for(const name of ['Summary','Generations','Usage units','Data dictionary','Current rates'])assert(workbook.getWorksheet(name),name);
 await p.getByText(/Downloaded all 1 provider calls/).waitFor();
 await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});let violations=await p.evaluate(async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa']})).violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)})));assert.deepEqual(violations,[]);
 await mkdir('outputs/ai-costs',{recursive:true});await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:'outputs/ai-costs/desktop.png'});
 await p.evaluate(()=>{localStorage.setItem('ll.theme','dark');document.documentElement.dataset.theme='dark';});violations=await p.evaluate(async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa']})).violations.map(v=>v.id));assert.deepEqual(violations,[]);await p.screenshot({path:'outputs/ai-costs/dark.png'});
 await p.setViewportSize({width:390,height:844});
 const open=p.getByRole('button',{name:'Open it anyway',exact:true});
 await open.waitFor({state:'visible',timeout:15000}).catch(()=>{});
 if(await open.isVisible())await open.click();
 await chooseSelect(p, p.getByRole('button',{name:'Admin section',exact:true}), 'ai-costs');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:'outputs/ai-costs/mobile.png'});
 await p.evaluate(()=>localStorage.setItem('mockCostEmpty','1'));await chooseSelect(p,p.getByRole('button',{name:'Dates',exact:true}),'7');await p.getByText('Nothing was spent on AI in the last 7 days.').waitFor();
 await p.evaluate(()=>localStorage.setItem('mockCostFailure','1'));await chooseSelect(p,p.getByRole('button',{name:'Dates',exact:true}),'90');await p.getByRole('alert').filter({hasText:'We couldn’t load the costs'}).waitFor();
 assert.deepEqual(crashes,[]);console.log('PASS: all features and admin checks, optional proposals blank, save/reload, inline invalid price, 75% margin, learner attribution, model/action summaries, complete XLSX download and readback, empty/error states, desktop/mobile and accessibility. Firebase/provider data simulated.');
}catch(e){console.error((await p?.locator('body').innerText())?.slice(-2000));throw e;}finally{await browser?.close();try{process.kill(-server.pid,'SIGTERM');}catch{}}
