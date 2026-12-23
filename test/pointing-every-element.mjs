// Pointing while teaching live, for every element. Each question type, block and communicative activity is opened
// on three screens of different sizes: the teacher's and two learners' in one group. Every control, square, cell
// and picture and a sample of the words on one screen is named (src/lib/pointAt.ts) and looked for on the
// others: it must be the same thing or nothing, never another thing, and a private card is never named at all.
// A new element is in here as soon as the fixtures make one of it.
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/pointing-every-element.mjs
// POINT_ONLY=gap,"activity board" runs some kinds.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const BASE=process.env.BASE_URL??'http://localhost:5197',ONLY=process.env.POINT_ONLY?.split(',').filter(Boolean);
const browser=await chromium.launch({headless:true,...(process.platform==='darwin'?{channel:'chrome'}:{})}),ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
const T=await ctx.newPage(),errors=[];ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));T.on('pageerror',e=>errors.push(e.message));
// Draws nothing in its fixture: a retired element, and only one with its old model is still shown.
const EMPTY=['x investigation'];
// Kinds whose choices the others can't see yet: a learner's pointing stays on their own screen.
const OWN=['activity survey','activity opinion','activity guessChart','activity sealedBids','survey'];
try{
 await T.goto(BASE+'/dev.html?seed&as=teacher');await T.waitForFunction(()=>window.__mockDone&&!!localStorage.mockdemo,null,{timeout:180000});await T.waitForLoadState('networkidle');
 const d=await T.evaluate(async(ONLY)=>{
  const d=JSON.parse(localStorage.mockdemo),{communicativeFixture,ACTIVITY_KINDS}=await import('/test/communicative-fixtures.ts'),{KIND_INTERACTION}=await import('/src/communicative/interactionRules.ts');
  const {importElements}=await import('/test/ai/import-types-fixture.mjs'),{nativeImportedElements}=await import('/functions/ai/import-elements.js'),{mergeKey,splitKey}=await import('/src/lib/questions.ts');
  const made=[],skipped=[];
  for(const [kind,el] of Object.entries(importElements)){
   if(kind.startsWith('ca-'))continue; // the activities come from their own fixtures, below
   try{const out=nativeImportedElements([structuredClone(el)],'pt_'+kind.replace(/\W/g,''),{addBank:false}),c=Array.isArray(out)?out:out.content;if(!c?.length)throw Error('the import makes nothing for it');
    made.push({kind,content:Array.isArray(out)?c:mergeKey({type:'doc',content:c},out.key??{}).content});}catch(e){skipped.push(kind+': '+String(e.message||e));}
  }
  for(const kind of ACTIVITY_KINDS){const ways=KIND_INTERACTION[kind].allowed;made.push({kind:'activity '+kind,content:[communicativeFixture(kind)],way:ways.includes('groups')?'groups':ways.at(-1)});}
  for(const x of await (await import('/test/element-look-extra.mjs')).extraElements())if(x.only!=='collab'&&x.content){if(x.at==='pdfBlock')x.content[0].attrs.pages=[{w:595,h:842}];made.push(x);}
  const list=made.filter(m=>!ONLY||ONLY.includes(m.kind)),fs=JSON.parse(localStorage.mockfs),C=`classes/${d.classId}`,R=`${C}/items/${d.itemId}/tasks/`;
  for(const k of Object.keys(fs))if(k.startsWith(R)||k.startsWith(`${C}/groupSets/`)||k.startsWith(`${C}/answers/`))delete fs[k];
  const L=Object.entries(fs).filter(([k])=>k.startsWith(`${C}/learners/`)).map(([k,v])=>({id:k.split('/').pop(),first:v.displayName.split(' ')[0]})),pair=['Mia','Leo'].map(n=>L.find(l=>l.first===n).id);
  fs[`${C}/groupSets/pairs`]={name:'Pairs',createdAt:1,groups:[{id:'p1',name:'Group 1',members:pair},{id:'p2',name:'Group 2',members:L.map(l=>l.id).filter(id=>!pair.includes(id))}]};
  localStorage.mockfs=JSON.stringify(fs);
  const {addTask,setTaskFlags}=await import('/src/lib/tasks.ts');
  for(const [n,m] of list.entries()){await addTask(d.classId,d.itemId,n,'task',{title:`Point ${n} end`,instructions:'Work with your partner.',content:{type:'doc',content:m.content}},{id:'pt'+n});await setTaskFlags(d.classId,d.itemId,'pt'+n,{interaction:m.way??'class',grouping:'pairs'});}
  return {...d,kinds:list.map(m=>m.kind),skipped};
 },ONLY??null);
 console.log(`${d.kinds.length} elements; not made by the fixtures: ${d.skipped.join('; ')||'none'}`);
 await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=pt0`);await T.locator('.mode-btn').click();await T.getByRole('menuitemradio',{name:/Teaching/}).click();await T.locator('.live-panel').waitFor();
 const learner=async(name,w,h)=>{const p=await ctx.newPage();await p.setViewportSize({width:w,height:h});await p.goto(`${BASE}/dev.html?as=${name}`);await p.waitForFunction(()=>window.__mockDone&&sessionStorage.getItem('mockuid')!=='teacher1');await p.goto(`${BASE}/learn/${d.itemId}?task=pt0`);await p.locator('.task-frame .task-title').waitFor();return p;};
 const M=await learner('Mia',1180,800),K=await learner('Leo',820,1000),pages=[T,M,K],names=['teacher','Mia','Leo'];
 for(const p of pages)await p.evaluate(async()=>{
  const {pointAt,findPointed}=await import('/src/lib/pointAt.ts'),root=()=>document.querySelector('.task-frame .frame-inner'),teacher=sessionStorage.getItem('mockuid')==='teacher1'||!sessionStorage.getItem('mockuid');
  const words=el=>(el.innerText??el.textContent??'').replace(/\s+/g,' ').trim(),say=(f,p)=>f&&{tag:f.el.tagName,cls:(f.el.getAttribute('class')??'').trim().split(/\s+/)[0],sq:f.el.getAttribute('data-sq')??f.el.getAttribute('data-square'),word:f.word?String(f.word):null,text:p.x===undefined?words(f.el):'',hidden:!!f.el.closest('.ca-private')};
  window.__name=()=>{const r=root(),body=r.querySelector('.frame-body'),out=[],keys=new Set();
   const controls='button,a[href],select,input,textarea,label,td,th,[draggable],[data-sq],[data-square],[role=radio],[role=button],[role=slider],[contenteditable=true],img,svg,canvas,video,p,li,h3,h4,div,span';
   for(const el of body.querySelectorAll(controls)){
    if(el.closest('.cp-cursors,.sr-only,[hidden]'))continue;
    const b=el.getBoundingClientRect();if(b.width<6||b.height<6)continue;
    // On a word of its own if it has one, else its middle.
    const t=[...el.childNodes].find(n=>n.nodeType===3&&n.data.trim());let x=b.left+b.width/2,y=b.top+b.height/2;
    if(t){const g=document.createRange(),i=t.data.search(/\S/);g.setStart(t,i);g.setEnd(t,i+1);const q=g.getBoundingClientRect();if(q.width){x=q.left+q.width/2;y=q.top+q.height/2;}}
    const p=pointAt(el,x,y,r,teacher);
    if(!p){if(el.matches('button,input,textarea,td,[data-sq]'))out.push({none:(el.getAttribute('class')??el.tagName).split(' ')[0],secret:!!el.closest('.ca-private,[data-point-own]')});continue;}
    if(keys.has(p.k))continue;keys.add(p.k);
    out.push({p,here:say(findPointed(p.k,r),p)});
   }return out;};
  window.__find=list=>list.map(({p})=>p?say(findPointed(p.k,root()),p):null);
 });
 const open=async(n,kind)=>{
  await Promise.all(pages.map(async(p,i)=>{const row=(i?p.locator('.task-list, .task-rail, nav').getByText(`Point ${n} end`,{exact:true}):p.locator('.task-list .task-pick',{hasText:`Point ${n} end`})).first();if(!await p.locator('.task-frame .task-title',{hasText:`Point ${n} end`}).count())await row.dispatchEvent('click');await p.locator('.task-frame .task-title',{hasText:`Point ${n} end`}).waitFor({timeout:30000});}));
  if(kind.startsWith('activity ')&&!kind.endsWith('speaking'))await Promise.all(pages.map(p=>p.locator('.task-frame [data-point-room] .ca').first().waitFor({timeout:60000})));
  await T.waitForTimeout(kind.startsWith('activity ')?1800:450);
 };
 const rows=[],wrong=[];
 for(const [n,kind] of d.kinds.entries()){
  await open(n,kind);
  const named=await Promise.all(pages.map(p=>p.evaluate(()=>window.__name())));
  const line={kind};
  for(const [from,to] of [[0,1],[1,0],[1,2],[2,1]]){
   const list=named[from].filter(x=>x.p),there=await pages[to].evaluate(l=>window.__find(l),list);let same=0,place=0,nowhere=[];
   list.forEach((x,i)=>{const a=x.here,b=there[i],what=`${kind}, ${names[from]} to ${names[to]}: ${x.p.k}`;
    if(!a)return wrong.push(what+' is not found on its own screen');
    if(a.hidden||b?.hidden)wrong.push(what+' is a private card');
    if(from&&OWN.includes(kind)&&x.p.k.split('|')[2]!==undefined&&a.cls&&!/^(para|gb-host)/.test(a.cls))wrong.push(what+` (${a.cls}) is a choice the others can’t see yet`);
    if(!b)return nowhere.push(a.sq?'square '+a.sq:a.word??a.cls??a.tag);
    // Words must agree; a thing with none must be the same kind of thing.
    if(a.tag!==b.tag||a.cls!==b.cls||a.sq!==b.sq||a.word!==b.word)wrong.push(what+` lights ${JSON.stringify(b)} for ${JSON.stringify(a)}`);
    x.p.x===undefined?same++:place++;});
   line[names[from]+'>'+names[to]]=`${same}+${place}/${list.length}${nowhere.length?' not there: '+[...new Set(nowhere)].slice(0,6).join(', '):''}`;
  }
  line.unnamed=[...new Set(named.flat().filter(x=>x.none&&!x.secret).map(x=>x.none))].join(', ');
  rows.push(line);console.log(`${kind} | T>M ${line['teacher>Mia']} | M>T ${line['Mia>teacher']} | M>L ${line['Mia>Leo']}${line.unnamed?' | unnamed: '+line.unnamed:''}`);
 }
 for(const w of wrong)console.log('WRONG '+w);
 assert.deepEqual(wrong,[],`${wrong.length} wrong`);
 const dead=rows.filter(r=>!OWN.includes(r.kind)&&!EMPTY.includes(r.kind)&&/^0\+0\//.test(r['teacher>Mia']));
 assert.deepEqual(dead.map(r=>r.kind),[],'nothing at all can be pointed at in these');
 assert.deepEqual(errors,[],'page errors');
 console.log(`PASS pointing: ${rows.length} elements`);
}catch(e){if(process.env.POINT_SHOTS)for(const [i,p] of ctx.pages().entries())await p.screenshot({path:`${process.env.POINT_SHOTS}/fail-${i}.png`}).catch(()=>{});throw e;}finally{await browser.close();}
