// “A click only selects”, in a Collab document. The same list of elements as test/element-look.mjs (one of
// each kind the import can make, and each activity) is put in a document one at a time. The page's size, its
// visible words (those of a question drawn as it prints too) and the document itself are recorded before a
// click on the element and compared after it. The selection outline and the small bar are allowed.
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/element-look-collab.mjs
// LOOK_ONLY=gap,radio runs some kinds; LOOK_SHOTS=dir saves a before and after picture of each that differs.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fsn from 'node:fs';
import {STILL_SWITCHES_COLLAB,NOT_IN_COLLAB} from './element-look-known.mjs';
import {snapShape,shapeSteps,shapeFaults} from './shape.mjs';
const BASE=process.env.BASE_URL??'http://localhost:5197',ONLY=process.env.LOOK_ONLY?.split(',').filter(Boolean),SHOTS=process.env.LOOK_SHOTS;
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})}),p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
try {
 await p.goto(BASE+'/dev.html?seed&as=teacher');await p.waitForFunction(()=>{if (!window.__mockDone) return false;return !!localStorage.mockdemo},null,{timeout:180000});await p.waitForLoadState('networkidle');
 const d=await p.evaluate(async(ONLY)=>{
  const {communicativeFixture}=await import('/test/communicative-fixtures.ts');
  const {importElements}=await import('/test/ai/import-types-fixture.mjs'),{nativeImportedElements}=await import('/functions/ai/import-elements.js'),parts=await import('/src/communicative/activityParts.ts');const {mergeKey}=await import('/src/lib/questions.ts');
  const made=[];
  for(const [kind,el] of Object.entries(importElements)){
   if(kind.startsWith('ca-'))continue;
   let out;try{out=nativeImportedElements([structuredClone(el)],'look_'+kind.replace(/\W/g,''),{addBank:false});}catch(e){made.push({kind,skip:String(e.message||e)});continue;}
   const stored=Array.isArray(out)?out:out.content;if(!stored?.length){made.push({kind,skip:'the import makes nothing for it'});continue;}
   made.push({kind,content:Array.isArray(out)?stored:mergeKey({type:'doc',content:stored},out.key??{}).content});
  }
  for(const kind of ['board',...parts.TYPED_KINDS])made.push({kind:'activity '+kind,content:[communicativeFixture(kind)]});
  for(const x of await (await import('/test/element-look-extra.mjs')).extraElements())made.push(x);
  const {newSharedDoc}=await import('/src/lib/sharedDocs.ts'),{saveStart}=await import('/src/lib/fileStore.ts');
  const id=await newSharedDoc({uid:'teacher1',name:'Test teacher'},'doc','Look');await saveStart(id,'<p>A line of words.</p>');
  return {id,list:made.filter(m=>!ONLY||ONLY.includes(m.kind))};
 },ONLY??null);
 console.log(`${d.list.filter(k=>!k.skip).length} elements to click in a document`);
 const open=async()=>{await p.goto(`${BASE}/doc/${d.id}`);await p.locator('.cd-doc .ProseMirror p').first().waitFor({timeout:40000});await p.waitForTimeout(800);};
 await open();
 const PAGE='.cd-doc .ProseMirror';
 // What the page shows: its box and its words, as a teacher reads them. A question drawn as it prints keeps its
 // words in a closed-off part of the page, which is read too.
 const measure=()=>p.evaluate((PAGE)=>{
  const host=document.querySelector(PAGE);if(!host)return null;
  const kids=[...host.children].filter(e=>!e.matches('.ProseMirror-separator, .ProseMirror-trailingBreak')&&e.getClientRects().length);
  let top=Infinity,bottom=-Infinity,left=Infinity,right=-Infinity;for(const k of kids){const r=k.getBoundingClientRect();if(!r.width&&!r.height)continue;top=Math.min(top,r.top);bottom=Math.max(bottom,r.bottom);left=Math.min(left,r.left);right=Math.max(right,r.right);}
  const shown=e=>{const s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>0.05;};
  const words=[];const walk=n=>{if(n.nodeType===3){const t=n.textContent.replace(/[\u200b\ufeff]/g,'').trim();if(t)words.push(t);return;}if(n.nodeType===11){for(const c of n.childNodes)walk(c);return;}if(n.nodeType!==1||n.matches('style, script, .sr-only, svg, .ProseMirror-gapcursor')||!shown(n))return;
   if(n.matches('input, textarea')){const v=n.value||'';if(v.trim())words.push(v.trim());return;}if(n.shadowRoot)walk(n.shadowRoot);for(const c of n.childNodes)walk(c);};
  for(const k of kids)walk(k);
  return {top:Math.round(top),height:Math.round(bottom-top),width:Math.round(right-left),text:words.join(' ').replace(/\s+/g,' ').trim()};
 },PAGE);
 const settled=async()=>{let last=null;for(let i=0;i<40;i++){const m=await measure();if(m&&last&&m.text===last.text&&m.height===last.height&&m.top===last.top&&i>=3)return m;last=m;await p.waitForTimeout(250);}return last;};
 const docOf=()=>p.evaluate((PAGE)=>JSON.stringify(document.querySelector(PAGE)?.editor?.getJSON()??null),PAGE);
 const rows=[],skipped=[];const controls=[];if(process.env.SHAPE_FROM)await p.evaluate(()=>{globalThis.__shapeFrom=true;});
 for(const {kind,skip,content,at} of d.list){
  if(skip){skipped.push(`${kind} (${skip})`);continue;}
  const safe=kind.replace(/\W+/g,'-'),errs=errors.length;
  // The element goes in the document between two plain lines. A kind that documents do not hold is dropped by the page.
  let kept;
  try{kept=await p.evaluate(({PAGE,content})=>{const e=document.querySelector(PAGE).editor;const types=n=>[n.type,...(n.content??[]).flatMap(types)];
   const first=[{type:'paragraph',content:[{type:'text',text:'Before the element.'}]},...content.filter(n=>!(n.type==='paragraph'&&n.content?.[0]?.text==='Complete the source activity.')),{type:'paragraph',content:[{type:'text',text:'After the element.'}]}];
   const missing=[...new Set(first.flatMap(types))].filter(t=>!e.schema.nodes[t]);if(missing.length)return missing;e.commands.setContent({type:'doc',content:first});return [];},{PAGE,content});}
  catch(e){rows.push({kind,fault:'the document does not take it: '+String(e.message||e).slice(0,160)});await open().catch(()=>{});continue;}
  if(kept.length){skipped.push(`${kind} (documents do not hold ${kept.join(', ')})`);rows.push({kind,absent:true});continue;}
  await p.waitForTimeout(400);
  if(errors.length>errs){rows.push({kind,fault:'the page stops: '+[...new Set(errors.slice(errs))].join(' | ').slice(0,200)});errors.length=errs;await open().catch(()=>{});continue;}
  // Nothing of the element is chosen to begin with: the cursor goes in the plain first line.
  {const r=await p.locator(PAGE+' > p').first().boundingBox();await p.mouse.click(r.x+6,r.y+r.height/2);await p.waitForTimeout(300);}
  await p.mouse.move(700,890);
  const before=await settled(),docBefore=await docOf(),shape0=await p.evaluate(snapShape,PAGE);
  if(!before){rows.push({kind,fault:'nothing shows'});continue;}
  // Click the element itself: the first thing of it on the page, a little inside its top left corner.
  const nodePoint=!at?null:await p.evaluate(({PAGE,type})=>{const e=document.querySelector(PAGE)?.editor;let pos=-1;e?.state.doc.descendants((n,at)=>{if(pos<0&&n.type.name===type)pos=at;return pos<0;});const dom=pos<0?null:e.view.nodeDOM(pos);const r=dom?.getBoundingClientRect?.();return r&&r.width>0?{x:r.left+Math.min(r.width/2,40),y:r.top+Math.min(r.height/2,16)}:null;},{PAGE,type:at});
  if(at&&!nodePoint){rows.push({kind,fault:'the document does not show a '+at});continue;}
  const point=nodePoint??(kind==='dialogue'?await p.locator(PAGE+' .dl-who').first().boundingBox().then(r=>({x:r.x+r.width/2,y:r.y+r.height/2})):await p.evaluate((PAGE)=>{
   const host=document.querySelector(PAGE),kids=[...host.children].filter(e=>e.getClientRects().length).slice(1,-1);
   const ok=r=>r&&r.width>3&&r.height>3&&r.top>=0&&r.bottom<=innerHeight;
   for(const k of kids)for(const e of [...(k.matches('.react-renderer, .pf-host')?[k]:[]),...k.querySelectorAll('.react-renderer, .pf-host, img, svg, canvas, table, input, select, textarea, button, [role="button"], [class*="chip"], [class*="card"]')])if(ok(e.getBoundingClientRect())){const r=e.getBoundingClientRect();return {x:r.left+Math.min(r.width/2,40),y:r.top+Math.min(r.height/2,16)};}
   const k=kids[0]?.getBoundingClientRect();return k?{x:k.left+Math.min(k.width/2,60),y:k.top+Math.min(k.height/2,20)}:null;
  },PAGE));
  if(!point){rows.push({kind,fault:'nothing to click'});continue;}
  if(SHOTS)await p.screenshot({path:`${SHOTS}/collab-${safe}-1.png`});
  await p.mouse.click(point.x,point.y);await p.waitForTimeout(400);await p.mouse.move(700,890);
  const after=await settled(),shape1=await p.evaluate(snapShape,PAGE),bar=await p.locator('.el-quick').count();
  if(!after){rows.push({kind,fault:'nothing shows after the click'});continue;}
  // LOOK_CONTROLS=file lists the choices each chosen element still shows on the page itself (a sweep, not a check).
  if(process.env.LOOK_CONTROLS){const found=await p.evaluate((PAGE)=>{const out=[];const seen=root=>{for(const e of root.querySelectorAll('select, [role="radiogroup"], [role="combobox"], input[type="checkbox"], input[type="radio"], .seg, .nsel, [aria-haspopup="listbox"]')){if(!e.getClientRects().length||e.closest('.pf-paper'))continue;if(e.parentElement?.closest('[role="radiogroup"], .seg'))continue;out.push((e.getAttribute('aria-label')||e.closest('label')?.innerText||e.innerText||e.className||e.tagName).replace(/\s+/g,' ').trim().slice(0,50));}};const host=document.querySelector(PAGE);if(host)seen(host);return out;},PAGE);controls.push({kind,found});}
  const row={kind,dTop:after.top-before.top,dHeight:after.height-before.height,dWidth:after.width-before.width,sameWords:after.text===before.text,bar:!!bar};
  if(!row.sameWords){let i=0;while(i<before.text.length&&before.text[i]===after.text[i])i++;row.was=before.text.slice(Math.max(0,i-20),i+50);row.now=after.text.slice(Math.max(0,i-20),i+50);}
  row.moved=Math.abs(row.dTop)>3||Math.abs(row.dHeight)>4||Math.abs(row.dWidth)>4;
  row.changed=await docOf()!==docBefore;
  // The firm check: nothing on the page moves, changes size or appears, to half a pixel: at the click, at a second
  // click, at a click on a gap or an option inside it, and after a click away (test/shape.mjs).
  row.shape=shapeFaults(await shapeSteps(p,{host:PAGE,rest:shape0,first:shape1,point,settled,away:async()=>{const r=await p.locator(PAGE+' > p').first().boundingBox();return r?{x:r.x+6,y:r.y+r.height/2}:null;}}));
  row.changed=row.changed||await docOf()!==docBefore;
  row.switches=row.moved||!row.sameWords||row.changed||row.shape.length>0;
  if(errors.length>errs){row.fault='the page stops: '+[...new Set(errors.slice(errs))].join(' | ').slice(0,200);errors.length=errs;}
  if(SHOTS){if(row.switches)await p.screenshot({path:`${SHOTS}/collab-${safe}-2.png`});else fsn.rmSync(`${SHOTS}/collab-${safe}-1.png`,{force:true});}
  rows.push(row);
  await p.keyboard.press('Escape');await p.keyboard.press('Escape');
 }
 const line=r=>r.fault?`${r.kind}: ${r.fault}`:`${r.kind}: ${r.moved?`moves or changes size (top ${r.dTop}, height ${r.dHeight}, width ${r.dWidth}) `:''}${r.changed?'the click changes the document ':''}${r.sameWords?'':`words change (“${r.was}” → “${r.now}”) `}${(r.shape??[]).join(' | ')} ${r.bar?'':'[no small bar]'}`;
 const tried=rows.filter(r=>!r.absent),bad=tried.filter(r=>r.fault||r.switches),good=tried.filter(r=>!r.fault&&!r.switches);
 console.log(`\n${good.length} of ${tried.length} elements keep their look when clicked in a document:`);console.log(good.map(r=>r.kind).join(', '));
 console.log(`\n${bad.length} still switch view:`);for(const r of bad)console.log('  '+line(r));
 if(skipped.length)console.log('\nNot made: '+skipped.join('; '));
 if(process.env.LOOK_JSON)fsn.writeFileSync(process.env.LOOK_JSON,JSON.stringify(rows,null,1));
 if(process.env.LOOK_CONTROLS)fsn.writeFileSync(process.env.LOOK_CONTROLS,JSON.stringify(controls,null,1));
 if(!ONLY){
  // The lists of those known to switch, and of kinds documents do not hold, may only shrink.
  const known=new Set(STILL_SWITCHES_COLLAB),now=new Set(bad.map(r=>r.kind));
  const fresh=[...now].filter(k=>!known.has(k)),mended=[...known].filter(k=>!now.has(k));
  assert.deepEqual(fresh,[],'These elements switch view when clicked in a document, and are not on the known list:\n'+bad.filter(r=>fresh.includes(r.kind)).map(line).join('\n'));
  assert.deepEqual(mended,[],'These keep their look now: take them out of STILL_SWITCHES_COLLAB (test/element-look-known.mjs): '+mended.join(', '));
  assert.deepEqual(rows.filter(r=>r.absent).map(r=>r.kind).sort(),[...NOT_IN_COLLAB].sort(),'The kinds a document does not hold differ from NOT_IN_COLLAB (test/element-look-known.mjs)');
 }
 console.log('\nPASS element look in a document');
} catch(e) { if(errors.length)console.log('Page errors: '+errors.slice(0,5).join(' | ')); if(SHOTS)await p.screenshot({path:SHOTS+'/collab-fail.png'}).catch(()=>{}); throw e; } finally { await browser.close(); }
