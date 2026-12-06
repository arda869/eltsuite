import {costReport} from '../../functions/costs/report.js';
import {AI_FEATURES} from '../../functions/ai/features.js';
import {AI_ACTIONS,ALL_MODELS} from '../../functions/ai/models.js';
import {PRICING_VERSION,SOURCES,RATE_CARD} from '../../functions/costs/pricing.js';
export async function aiCosts(d:any){
 const settings=JSON.parse(localStorage.getItem('mockCostSettings')||'{"proposed":{},"version":0,"dailyGlobalMicroUsd":1000000000,"dailyTeacherMicroUsd":250000000,"paused":false}');
 if(d.action==='save'){if(d.version!==settings.version)throw Error('Another admin changed settings. Reload.');const next={...d,version:d.version+1};localStorage.setItem('mockCostSettings',JSON.stringify(next));return {data:{settings:next}};}
 if(localStorage.getItem('mockCostFailure'))throw Error('Could not load costs. Please try again.');
 const empty=localStorage.getItem('mockCostEmpty'),generations=empty?[]:[{id:'song-1',feature:'song',status:'success'}];
 const attempts=empty?[]:[{id:'cost-1',generationId:'song-1',feature:'song',model:'lyria-3.5',provider:'google',actorUid:'learner-1',teacherUid:'teacher-1',attribution:'class_owner',status:'success',day:'2026-11-03',basis:'calculated_units',costMicroUsd:80000,usage:{songs:1}}];
 if(d.action==='export'){
  const rows=attempts.filter(a=>a.day>=d.start&&a.day<=d.end).map(a=>({attemptId:a.id,generationId:a.generationId,feature:a.feature,model:a.model,provider:a.provider,action:null,thinkingLevel:null,actorUid:a.actorUid,teacherUid:a.teacherUid,attribution:a.attribution,attemptStatus:a.status,generationStatus:'success',dayUtc:a.day,costBasis:a.basis,costKnown:true,costMicroUsd:a.costMicroUsd,costUsd:a.costMicroUsd/1e6,currency:'USD',invoiceConfirmed:false,usage_songs:1}));
  const columns=Object.keys(rows[0]??{attemptId:null,costMicroUsd:null}).map(key=>({key,type:'text',description:'Simulated cost export field.'}));
  return {data:{schemaVersion:'test-export-1',start:d.start,end:d.end,asOf:Date.now(),observedAt:Date.now(),records:rows,generations:generations.map(g=>({generationId:g.id,feature:g.feature,status:g.status,recordAvailable:true})),nextCursor:null,scannedCount:rows.length,columns,generationColumns:['generationId','feature','status','recordAvailable'].map(key=>({key,type:'text',description:'Simulated generation metadata.'})),catalogues:{features:AI_FEATURES,actions:AI_ACTIONS,models:Object.entries(ALL_MODELS).map(([id,m])=>({id,...m})),rates:RATE_CARD,pricingVersion:PRICING_VERSION,sources:SOURCES}}};
 }
 return {data:{...costReport(generations,attempts,settings.proposed),settings,pricingVersion:PRICING_VERSION,sources:SOURCES,records:attempts}};
}
