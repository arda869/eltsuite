import {resolveImportPictures,type PicturePlan} from '../../functions/ai/import-pictures.js';
import {useEffect,useMemo,useState} from 'react';
import type {JSONContent} from '@tiptap/react';
import {Chevron} from '../components/Chevron';
import {TaskRenderer} from '../components/TaskRenderer';
import type {Responses} from '../lib/questions';
import {nativeTask} from '../../functions/ai/activities.js';
import {mergeKey,type AnswerKey} from '../lib/questions';
import {flattenTask,keyLines} from '../lib/worksheet';
const deferred=new Set(['collab','speakingPractice','pronunciation','survey','board','drawBoard','upload']);
const paragraph=(text:string):JSONContent=>({type:'paragraph',content:[{type:'text',text}]});
function sandbox(node:JSONContent):JSONContent {
 if(deferred.has(node.type??'')){
  const a=node.attrs??{},label=({collab:'Shared document',speakingPractice:'AI conversation',pronunciation:'Pronunciation',survey:'Survey',board:'Shared board',drawBoard:'Drawing board',upload:'File upload'} as Record<string,string>)[node.type!];
  const lines=[label,a.title,a.prompt,a.scenario,a.start?.content?.map((n:JSONContent)=>n.content?.map(t=>t.text??'').join('')).join('\n'),...(a.questions??[]).map((q:{prompt:string})=>q.prompt),'You can use this classroom tool once you’ve added the task.'].filter(Boolean);
  return {type:'blockquote',content:lines.map(x=>paragraph(String(x)))};
 }
 return {...node,...(node.content?{content:node.content.map(sandbox)}:{})};
}
export function ImportTaskPreview({task,index,classId,pictures=[],assetUrls={}}:{task:unknown;index:number;classId:string;pictures?:PicturePlan[];assetUrls?:Record<string,string>}){
 const [open,setOpen]=useState(true),[responses,setResponses]=useState<Responses>({}),[checked,setChecked]=useState(false);
 const native=useMemo(()=>{try{return {value:nativeTask(task,index,'preview'),error:''};}catch(e){return {value:null,error:e instanceof Error?e.message:'Fill in the task to see it here.'};}},[task,index]);
 // The key as it prints: the same lines as the answer key of the finished lesson.
 const key=useMemo(()=>{if(!native.value)return [];try{const {content,key,activities}=native.value;return keyLines(flattenTask({title:'',instructions:'',content:mergeKey(content,{...key,...Object.fromEntries(Object.entries(activities??{}).map(([id,node])=>[id,{kind:'activity' as const,node}]))} as AnswerKey)}).answers);}catch{return [];}},[native]);
 useEffect(()=>{setResponses({});setChecked(false);},[native]);
 return <><details className="mi-native-preview" open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary className="has-chevron"><Chevron side />Try it as a learner</summary>{open&&<>
  <p className="hint">Try the questions here. Your answers aren’t saved. Shared tools and uploads work once you’ve added the task.</p>
  {native.value?<><TaskRenderer content={sandbox(resolveImportPictures(native.value.content,pictures,assetUrls))} classId={classId} responses={responses} onChange={(id,value)=>{setResponses(old=>({...old,[id]:value}));setChecked(false);}} results={checked?native.value.key:undefined} selfId="import-preview" classmates={[{id:'preview-peer',name:'Preview classmate'}]} />
   <div className="mi-actions"><button type="button" className="btn" onClick={()=>setChecked(true)}>Check preview answers</button><button type="button" className="btn" onClick={()=>{setResponses({});setChecked(false);}}>Reset preview</button></div>
  </>:<p role="alert">{native.error}</p>}
 </>}</details>
 {native.value&&<section className="mi-key" aria-label="Answer key"><h4>Answer key</h4>{key.length?<ul>{key.map((a,i)=><li key={i}>{(a.label??(a.n?String(a.n):''))&&<b>{a.label??a.n}</b>} {a.text}</li>)}</ul>:<p>This task has no answers yet.</p>}</section>}</>;
}
