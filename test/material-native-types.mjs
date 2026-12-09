import {reviewAi} from './cohesion.mjs';
// Browser journey with simulated AI/Firebase. Uses the real native renderer/editor.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
const require=createRequire(import.meta.url),base=process.env.MATERIAL_NATIVE_TEST_URL||'http://localhost:5194';
let server;if(!await fetch(base).then(r=>r.ok,()=>false)){server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--config','test/vite.config.ts','--port',new URL(base).port],{stdio:'ignore',detached:true});for(let i=0;i<80;i++){if(await fetch(base).then(r=>r.ok,()=>false))break;await new Promise(r=>setTimeout(r,500));}}
const browser=await chromium.launch({executablePath:process.env.SMOKE_BROWSER_PATH||undefined}),context=await browser.newContext({viewport:{width:1350,height:950}}),p=await context.newPage(),errors=[];p.setDefaultTimeout(60000);p.on('pageerror',e=>errors.push(e.message));
try{
 let demo;
 for(let attempt=0;attempt<3&&!demo;attempt++){
  await p.goto(base+'/dev.html?seed&as=teacher&materials');
  try{
   await p.waitForFunction(async()=>{if(!window.__mockReady)return false;await window.__mockReady;const saved=JSON.parse(localStorage.getItem('mockdemo')||'null');return !!saved?.classId&&!!saved?.itemId;},null,{timeout:30000});
   await p.waitForLoadState('networkidle');
   demo=await p.evaluate(()=>JSON.parse(localStorage.getItem('mockdemo')||'null'));
  }catch(error){if(attempt===2)throw error;}
 }
 assert.ok(demo?.classId&&demo?.itemId,'the simulated lesson must finish seeding before import');
 await p.evaluate(async()=>{const {doc,setDoc}=await import('/test/mock/firestore.ts');await setDoc(doc({},'aiPilot','teacher1'),{enabled:true});});
 const lesson=base+'/class/'+demo.classId+'/lesson/'+demo.itemId;
 const openImport=async()=>{await p.goto(lesson);await p.locator('.task-editor').waitFor();await p.locator('.task-insert').last().locator('summary').click();await p.getByRole('tab',{name:'Upload material'}).click();await p.getByRole('button',{name:'Import a task'}).last().click();return p.getByRole('dialog',{name:'Import a task'});};
 const d=await openImport();
 await d.getByLabel('Upload existing materials').setInputFiles({name:'native.txt',mimeType:'text/plain',buffer:Buffer.from('NATIVE_IMPORT_VERIFICATION\nComplete the activities from the supplied worksheet.')});await d.getByRole('button',{name:'Next: mark the part'}).click();await d.getByLabel('I have permission to use and adapt these materials.').check();await d.getByRole('button',{name:'Make the task',exact:true}).click();await reviewAi(p,'Import materials');await d.getByText('Source check completed',{exact:true}).waitFor();
 await d.locator('.mi-native-preview > summary').click();const preview=d.locator('.mi-native-preview');
 await preview.locator('.pq-hl-text').getByRole('button',{name:'red',exact:true}).click();await preview.locator('.pq-hl-text').getByRole('button',{name:'big',exact:true}).click();await preview.getByRole('button',{name:'Check preview answers',exact:true}).click();assert.equal(await preview.locator('.pq-tok.right').count(),2,'native highlight keys work in learner preview');
 await preview.getByRole('button',{name:'Reset preview',exact:true}).click();assert.equal(await preview.locator('.pq-tok.on').count(),0);
 await d.locator('.mi-inline-element').first().locator('summary').click();await d.getByRole('button',{name:'Task 1 · Inline Elements 1 · Inline task type',exact:true}).click();await p.getByRole('option',{name:'Multiple choice in line',exact:false}).click();
 await d.getByLabel('Task 1 · Inline Elements 1 · Prompt',{exact:true}).fill('Yesterday, we ___ to school.');assert.equal(await d.getByLabel('Task 1 · Inline Elements 1 · Answer and settings · Answer',{exact:true}).inputValue(),'went','compatible private answer survives type change');
 await d.getByText('Source check needed after your edits',{exact:true}).waitFor();
 await mkdir('outputs',{recursive:true});await d.locator('.mi-inline-element').first().locator('summary').click();await d.locator('.mi-native-preview').scrollIntoViewIfNeeded();await p.screenshot({path:'outputs/material-import-native-preview.png'});
 await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});const violations=await p.evaluate(async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa']});return r.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}));});assert.deepEqual(violations,[]);
 await p.setViewportSize({width:390,height:844});await p.screenshot({path:'outputs/material-import-mobile.png'});const overflow=await d.evaluate(el=>el.scrollWidth>el.clientWidth+2);assert.equal(overflow,false,'review fits mobile width');await p.setViewportSize({width:1350,height:950});
 await d.getByLabel('I’ve checked the content, answer keys and import notes.').check();await d.getByRole('button',{name:'Add reviewed task',exact:true}).click();await reviewAi(p,'Import materials');await d.getByText('The source check updated your tasks.',{exact:false}).waitFor();assert.equal(await d.getByLabel('I’ve checked the content, answer keys and import notes.').isChecked(),false);await d.getByLabel('I’ve checked the content, answer keys and import notes.').check();await d.getByRole('button',{name:'Confirm checked changes and add',exact:true}).click();await reviewAi(p,'Import materials');await d.waitFor({state:'hidden'});await p.reload();await p.locator('.task-editor').waitFor();
 const stored=await p.evaluate(({classId,itemId})=>Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k])=>k.startsWith(`classes/${classId}/items/${itemId}/tasks/import-task-`)&&k.endsWith('_0')),{classId:demo.classId,itemId:demo.itemId});
 assert.equal(stored.length,1);const walk=n=>[n,...(n.content??[]).flatMap(walk)],nodes=walk(stored[0][1].content);assert.ok(nodes.some(n=>n.type==='choice'&&n.attrs.display==='dropdown'));assert.ok(nodes.some(n=>n.type==='pq'&&n.attrs.kind==='highlight'));assert.ok(nodes.some(n=>n.type==='gap'&&n.attrs.stem==='SUCCESS'));assert.ok(!JSON.stringify(nodes).includes('successful'),'private word formation key is not in public task');
 // Source-image recreation preview, final sense check and persisted class image.
 const imageDialog=await openImport();
 await imageDialog.getByLabel('Upload existing materials').setInputFiles('test/fixtures/import-shapes.jpg');await imageDialog.getByRole('button',{name:'Next: mark the part'}).click();await imageDialog.getByLabel('I have permission to use and adapt these materials.').check();await imageDialog.getByRole('button',{name:'Make the task',exact:true}).click();await reviewAi(p,'Import materials');await imageDialog.getByText('Source illustration details compared.',{exact:true}).waitFor();
 const comparison=imageDialog.locator('.mi-picture-compare');assert.equal(await comparison.locator('img').count(),2);await comparison.locator('img').last().evaluate(img=>img.decode());await comparison.scrollIntoViewIfNeeded();await p.screenshot({path:'outputs/material-import-picture-comparison.png'});
 for(let attempt=0;attempt<2;attempt++){await imageDialog.getByLabel('I’ve checked the content, answer keys and import notes.').check();await imageDialog.getByRole('button',{name:attempt===0?'Add reviewed task':'Confirm checked changes and add',exact:true}).click();await reviewAi(p,'Import materials');if(attempt===0)await imageDialog.getByText('The source check updated your tasks.',{exact:false}).waitFor();}
 await imageDialog.waitFor({state:'hidden'});await p.reload();await p.locator('.task-editor').waitFor();
 const savedImage=await p.evaluate(({classId,itemId})=>{const fs=JSON.parse(localStorage.getItem('mockfs'));return Object.entries(fs).filter(([k])=>k.startsWith(`classes/${classId}/items/${itemId}/tasks/import-task-`)&&k.endsWith('_0')).map(([,v])=>v).find(v=>JSON.stringify(v.content).includes('media:import_'));},{classId:demo.classId,itemId:demo.itemId});
 assert.ok(savedImage,'recreated picture is persisted in the imported task');
 assert.deepEqual(errors,[]);console.log('PASS: native type selection/change with preserved answers, interactive highlight marking/reset, stale-check recheck gate, desktop/mobile layout and accessibility, saved/reopened native editor output and private keys. AI/Firebase simulated.');
}finally{await context.close();await browser.close();if(server)try{process.kill(-server.pid,'SIGTERM');}catch{}}
