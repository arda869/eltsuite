import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {choose,main,maker,plays} from './makers.mjs';

// The same user action used by the live app: return from the activity tray.
export async function reviewAi(p,title) {
  await p.waitForTimeout(60);
  const row=p.getByRole('region',{name:'AI activity',exact:true}).locator('section').filter({has:p.locator('strong',{hasText:title})});
  if(await p.locator('dialog[open], .wn-back:not(.wn-hidden)').count())return;
  if(await row.isVisible()){const review=row.getByRole('button',{name:/Review result/});await Promise.race([review.waitFor({state:'visible',timeout:60000}),row.waitFor({state:'hidden',timeout:60000})]);if(await row.isVisible()&&await review.isVisible())await review.click();}
}
export async function returnDuringAi(p,title) {
  await p.waitForTimeout(60);
  const row=p.getByRole('region',{name:'AI activity',exact:true}).locator('section').filter({has:p.locator('strong',{hasText:title})});
  // Windows no longer minimise themselves: when the modal window is still open there's nothing to return to.
  if(await p.locator('dialog[open], .wn-back:not(.wn-hidden)').count())return;
  if(await row.isVisible())await row.getByRole('button',{name:/Return to task|Review result/}).click();
}
export async function backgroundSongAudit(s,base,out,axe) {
  const p=s.p;await p.goto(base+'/test/speech/fixture.html?as=teacher');
  await p.locator('.sx-menus').getByRole('menuitem',{name:'Add',exact:true}).click();await p.getByRole('menuitem',{name:'Make a song…',exact:true}).click();const d=maker(p,'Make a song');
  await d.waitFor();await choose(p,d,'Age group','Young learners');await choose(p,d,'Music style','Pop');
  assert.equal(await main(d,'Write the lyrics').isEnabled(),false,'There is nothing to write about yet');
  await d.getByRole('textbox',{name:'Topic',exact:true}).fill('Parts of the body song');
  await p.evaluate(()=>sessionStorage.setItem('mockSongDelayMs','3000'));await main(d,'Write the lyrics').click();await d.getByRole('button',{name:'Minimise',exact:true}).click();await d.waitFor({state:'hidden'});
  const dock=p.getByRole('region',{name:'AI activity',exact:true});await dock.getByRole('button',{name:/Return to task/}).waitFor();
  assert.equal(await dock.evaluate(el=>getComputedStyle(el).colorScheme),await p.locator('.sx').first().evaluate(el=>getComputedStyle(el).colorScheme),'AI activity must match the recording editor around it');
  assert.equal(await p.locator('dialog[open], .wn-back:not(.wn-hidden)').count(),0,'Generation must release the modal');
  await dock.getByRole('button',{name:/Return to task/}).click();
  await d.getByText('Writing your lyrics…',{exact:true}).first().waitFor();
  await d.getByRole('button',{name:'Minimise',exact:true}).click();
  await d.waitFor({state:'hidden'});
  await p.getByRole('link',{name:/Leave the Recording editor/}).click();
  assert.equal(await dock.getByRole('link',{name:'Open in a new tab',exact:true}).getAttribute('target'),'_blank');
  assert.ok(p.url().includes('/test/speech/fixture.html'),'In-page navigation must keep active AI work mounted');
  await dock.getByRole('button',{name:'Keep working here',exact:true}).click();
  await p.getByLabel('Name',{exact:true}).fill('My ongoing edit');
  await p.emulateMedia({reducedMotion:'reduce'});assert.equal(await dock.locator('.ai-mark-orbit').first().evaluate(el=>getComputedStyle(el).animationName),'none');await p.emulateMedia({reducedMotion:'no-preference'});
  await axe(p,'Non-blocking lyric progress',out);await mkdir('outputs/cohesion',{recursive:true});await p.screenshot({path:'outputs/cohesion/ai-working-corner.jpg'});
  await reviewAi(p,'Your song');await d.getByRole('textbox',{name:'Lyrics',exact:true}).waitFor();assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('mockSongLastRequest')).name),'recordingLyrics','The words are read before anything is sung');
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>document.documentElement.dataset.theme='dark');
  await main(d,'Make the song').click();await d.getByRole('button',{name:'Carry on in the background',exact:true}).click();await d.waitFor({state:'hidden'});await dock.getByRole('button',{name:/Return to task/}).waitFor();
  assert.equal(await dock.evaluate(el=>el.getBoundingClientRect().right<=innerWidth),true);await axe(p,'Non-blocking music progress on phone',out);
  await reviewAi(p,'Your song');await d.locator('.mp-play').waitFor();await plays(p,d);
  // On a phone the song's window has no corner to go to once it is ready; on a computer it has.
  await d.getByRole('button',{name:'Sing-along',exact:true}).waitFor();await p.setViewportSize({width:1300,height:900});await d.getByRole('button',{name:'Minimise',exact:true}).click();await d.waitFor({state:'hidden'});await dock.getByText('Ready to review.',{exact:true}).waitFor();await reviewAi(p,'Your song');await p.setViewportSize({width:390,height:844});
  await main(d,'Add to the recording').click();await p.getByRole('button',{name:'Mute Vocals'}).waitFor();assert.equal(await p.getByLabel('Name',{exact:true}).inputValue(),'My ongoing edit','Reviewing an AI result must preserve edits made during generation');
  await p.setViewportSize({width:1300,height:900});await axe(p,'Background song returned to timeline',out);
}
export async function suiteCohesionAudit(s,base,out,axe) {
  const p=s.p, demo=s.demo;await mkdir('outputs/cohesion',{recursive:true});const result=[];
  const routes=['/','/classes','/timetable','/timetable?history','/archive','/games','/collab','/pdf','/media','/reading','/linguistics','/people','/people?show=colleagues','/settings',`/class/${demo.classId}`,`/class/${demo.classId}/lesson/${demo.itemId}`,`/class/${demo.classId}/assistant`];
  // Load each route once, then audit its responsive/theme states in the same document.
  // This exercises resizing as a teacher would, without 96 full reloads of Vite's module graph.
  for(const route of routes) {
   await p.goto(base+route);await p.waitForLoadState('networkidle');
   for(const width of [1440,390])for(const theme of ['light','dark']) {
    await p.setViewportSize({width,height:1000});await p.locator('.suite-topbar').waitFor().catch(async()=>{throw Error('Missing header on '+route+' '+width+' '+theme+': '+(await p.locator('body').innerText()).slice(0,1800));});await p.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
    const measurement=await p.locator('.suite-topbar').evaluate(el=>{const r=el.getBoundingClientRect(),header=getComputedStyle(el),shell=document.querySelector('.shell'),shellStyle=shell&&getComputedStyle(shell);return {x:r.x,y:r.y,width:r.width,height:r.height,headerPaddingLeft:parseFloat(header.paddingLeft),headerPaddingRight:parseFloat(header.paddingRight),shellPaddingLeft:shellStyle?parseFloat(shellStyle.paddingLeft):null,shellPaddingRight:shellStyle?parseFloat(shellStyle.paddingRight):null,overflow:document.documentElement.scrollWidth-innerWidth};});
    const menusInBar=await p.locator('.suite-topbar .suite-mark.has-menus').count();// A lesson or document has its menus right under its name, in one 52 px bar, or on a line of their own (70 px) where they don't fit.
    assert.ok(width>=700&&menusInBar?[52,70].includes(measurement.height)&&(width<1440||measurement.height===52):measurement.height===(width<700?60:64),'Shared header on '+route+': '+measurement.height);assert.ok(measurement.overflow<=2,'Horizontal overflow on '+route+' '+width+' '+theme+': '+measurement.overflow);
    const gutter=width<700?8:12;assert.equal(measurement.headerPaddingLeft,gutter,'Header left spacing on '+route);assert.equal(measurement.headerPaddingRight,gutter,'Header right spacing on '+route);
    if(measurement.shellPaddingLeft!==null){assert.equal(measurement.shellPaddingLeft,gutter,'Page left spacing on '+route);assert.equal(measurement.shellPaddingRight,gutter,'Page right spacing on '+route);}
    if(width===1440) {
      // Messages live in the top bar: nothing reserves a strip at the bottom of the page.
      const pad=await p.evaluate(()=>parseFloat(getComputedStyle(document.body).paddingBottom));assert.equal(pad,0,'Space reserved at the bottom of '+route);
    }
    const menus=[];const controls=p.locator('.suite-topbar button[aria-expanded],.suite-topbar button[aria-haspopup]');
    for(let i=0;i<await controls.count();i++){const button=controls.nth(i);if(!await button.isVisible()||!await button.isEnabled())continue;const label=await button.getAttribute('aria-label')||await button.innerText();const says=()=>button.getAttribute('aria-expanded'),was=await says();await button.click();
     // It is open before Escape is pressed, and Escape closes it: what stays open covers the next button.
     const turns=async(to,what)=>{for(const end=Date.now()+15000;Date.now()<end;await p.waitForTimeout(50))if((await says()==='true')===to)return;throw Error(`“${label}” on ${route} at ${width} px ${what}`);};
     if(was==='false')await turns(true,'doesn’t open');else await p.waitForTimeout(50);menus.push(label);await p.keyboard.press('Escape');if(was==='false')await turns(false,'stays open after Escape');}
    // Main-page dropdowns are exercised too; values are kept unchanged.
    const dropdowns=p.locator('main button[aria-haspopup="listbox"]');for(let i=0;i<Math.min(12,await dropdowns.count());i++){const button=dropdowns.nth(i);if(await button.isVisible()&&await button.isEnabled()){await button.click();await p.keyboard.press('ArrowDown');await p.keyboard.press('Escape');menus.push(await button.getAttribute('aria-label')||'Page options');}}
    await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await p.evaluate(()=>window.scrollTo(0,0));
    const name=route.replaceAll(/[^a-z0-9]/gi,'_');if(width===1440||['/media','/people','/settings'].includes(route))await p.screenshot({path:`outputs/cohesion/${width}-${theme}-${name}.jpg`});
    if(width===1440&&theme==='light'&&['/classes','/archive','/linguistics','/settings'].includes(route))await axe(p,'Suite audit '+route,out);
    result.push({route,viewportWidth:width,theme,...measurement,menus});
   }
  }
  for(const width of [1440,390])for(const theme of ['light','dark']){const positions=result.filter(r=>r.viewportWidth===width&&r.theme===theme).map(r=>r.x);assert.ok(Math.max(...positions)-Math.min(...positions)<=1,'Shared header shifts horizontally between pages at '+width+' '+theme);}
  await p.setViewportSize({width:1440,height:1000});await p.goto(base+'/classes',{waitUntil:'networkidle'});
  // The audit has loaded every lazy route by this point. A development-server
  // optimisation can reload the last navigation; retry that navigation once,
  // then still require the actual shared header before measuring it.
  if(!await p.locator('.suite-topbar').isVisible())await p.reload({waitUntil:'networkidle'});
  await p.locator('.suite-topbar').waitFor().catch(async()=>{throw Error('Missing shared header after final class navigation: '+(await p.locator('body').innerText()).slice(0,1200));});const fitting=await p.locator('.suite-topbar').evaluate(el=>el.getBoundingClientRect().x);
  await p.evaluate(()=>{const extra=document.createElement('div');extra.id='cohesion-long-page';extra.style.height='200vh';extra.setAttribute('aria-hidden','true');document.body.append(extra);});const overflowing=await p.locator('.suite-topbar').evaluate(el=>el.getBoundingClientRect().x);await p.evaluate(()=>document.getElementById('cohesion-long-page')?.remove());assert.ok(Math.abs(fitting-overflowing)<=1,'Content height changes must not move the shared header');
  await writeFile('outputs/cohesion/route-audit.json',JSON.stringify({providerAndFirebaseSimulated:true,checks:result,scrollbarContentChange:{fitting,overflowing}},null,2));
}
