import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {unzipSync,strFromU8} from 'fflate';
import {buildCostWorkbook,createAiCostDownload,newExportSummary,accumulateExport} from '../../src/lib/aiCostExport.ts';
import {EXPORT_COLUMNS,GENERATION_COLUMNS,exportAttempt,exportGeneration} from '../../functions/costs/export.js';
const asOf=Date.parse('2026-12-06T08:00:00Z');
const meta={schemaVersion:'test-1',start:'1970-01-01',end:'2026-12-06',asOf,columns:EXPORT_COLUMNS,generationColumns:GENERATION_COLUMNS,catalogues:{features:[{id:'song',label:'Song'}],actions:[{id:'song_lyrics',label:'Lyrics',group:'music',defaultModel:'gpt-6.2-sol'}],models:[{id:'gpt-6.2-sol',provider:'OpenAI',label:'GPT 6.2 Sol',family:'GPT',modality:'text'}],pricingVersion:'test-pricing',rates:{'gpt-6.2-sol':{provider:'openai',textInput:2,textOutput:10}},sources:{openai:'https://developers.openai.com/api/docs/pricing'}}};
const generation=exportGeneration('gen',{feature:'song',status:'failed',startedAt:asOf-1000});
const row=(n,unknown=false)=>exportAttempt('call-'+n,{generationId:'gen',feature:'song',provider:'openai',model:'gpt-6.2-sol',day:'2026-12-05',startedAt:asOf-500,status:'success',costMicroUsd:unknown?null:100+n,basis:unknown?'unknown':'provider_usage',usage:{textInput:10,textOutput:20},reasoningTokens:5,providerRequestId:'=HYPERLINK("https://invalid.example","text")'},{status:'failed'},asOf);
const load=async bytes=>{const book=new ExcelJS.Workbook();await book.xlsx.load(bytes);return book;};
const sheetRows=sheet=>{const keys=sheet.getRow(1).values.slice(1);return Array.from({length:sheet.rowCount-1},(_,i)=>Object.fromEntries(keys.map((key,j)=>[key,sheet.getRow(i+2).getCell(j+1).value])));};

test('real XLSX round trip preserves numbers, unknown values, safe text and analysis sheets',async()=>{
 const calls=[row(1),row(2,true)],summary=newExportSummary();accumulateExport(summary,calls);
 const bytes=await buildCostWorkbook(meta,calls,[generation],summary);assert.equal(bytes[0],80);assert.equal(bytes[1],75);
 const book=await load(bytes),rows=sheetRows(book.getWorksheet('Calls'));
 assert.equal(rows.length,2);assert.equal(rows[0].costMicroUsd,101);assert.equal(rows[0].costUsd,.000101);assert.equal(rows[1].costMicroUsd,'unknown');assert.equal(rows[1].costKnown,false);assert.equal(rows[0].action,'unknown');assert.equal(rows[0].reasoningTokens,5);assert.equal(rows[0].usage_textOutput,20);
 assert.equal(typeof rows[0].providerRequestId,'string');assert.match(rows[0].providerRequestId,/^=HYPERLINK/);
 const requestColumn=EXPORT_COLUMNS.findIndex(c=>c.key==='providerRequestId')+1;assert.equal(book.getWorksheet('Calls').getRow(2).getCell(requestColumn).type,ExcelJS.ValueType.String);
 for(const name of ['Read me','Summary','Data dictionary','Generations','Usage units','Feature catalogue','Action catalogue','Model catalogue','Current rates'])assert.ok(book.getWorksheet(name));
 const totals=sheetRows(book.getWorksheet('Summary')).find(r=>r.dimension==='Provider');assert.equal(totals.calls,2);assert.equal(totals.unknownCalls,1);assert.equal(totals.failedGenerationsWithProviderSuccess,2);
 assert.equal(sheetRows(book.getWorksheet('Generations'))[0].status,'failed');
});

test('worksheet partitions repeat headers and preserve every row before Excel limits',async()=>{
 const calls=[row(1),row(2),row(3)],summary=newExportSummary();accumulateExport(summary,calls);
 const book=await load(await buildCostWorkbook(meta,calls,[generation],summary,{maxRows:2}));
 assert.deepEqual([...sheetRows(book.getWorksheet('Calls 1')),...sheetRows(book.getWorksheet('Calls 2'))].map(r=>r.attemptId),['call-1','call-2','call-3']);
 assert.deepEqual(book.getWorksheet('Calls 1').getRow(1).values,book.getWorksheet('Calls 2').getRow(1).values);
});

function fetcher(pages){let index=0;return async request=>{assert.equal(request.action,'export');if(index)assert.equal(request.cursor.id,'cursor-'+index);const records=pages[index],next=index+1<pages.length?{start:meta.start,end:meta.end,asOf,readSeconds:asOf/1000,readNanos:0,day:'2026-12-05',id:'cursor-'+(index+1)}:null;return {...(index++===0?meta:{schemaVersion:meta.schemaVersion,start:meta.start,end:meta.end,asOf}),observedAt:asOf,records,generations:[generation],scannedCount:records.length,nextCursor:next};};}

test('complete paginated export downloads one XLSX or all bounded XLSX parts with a complete summary',async()=>{
 const single=await createAiCostDownload(fetcher([[row(1)]]),meta);assert.match(single.name,/\.xlsx$/);assert.equal(single.calls,1);assert.equal(sheetRows((await load(single.bytes)).getWorksheet('Calls')).length,1);
 const file=await createAiCostDownload(fetcher([[row(1),row(2)],[row(3),row(4)],[row(5,true)]]),{...meta,partSize:2});
 assert.match(file.name,/\.zip$/);assert.equal(file.calls,5);assert.equal(file.parts,3);
 const zip=unzipSync(file.bytes),parts=Object.keys(zip).filter(k=>/part-\d+\.xlsx$/.test(k)).sort();assert.equal(parts.length,3);
 const ids=[];for(const part of parts)ids.push(...sheetRows((await load(zip[part])).getWorksheet('Calls')).map(r=>r.attemptId));assert.deepEqual(ids,['call-1','call-2','call-3','call-4','call-5']);
 const totals=sheetRows((await load(zip['Summary.xlsx'])).getWorksheet('Summary')).find(r=>r.dimension==='Provider');assert.equal(totals.calls,5);assert.equal(totals.unknownCalls,1);assert.equal(totals.calculatedMicroUsd,410);assert.match(strFromU8(zip['README.txt']),/Provider calls: 5/);
});

test('failed, cancelled, repeated or inconsistent pages never return a partial download',async()=>{
 const controller=new AbortController();controller.abort();await assert.rejects(createAiCostDownload(fetcher([[row(1)]]),{...meta,signal:controller.signal}),{name:'AbortError'});
 let n=0;await assert.rejects(createAiCostDownload(async req=>{if(n++===1)throw Error('offline');return fetcher([[row(1)],[row(2)]])(req);},meta),/offline/);
 const page={...meta,records:[row(1)],generations:[generation],scannedCount:1,nextCursor:{start:meta.start,end:meta.end,asOf,readSeconds:asOf/1000,readNanos:0,day:'2026-12-05',id:'repeat'}};
 await assert.rejects(createAiCostDownload(async()=>page,meta),/did not advance/);
 n=0;await assert.rejects(createAiCostDownload(async()=>({...page,asOf:n++?asOf+1:asOf}),meta),/changed while downloading/);
});
