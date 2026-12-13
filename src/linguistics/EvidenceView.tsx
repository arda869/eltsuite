import { NSelect } from '../components/Select';
import {Concordance,concordanceRows} from './Concordance';
import {useState} from 'react';
import {TTBlock} from '../training/Training';
import {FAMILIES,type Packet} from './model';
export function EvidenceView({data,fields={},showCorpusControls=true}:{data:Packet;fields?:Record<string,string>;showCorpusControls?:boolean}){
 const [query,setQuery]=useState(fields.query||''),[compare,setCompare]=useState(fields.compare||''),[caseSensitive,setCase]=useState(false),[tag,setTag]=useState(''),[compareRaters,setCompareRaters]=useState(false);
 const table=(q:string)=><><Concordance rows={concordanceRows(data.evidence,q,caseSensitive)} caption={'Selected examples containing “'+q+'”'}/>{!concordanceRows(data.evidence,q,caseSensitive).length&&<p>No matches in the selected examples.</p>}</>;
 return <>
 {data.type==='corpus'&&<>
   <p className="ling-state">These are selected examples, not a balanced corpus. Counts describe this collection only.</p>
   {showCorpusControls&&<>
     <div className="ling-fields">
       <label>Find a word or phrase<input value={query} onChange={e=>setQuery(e.target.value)}/></label>
       <label>Compare with<input value={compare} onChange={e=>setCompare(e.target.value)}/></label>
     </div>
     <label><input type="checkbox" checked={caseSensitive} onChange={e=>setCase(e.target.checked)}/> Case sensitive</label>
   </>}
   {query&&table(query)}{compare&&table(compare)}
 </>}
 {data.type==='language-awareness'&&Object.keys(fields).length>0&&<TTBlock kind="analysis" title="Language awareness" mode="model" data={fields}/>}
 {data.type!=='language-awareness'&&FAMILIES.find(f=>f.id===data.type)?.fields.filter(([k])=>fields[k]).map(([k,label])=><section key={k}><h4>{label}</h4><p style={{whiteSpace:'pre-wrap'}}>{fields[k]}</p></section>)}
 {data.evidence.map(e=><article className="ling-evidence" key={e.id}><strong>{e.origin==='source'?'Sourced excerpt':e.origin==='ai'?'AI-created example — review required':e.origin==='learner'?'Consented learner evidence':'Teacher-supplied example'}</strong><blockquote>{e.text}</blockquote><p className="ling-source">{e.source}{e.location&&' · '+e.location}{e.date&&' · '+e.date}{e.licence&&' · '+e.licence} {e.url&&<a href={e.url} target="_blank" rel="noopener noreferrer">Open source</a>}</p>{e.context&&<p>{e.context}</p>}</article>)}
 {!!data.annotations.length&&<details open><summary>Annotation layers</summary><label><input type="checkbox" checked={compareRaters} onChange={e=>setCompareRaters(e.target.checked)}/> Compare reviewers</label>{compareRaters&&<div className="ling-scroll"><table className="ling-result"><caption>Interpretations by reviewer — differences need discussion</caption><thead><tr><th>Evidence span</th>{[...new Set(data.annotations.map(a=>a.rater||'Teacher'))].map(r=><th key={r}>{r}</th>)}</tr></thead><tbody>{[...new Set(data.annotations.map(a=>a.evidenceId+'|'+a.span))].map(key=><tr key={key}><th>{key.split('|').slice(1).join('|')}</th>{[...new Set(data.annotations.map(a=>a.rater||'Teacher'))].map(r=><td key={r}>{data.annotations.filter(a=>a.evidenceId+'|'+a.span===key&&(a.rater||'Teacher')===r).map(a=>a.tag+': '+a.note).join('; ')||'No annotation'}</td>)}</tr>)}</tbody></table></div>}<label className="ling-field">Show layer<NSelect value={tag} onChange={e=>setTag(e.target.value)}><option value="">All layers</option>{[...new Set(data.annotations.map(a=>a.tag))].map(t=><option key={t}>{t}</option>)}</NSelect></label><ul className="ling-annotations">{data.annotations.filter(a=>!tag||a.tag===tag).map(a=><li key={a.id}><b>{a.tag}</b> · “{a.span}”<p>{a.note}</p><small>{a.rater||'Teacher'} · {a.status}{a.origin==='ai'?' · AI suggestion':''}</small></li>)}</ul></details>}
 </>;
}
