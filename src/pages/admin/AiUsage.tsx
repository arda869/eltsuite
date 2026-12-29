import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from '../../lib/firebase';
import { ask } from '../../lib/ask';
import { Select } from '../../components/Select';
import { Panel } from './ui';
import { TeacherAiWeek, ownMicro, ownText, type TeacherWeek } from './AiWeek';
import './ai-usage.css';
type Person = { uid:string; name:string; email:string; role:string };
type Feature = { id:string; label:string; defaultLimit:number };
type Release='live'|'testing'|'off';
type Releases={features:Feature[];states:Record<string,Release>;version:number};
type Settings = { features:Feature[]; limits:Record<string,number|null>; testingAccess:string[]; counts:Record<string,number>; version:number; day:string; isAdmin:boolean; week?:TeacherWeek };
const request=async(data:Record<string,unknown>)=>(await httpsCallable<Record<string,unknown>,Settings>(getFunctions(app,'us-central1'),'adminAiUsage')(data)).data;
const errorText=(e:unknown)=>e instanceof Error?e.message:'We couldn’t load the allowances. Try again.';
export function AiUsage({who=''}:{who?:string}) {
 const [people,setPeople]=useState<Person[]>([]),[uid,setUid]=useState(who),[settings,setSettings]=useState<Settings|null>(null);
 const [limits,setLimits]=useState<Record<string,number|null>>({}),[inputs,setInputs]=useState<Record<string,string>>({});
 const [testingAccess,setTestingAccess]=useState<string[]>([]),[releases,setReleases]=useState<Releases|null>(null);
 const [own,setOwn]=useState<string|null>(null),[loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[note,setNote]=useState(''),[reload,setReload]=useState(0);
 useEffect(()=>onSnapshot(collection(db,'users'),snapshot=>setPeople(snapshot.docs.map(d=>({uid:d.id,name:String(d.get('displayName')??''),email:String(d.get('email')??''),role:String(d.get('role')??'User')})).sort((a,b)=>(a.name||a.email||a.uid).localeCompare(b.name||b.email||b.uid))),()=>setError('We couldn’t load the user list. Refresh the page to try again.')),[]);
 useEffect(()=>{
  setSettings(null);setError('');setNote('');if(!uid)return;
  let cancelled=false;setLoading(true);
  request({action:'get',uid}).then(s=>{if(!cancelled){setSettings(s);setLimits(s.limits);setOwn(ownText(s.week));setTestingAccess(s.testingAccess??[]);setInputs(Object.fromEntries(Object.entries(s.limits).filter(([,v])=>v!==null).map(([k,v])=>[k,String(v)])));}}).catch(e=>{if(!cancelled)setError(errorText(e));}).finally(()=>{if(!cancelled)setLoading(false);});
  return()=>{cancelled=true;};
 },[uid,reload]);
 const dirty=settings!==null&&(JSON.stringify(limits)!==JSON.stringify(settings.limits)||JSON.stringify([...testingAccess].sort())!==JSON.stringify([...(settings.testingAccess??[])].sort())||own!==ownText(settings.week));
 // With the week on, a feature is only on or off for a teacher; how much they make is the week's.
 const weekly=settings?.week?.on===true;
 const invalid=settings?.features.some(f=>Object.hasOwn(limits,f.id)&&limits[f.id]!==null&&(!/^\d+$/.test(inputs[f.id]??'')||Number(inputs[f.id])>1000000))||ownMicro(own)===undefined;
 async function save() {
  if(!settings||saving||invalid)return;
  setSaving(true);setError('');setNote('');
  try {const s=await request({action:'save',uid,limits,testingAccess,version:settings.version,...(settings.week?{weeklyMicroUsd:ownMicro(own)}:{})});setSettings(s);setLimits(s.limits);setOwn(ownText(s.week));setTestingAccess(s.testingAccess??[]);setNote('These allowances apply from the next request.');}
  catch(e){setError(errorText(e));}finally{setSaving(false);}
 }
 return <><FeatureReleases onLoaded={setReleases}/><Panel title="AI allowances and testing access for each teacher">
  <p>{weekly?'Choose a teacher to see their week, give them an amount of their own, or turn a feature off for them. Super admins have no limits.':'Choose a teacher or learner and set how many times a day they can use each feature. Super admins have no limits.'}</p>
  <div className="ai-usage-user"><Select value={uid} options={[{v:'',label:'Choose a teacher',icon:'person'},...people.map(p=>({v:p.uid,label:p.name||p.email||p.uid,hint:[p.email,p.role].filter(Boolean).join(' · '),icon:'person'}))]} onChange={setUid} label="AI allowances for a teacher" search disabled={saving||dirty} /></div>
  {dirty&&<p className="hint">Save or discard your changes before choosing another teacher.</p>}
  {loading&&<p role="status">One moment…</p>}
  {error&&<p role="alert">{error} <button type="button" className="btn" onClick={()=>setReload(n=>n+1)} disabled={saving}>Reload allowances</button></p>}
  {settings&&<>
   {settings.week&&!settings.isAdmin&&<TeacherAiWeek week={settings.week} own={own} disabled={saving} onOwn={v=>{setOwn(v);setNote('');}}/>}
   {weekly?settings.isAdmin&&<p role="status">This teacher is a super admin and can use every AI feature without limits.</p>:<><p className="hint">Daily allowances reset at 00:00 UTC. Zero turns a feature off. Each attempt counts once, even if it fails after it starts. Opening saved results doesn’t count. Today: {settings.day}.</p>
   {settings.isAdmin?<p role="status">This teacher is a super admin and can use every AI feature without limits, including songs and videos.</p>:<p className="hint">Daily limits do not enable features the teacher can’t open. Lesson assistant and help requests also use the existing shared monthly service budgets.</p>}</>}
   <div className="ai-usage-list">{settings.features.map(f=>{
    const mode=!Object.hasOwn(limits,f.id)?'default':limits[f.id]===null?'unlimited':'custom';
    return <div className="ai-usage-row" key={f.id}>
     <div><strong>{f.label}</strong><span className="hint">{settings.counts[f.id]??0} used today{settings.isAdmin?' · Unlimited':''} · {releases?.states[f.id]??'live'}</span>{!settings.isAdmin&&releases?.states[f.id]==='testing'&&<label><input type="checkbox" aria-label={`${f.label} testing access`} disabled={saving} checked={testingAccess.includes(f.id)} onChange={e=>{setTestingAccess(old=>e.target.checked?[...old,f.id]:old.filter(id=>id!==f.id));setNote('');}}/>Let this teacher test this feature</label>}</div>
     {!settings.isAdmin&&weekly&&<div className="ai-usage-controls"><button type="button" role="switch" aria-checked={limits[f.id]!==0} aria-label={`${f.label} for this teacher`} className={'btn small-btn'+(limits[f.id]!==0?' primary':'')} disabled={saving} onClick={()=>{setNote('');setLimits(old=>{const next={...old};if(next[f.id]===0)delete next[f.id];else next[f.id]=0;return next;});setInputs(old=>({...old,[f.id]:'0'}));}}>{limits[f.id]!==0?'On':'Off'}</button></div>}
     {!settings.isAdmin&&!weekly&&<div className="ai-usage-controls"><Select label={`${f.label} allowance`} value={mode} options={[{v:'default',label:`Default (${f.defaultLimit}/day)`,icon:'timer'},{v:'custom',label:'Custom daily limit',icon:'edit'},{v:'unlimited',label:'Unlimited',icon:'check'}]} disabled={saving} onChange={v=>{setNote('');setLimits(old=>{const next={...old};if(v==='default')delete next[f.id];else next[f.id]=v==='unlimited'?null:f.defaultLimit;return next;});if(v==='custom')setInputs(old=>({...old,[f.id]:String(f.defaultLimit)}));}} />
      {mode==='custom'&&<label className="ai-usage-number">Uses per day<input className="hq-in" type="number" min="0" max="1000000" step="1" aria-label={`${f.label} uses per day`} value={inputs[f.id]??''} disabled={saving} onChange={e=>{const value=e.target.value;setInputs(old=>({...old,[f.id]:value}));setLimits(old=>({...old,[f.id]:/^\d+$/.test(value)?Number(value):-1}));setNote('');}} /></label>}
     </div>}
    </div>;
   })}</div>
   {!settings.isAdmin&&<div className="ai-usage-actions"><button type="button" className="btn primary" disabled={!dirty||saving||invalid} onClick={()=>void save()}>{saving?'One moment…':'Save AI allowances'}</button><button type="button" className="btn" disabled={!dirty||saving} onClick={()=>setReload(n=>n+1)}>Discard changes</button>{invalid&&<span role="alert">{weekly?'Write an amount from 0 to 1,000 dollars a week.':'Enter a whole number from 0 to 1,000,000 beside each custom allowance.'}</span>}</div>}
  </>}
  <p role="status">{note}</p>
 </Panel></>;
}

const STATES=[{v:'live',label:'Live'},{v:'testing',label:'Testing'},{v:'off',label:'Off'}];
// Each choice is kept as it is made, like every other switch in Super Admin; Off is asked about first.
function FeatureReleases({onLoaded}:{onLoaded:(r:Releases)=>void}){
 const [saved,setSaved]=useState<Releases|null>(null),[busy,setBusy]=useState(''),[error,setError]=useState('');
 const api=async(data:Record<string,unknown>)=>(await httpsCallable<Record<string,unknown>,Releases>(getFunctions(app,'us-central1'),'adminAiUsage')(data)).data;
 const take=(r:Releases)=>{setSaved(r);onLoaded(r);};
 const load=async()=>{setBusy('all');setError('');try{take(await api({action:'releaseGet'}));}catch(e){setError(errorText(e));}finally{setBusy('');}};
 useEffect(()=>{void load();},[]); // eslint-disable-line react-hooks/exhaustive-deps
 const change=async(f:Feature,state:Release)=>{
  if(!saved||busy||state===(saved.states[f.id]??'live'))return;
  if(state==='off'&&!(await ask(`Turn ${f.label} off? Teachers can’t use it until you turn it on again. What they’ve made with it stays.`,{ok:`Turn ${f.label} off`})))return;
  setBusy(f.id);setError('');
  try{take(await api({action:'releaseSave',states:{...saved.states,[f.id]:state},version:saved.version}));}
  catch(e){
   // It stays as it was. Someone else may have changed one: show how they are now.
   const now=await api({action:'releaseGet'}).catch(()=>null);if(now)take(now);
   setError(`We couldn’t change ${f.label}. ${now&&now.version!==saved.version?'Another super admin changed a feature at the same time. These are the current settings.':'Check your connection and try again.'}`);console.error(e);
  }finally{setBusy('');}
 };
 return <Panel title="AI feature releases"><p>Live: every teacher can use the feature. Testing: only the teachers you choose below. Off: nobody can make anything new, except super admins. What teachers have made stays. Changes apply straight away.</p>
  {!saved&&busy&&<p role="status">One moment…</p>}
  {error&&<p role="alert">{error} {!saved&&<button type="button" className="btn small-btn" disabled={!!busy} onClick={()=>void load()}>Try again</button>}</p>}
  {saved&&<div className="ai-usage-list"><div className="ai-release-row ai-release-head" aria-hidden="true"><span>Feature</span><span>Release state</span></div>{saved.features.map(f=><div className="ai-release-row" key={f.id}><strong>{f.label}</strong><Select label={`${f.label} release state`} value={saved.states[f.id]??'live'} options={STATES} disabled={!!busy} onChange={v=>void change(f,v as Release)}/></div>)}</div>}
 </Panel>;
}
