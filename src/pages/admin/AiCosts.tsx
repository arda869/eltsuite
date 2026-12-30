import { DateField } from '../../components/DateField';
import {useEffect,useRef,useState} from 'react';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {app} from '../../lib/firebase';
import './ai-costs.css';
import { Chevron } from '../../components/Chevron';
import { usePhone } from '../../lib/useMedia';
import { Select } from '../../components/Select';
import { MoreButton } from '../../components/MoreButton';
import { PageHead, Setting, Switch, plural } from './ui';
type Settings={proposed:Record<string,number>;version:number;dailyGlobalMicroUsd:number;dailyTeacherMicroUsd:number;paused:boolean};
type Feature={id:string;label:string;internal?:boolean;generations:number;success:number;failed:number;pending:number;unknown:number;totalMicroUsd:number;averageMicroUsd:number|null;maxMicroUsd:number|null;p95MicroUsd:number|null;recommendedCredits:number|null;profitMicroUsd:number|null;margin:number|null;alert:string};
type Bucket={costMicroUsd:number;unknown:number;attempts:number};
type Report={features:Feature[];provider:Record<string,Bucket>;date:Record<string,Bucket>;model?:Record<string,Bucket>;action?:Record<string,Bucket>;settings:Settings;calculatedMicroUsd:number;estimatedMicroUsd:number;unknownAttempts:number;generations:number;attempts:number;pricingVersion:string;sources:Record<string,string>;records:{id:string;feature:string;model:string;provider:string;actorUid:string;teacherUid:string|null;attribution:string;basis:string;status:string;costMicroUsd:number|null;usage:Record<string,number>}[]};
const request=async<T,>(data:unknown)=>(await httpsCallable<unknown,T>(getFunctions(app,'us-central1'),'adminAiCosts')(data)).data;
const today=()=>new Date().toISOString().slice(0,10);
const back=(n:number)=>new Date(Date.now()-n*864e5).toISOString().slice(0,10);
const money=(n:number)=>n>0&&n<10000?'Under $0.01':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2}).format(n/1e6);
const day=(d:string)=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long'});
const daysBetween=(a:string,b:string)=>{const out:string[]=[];for(let t=Date.parse(a+'T12:00:00Z');t<=Date.parse(b+'T12:00:00Z')&&out.length<100;t+=864e5)out.push(new Date(t).toISOString().slice(0,10));return out;};
const SPANS:{v:string;label:string;words:string;of:()=>[string,string]}[]=[
 {v:'7',label:'Last 7 days',words:'in the last 7 days',of:()=>[back(6),today()]},
 {v:'30',label:'Last 30 days',words:'in the last 30 days',of:()=>[back(29),today()]},
 {v:'90',label:'Last 90 days',words:'in the last 90 days',of:()=>[back(89),today()]},
];
export function AiCosts(){
 const [start,setStart]=useState(new Date(Date.now()-29*86400000).toISOString().slice(0,10)),[end,setEnd]=useState(today),[report,setReport]=useState<Report|null>(null),[settings,setSettings]=useState<Settings|null>(null),[inputs,setInputs]=useState<Record<string,string>>({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState('');
 const [exporting,setExporting]=useState(false),[exportProgress,setExportProgress]=useState('');
 const [own,setOwn]=useState(false);
 const exportController=useRef<AbortController|null>(null);
 async function download(allHistory=false){
  if(exporting)return;const controller=new AbortController();exportController.current=controller;setExporting(true);setError('');setNote('');
  const range={start:allHistory?'1970-01-01':start,end:allHistory?today():end};
  try{const {createAiCostDownload,saveAiCostDownload}=await import('../../lib/aiCostExport');const file=await createAiCostDownload(data=>request(data),{...range,signal:controller.signal,onProgress:setExportProgress});saveAiCostDownload(file);setNote(`Downloaded all ${file.calls.toLocaleString()} provider calls from ${range.start} to ${range.end} UTC${file.parts>1?` in ${file.parts} Excel parts with a complete summary`:''}.`);}
  catch(e){if(e instanceof Error&&e.name==='AbortError')setNote('Export cancelled. No partial file was downloaded.');else setError(e instanceof Error?e.message:'We couldn’t export all the data.');}
  finally{setExporting(false);setExportProgress('');exportController.current=null;}
 }
 async function load(from=start,to=end){setBusy(true);setError('');setNote('');try{const r=await request<Report>({action:'report',start:from,end:to});setReport(r);setSettings(r.settings);setInputs(Object.fromEntries(Object.entries(r.settings.proposed).filter(([k])=>r.features.some(f=>f.id===k&&!f.internal)).map(([k,v])=>[k,String(v)])));}catch(e){setError(e instanceof Error?e.message:'We couldn’t load the costs.');}finally{setBusy(false);}}
 useEffect(()=>{void load();return()=>exportController.current?.abort();},[]);
 const invalid=Object.values(inputs).some(v=>v!==''&&(!/^\d+$/.test(v)||Number(v)>1000000));
 async function save(){if(!settings||!report||invalid)return;setBusy(true);setError('');try{const proposed=Object.fromEntries(Object.entries(inputs).filter(([k,v])=>v!==''&&report.features.some(f=>f.id===k&&!f.internal)).map(([k,v])=>[k,Number(v)]));const r=await request<{settings:Settings}>({...settings,proposed,action:'save'});setSettings(r.settings);setNote('Your changes are saved.');}catch(e){setError(e instanceof Error?e.message:'We couldn’t save your changes. Check your connection and try again.');}finally{setBusy(false);}}
 const span = SPANS.find((x) => x.of()[0] === start && x.of()[1] === end);
 const choose = (v: string) => { const x = SPANS.find((y) => y.v === v); if (x) { const [a, b] = x.of(); setStart(a); setEnd(b); setOwn(false); void load(a, b); } else setOwn(true); };
 const total = (report?.calculatedMicroUsd ?? 0) + (report?.estimatedMicroUsd ?? 0);
 const used = report?.features.filter((f) => f.generations > 0).sort((x, y) => y.totalMicroUsd - x.totalMicroUsd) ?? [], unused = report?.features.filter((f) => !f.generations) ?? [];
 const most = used[0], when = own || !span ? `from ${day(start)} to ${day(end)}` : span.words;
 const phone = usePhone(), [bar, setBar] = useState('');
 const days = report ? daysBetween(start, end).map((d) => ({ d, n: report.date[d]?.costMicroUsd ?? 0 })) : [], top = Math.max(1, ...days.map((d) => d.n));
 const breakdowns = report ? ([['Provider', report.provider], ['Model', report.model ?? {}], ['Kind of request', report.action ?? {}]] as const) : [];
 return <section className="ai-costs hq-page"><PageHead title="AI costs" lede="What we pay the AI providers. Teachers don’t pay for AI." actions={<>
   <Select value={own || !span ? 'own' : span.v} options={[...SPANS.map((x) => ({ v: x.v, label: x.label })), { v: 'own', label: 'Choose the dates' }]} onChange={choose} label="Dates" />
   <MoreButton label="More for AI costs" items={() => [{ label: 'Download these dates for Excel', icon: 'export', disabled: exporting, onClick: () => void download() }, { label: 'Download everything for Excel', disabled: exporting, onClick: () => void download(true) }]} />
 </>} />
 {(own || !span) && <form className="cost-dates" onSubmit={(e) => { e.preventDefault(); void load(); }}><label>From<DateField label="From" quick="today" required value={start} onChange={setStart} /></label><label>To<DateField label="To" quick="today" required value={end} onChange={setEnd} /></label><button className="btn" disabled={busy}>{busy ? 'One moment…' : 'Show'}</button></form>}
 {exporting && <p role="status" className="cost-line"><span>{exportProgress || 'Making the file…'}</span><button type="button" className="btn small-btn" onClick={() => exportController.current?.abort()}>Stop</button></p>}
 {error && <p role="alert" className="cost-error">{error}</p>}{note && <p role="status" className="cost-line">{note}</p>}
 {!report && !error && <p role="status">One moment…</p>}
 {report && settings && <>
  <section className="hq-panel cost-sum">
   <p className="cost-say">{total || report.attempts ? <>AI cost <b>{money(total)}</b> {when}.{most && used.length > 1 ? ` ${most.label} cost the most.` : ''}</> : <>Nothing was spent on AI {when}.</>}</p>
   {report.unknownAttempts > 0 && <p className="hint">{plural(report.unknownAttempts, 'request')} had no price, so the real cost is a little higher.</p>}
   {report.attempts > 0 && days.length > 1 && <div className="cost-days" role="img" aria-label={`Cost for each day. The highest was ${money(top)}.`}>{days.map((x) => <span key={x.d} data-tip={`${day(x.d)}: ${money(x.n)}`} onClick={phone ? () => setBar(x.d) : undefined}><i style={{ height: `${x.n ? Math.max(4, (x.n / top) * 100) : 0}%` }} /></span>)}</div>}
   {report.attempts > 0 && days.length > 1 && <div className="cost-ends"><span>{day(days[0].d)}</span><span>{day(days[days.length - 1].d)}</span></div>}
   {phone && days.some((x) => x.d === bar) && <p className="hint" role="status">{day(bar)}: {money(days.find((x) => x.d === bar)!.n)}</p>}
  </section>
  {used.length > 0 && <div className="hq-table-wrap cost-table"><table className="hq-table"><thead><tr><th>What it was for</th><th>Times used</th><th>Each time</th><th>Cost</th><th><span className="hq-sr">Share of the cost</span></th></tr></thead><tbody>
   {used.map((f) => <tr key={f.id} className="still"><td data-label="What it was for"><span className="ic-t">{f.label}</span>{f.internal && <span className="ic-s">Used by the ELT Suite team</span>}</td><td data-label="Times used"><span className="ic-t">{f.generations}</span>{f.failed > 0 && <span className="ic-s">{f.failed} didn’t work</span>}</td><td data-label="Each time">{f.averageMicroUsd === null ? '' : money(f.averageMicroUsd)}</td><td data-label="Cost"><b>{money(f.totalMicroUsd)}</b></td><td className="cost-share" data-label=""><i style={{ width: `${total ? Math.max(1, (f.totalMicroUsd / total) * 100) : 0}%` }} /></td></tr>)}
  </tbody></table></div>}
  {unused.length > 0 && <p className="hint">Not used {when}: {new Intl.ListFormat('en-GB').format(unused.map((f) => f.label.toLowerCase().replace(/\bai\b/g, 'AI')))}.</p>}
  <div className="cost-folds">
   <details><summary><span>Spending limits</span><span>{settings.paused ? 'AI is paused' : `$${(settings.dailyGlobalMicroUsd / 1e6).toLocaleString('en-GB')} a day in all, $${(settings.dailyTeacherMicroUsd / 1e6).toLocaleString('en-GB')} for one teacher`}</span><Chevron /></summary><div>
    <Setting title="For everyone together, each day" about="AI stops for the day when this is reached."><span className="cost-usd">$<input className="hq-in" type="number" min="1" max="1000000" aria-label="Daily limit for everyone, in dollars" value={settings.dailyGlobalMicroUsd / 1e6} onChange={(e) => setSettings({ ...settings, dailyGlobalMicroUsd: Number(e.target.value) * 1e6 })} /></span></Setting>
    <Setting title="For one teacher, each day"><span className="cost-usd">$<input className="hq-in" type="number" min="1" max="1000000" aria-label="Daily limit for one teacher, in dollars" value={settings.dailyTeacherMicroUsd / 1e6} onChange={(e) => setSettings({ ...settings, dailyTeacherMicroUsd: Number(e.target.value) * 1e6 })} /></span></Setting>
    <Setting title="Pause AI for everyone" about="Nobody can start anything new. What teachers have made stays."><Switch on={settings.paused} onChange={(v) => setSettings({ ...settings, paused: v })} label="Pause AI for everyone" /></Setting>
    <div className="cost-save"><button className="btn primary" disabled={busy || invalid} onClick={() => void save()}>Save the limits</button></div>
   </div></details>
   <details><summary><span>Prices in AI credits</span><span>A plan for later. Nobody pays yet.</span><Chevron /></summary><div>
    <p>100 credits are $1. The suggested price covers the most one use has cost, with a quarter of the price going to the provider.</p>
    <table className="hq-table cost-prices"><thead><tr><th>Feature</th><th>Most it cost</th><th>Suggested</th><th>Your price</th></tr></thead><tbody>{report.features.filter((f) => !f.internal).sort((x, y) => y.generations - x.generations).map((f) => <tr key={f.id} className="still"><td data-label="Feature">{f.label}</td><td data-label="Most it cost">{f.maxMicroUsd === null ? <span className="ic-s">Not used yet</span> : money(f.maxMicroUsd)}</td><td data-label="Suggested">{f.recommendedCredits ?? ''}</td><td data-label="Your price"><input className="hq-in" type="text" inputMode="numeric" aria-label={'Your price in credits: ' + f.label} value={inputs[f.id] ?? ''} onChange={(e) => setInputs({ ...inputs, [f.id]: e.target.value.trim() })} /></td></tr>)}</tbody></table>
    {invalid && <p role="alert">Use whole numbers from 0 to 1,000,000, or leave it empty.</p>}
    <div className="cost-save"><button className="btn primary" disabled={busy || invalid} onClick={() => void save()}>Save the prices</button></div>
   </div></details>
   <details><summary><span>By provider and model</span><span>{Object.keys(report.provider).length ? plural(Object.keys(report.provider).length, 'provider') : ''}</span><Chevron /></summary><div className="cost-three">{breakdowns.map(([title, rows]) => <section key={title}><h3>{title}</h3><ul>{Object.entries(rows).sort(([, x], [, y]) => y.costMicroUsd - x.costMicroUsd).map(([k, v]) => <li key={k}><span>{k}</span><span>{money(v.costMicroUsd)}</span></li>)}</ul></section>)}</div></details>
   <details><summary><span>The last 100 requests</span><span /><Chevron /></summary><div className="cost-scroll"><table className="hq-table"><thead><tr>{['Feature', 'Model', 'Result', 'Cost'].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{report.records.map((r) => <tr key={r.id} className="still"><td>{report.features.find((f) => f.id === r.feature)?.label ?? r.feature}</td><td>{r.model}<span className="ic-s">{r.provider}</span></td><td>{r.status === 'success' ? 'Worked' : r.status}</td><td>{r.costMicroUsd === null ? 'No price' : money(r.costMicroUsd)}</td></tr>)}</tbody></table></div></details>
   <details><summary><span>How costs are calculated</span><span /><Chevron /></summary><div>
    <p>Each request’s use is multiplied by the provider’s published price. The total doesn’t include discounts or tax. Songs and speech are partly estimated from their length. Days run from midnight to midnight UTC.</p>
    <p className="hint">Prices from {report.pricingVersion}: {Object.entries(report.sources).map(([k, v], i) => <span key={k}>{i ? ', ' : ''}<a href={v} target="_blank" rel="noreferrer">{k}<span className="hq-sr"> (opens in a new tab)</span></a></span>)}.</p>
   </div></details>
  </div>
 </>}
 </section>;
}
