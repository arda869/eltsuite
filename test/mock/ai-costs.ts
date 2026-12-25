import {costReport} from '../../functions/costs/report.js';
import {AI_FEATURES} from '../../functions/ai/features.js';
import {AI_ACTIONS,ALL_MODELS} from '../../functions/ai/models.js';
import {PRICING_VERSION,SOURCES,RATE_CARD} from '../../functions/costs/pricing.js';
export async function aiCosts(d:any){
 const settings=JSON.parse(localStorage.getItem('mockCostSettings')||'{"proposed":{},"version":0,"dailyGlobalMicroUsd":1000000000,"dailyTeacherMicroUsd":250000000,"paused":false}');
 if(d.action==='save'){if(d.version!==settings.version)throw Error('Another admin changed settings. Reload.');const next={...d,version:d.version+1};localStorage.setItem('mockCostSettings',JSON.stringify(next));return {data:{settings:next}};}
 if(localStorage.getItem('mockCostFailure'))throw Error('Could not load costs. Please try again.');
 const rich=localStorage.getItem('mockCostRich')&&d.action==='report'?richCosts():null;
 if(rich)return {data:{...costReport(rich.generations as any,rich.attempts as any,settings.proposed),settings,pricingVersion:PRICING_VERSION,sources:SOURCES,records:rich.attempts.slice(0,100)}};
 const empty=localStorage.getItem('mockCostEmpty'),generations=empty?[]:[{id:'song-1',feature:'song',status:'success'}];
 const attempts=empty?[]:[{id:'cost-1',generationId:'song-1',feature:'song',model:'lyria-3.5',provider:'google',actorUid:'learner-1',teacherUid:'teacher-1',attribution:'class_owner',status:'success',day:'2026-11-03',basis:'calculated_units',costMicroUsd:80000,usage:{songs:1}}];
 if(d.action==='export'){
  const rows=attempts.filter(a=>a.day>=d.start&&a.day<=d.end).map(a=>({attemptId:a.id,generationId:a.generationId,feature:a.feature,model:a.model,provider:a.provider,action:null,thinkingLevel:null,actorUid:a.actorUid,teacherUid:a.teacherUid,attribution:a.attribution,attemptStatus:a.status,generationStatus:'success',dayUtc:a.day,costBasis:a.basis,costKnown:true,costMicroUsd:a.costMicroUsd,costUsd:a.costMicroUsd/1e6,currency:'USD',invoiceConfirmed:false,usage_songs:1}));
  const columns=Object.keys(rows[0]??{attemptId:null,costMicroUsd:null}).map(key=>({key,type:'text',description:'Simulated cost export field.'}));
  return {data:{schemaVersion:'test-export-1',start:d.start,end:d.end,asOf:Date.now(),observedAt:Date.now(),records:rows,generations:generations.map(g=>({generationId:g.id,feature:g.feature,status:g.status,recordAvailable:true})),nextCursor:null,scannedCount:rows.length,columns,generationColumns:['generationId','feature','status','recordAvailable'].map(key=>({key,type:'text',description:'Simulated generation metadata.'})),catalogues:{features:AI_FEATURES,actions:AI_ACTIONS,models:Object.entries(ALL_MODELS).map(([id,m])=>({id,...m})),rates:RATE_CARD,pricingVersion:PRICING_VERSION,sources:SOURCES}}};
 }
 return {data:{...costReport(generations,attempts,settings.proposed),settings,pricingVersion:PRICING_VERSION,sources:SOURCES,records:attempts}};
}

// A believable month, for pictures: a few features, thirty days, one request that failed.
function richCosts(){
 const use:[string,string,string,number,number][]=[['lessonActivities','gpt-6.1-sol','openai',46,41000],['lessonOutline','gpt-6.1-sol','openai',31,18000],['song','lyria-3.5','google',4,80000],['materialImport','gpt-6.1-sol','openai',12,34000],['briefImage','imagen','google',27,40000],['assistant','claude','anthropic',58,3100],['definitions','gpt-6.1-sol','openai',39,2600]];
 const ids=new Set(AI_FEATURES.map((f:any)=>f.id));const generations:any[]=[],attempts:any[]=[];let n=0;
 const list=use.map((u,i)=>ids.has(u[0])?u:([(AI_FEATURES as any[])[i].id,...u.slice(1)] as typeof u));
 for(const [feature,model,provider,times,cost] of list)for(let i=0;i<times;i++){n++;const ago=(n*7+i*i*3)%30,failed=feature===list[0][0]&&i===9;const id='g'+n;generations.push({id,feature,status:failed?'failed':'success'});attempts.push({id:'a'+n,generationId:id,feature,model,provider,actorUid:'teacher1',teacherUid:'teacher1',attribution:'teacher',status:failed?'failed':'success',day:new Date(Date.now()-ago*864e5).toISOString().slice(0,10),basis:'calculated_units',costMicroUsd:Math.round(cost*(.7+((n*37)%60)/100)),usage:{}});}
 return {generations,attempts};
}
