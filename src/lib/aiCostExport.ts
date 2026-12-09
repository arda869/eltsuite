export type ExportCell=string|number|boolean|null;
export type ExportRow=Record<string,ExportCell>;
export type ExportColumn={key:string;type:string;description:string};
export type ExportCursor={start:string;end:string;asOf:number;readSeconds:number;readNanos:number;day:string;id:string};
export type ExportCatalogues={features:Record<string,unknown>[];actions:Record<string,unknown>[];models:Record<string,unknown>[];pricingVersion:string;rates:Record<string,Record<string,unknown>>;sources:Record<string,string>};
export type ExportPage={schemaVersion:string;start:string;end:string;asOf:number;observedAt:number;records:ExportRow[];generations:ExportRow[];nextCursor:ExportCursor|null;scannedCount:number;columns?:ExportColumn[];generationColumns?:ExportColumn[];catalogues?:ExportCatalogues};
export type ExportMeta=Required<Pick<ExportPage,'schemaVersion'|'start'|'end'|'asOf'|'columns'|'generationColumns'|'catalogues'>>;
export type FetchExportPage=(data:{action:'export';start:string;end:string;cursor?:ExportCursor})=>Promise<ExportPage>;
type Bucket={dimension:string;value:string;calls:number;knownCalls:number;unknownCalls:number;calculatedMicroUsd:number;estimatedMicroUsd:number;failedCalls:number;pendingCalls:number;failedGenerationsWithProviderSuccess:number};
export type ExportSummary={calls:number;pages:number;scanned:number;generations:Set<string>;knownCalls:number;unknownCalls:number;calculatedMicroUsd:number;estimatedMicroUsd:number;missingAction:number;missingThinking:number;buckets:Map<string,Bucket>};
export const CALLS_PER_WORKBOOK=5000;
export const EXCEL_DATA_ROWS=1048575;
const unknown='unknown';
const asText=(value:ExportCell|undefined)=>typeof value==='string'?value:unknown;
const numeric=(value:ExportCell|undefined):value is number=>typeof value==='number'&&Number.isFinite(value);
export function newExportSummary():ExportSummary{return {calls:0,pages:0,scanned:0,generations:new Set(),knownCalls:0,unknownCalls:0,calculatedMicroUsd:0,estimatedMicroUsd:0,missingAction:0,missingThinking:0,buckets:new Map()};}
export function accumulateExport(summary:ExportSummary,rows:ExportRow[]) {
 for(const row of rows){
  summary.calls++;if(typeof row.generationId==='string')summary.generations.add(row.generationId);
  if(row.action===null||row.action===undefined)summary.missingAction++;if(row.thinkingLevel===null||row.thinkingLevel===undefined)summary.missingThinking++;
  const known=row.costKnown===true&&numeric(row.costMicroUsd)&&row.costMicroUsd>=0,cost=known?row.costMicroUsd as number:0,estimated=row.costBasis==='estimated_usage';
  if(known){summary.knownCalls++;if(estimated)summary.estimatedMicroUsd+=cost;else summary.calculatedMicroUsd+=cost;}else summary.unknownCalls++;
  for(const [dimension,value] of [['Provider',asText(row.provider)],['Model',asText(row.provider)+' / '+asText(row.model)],['Feature',asText(row.feature)],['Action',asText(row.action)],['Date UTC',asText(row.dayUtc)]]){
   const key=JSON.stringify([dimension,value]);let bucket=summary.buckets.get(key);
   if(!bucket){bucket={dimension,value,calls:0,knownCalls:0,unknownCalls:0,calculatedMicroUsd:0,estimatedMicroUsd:0,failedCalls:0,pendingCalls:0,failedGenerationsWithProviderSuccess:0};summary.buckets.set(key,bucket);}
   bucket.calls++;if(known){bucket.knownCalls++;if(estimated)bucket.estimatedMicroUsd+=cost;else bucket.calculatedMicroUsd+=cost;}else bucket.unknownCalls++;
   if(row.attemptStatus==='failed')bucket.failedCalls++;if(row.attemptStatus==='pending')bucket.pendingCalls++;
   if(row.attemptStatus==='success'&&row.generationStatus==='failed')bucket.failedGenerationsWithProviderSuccess++;
  }
 }
}
const summaryRows=(summary:ExportSummary)=>[...summary.buckets.values()].sort((a,b)=>a.dimension.localeCompare(b.dimension)||a.value.localeCompare(b.value)).map(row=>({...row,calculatedUsd:row.calculatedMicroUsd/1e6,estimatedUsd:row.estimatedMicroUsd/1e6,totalKnownUsd:(row.calculatedMicroUsd+row.estimatedMicroUsd)/1e6,currency:'USD'}));
const summaryColumns=['dimension','value','calls','knownCalls','unknownCalls','calculatedMicroUsd','estimatedMicroUsd','calculatedUsd','estimatedUsd','totalKnownUsd','currency','failedCalls','pendingCalls','failedGenerationsWithProviderSuccess'];

// Strings are assigned as strings, never interpreted as formulas or hyperlinks.
// Large tables split before Excel's row limit; every part repeats the header.
export async function buildCostWorkbook(meta:ExportMeta,calls:ExportRow[],generations:ExportRow[],summary:ExportSummary,{part=1,scope='Complete selected range',summaryOnly=false,maxRows=EXCEL_DATA_ROWS}:{part?:number;scope?:string;summaryOnly?:boolean;maxRows?:number}={}) {
 const {default:ExcelJS}=await import('exceljs');
 if(!Number.isSafeInteger(maxRows)||maxRows<1||maxRows>EXCEL_DATA_ROWS)throw Error('Invalid Excel row limit.');
 const book=new ExcelJS.Workbook();book.creator='ELT Suite';book.created=new Date();book.subject='AI provider cost ledger';
 const add=(name:string,keys:string[],rows:ExportRow[])=>{
  const count=Math.max(1,Math.ceil(rows.length/maxRows));
  for(let part=0;part<count;part++){
   const title=count>1?name.slice(0,25)+' '+(part+1):name;
   const sheet=book.addWorksheet(title,{views:[{state:'frozen',xSplit:1,ySplit:1}]});
   sheet.addRow(keys);sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF345A63'}};
   sheet.getRow(1).alignment={vertical:'middle',wrapText:true};sheet.getRow(1).height=30;
   for(const row of rows.slice(part*maxRows,(part+1)*maxRows))sheet.addRow(keys.map(key=>row[key]??unknown));
   sheet.autoFilter={from:{row:1,column:1},to:{row:Math.max(1,sheet.rowCount),column:keys.length}};
   sheet.columns.forEach((column,i)=>{column.width=Math.min(36,Math.max(16,keys[i].length+2));if(/Usd$/.test(keys[i]))column.numFmt='0.000000';});
  }
 };
 const info:ExportRow[]=[
  {item:'Dataset',value:'ELT Suite AI Cost Intelligence'},{item:'Schema version',value:meta.schemaVersion},{item:'Scope',value:scope},{item:'Workbook part',value:part},
  {item:'Filter start UTC (inclusive)',value:meta.start},{item:'Filter end UTC (inclusive)',value:meta.end},{item:'Export cutoff UTC',value:new Date(meta.asOf).toISOString()},
  {item:'Workbook created UTC',value:new Date().toISOString()},{item:'Call rows in this workbook',value:calls.length},{item:'Summary call rows',value:summary.calls},{item:'Linked distinct generations in summary',value:summary.generations.size},
  {item:'Known calculated USD',value:summary.calculatedMicroUsd/1e6},{item:'Known estimated USD',value:summary.estimatedMicroUsd/1e6},{item:'Unknown-cost calls',value:summary.unknownCalls},
  {item:'Missing historical action',value:summary.missingAction},{item:'Missing historical thinking',value:summary.missingThinking},{item:'API pages read',value:summary.pages},{item:'Database records scanned',value:summary.scanned},
  {item:'Completeness',value:'Every matching page is requested. This export is independent of the latest 100 display rows and the dashboard statistics limit. Calls created after the export snapshot are excluded.'},
  {item:'Snapshot semantics',value:'All provider-call pages and linked generation records are read at the same Firestore snapshot timestamp. Later calls and settlements are excluded. Snapshots expire after 55 minutes; an expired or failed export produces no partial download.'},
  {item:'Unknown values',value:'The literal unknown means not recorded, unavailable or not applicable. It is not zero. costKnown distinguishes unknown costs from a known zero charge. No historical action or thinking is inferred from current routes.'},
  {item:'Usage accounting',value:'Usage units use the provider billable categories. reasoningTokens is observational and may already be included in output; do not add it again. Character-cost units are not automatically billed characters.'},
  {item:'Money',value:'USD only. Costs are calculated or estimated, not invoice-confirmed. Published list prices exclude taxes, discounts and invoice adjustments. Unknown calls are excluded from totals.'},
  {item:'Generation outcomes',value:'attemptStatus is the provider call outcome. generationStatus is the application outcome. A billed successful provider call may still produce an unsuccessful application result.'},
  {item:'Joins and scope',value:'Calls.attemptId is unique. Join Calls.generationId to Generations.generationId. Generation metadata can repeat across workbook parts; deduplicate by generationId. Summaries count only calls in the selected dates, not full generation histories outside the dates.'},
  {item:'Partitioning',value:'Large downloads contain numbered XLSX files and one complete Summary workbook in a ZIP. Calls appear in exactly one part. Tables split before Excel row limits.'},
  {item:'Catalogues and rates',value:'Catalogues and Current rates are current server reference data. Per-call rate_* and pricingVersion fields record historical settlement rates. Do not apply current rates retrospectively.'},
  {item:'Privacy',value:'Contains private account and class identifiers for authorized admin analysis. No prompts, generated content, transcripts, keys, reasoning text or raw provider responses are exported.'},
 ];
 add('Read me',['item','value'],info);
 add('Summary',summaryColumns,summaryRows(summary));
 if(!summaryOnly){
  add('Calls',meta.columns.map(c=>c.key),calls);
  add('Generations',meta.generationColumns.map(c=>c.key),generations);
  const units:ExportRow[]=[];
  for(const call of calls)for(const column of meta.columns)if(column.key.startsWith('usage_')&&numeric(call[column.key]))units.push({attemptId:call.attemptId,generationId:call.generationId,provider:call.provider,model:call.model,unit:column.key.slice(6),quantity:call[column.key],costBasis:call.costBasis});
  add('Usage units',['attemptId','generationId','provider','model','unit','quantity','costBasis'],units);
 }
 const dictionary:ExportRow[]=[...meta.columns.map(c=>({sheet:'Calls',...c})),...meta.generationColumns.map(c=>({sheet:'Generations',...c})),
  ...summaryColumns.map(key=>({sheet:'Summary',key,type:/Usd|calls|Calls/.test(key)?'number':'text',description:key==='failedGenerationsWithProviderSuccess'?'Calls whose provider succeeded but linked application generation failed.':key==='value'?'Grouping key; unknown is retained as its own bucket.':key==='totalKnownUsd'?'Calculated plus estimated USD, excluding unknown costs.':'Selected call population; see Read me for scope and accounting definitions.'}))];
 add('Data dictionary',['sheet','key','type','description'],dictionary);
 const catalogue=(name:string,rows:Record<string,unknown>[],keys:string[])=>add(name,keys,rows.map(row=>Object.fromEntries(keys.map(key=>[key,typeof row[key]==='string'||typeof row[key]==='number'||typeof row[key]==='boolean'?row[key] as ExportCell:null]))));
 catalogue('Feature catalogue',meta.catalogues.features,['id','label','internal']);catalogue('Action catalogue',meta.catalogues.actions,['id','label','group','modality','defaultModel']);catalogue('Model catalogue',meta.catalogues.models,['id','label','provider','family','modality']);
 const rates:ExportRow[]=[];
 for(const [model,card] of Object.entries(meta.catalogues.rates))for(const [unit,value] of Object.entries(card))if(typeof value==='number')rates.push({model,provider:asText(card.provider as ExportCell),unit,rate:value,pricingVersion:meta.catalogues.pricingVersion,source:asText((card.source??meta.catalogues.sources[String(card.provider)]) as ExportCell),estimateReason:typeof card.estimateReason==='string'?card.estimateReason:null});
 add('Current rates',['model','provider','unit','rate','pricingVersion','source','estimateReason'],rates);
 return new Uint8Array(await book.xlsx.writeBuffer());
}

export async function createAiCostDownload(fetchPage:FetchExportPage,{start,end,onProgress,signal,partSize=CALLS_PER_WORKBOOK}:{start:string;end:string;onProgress?:(message:string)=>void;signal?:AbortSignal;partSize?:number}) {
 if(!Number.isSafeInteger(partSize)||partSize<1||partSize>CALLS_PER_WORKBOOK)throw Error('Invalid workbook part size.');
 const summary=newExportSummary(),files:Record<string,Uint8Array>={};let meta:ExportMeta|undefined,cursor:ExportCursor|undefined,part=0,calls:ExportRow[]=[];
 const generations=new Map<string,ExportRow>(),seenCursors=new Set<string>();
 const check=()=>{if(signal?.aborted)throw new DOMException('Export cancelled.','AbortError');};
 const writePart=async(final=false)=>{
  check();part++;onProgress?.(`Preparing Excel part ${part} · ${summary.calls.toLocaleString()} calls retrieved`);
  const local=newExportSummary();accumulateExport(local,calls);
  const ids=new Set(calls.map(row=>asText(row.generationId))),rows=[...ids].map(id=>generations.get(id)).filter((row):row is ExportRow=>!!row);
  const bytes=await buildCostWorkbook(meta!,calls,rows,part===1&&final?summary:local,{part,scope:part===1&&final?'Complete selected range':`Part ${part}: selected calls only. See Summary.xlsx for all records.`});
  files[`AI-costs-${start}-to-${end}-part-${String(part).padStart(4,'0')}.xlsx`]=bytes;
  calls=[];generations.clear();check();
 };
 do{
  check();onProgress?.(`Retrieving all calls · ${summary.calls.toLocaleString()} received`);
  const page=await fetchPage({action:'export',start,end,...(cursor?{cursor}:{})});check();
  if(page.start!==start||page.end!==end||!Array.isArray(page.records)||!Array.isArray(page.generations))throw Error('The export response is incomplete. No partial file was downloaded.');
  if(!meta){if(!page.columns||!page.generationColumns||!page.catalogues)throw Error('The export schema is missing. Start the download again.');meta={schemaVersion:page.schemaVersion,start,end,asOf:page.asOf,columns:page.columns,generationColumns:page.generationColumns,catalogues:page.catalogues};}
  if(page.schemaVersion!==meta.schemaVersion||page.asOf!==meta.asOf)throw Error('The export changed while downloading. Start again; no partial file was downloaded.');
  summary.pages++;summary.scanned+=page.scannedCount;accumulateExport(summary,page.records);calls.push(...page.records);
  for(const generation of page.generations)if(typeof generation.generationId==='string')generations.set(generation.generationId,generation);
  cursor=page.nextCursor??undefined;
  if(cursor){const key=JSON.stringify(cursor);if(seenCursors.has(key))throw Error('The export did not advance. No partial file was downloaded.');seenCursors.add(key);}
  if(calls.length>=partSize&&cursor)await writePart();
 }while(cursor);
 await writePart(true);check();
 const base=`AI-costs-${start}-to-${end}`;
 if(part===1)return {name:base+'.xlsx',bytes:Object.values(files)[0],type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',calls:summary.calls,parts:1};
 onProgress?.(`Preparing complete summary · ${summary.calls.toLocaleString()} calls`);
 files['Summary.xlsx']=await buildCostWorkbook(meta!,[],[],summary,{scope:'Complete selected range across all numbered parts',summaryOnly:true});check();
 const {zipSync,strToU8}=await import('fflate');
 files['README.txt']=strToU8(`ELT Suite AI Cost Intelligence\nUTC date range: ${start} to ${end}, inclusive\nProvider calls: ${summary.calls}\nData workbooks: ${part}\nAll requested pages completed. Calls appear in exactly one numbered part. Use Summary.xlsx for complete totals. Generation metadata may repeat across parts; deduplicate by generationId. Unknown means unavailable, not zero. No invoice reconciliation is connected. See each workbook's Read me and Data dictionary.\n`);
 return {name:base+'.zip',bytes:zipSync(files,{level:0}),type:'application/zip',calls:summary.calls,parts:part};
}
export function saveAiCostDownload(file:{name:string;bytes:Uint8Array;type:string}) {
 const blob=new Blob([file.bytes],{type:file.type}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
