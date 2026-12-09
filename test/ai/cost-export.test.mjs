import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {costAdmin} from '../../functions/costs/admin.js';
import {costExportPage,exportAttempt,EXPORT_COLUMNS,GENERATION_COLUMNS,EXPORT_PAGE_SIZE,validateCostDates} from '../../functions/costs/export.js';
import {costReport} from '../../functions/costs/report.js';
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {Timestamp}=require('firebase-admin/firestore');
const owner={uid:'cost-admin',token:{email:'ardanurioglu@gmail.com',email_verified:true}};
const at=Date.parse('2026-12-06T08:00:00Z');
function database(size=0){
 const data=new Map(),snapshots=new Map(),reads=[];let anchor=at;
 for(let i=0;i<size;i++)data.set('aiCostAttempts/call-'+String(i).padStart(6,'0'),{generationId:'generation-'+Math.floor(i/5),feature:'song',provider:'google',model:'lyria-3.5',day:'2026-12-05',startedAt:at-1000,status:'success',basis:'calculated_units',costMicroUsd:80000,usage:{songs:1},actorUid:'actor',teacherUid:'teacher'});
 for(let i=0;i<Math.ceil(size/5);i++)data.set('aiCostGenerations/generation-'+i,{feature:'song',status:'success',startedAt:at-2000,actorUid:'actor'});
 const snap=(path,source)=>({id:path.split('/').at(-1),exists:source.has(path),get:key=>source.get(path)?.[key],data:()=>structuredClone(source.get(path)),readTime:Timestamp.fromMillis(anchor)});
 const db={data,reads,
  doc(path){return {path,id:path.split('/').at(-1),async get(){reads.push(path);if(path==='aiCostSettings/control'){snapshots.set(anchor,structuredClone(data));}return snap(path,data);}};},
  collection(path){const q={path,filters:[],orders:[],after:null,max:Infinity,where(...args){this.filters.push(args);return this;},orderBy(key){this.orders.push(typeof key==='string'?key:'__name__');return this;},startAfter(...args){this.after=args;return this;},limit(n){this.max=n;return this;}};return q;},
  async runTransaction(fn,options){assert.equal(options.readOnly,true);const readTime=options.readTime.toMillis();reads.push({readTime});const source=snapshots.get(readTime);assert.ok(source,'one pinned snapshot');return fn({
   async get(q){assert.deepEqual(q.orders,['day','__name__']);const all=[...source.entries()].filter(([path])=>path.startsWith(q.path+'/')).map(([path,a])=>({path,...a})).filter(a=>q.filters.every(([key,op,value])=>op==='>='?a[key]>=value:a[key]<=value)).sort((a,b)=>a.day.localeCompare(b.day)||a.path.localeCompare(b.path)).filter(a=>!q.after||a.day>q.after[0]||a.day===q.after[0]&&a.path.split('/').at(-1)>q.after[1]);return {docs:all.slice(0,q.max).map(a=>snap(a.path,source))};},
   async getAll(...refs){return refs.map(ref=>snap(ref.path,source));},
  });},
 };
 return db;
}

test('export uses owner-only authorization and rejects invalid dates and cursors before scanning',async()=>{
 const db=database();
 for(const auth of [null,{...owner,token:{...owner.token,email_verified:false}},{...owner,token:{...owner.token,proxyBy:'other'}}])await assert.rejects(costAdmin(db,auth,{action:'export'}),{code:'permission-denied'});
 assert.equal(db.reads.length,0);
 for(const dates of [{start:'2026-02-30',end:'2026-12-06'},{start:'2026-12-07',end:'2026-12-06'}])await assert.rejects(costExportPage(db,dates,at),{code:'invalid-argument'});
 assert.throws(()=>validateCostDates({start:'1970-01-01',end:'2026-12-06'},at),{code:'invalid-argument'});
 const first=await costExportPage(db,{start:'1970-01-01',end:'2026-12-06'},at);assert.equal(first.records.length,0);assert.equal(first.nextCursor,null);
 for(const cursor of [{},{start:'2026-12-05',end:'2026-12-05',day:'2026-12-05',id:'../private',asOf:at,readSeconds:at/1000,readNanos:0}])await assert.rejects(costExportPage(db,{start:'2026-12-05',end:'2026-12-05',cursor},at),{code:'invalid-argument'});
});

test('all records beyond 100 and 10000 paginate once at one snapshot despite concurrent changes',async()=>{
 const db=database(10025),ids=[],range={start:'2026-12-05',end:'2026-12-05'};let cursor,first,pages=0;
 do{
  const page=await costExportPage(db,{...range,...(cursor?{cursor}:{})},at+pages*1000);pages++;
  first??=page;
  assert.ok(page.records.length<=EXPORT_PAGE_SIZE);assert.equal(page.asOf,at);
  ids.push(...page.records.map(r=>r.attemptId));
  if(pages===1){
   db.data.set('aiCostAttempts/call-999999',{...db.data.get('aiCostAttempts/call-000001'),costMicroUsd:999});
   db.data.get('aiCostAttempts/call-010024').costMicroUsd=123456;
   db.data.get('aiCostGenerations/generation-2004').status='failed';
  }
  if(!page.nextCursor){assert.equal(page.records.at(-1).costMicroUsd,80000);assert.equal(page.records.at(-1).generationStatus,'success');}
  cursor=page.nextCursor;
 }while(cursor);
 assert.equal(pages,21);assert.equal(ids.length,10025);assert.equal(new Set(ids).size,10025);assert.equal(ids.includes('call-999999'),false);
 assert.equal(first.columns.length,EXPORT_COLUMNS.length);assert.ok(first.catalogues.models.some(m=>m.provider==='Anthropic'));
 assert.ok(db.reads.filter(r=>typeof r==='object').every(r=>r.readTime===at));
 await assert.rejects(costExportPage(db,{...range,cursor:first.nextCursor},at+56*60*1000),{code:'failed-precondition'});
});

test('safe export has rich numeric units, snapshot rates, separate outcomes and explicit historical unknowns',()=>{
 const row=exportAttempt('call-1',{generationId:'g',feature:'aiRoutingCheck',provider:'anthropic',model:'claude-fable-5-2',requestedModel:'claude-fable-5-2',action:'review',thinkingLevel:'high',reasoningTokens:100,latencyMs:1200,usageFlags:['reasoning_observed','private prompt text'],day:'2026-12-05',startedAt:at-1200,settledAt:at,status:'success',basis:'provider_usage',costMicroUsd:12345,ceilingMicroUsd:440000,usage:{textInput:10,textCached:20,textOutput:150,audioOutput:0,arbitraryPrompt:999},rateSnapshot:{textOutput:40},prompt:'PRIVATE PROMPT',output:'PRIVATE OUTPUT',apiKey:'PRIVATE KEY',guardPaths:['PRIVATE GUARDS']},{status:'failed',prompt:'PRIVATE GENERATION'},at);
 assert.equal(row.internalFeature,true);assert.equal(row.costUsd,.012345);assert.equal(row.invoiceConfirmed,false);assert.equal(row.attemptStatus,'success');assert.equal(row.generationStatus,'failed');assert.equal(row.reasoningTokens,100);assert.equal(row.usage_textOutput,150);assert.equal(row.usage_audioOutput,0);assert.equal(row.usage_audioInput,null);assert.equal(row.rate_textOutput,40);
 assert.deepEqual(Object.keys(row).sort(),EXPORT_COLUMNS.map(c=>c.key).sort());assert.equal(JSON.stringify(row).includes('PRIVATE'),false);assert.equal(JSON.stringify(row).includes('private prompt'),false);
 const old=exportAttempt('old',{feature:'song',costMicroUsd:null},null,at);assert.equal(old.action,null);assert.equal(old.thinkingLevel,null);assert.equal(old.reasoningTokens,null);assert.equal(old.costKnown,false);assert.equal(old.costUsd,null);assert.equal(old.generationStatus,null);
});

test('dashboard summaries separate each model and exact action, retaining unknown historic actions',()=>{
 const r=costReport([],[{provider:'openai',model:'gpt-6.2-astra',action:'plan',day:'2026-12-05',costMicroUsd:80,basis:'provider_usage'},{provider:'anthropic',model:'claude-fable-5-2',day:'2026-12-05',costMicroUsd:null,basis:'unknown'}]);
 assert.equal(r.model['openai / gpt-6.2-astra'].costMicroUsd,80);assert.equal(r.model['anthropic / claude-fable-5-2'].unknown,1);assert.equal(r.action.plan.attempts,1);assert.equal(r.action.unknown.unknown,1);
});
