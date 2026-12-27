import {FieldPath,Timestamp} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {AI_FEATURES,RETIRED_AI_FEATURES} from '../ai/features.js';
import {AI_ACTIONS,ALL_MODELS} from '../ai/models.js';
import {RATE_CARD,PRICING_VERSION,SOURCES} from './pricing.js';

export const EXPORT_PAGE_SIZE=500;
export const EXPORT_SCHEMA_VERSION='2026-12-06.1';
export const USAGE_UNITS={
 textInput:'Uncached input text tokens. Excludes cached reads and separately reported cache writes.',
 textCached:'Input text tokens read from cache.',textOutput:'Output text tokens, including reasoning when billed as output.',
 textCacheWrite30m:'Input text tokens written to a 30-minute cache.',textCacheWrite12h:'Input text tokens written to a 12-hour cache.',
 imageInput:'Uncached image input tokens.',imageCached:'Image input tokens read from cache.',imageOutput:'Generated image tokens.',
 audioInput:'Uncached audio input tokens.',audioCached:'Audio input tokens read from cache.',audioOutput:'Generated audio tokens.',
 audioSeconds:'Audio duration seconds. May be estimated; inspect costBasis.',videoSeconds:'Video duration seconds.',conversionSeconds:'Seconds our own server spent turning a video into an MP4.',
 songs:'Generated songs.',textCharacters:'Provider-reported billed text characters.',characterCost:'Raw ElevenLabs character-cost header units; not automatically convertible to USD.',
};
const fields={
 attemptId:['text','Stable unique provider-call ledger ID. Primary key.'],generationId:['text','Links calls, retries and repairs belonging to one generation.'],
 feature:['text','Server-owned billed feature ID.'],featureLabel:['text','Current feature label.'],internalFeature:['boolean','True for internal admin checks, which do not have teacher credit prices.'],
 action:['text','Exact routing action recorded at request time. Historical missing values are unknown.'],
 provider:['text','Actual billed provider, such as openai, google, deepseek, anthropic or elevenlabs.'],model:['text','Model used by cost settlement.'],
 requestedModel:['text','Model requested before the provider response. Unknown when not recorded.'],thinkingLevel:['text','Thinking effort recorded for this request, not the current routing setting.'],
 actorUid:['text','Authenticated actor account ID.'],teacherUid:['text','Account attributed the provider spend.'],classId:['text','Class ID used for attribution, if recorded.'],attribution:['text','Owner resolution method.'],
 dayUtc:['date','UTC day of the provider call start; this controls the selected export range.'],startedAtUtc:['timestamp','Provider-call start timestamp, ISO 8601 UTC.'],startedAtEpochMs:['integer','Provider-call start time in Unix milliseconds.'],
 settledAtUtc:['timestamp','When accounting was settled, not an invoice confirmation.'],finishedAtUtc:['timestamp','Async provider completion timestamp, when recorded.'],observedAtUtc:['timestamp','When this export page was prepared. All pages use the same Firestore snapshot read time.'],
 latencyMs:['number','Observed provider request latency; may include response reading. Unknown when not recorded.'],attemptStatus:['text','Provider call status. A successful provider call can belong to a failed generation.'],generationStatus:['text','Application generation status, read separately from the provider call.'],
 failureCode:['text','Sanitized provider or application failure code. No raw error body.'],costBasis:['text','provider_usage/calculated_units/estimated_usage/unknown. All remain unconfirmed by invoices.'],
 costKnown:['boolean','Whether costMicroUsd is a non-negative integer. Unknown costs are never zero.'],costMicroUsd:['integer','Calculated or estimated charge in integer millionths of USD.'],costUsd:['number','costMicroUsd divided by 1,000,000.'],
 currency:['text','USD. No foreign exchange conversion is performed.'],invoiceConfirmed:['boolean','False: invoice reconciliation is not connected.'],reservedCeilingMicroUsd:['integer','Conservative amount reserved before the request. Not an actual charge.'],
 pricingVersion:['text','Rate-card version used to settle this attempt.'],priceSource:['text','Published pricing source saved with the attempt.'],costReason:['text','Accounting explanation, such as why usage is unknown or estimated.'],
 providerRequestId:['text','Provider request identifier, if recorded.'],reasoningTokens:['integer','Observed reasoning tokens, already included in billed output when applicable. Never add to output again.'],
 usageFlags:['text','Accounting observations recorded by the tracker, JSON array when present.'],
};
export const EXPORT_COLUMNS=Object.entries(fields).map(([key,[type,description]])=>({key,type,description}));
for(const [key,description] of Object.entries(USAGE_UNITS))EXPORT_COLUMNS.push({key:'usage_'+key,type:'number',description});
const rateUnits=[...Object.keys(USAGE_UNITS).filter(key=>!['songs','videoSeconds','conversionSeconds','audioSeconds','characterCost'].includes(key)),'song','videoSecond','conversionSecond','estimatedMinute'];
for(const key of rateUnits)EXPORT_COLUMNS.push({key:'rate_'+key,type:'number',description:'Recorded rate snapshot: '+(['song','videoSecond','estimatedMinute'].includes(key)?'USD per '+({song:'song',videoSecond:'video second',estimatedMinute:'audio minute'})[key]:'micro-USD per '+(key==='textCharacters'?'character':'token'))+'. Unknown when no snapshot exists.'});
export const GENERATION_COLUMNS=Object.entries({generationId:'Stable generation ID, joined from Calls.generationId.',feature:'Server-owned billed feature.',actorUid:'Authenticated actor ID.',teacherUid:'Account attributed the spend.',classId:'Attributed class ID.',attribution:'Owner resolution method.',operationId:'Logical operation ID recorded by the server.',status:'Application generation outcome, separate from provider-call outcome.',startedAtUtc:'Generation start ISO 8601 UTC.',finishedAtUtc:'Application completion ISO 8601 UTC.',updatedAtUtc:'Most recent recorded update ISO 8601 UTC.',recordAvailable:'False if a linked generation record was missing. All call records are retained.'}).map(([key,description])=>({key,type:key==='recordAvailable'?'boolean':'text',description}));

const safeText=(value,max=300)=>typeof value==='string'?value.slice(0,max):null;
const number=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
const integer=value=>Number.isSafeInteger(value)&&value>=0?value:null;
const millis=value=>integer(value)??(typeof value?.toMillis==='function'?integer(value.toMillis()):null);
const iso=value=>{const n=millis(value);return n!==null&&n<=8640000000000000?new Date(n).toISOString():null;};
const identifier=value=>typeof value==='string'&&/^[a-zA-Z0-9_.:/-]{1,200}$/.test(value)?value:null;
const validId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,200}$/.test(value);
export function validateCostDates(data={},now=Date.now(),{maxDays=92}={}) {
 const end=data.end??new Date(now).toISOString().slice(0,10),start=data.start??new Date(now-29*86400000).toISOString().slice(0,10);
 if(![start,end].every(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d)||start>end||Date.parse(end)-Date.parse(start)>maxDays*86400000)throw new HttpsError('invalid-argument',Number.isFinite(maxDays)?'Choose a valid date range of up to '+(maxDays+1)+' days.':'Choose a valid export date range.');
 return {start,end};
}
export function exportAttempt(id,a,g,observedAt) {
 const feature=[...AI_FEATURES,...RETIRED_AI_FEATURES].find(f=>f.id===a.feature),known=integer(a.costMicroUsd)!==null;
 const row={attemptId:id,generationId:identifier(a.generationId),feature:identifier(a.feature),featureLabel:feature?.label??null,internalFeature:feature?feature.internal===true:null,
 action:identifier(a.action),provider:identifier(a.provider),model:identifier(a.model),requestedModel:identifier(a.requestedModel),thinkingLevel:identifier(a.thinkingLevel),
 actorUid:identifier(a.actorUid),teacherUid:identifier(a.teacherUid),classId:identifier(a.classId),attribution:identifier(a.attribution),
 dayUtc:safeText(a.day,10),startedAtUtc:iso(a.startedAt),startedAtEpochMs:millis(a.startedAt),settledAtUtc:iso(a.settledAt),finishedAtUtc:iso(a.finishedAt),observedAtUtc:iso(observedAt),latencyMs:number(a.latencyMs),
 attemptStatus:identifier(a.status),generationStatus:identifier(g?.status),failureCode:identifier(a.failureCode),costBasis:identifier(a.basis),costKnown:known,costMicroUsd:known?a.costMicroUsd:null,costUsd:known?a.costMicroUsd/1e6:null,currency:'USD',invoiceConfirmed:false,reservedCeilingMicroUsd:integer(a.ceilingMicroUsd),
 pricingVersion:identifier(a.pricingVersion),priceSource:typeof a.source==='string'&&Object.values(SOURCES).includes(a.source)?a.source:null,costReason:safeText(a.reason,500),providerRequestId:safeText(a.providerRequestId,180),reasoningTokens:integer(a.reasoningTokens),
 usageFlags:Array.isArray(a.usageFlags)?JSON.stringify(a.usageFlags.filter(flag=>typeof flag==='string'&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(flag)).slice(0,30)):null,
 };
 for(const unit of Object.keys(USAGE_UNITS))row['usage_'+unit]=number(a.usage?.[unit]);
 for(const unit of rateUnits)row['rate_'+unit]=number(a.rateSnapshot?.[unit]);
 return row;
}
export function exportGeneration(id,g) {
 return {generationId:id,feature:identifier(g?.feature),actorUid:identifier(g?.actorUid),teacherUid:identifier(g?.teacherUid),classId:identifier(g?.classId),attribution:identifier(g?.attribution),operationId:identifier(g?.operationId),status:identifier(g?.status),startedAtUtc:iso(g?.startedAt),finishedAtUtc:iso(g?.finishedAt),updatedAtUtc:iso(g?.updatedAt),recordAvailable:!!g};
}
// Authorization is performed by costAdmin before this helper is reached. Never
// return raw documents: every exported field is explicitly listed above.
export async function costExportPage(db,data={},now=Date.now()) {
 const {start,end}=validateCostDates(data,now,{maxDays:Infinity}),cursor=data.cursor;
 if(cursor!=null&&(!cursor||typeof cursor!=='object'||Array.isArray(cursor)||cursor.start!==start||cursor.end!==end||typeof cursor.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(cursor.day)||cursor.day<start||cursor.day>end||!validId(cursor.id)||!Number.isSafeInteger(cursor.asOf)||cursor.asOf<0||cursor.asOf>now||!Number.isSafeInteger(cursor.readSeconds)||cursor.readSeconds<0||!Number.isSafeInteger(cursor.readNanos)||cursor.readNanos<0||cursor.readNanos>=1e9||cursor.readNanos%1000!==0))throw new HttpsError('invalid-argument','The export cursor is invalid. Start the download again.');
 // Firestore ReadOnly.readTime supports the past hour without requiring PITR.
 // https://docs.cloud.google.com/firestore/docs/reference/rest/v1/TransactionOptions
 // Pin every page and linked generation to the same server-provided timestamp.
 const readTime=cursor?new Timestamp(cursor.readSeconds,cursor.readNanos):(await db.doc('aiCostSettings/control').get()).readTime;
 if(!readTime||typeof readTime.toMillis!=='function')throw new HttpsError('unavailable','The export snapshot could not be established. Try again.');
 const asOf=Math.floor(readTime.toMillis());
 if(cursor&&asOf!==cursor.asOf)throw new HttpsError('invalid-argument','The export snapshot is invalid. Start the download again.');
 if(now-asOf>55*60*1000)throw new HttpsError('failed-precondition','This export snapshot expired. Restart the download, or select a shorter range. No partial file was downloaded.');
 let query=db.collection('aiCostAttempts').where('day','>=',start).where('day','<=',end).orderBy('day').orderBy(FieldPath.documentId());
 if(cursor)query=query.startAfter(cursor.day,cursor.id);
 const {page,more,selected,ids,generations}=await db.runTransaction(async tx=>{
  const snapshot=await tx.get(query.limit(EXPORT_PAGE_SIZE+1)),page=snapshot.docs.slice(0,EXPORT_PAGE_SIZE),more=snapshot.docs.length>EXPORT_PAGE_SIZE;
  const selected=page.map(d=>({id:d.id,data:d.data()}));
  const ids=[...new Set(selected.map(({data:a})=>a.generationId).filter(validId))],generations=new Map();
  for(let i=0;i<ids.length;i+=100){const docs=await tx.getAll(...ids.slice(i,i+100).map(id=>db.doc('aiCostGenerations/'+id)));for(const doc of docs)if(doc.exists)generations.set(doc.id,doc.data());}
  return {page,more,selected,ids,generations};
 },{readOnly:true,readTime});
 const last=page.at(-1),nextCursor=more?{start,end,asOf,readSeconds:readTime.seconds,readNanos:readTime.nanoseconds,day:last.data().day,id:last.id}:null;
 return {schemaVersion:EXPORT_SCHEMA_VERSION,start,end,asOf,observedAt:now,records:selected.map(({id,data:a})=>exportAttempt(id,a,generations.get(a.generationId),now)),generations:ids.map(id=>exportGeneration(id,generations.get(id))),nextCursor,scannedCount:page.length,
 ...(!cursor?{columns:EXPORT_COLUMNS,generationColumns:GENERATION_COLUMNS,catalogues:{features:AI_FEATURES,actions:AI_ACTIONS.map(a=>({id:a.id,label:a.label,group:a.group,modality:a.modality,defaultModel:a.defaultModel})),models:Object.entries(ALL_MODELS).map(([id,m])=>({id,label:m.label,provider:m.provider,family:m.family,modality:m.modality})),pricingVersion:PRICING_VERSION,rates:RATE_CARD,sources:SOURCES}}:{}),
 };
}
