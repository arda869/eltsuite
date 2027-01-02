import { saidOr } from '../lib/saidOr';
import { NSelect } from '../components/Select';
import { AiButton } from '../components/AiMark';
import { AiNotice } from '../ai/kit';
import { useAiActivity } from '../components/AiActivity';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {doc,getDoc,setDoc,serverTimestamp} from 'firebase/firestore';
import {AiLive} from '../ai/live/AiLive';
import {liveCallable,useLiveAi,wasStopped} from '../ai/live/run';
import {suiteWork} from '../ai/live/words';
import {db} from '../lib/firebase';
import {useAuth} from '../lib/auth';
import {isProxyTab} from '../lib/proxy';
import {useEditorClass} from './context';
import {mediaDoc} from '../lib/media';
import type {DefData} from './Definition';
const levels=['Pre-A1','A1','A2','B1','B2','C1','C2'];
type Draft={data:DefData;translations:{language:string;text:string}[];needsContext:boolean;note:string;level:string;ageGroup:string;requestId:string;illustration?:{useful:boolean;prompt:string;alt:string;reason:string};picture?:{status:string;style:string;data?:string;error?:string}};
const call=liveCallable<Record<string,unknown>,Draft>('teachingDefinition',{timeout:510000});
/** Suggest with AI, beside the word. It fills in what is empty, in the boxes themselves, and says so in one line. */
export function DefinitionAI({word,head,context,existingImage='',onUse,onBusyChange}:{word:string;head:ReactNode;context:string;existingImage?:string;onUse:(update:(d:DefData)=>DefData)=>void;onBusyChange?:(busy:boolean)=>void}) {
 const {classId:editorClassId,lessonId:editorLessonId,taskContext,taskTitle}=useEditorClass();
 const classId=/^[\w-]{1,100}$/.test(editorClassId)?editorClassId:'';
 const lessonId=classId?editorLessonId:undefined;
 const {profile,user}=useAuth();
 const [level,setLevel]=useState('A2'),[classLevel,setClassLevel]=useState(''),[focus,setFocus]=useState(''),[working,setBusy]=useState(false),[error,setError]=useState(''),[made,setDraft]=useState<Draft|null>(null),[wrong,setWrong]=useState(false);
 // What the AI put in the boxes: Undo takes it out, another suggestion takes its place. What the teacher wrote stays.
 const filled=useRef<{data:DefData;image:string}>({data:{},image:''}),[done,setDone]=useState(false);
 const live=useLiveAi(),busy=working||live.showing,draft=live.showing?null:made;
 useAiActivity({active:busy,title:'Teaching definition',detail:'Preparing the definition and illustration…',error});
 const pictureOnly=useRef(false),request=useRef<Record<string,unknown>|null>(null);
 const alive=useRef(true),lock=useRef(false),run=useRef(0);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{run.current++;setDraft(null);setError('');setDone(false);setWrong(false);filled.current={data:{},image:''};},[word,classId,lessonId]);
 useEffect(()=>{let active=true;setClassLevel('');if(classId)void getDoc(doc(db,'classes',classId)).then(s=>{const v=s.get('level');if(active&&levels.includes(v))setClassLevel(v);}).catch(()=>{});return()=>{active=false;};},[classId]);
 async function suggest(retryPicture=false){
  if(lock.current||!word.trim())return;lock.current=true;pictureOnly.current=retryPicture;setBusy(true);onBusyChange?.(true);setError('');setWrong(false);if(!retryPicture)setDraft(null);const ticket=++run.current;
  try{
   const input=retryPicture&&request.current?{...request.current,action:'picture'}:{requestId:crypto.randomUUID(),word:word.trim(),classId,lessonId:lessonId||'',level:classLevel||level,context:[taskTitle,taskContext,context].filter(Boolean).join('\n').slice(0,4000),focus,hasImage:!!existingImage&&existingImage!==filled.current.image};
   if(!retryPicture)request.current=input;
   const result=(await live.run(call,input)).data;
   if(alive.current&&run.current===ticket)setDraft(result);
  }catch(e){if(alive.current&&run.current===ticket&&!wasStopped(e))setError(saidOr(e, 'We couldn’t write the definition. What you typed is still here.'));}
  finally{lock.current=false;if(alive.current){setBusy(false);onBusyChange?.(false);}}
 }
 const without=(old:DefData):DefData=>{
  const next={...old},was=filled.current.data as Record<string,unknown>,trans={...old.trans};
  for(const [k,v]of Object.entries(was))if(k!=='trans'&&(next as Record<string,unknown>)[k]===v)delete (next as Record<string,unknown>)[k];
  for(const [l,v]of Object.entries(filled.current.data.trans??{}))if(trans[l]===v)delete trans[l];
  return {...next,trans};
 };
 async function fill(from:Draft){
  let image='';
  try{
   if(from.picture?.status==='ready'&&from.picture.data&&user){
    const id='definition_'+from.requestId;
    await setDoc(mediaDoc(editorClassId||'user:'+user.uid,id),{data:from.picture.data,type:'image/jpeg',size:Math.floor(from.picture.data.length*3/4),aiGenerated:true,visualStyle:from.picture.style,createdAt:serverTimestamp()});image='media:'+id;
   }
  }catch{setError('The words are filled in, but we couldn’t save the picture.');}
  if(!alive.current)return;
  onUse(old=>{
   const next=without(old),mine:DefData={},trans={...next.trans},mineTrans:Record<string,string>={};
   const put=(k:string,v:string)=>{if(!String((next as Record<string,unknown>)[k]??'').trim()){(next as Record<string,unknown>)[k]=v;(mine as Record<string,unknown>)[k]=v;}};
   for(const [k,v]of Object.entries(from.data))if(typeof v==='string'&&v.trim())put(k,v);
   for(const t of from.translations)if(!trans[t.language]?.trim()){trans[t.language]=t.text;mineTrans[t.language]=t.text;}
   if(image&&!next.image){put('image',image);put('imageAlt',from.illustration?.alt||word);}
   filled.current={data:{...mine,trans:mineTrans},image};
   return {...next,...(Object.keys(trans).length?{trans}:{})};
  });
  setDone(true);
 }
 // Its answer goes straight into the boxes, once it has finished writing it out.
 const fillLatest=useRef(fill);fillLatest.current=fill;
 useEffect(()=>{if(draft&&!draft.needsContext)void fillLatest.current(draft);},[draft]);
 if(profile?.role!=='teacher'||isProxyTab())return <div className="def-head">{head}</div>;
 const picture=draft?.picture;
 const asks=wrong||!!draft?.needsContext;
 return <>
  <div className="def-head">{head}<AiButton type="button" className="btn small-btn" credits={1} uses={['definitions', 'designerImage']} disabled={busy||!word.trim()} onClick={()=>void suggest()}>{done?'Suggest again':'Suggest with AI'}</AiButton></div>
  {busy&&<AiLive live={live} {...suiteWork.definition} {...(pictureOnly.current?{title:'Making the picture…',expected:['pictures'],paged:false,detail:'Your definition is kept.'}:{})} classId={classId} className="is-small"/>}
  {error&&<AiNotice kind="error" action={()=>void suggest()} actionDisabled={busy||!word.trim()}>{error}</AiNotice>}
  {!busy&&(done||asks)&&<div className="def-ai-line" role="status">
   {done&&!asks&&<p>AI filled in the empty boxes. <button type="button" onClick={()=>{onUse(without);filled.current={data:{},image:''};setDone(false);setDraft(null);}}>Undo</button><button type="button" onClick={()=>setWrong(true)}>Wrong meaning?</button></p>}
   {asks&&<form onSubmit={event=>{event.preventDefault();void suggest();}}>
    <label><span>{draft?.needsContext?'This word has more than one meaning. Which one?':'Which meaning do you want?'}</span><input aria-label="Which meaning" value={focus} maxLength={1000} autoFocus placeholder="The side of a river, not the place for money" onChange={event=>setFocus(event.target.value)} onKeyDown={event=>event.stopPropagation()}/></label>
    {!classLevel&&<label><span>Level</span><NSelect aria-label="Definition learner level" value={level} onChange={event=>setLevel(event.target.value)}>{levels.map(v=><option key={v}>{v}</option>)}</NSelect></label>}
    <AiButton type="submit" className="btn small-btn" credits={1} uses={['definitions', 'designerImage']}>Suggest again</AiButton>
   </form>}
   {picture?.status==='failed'&&<p>{picture.error||'The picture didn’t finish.'} <button type="button" onClick={()=>void suggest(true)}>Try the picture again</button></p>}
   {['running','pending'].includes(picture?.status||'')&&<p>The picture isn’t ready yet. <button type="button" onClick={()=>void suggest(true)}>Check now</button></p>}
  </div>}
 </>;
}
