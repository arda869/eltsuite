// Production HTML player, actual media engine and local file. Only source Firestore is simulated.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';import {spawn} from 'node:child_process';import {mkdirSync,writeFileSync} from 'node:fs';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';
const base=process.env.BASE_URL||'http://127.0.0.1:5344',server=process.env.BASE_URL?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','--config','test/vite.config.ts','--port','5344','--host','127.0.0.1'],{stdio:'ignore',detached:true});let browser;
const samples=24000*5,wav=Buffer.alloc(44+samples*2);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(24000,24);wav.writeUInt32LE(48000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40);for(let i=0;i<samples;i++)wav.writeInt16LE(Math.round(Math.sin(i*2*Math.PI*440/24000)*500),44+i*2);
try{
 for(let i=0;i<120;i++){if(await fetch(base).then(r=>r.ok,()=>false))break;await new Promise(r=>setTimeout(r,500));}
 browser=await chromium.launch();const source=await browser.newPage();source.setDefaultTimeout(120000);await source.goto(base+'/test/friday-fixture.html');await source.waitForLoadState('networkidle');await source.reload();
 const file=await source.evaluate(async audio=>{
  const {doc,setDoc}=await import('/test/mock/firestore.ts'),{db}=await import('/src/lib/firebase.ts'),{makeOfflineFile}=await import('/src/offline/export.ts');
  const root='classes/offline-fixture/items/lesson';await setDoc(doc(db,'classes/offline-fixture'),{lessonStyle:'young',themeColor:'teal'});await setDoc(doc(db,root),{title:'Offline presentation verification'});
  await setDoc(doc(db,'classes/offline-fixture/media/recording'),{kind:'link',url:audio,script:[{t:0,text:'First timed line',who:'Ada'},{t:2,text:'Second timed line',who:'Ben'}],title:'Timed recording',duration:5,size:0,pauses:[{id:'end',t:4.2,name:'Marker 1',ask:'Who speaks second?'}]});
  await setDoc(doc(db,root+'/tasks/first'),{kind:'task',title:'Listen and discover',instructions:'Listen to the two speakers.',order:0,content:{type:'doc',content:[{type:'media',attrs:{media:'recording',scriptMode:'karaoke'}},{type:'paragraph',content:[{type:'text',text:'I '},{type:'gap',attrs:{id:'word',answers:[]}},{type:'text',text:' at home.'}]}]}});await setDoc(doc(db,root+'/tasks/first/private/key'),{word:{kind:'gap',answers:['work']}});
  await setDoc(doc(db,root+'/tasks/second'),{kind:'task',title:'Share your ideas',instructions:'Choose a plan together.',order:1,content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'What would you choose?'}]}]}});
  document.documentElement.dataset.theme='dark';
  return makeOfflineFile({lesson:{classId:'offline-fixture',itemId:'lesson',className:'Test',title:'Test',topic:'',at:0,editors:{}}});
 },'data:audio/wav;base64,'+wav.toString('base64'));
 mkdirSync('outputs/friday',{recursive:true});const filename=resolve('outputs/friday/offline-lesson.html');writeFileSync(filename,file.html);
 const context=await browser.newContext({offline:true,viewport:{width:1280,height:900}}),p=await context.newPage(),errors=[],remote=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url());});p.setDefaultTimeout(30000);
 await p.goto(pathToFileURL(filename).href,{waitUntil:'commit'});await p.locator('#offline-loading').waitFor();await p.screenshot({path:'outputs/friday/offline-loading.png'});
 await p.locator('#offline-loading').waitFor({state:'detached'});assert.ok(await p.evaluate(()=>performance.now()-window.__eltOfflineStarted)>=2400,'the cover stays long enough to be seen');
 assert.equal(await p.locator('html').getAttribute('data-theme'),'dark');
 await p.getByRole('heading',{name:'Listen and discover'}).waitFor();assert.equal(await p.locator('.task-frame:visible').getAttribute('data-lesson-style'),'young');assert.ok(await p.locator('.task-title:visible').evaluate(el=>getComputedStyle(el).display==='flex'&&parseFloat(getComputedStyle(el).columnGap)>=8));assert.equal(await p.locator('.offline-shell').evaluate(el=>getComputedStyle(el).getPropertyValue('--accent').trim()),'#5f9ea0');
 await p.getByRole('button',{name:'Play Timed recording',exact:true}).click();await p.locator('.kl-line.now').filter({hasText:'First timed line'}).waitFor();await p.locator('.kl-line.now').filter({hasText:'Second timed line'}).waitFor();await p.getByRole('button',{name:'Show the script',exact:true}).click();await p.locator('.kl-line').filter({hasText:'First timed line'}).click();await p.locator('.kl-line.now').filter({hasText:'First timed line'}).waitFor();await p.screenshot({path:'outputs/friday/offline-karaoke.png'});await p.getByRole('button',{name:'Pause Timed recording',exact:true}).click();
 await p.screenshot({path:'outputs/friday/offline-presenting.png'});await p.getByRole('button',{name:'Play Timed recording',exact:true}).click();await p.getByRole('button',{name:'Next task',exact:true}).click();await p.getByRole('heading',{name:'Share your ideas'}).waitFor();/* It goes on at the next task, with a bar at the foot. */await p.locator('.sf').getByRole('button',{name:'Pause Timed recording'}).click();await p.getByRole('button',{name:'Previous task',exact:true}).click();await p.getByRole('heading',{name:'Listen and discover'}).waitFor();/* The bar goes once the player itself is on the screen again. */await p.locator('.sf').waitFor({state:'detached'});await p.getByRole('button',{name:'Play Timed recording',exact:true}).waitFor();
 // It stops at a pause point there too.
 await p.getByRole('button',{name:'Play Timed recording',exact:true}).click();await p.locator('.pp-card',{hasText:'Who speaks second?'}).waitFor();await p.getByRole('button',{name:'Play on',exact:true}).click();await p.locator('.pp-card').waitFor({state:'detached'});
 await p.setViewportSize({width:390,height:844});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await p.screenshot({path:'outputs/friday/offline-mobile.png'});assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
 console.log('PASS downloaded HTML with network disabled: the cover, theme, embedded fonts and audio, timed karaoke, seek, pause, task navigation and mobile layout. Source Firestore simulated.');

 // The opening, whose work it is, Dense, answers, what needs the internet, and no control that does nothing.
 const full=await source.evaluate(async()=>{
  const {doc,setDoc}=await import('/test/mock/firestore.ts'),{db,auth}=await import('/src/lib/firebase.ts'),{makeOfflineFile}=await import('/src/offline/export.ts'),{creditWords}=await import('/src/lib/credit.ts');
  auth.currentUser={uid:'offline-teacher',...auth.currentUser,displayName:'Elif Kaya'};const root='classes/offline-full/items/lesson',para=(...content)=>({type:'paragraph',content}),text=text=>({type:'text',text});
  await setDoc(doc(db,'classes/offline-full'),{name:'B1 Evening',level:'B1',lessonStyle:'adult',themeColor:'plum',cover:'preset:mountains'});await setDoc(doc(db,root),{type:'lesson',title:'A night at the market',density:'dense'});
  await setDoc(doc(db,root+'/tasks/part'),{kind:'section',title:'Before you read',instructions:'',order:0,content:null});
  await setDoc(doc(db,root+'/tasks/first'),{kind:'task',title:'Two gaps',instructions:'Fill in the gaps.',order:1,content:{type:'doc',content:[para(text('She '),{type:'gap',attrs:{id:'a',answers:[]}},text(' here.')),para(text('They '),{type:'gap',attrs:{id:'b',answers:[]}},text(' there.'))]}});await setDoc(doc(db,root+'/tasks/first/private/key'),{a:{kind:'gap',answers:['works']},b:{kind:'gap',answers:['live']}});
  await setDoc(doc(db,root+'/tasks/game'),{kind:'task',title:'Spell it',instructions:'Read the clue and spell the word.',order:2,content:{type:'doc',content:[{type:'miniGame',attrs:{id:'mg',board:false,mini:{game:'bridge',title:'',items:[{w:'stall',c:'a small shop in a market'}],settings:{time:0,lives:3,shuffle:false,sound:false}}}}]}});
  await setDoc(doc(db,root+'/tasks/second'),{kind:'task',title:'Your ideas',instructions:'Write one idea.',order:3,content:{type:'doc',content:[{type:'board',attrs:{id:'wall',mode:'board',prompt:'What would you buy?'}}]}});
  document.documentElement.dataset.theme='light';
  const made=await makeOfflineFile({lesson:{classId:'offline-full',itemId:'lesson',className:'B1 Evening',title:'x',topic:'',at:0,editors:{}}});
  return {...made,credit:JSON.parse(/<script id="offline-data" type="application\/json">(.*?)<\/script>/s.exec(made.html)[1]).credit,words:creditWords({name:'Elif Kaya'})};
 });
 assert.deepEqual(full.credit,full.words,'the note has the words of the printed worksheet');
 assert.deepEqual(full.warnings,['Message board: What would you buy? in “Your ideas”']);
 assert.ok(full.html.includes(`<meta name="author" content="Elif Kaya">`),'the file’s head says whose work it is');
 // Cut before its first script, the file already shows the whole cover.
 const cut=full.html.slice(0,full.html.indexOf('<script')),still=resolve('outputs/friday/offline-cover.html');assert.ok(cut.length<700000,'little stands before the cover');writeFileSync(still,cut);
 const c=await context.newPage();c.on('pageerror',e=>errors.push(e.message));c.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url());});await c.setViewportSize({width:1280,height:720});await c.goto(pathToFileURL(still).href);await c.waitForTimeout(1500);
 assert.deepEqual(await c.evaluate(async()=>{await document.fonts.ready;const seen=q=>{const e=document.querySelector(q),b=e.getBoundingClientRect();return getComputedStyle(e).opacity==='1'&&b.width>0&&b.height>0;},t=document.querySelector('.cv-t');return{title:t.textContent,seen:['.cv-logo','.cv-t','.cv-k','.cv-by','.cv-art svg'].every(seen),large:parseFloat(getComputedStyle(t).fontSize)>=50,font:/Fraunces/.test(getComputedStyle(t).fontFamily)&&[...document.fonts].some(f=>/Fraunces/.test(f.family)&&f.status==='loaded')};}),{title:'A night at the market',seen:true,large:true,font:true});
 assert.equal(await c.locator('.cv-k').innerText(),'B1 Evening · B1');assert.equal(await c.locator('.cv-by').innerText(),'Prepared by Elif Kaya');await c.screenshot({path:'outputs/friday/offline-cover.png'});await c.close();
 // A key goes straight in; the note comes, closes, and stays closed the next time.
 const lesson=resolve('outputs/friday/offline-full.html');writeFileSync(lesson,full.html);const q=await context.newPage();q.setDefaultTimeout(30000);q.on('pageerror',e=>errors.push(e.message));q.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url());});q.on('console',m=>{if(m.type()==='error')errors.push(m.text());});await q.setViewportSize({width:1280,height:800});
 const open=async()=>{await q.goto(pathToFileURL(lesson).href,{waitUntil:'commit'});await q.locator('#offline-loading').waitFor();await q.keyboard.press('Space');await q.locator('#offline-loading').waitFor({state:'detached'});};
 await open();const note=q.getByRole('region',{name:'Learner’s name'});await note.waitFor();assert.equal(await note.locator('strong').innerText(),full.words.by);assert.equal(await note.locator('p').innerText(),full.words.note);
 assert.equal(await q.locator('.suite-title').innerText(),'A night at the market');assert.equal(await q.locator('.task-frame').getAttribute('data-density'),'dense');assert.equal(await q.locator('.task-frame').getAttribute('data-lesson-style'),'adult');
 await note.getByRole('button',{name:'Got it',exact:true}).click();await note.waitFor({state:'detached'});await open();assert.equal(await note.count(),0,'the note stays closed');
 // About says it again, with what needs the internet.
 await q.getByRole('button',{name:'About this lesson'}).click();const about=q.getByRole('dialog',{name:'About this lesson'});await about.getByText(full.words.note,{exact:true}).waitFor();await about.getByText('Message board: What would you buy?').waitFor();await about.getByRole('button',{name:'Done',exact:true}).click();await about.waitFor({state:'detached'});
 // Every button does something. The answers come one by one, then hide.
 const answers=q.getByRole('group',{name:'Answers'}),says=async(...want)=>assert.deepEqual(await q.locator('.gap-input').evaluateAll(all=>all.map(x=>x.value)),want);
 assert.equal(await answers.getByRole('button',{name:/^Hide the answers/}).isDisabled(),true);await answers.getByRole('button',{name:/^Show the next answer/}).click();await says('works','');await q.keyboard.press('r');await says('works','');await q.keyboard.press('Shift+R');await says('works','live');await answers.getByRole('button',{name:/^Hide the answers/}).click();await says('','');await q.locator('[data-qid="b"] .q-num').click();await says('','live');
 await q.getByRole('button',{name:/^Timer/}).click();await q.getByRole('dialog',{name:'Timer'}).getByRole('button',{name:/^Start/}).click();await q.locator('.timer-card, .timer-chip').first().waitFor();await q.keyboard.press('t');await q.waitForTimeout(300);await q.locator('.timer-card, .timer-chip').first().waitFor();await q.locator('.timer-card, .timer-chip').first().getByRole('button',{name:/^(Stop|Clear|Close|End)/}).first().click();await q.locator('.timer-card, .timer-chip').first().waitFor({state:'detached'});
 await q.getByRole('button',{name:/^Full screen/}).click();await q.locator('.topbar').waitFor({state:'hidden'});await q.getByRole('button',{name:/^Leave full screen/}).click();await q.locator('.topbar').waitFor();
 await q.getByRole('button',{name:/^Hide the task list/}).click();await q.locator('.task-list').waitFor({state:'hidden'});await q.getByRole('button',{name:/^Show the task list/}).click();await q.locator('.task-list').waitFor();
 // A minigame plays in its plain version, with the keyboard too, as its start card says.
 await q.getByRole('button',{name:'Next task',exact:true}).click();await q.getByRole('button',{name:'Play',exact:true}).click();await q.locator('.is-letters button:enabled').first().waitFor();for(const letter of 'stall')await q.keyboard.press(letter);await q.locator('.mini').getByText('Right. stall.').waitFor({state:'attached'});assert.equal(await q.getByRole('dialog',{name:'Timer'}).count(),0,'a letter typed in a game is not the bar’s key');
 await q.getByRole('button',{name:'Next task',exact:true}).click();await q.getByRole('complementary',{name:'Message board'}).getByText('What would you buy?').waitFor();
 // What is left off is off for a reason: only the ends of the lesson.
 assert.deepEqual(await q.locator('button:visible:disabled').evaluateAll(all=>all.map(b=>b.getAttribute('aria-label'))),['Next task']);
 assert.equal(await q.getByText(/follow me/i).count(),0);
 await q.setViewportSize({width:390,height:844});assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.ok(await q.locator('.offline-acts > *, .offline-acts button').evaluateAll(all=>all.every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;})),'the bar’s buttons stay on a phone’s screen');await q.getByRole('button',{name:/^Tasks/}).click();await q.locator('.task-pick',{hasText:'Two gaps'}).click();await q.getByRole('heading',{name:'Two gaps'}).waitFor();
 // Every kind of game starts: two boards of cards, one in cut paper, and one with a clue nobody wrote.
 const games=await source.evaluate(async()=>{
  const {doc,setDoc}=await import('/test/mock/firestore.ts'),{db}=await import('/src/lib/firebase.ts'),{makeOfflineFile}=await import('/src/offline/export.ts'),{newCommunicativeActivity}=await import('/src/communicative/newActivity.ts');
  const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const root='classes/offline-games/items/lesson',mini=(game,look,items)=>({type:'miniGame',attrs:{id:'mg-'+game,board:false,mini:{game,look,title:'',items,settings:{time:0,lives:3,shuffle:false,sound:false}}}});
  await setDoc(doc(db,'classes/offline-games'),{name:'B1 Evening',lessonStyle:'adult'});await setDoc(doc(db,root),{type:'lesson',title:'Games'});let order=0;
  for(const [title,node] of [['Ships',newCommunicativeActivity('ships')],['Picture',newCommunicativeActivity('secretPicture')],['Odd',mini('odd','simple',[{w:'apple, pear, *carrot, banana',c:'A vegetable'}])],['Balloons',mini('balloon','simple',[{w:'stall'},{w:'coin',c:'money',cp:[PNG],about:{c0:{alt:'A drawing of a coin'}},rich:{c:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'money',marks:[{type:'bold'}]}]}]}}},{w:'bag',c:'you carry it'}])]])await setDoc(doc(db,root+'/tasks/g'+order),{kind:'task',title,instructions:'',order:order++,content:{type:'doc',content:[node]}});
  return (await makeOfflineFile({lesson:{classId:'offline-games',itemId:'lesson',className:'B1 Evening',title:'Games',topic:'',at:0,editors:{}}})).html;
 });
 const gamesFile=resolve('outputs/friday/offline-games.html');writeFileSync(gamesFile,games);const g=await context.newPage();g.setDefaultTimeout(30000);g.on('pageerror',e=>errors.push(e.message));
 await g.goto(pathToFileURL(gamesFile).href,{waitUntil:'commit'});await g.locator('#offline-loading').waitFor();await g.locator('#offline-loading').waitFor({state:'detached'});
 for(const [title,begin,then] of [['Ships','Start the activity','They’re hiding their ships'],['Picture','Start the activity','Learner A speaks'],['Odd','Play','Which is the odd one out?'],['Balloons','Play','money']]){
  const task=g.locator('.task-frame');await task.getByRole('heading',{name:title,exact:true}).waitFor();await task.getByRole('button',{name:begin,exact:true}).click();
  await task.getByText(then).first().waitFor({state:'attached'});if(title!=='Balloons')await g.getByRole('button',{name:'Next task',exact:true}).click();
 }
 // A clue’s picture and its formatting are in the file.
 await g.waitForFunction(()=>{const e=document.querySelector('.mini-plate button[aria-label^="A drawing of a coin"] img');return e?.naturalWidth>0&&!!document.querySelector('.mini-plate .mini-ink :is(b,strong)');});
 await g.close();
 // What the AI voice says is in the file, once each, and is heard with no network.
 const spoken=await source.evaluate(async()=>{
  const {doc,setDoc}=await import('/test/mock/firestore.ts'),{db}=await import('/src/lib/firebase.ts'),{makeOfflineFile}=await import('/src/offline/export.ts');
  const root='classes/offline-voice/items/lesson';await setDoc(doc(db,'classes/offline-voice'),{lessonStyle:'adult',themeColor:'teal'});await setDoc(doc(db,root),{title:'Heard'});
  await setDoc(doc(db,root+'/tasks/one'),{kind:'task',title:'Listen',instructions:'Listen and write.',order:0,content:{type:'doc',content:[{type:'pq',attrs:{id:'d',kind:'dictation',data:{sentence:'The river had flooded twice.',replays:2,accent:'RP'}}},{type:'pq',attrs:{id:'e',kind:'dictation',data:{sentence:'The river had flooded twice.',replays:0,accent:'RP'}}},{type:'pq',attrs:{id:'p',kind:'pairs',data:{items:[{say:'ship',options:['ship','sheep']}],accent:'RP'}}}]}});
  const made=await makeOfflineFile({lesson:{classId:'offline-voice',itemId:'lesson',className:'Test',title:'Heard',topic:'',at:0,editors:{}}});
  return {...made,voices:JSON.parse(/<script id="offline-data" type="application\/json">(.*?)<\/script>/s.exec(made.html)[1]).voices};
 });
 assert.equal(Object.keys(spoken.voices).length,2);assert.deepEqual(spoken.silent,[]);
 const voiceFile=resolve('outputs/friday/offline-voice.html');writeFileSync(voiceFile,spoken.html);const v=await context.newPage();v.setDefaultTimeout(30000);v.on('pageerror',e=>errors.push(e.message));v.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url());});
 await v.addInitScript(()=>{window.__heard=0;const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){this.addEventListener('playing',()=>{if(this.duration>0.2)window.__heard++;});return play.call(this);};});
 await v.goto(pathToFileURL(voiceFile).href,{waitUntil:'commit'});await v.locator('#offline-loading').waitFor();await v.locator('#offline-loading').waitFor({state:'detached'});
 await v.getByRole('button',{name:'Listen',exact:true}).first().click();await v.waitForFunction(()=>window.__heard>0);assert.equal(await v.getByText('The river had flooded twice.').count(),0,'listening shows no answer');await v.close();
 assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
 console.log('PASS the opening before any script, a key goes in, whose work it is and About, Dense, answers one by one, timer, full screen, task list, no dead button, phone width, no network.');
}finally{await browser?.close();try{server&&process.kill(-server.pid,'SIGTERM');}catch{}}
