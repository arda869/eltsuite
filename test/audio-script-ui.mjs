// Actual media player and audio engine. Firebase is simulated; WAV is synthetic, no AI calls.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
const base='http://127.0.0.1:5203',server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--config','test/vite.config.ts','--port','5203','--host','127.0.0.1'],{stdio:'ignore',detached:true});let browser,p;
try{
 for(let i=0;i<120;i++){if(await fetch(base).then(r=>r.ok,()=>false))break;await new Promise(r=>setTimeout(r,500));}
 browser=await chromium.launch({executablePath:process.env.SMOKE_BROWSER_PATH||undefined});p=await browser.newPage();p.setDefaultTimeout(30000);await p.goto(base+'/test/audio-script-fixture.html');await p.waitForLoadState('networkidle');
 assert.equal(await p.evaluate(async()=>{const {doc,getDoc}=await import('/test/mock/firestore.ts');return (await getDoc(doc({},'classes','script-fixture','media','spoken'))).data()?.script;}),undefined,'the playable manifest must not carry the transcript');
 for(const layout of ['false','true']){
  await p.getByLabel('Player layout').selectOption(layout);
  // On the row, or behind ••• where the player is in a line of text.
  const press=async(name)=>{if(layout==='true'){const more=p.getByRole('button',{name:'More',exact:true});if(await more.getAttribute('aria-expanded')!=='true')await more.click();await p.getByRole('switch',{name:'Show the script'}).click();}else await p.getByRole('button',{name,exact:true}).click();};
  const none=async()=>{await p.locator('.kl').waitFor({state:'hidden'});assert.equal(await p.locator('.kl').count(),0);};
  const line=()=>p.getByText('Could you help me?',{exact:false}).waitFor();
  for(const role of ['teaching','learner']){
   await p.reload();await p.waitForLoadState('networkidle');await p.getByLabel('Player layout').selectOption(layout);
   await p.getByLabel('View',{exact:true}).selectOption(role);await p.getByLabel('Script setting').selectOption('button');await none();
   await press('Show the script');await line();await press('Hide the script');await none();
   await p.getByLabel('Script setting').selectOption('karaoke');await none();await p.getByRole('button',{name:/^Play /}).click();await line();assert.equal(await p.locator('.kl-line').count(),1,'only the line being said');await p.getByRole('button',{name:/^Pause /}).click();if(layout==='true')await none();else{await p.getByRole('button',{name:/^Play /}).waitFor();assert.equal(await p.locator('.kl-line').count(),1,'the line stays while it is paused');}
   await p.getByLabel('Script setting').selectOption('after');await none();
   // After listening: closed until the end, and then opened with a press.
   if(role==='learner'){assert.equal(await p.getByRole('button',{name:'Show the script',exact:true}).count(),0);assert.equal(await p.getByRole('switch',{name:'Show the script'}).count(),0);}
   await p.getByRole('button',{name:/^Play /}).click();await p.getByRole('button',{name:/^Play /}).waitFor();if(role==='learner'&&layout==='false')await p.getByRole('button',{name:'Show the script',exact:true}).waitFor();
   await press('Show the script');await line();await press('Hide the script');await none();
   await p.getByLabel('Script setting').selectOption('none');await none();
   if(role==='teaching'){await press('Show the script');await line();}
  }
  await p.getByLabel('View',{exact:true}).selectOption('editing');await p.getByLabel('Script setting').selectOption('karaoke');/* played already, so the line is there */await p.locator('.kl').waitFor({state:layout==='true'?'hidden':'visible'});await p.getByRole('button',{name:/^Play /}).click();await p.locator('.kl').waitFor({state:'visible'});await p.getByRole('button',{name:/^Play /}).waitFor();if(layout==='true')await none();await p.getByLabel('View',{exact:true}).selectOption('learner');
  await p.getByLabel('Recording',{exact:true}).selectOption('empty');await p.getByLabel('Script setting').selectOption('karaoke');await p.getByLabel('View',{exact:true}).selectOption('teaching');await p.getByText('This recording has no script yet. Make one in Media Editor.',{exact:true}).waitFor();
  await p.getByLabel('View',{exact:true}).selectOption('learner');await p.getByText('no script yet',{exact:false}).waitFor({state:'detached'});assert.equal(await p.locator('.mp-note').count(),0,'a learner is told nothing about a script that isn’t there');
  await p.getByLabel('Recording',{exact:true}).selectOption('spoken');await p.reload();
 }
 console.log('PASS: block and inline players; teacher and learner show/hide, only-while-playing, after-playback and hidden modes; playable WAV; missing-transcript guidance. Firebase simulated.');
}catch(e){console.log(await p?.locator('body').innerText());throw e;}finally{await browser?.close();try{process.kill(-server.pid,'SIGTERM');}catch{}}
