import { Chevron } from '../components/Chevron';
import { WinCloseIcon, WinMinimiseIcon, WinRail, Window, CreditNote } from '../components/Window';
import { SourceRegionPicker, SourceTextPicker } from './SourceRegionPicker';
import './import-window.css';
import { teacherPanel } from '../ai/teacherPanel';
import { AiNotice } from '../ai/kit';
import { AiButton, AiMark } from '../components/AiMark';
import { useAiActivity } from '../components/AiActivity';
import {importPicturePlans} from '../../functions/ai/import-pictures.js';
import {ImportPictures,type PreparedPicture} from './ImportPictures';
import {useTrainingClass} from '../training/Training';
import {ImportTaskPreview} from './ImportTaskPreview';
import {ImportElementEditor} from './ImportElementEditor';
import {IMPORT_TYPE_BY_KIND,newImportElement,type ImportElement} from '../../functions/ai/import-types.js';
import { Fragment,useEffect,useRef,useState } from 'react';
import { AiLive, AiLiveLine } from '../ai/live/AiLive';
import { liveCallable, useLiveAi, wasStopped } from '../ai/live/run';
import { suiteWork, type Work } from '../ai/live/words';
import { UiIcon } from '../components/UiIcon';
import { ACCEPT,HOW_WE_READ,isAboutReading,readMaterialSafely,type MaterialSource } from './readSource';
import { combineMaterialSources } from './combineSource';
import { ScreenGrabButton } from './ScreenGrab';
import { PhonePanel, usePhonePictures } from './PhonePictures';
import { PictureCamera, type CameraNote } from '../camera/PictureCamera';
import {canJoin,joinInList,MOST_IMPORTED,splitInList,type Move} from '../../functions/ai/task-scope.js';
import './materials.css';
import { ask } from '../lib/ask';
type Value=string|number|boolean|null|Value[]|{[key:string]:Value};
export type Rebuilt={title:string;rationale:string;differentiation:string;recycling:string;warnings:string[];tasks:{title:string;[key:string]:Value}[]};
type SourceCheck={stageId:string;status:'passed'|'repaired'|'needsReview';summary:string;issues:{problem:string;sourceEvidence:string;improvement:string}[]};
const VERSION='materials-2026-11-01';
const PICTURES='Screenshots and pictures';
const WHAT_HAPPENS=<><p>We don’t claim ownership of your materials. Other people’s rights in them still apply, and AI-made content may not be protected by copyright everywhere.</p><p>When you make the task, the text and page pictures go to our AI service. The file isn’t added to your class. We keep a private copy for 24 hours to check the AI’s work, then delete it. The task you add has the same sharing settings as your lesson.</p></>;
export function ImportMaterialsButton({onClick,disabled=false}:{onClick:()=>void;disabled?:boolean}){return <button type="button" className="btn" disabled={disabled} onClick={onClick}><UiIcon name="task" size={17}/> Import a task</button>;}
/** What each part of a task is called for the teacher. A part with no name of its own here is said as it is written. */
const PART_NAMES:Record<string,string>={input:'Text',teacherOnlyInput:'Text only you see',teacherNotes:'Notes for you',minutes:'Minutes',blocks:'Text boxes',items:'Lines',structures:'Diagrams',definitions:'Word meanings',term:'Word',visuals:'Tables',headers:'Column headings',rows:'Rows',subTasks:'Steps',prompt:'Question',options:'Choices',answer:'Answer',acceptedAnswers:'Other right answers',support:'To make the task easier',challenge:'To make the task harder',inlineElements:'Questions in the text'};
const partName=(k:string)=>PART_NAMES[k]??k.replace(/[A-Z]/g,c=>' '+c.toLowerCase()).replace(/^./,c=>c.toUpperCase());
function Editable({value,name,onChange,training=false}:{value:Value;name:string;onChange:(value:Value)=>void;training?:boolean}){
 if(typeof value==='boolean')return <label className="mi-check"><input type="checkbox" checked={value} onChange={e=>onChange(e.target.checked)}/>{name}</label>;
 if(value===null)return null;
 if(typeof value==='string')return <label className="mi-field">{name}<textarea aria-label={name} rows={value.length>150?4:2} value={value} onChange={e=>onChange(e.target.value)}/></label>;
 if(typeof value==='number')return <label className="mi-field">{name}<input aria-label={name} type="number" value={value} onChange={e=>onChange(Number(e.target.value))}/></label>;
 if(Array.isArray(value)&&name.endsWith(PART_NAMES.inlineElements))return <section className="mi-elements" aria-label={name}><h4>Questions in the text</h4>{value.map((v,i)=><div className="mi-element-wrap" key={i}><ImportElementEditor element={v as unknown as ImportElement} training={training} name={`${name} ${i+1}`} onChange={e=>onChange(value.map((x,j)=>j===i?e as unknown as Value:x))}/><button type="button" className="btn small-btn" onClick={()=>onChange(value.filter((_,j)=>j!==i))}>Remove question {i+1}</button></div>)}<button type="button" className="btn" onClick={()=>onChange([...value,newImportElement('shortAnswer') as unknown as Value])}>Add a question</button></section>;
 if(Array.isArray(value))return value.length?<fieldset><legend>{name}</legend>{value.map((v,i)=><Editable training={training} key={i} name={`${name} ${i+1}`} value={v} onChange={n=>onChange(value.map((x,j)=>j===i?n:x))}/>)}</fieldset>:null;
 return <>{Object.entries(value).filter(([k])=>!['stageId','format','kind','layout','imageLayout','mediaPlan','roles','versions'].includes(k)).map(([k,v])=><Editable training={training} key={k} name={`${name} · ${partName(k)}`} value={v} onChange={n=>onChange({...value,[k]:n})}/>)}</>;
}
function typeSummary(task:Rebuilt['tasks'][number]):string {
 const counts=new Map<string,number>();const visit=(value:Value)=>{if(!value||typeof value!=='object'||Array.isArray(value))return;const elements=Array.isArray(value.inlineElements)?value.inlineElements:[];for(const el of elements){if(el&&typeof el==='object'&&!Array.isArray(el)&&typeof el.kind==='string'){const name=IMPORT_TYPE_BY_KIND.get(el.kind)?.label||el.kind;counts.set(name,(counts.get(name)??0)+1);}}if(Array.isArray(value.subTasks))value.subTasks.forEach(visit);};visit(task);
 return [...counts].map(([name,n])=>name+(n>1?' × '+n:'')).join(' · ');
}
function normalizeReview(value:Rebuilt):Rebuilt{return {...value,tasks:value.tasks.map(t=>({...t,inlineElements:t.inlineElements??[],subTasks:Array.isArray(t.subTasks)?t.subTasks.map(st=>typeof st==='object'&&st!==null&&!Array.isArray(st)?{...st,inlineElements:st.inlineElements??[]}:st):[]}))};}
// A task started at a part has the check of the task it came from.
const checkFor=(checks:SourceCheck[],name:string):SourceCheck|undefined=>checks.find(c=>c.stageId===name)??(/-\d+$/.test(name)?checkFor(checks,name.replace(/-\d+$/,'')):undefined);
const importCall=liveCallable<Record<string,unknown>,{sourcePreviews?:string[];rebuilt?:Rebuilt;checks?:SourceCheck[];pictureId?:string;preview?:string;qualityPassed?:boolean;summary?:string;issues?:string[];needsReview?:boolean;status?:string;phase?:string;createdItemId?:string;taskId?:string;taskIds?:string[]}>('lessonAssistant',{timeout:420000});
// `phone`: a phone on its own, with one page in place of the steps; it starts with the camera, or with 'page' at the choice of a picture, a file or text. `lesson`: the lesson's name.
// `fileId`: a lesson file in My Files. Its pictures are its owner's (`classId` is their space), and it has no learners to hide a task from.
function MaterialImportPanel({classId,fileId,itemId,creationType='lesson',lesson='',phone=false,onClose,onDone}:{lesson?:string;phone?:boolean|'page';classId:string;fileId?:string;itemId?:string;creationType?:string;onClose:()=>void;onDone:(itemId:string,taskIds:string[])=>void}){
 const training=useTrainingClass(classId),place=fileId?{fileId}:{classId};
 const [sourcePreviews,setSourcePreviews]=useState<string[]>([]),[prepared,setPrepared]=useState<Record<string,PreparedPicture>>({});
 const [checks,setChecks]=useState<SourceCheck[]>([]),[editedTasks,setEditedTasks]=useState<Set<string>>(new Set()),[moves,setMoves]=useState<Move[]>([]);
 const [type]=useState(creationType),[source,setSource]=useState<MaterialSource|null>(null),[answerKey,setAnswerKey]=useState<MaterialSource|null>(null),[paste,setPaste]=useState(''),[pages,setPages]=useState(''),[keyPages,setKeyPages]=useState(''),[instructions,setInstructions]=useState(''),[rights,setRights]=useState(false),[reviewed,setReviewed]=useState(false),[sourceCheckUpdated,setSourceCheckUpdated]=useState(false),[rebuilt,setRebuilt]=useState<Rebuilt|null>(null),[doing,setBusy]=useState(''),[error,setError]=useState(''),[requestId,setRequestId]=useState(''),[recover,setRecover]=useState(false);
 const [over,setOver]=useState(false);
 // The import on the page as it is written, checked and put right (src/ai/live).
 const live=useLiveAi(),busy=doing||(live.showing?'Getting your task ready':''),[work,setWork]=useState<Partial<Work>>({});
 const making=useRef(false),pageBox=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(live.showing)pageBox.current?.closest('.wn-pages')?.scrollTo({top:0});},[live.showing]);
 const watchWork=(next:Partial<Work>={})=>{making.current=!Object.keys(next).length;setWork(next);live.begin();live.setStage(next.expected?.[0]??'read');};
 const [sourceStep,setSourceStep]=useState(0);
 const [wholeSource,setWholeSource]=useState<MaterialSource|null>(null);
 // The phone's camera: here on a phone, or beside a computer (PhonePictures.tsx).
 const [camera,setCamera]=useState(phone===true),[taken,setTaken]=useState<CameraNote|null>(null),[part,setPart]=useState(false),[fromPhone,setFromPhone]=useState(false),[tooLong,setTooLong]=useState<File|null>(null);
 useEffect(()=>{if(!taken)return;const t=setTimeout(()=>setTaken(null),2500);return()=>clearTimeout(t);},[taken]);
 const file=useRef<HTMLInputElement>(null),keyFile=useRef<HTMLInputElement>(null),mounted=useRef(true),reading=useRef<AbortController|null>(null);
 const activity=useAiActivity({inWindow:true,active:!!busy&&!busy.endsWith(' locally'),title:'Import materials',detail:busy,error});
 const storageKey=`material-import:${fileId?'file':classId}:${itemId||'new'}`;
 useEffect(()=>{mounted.current=true;try{const id=sessionStorage.getItem(storageKey);if(id){setRequestId(id);setRecover(true);}}catch{}return()=>{mounted.current=false;reading.current?.abort();reading.current=null;};},[storageKey]);
 useEffect(()=>{if(!source&&!answerKey&&!paste&&!rebuilt&&!busy)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[source,answerKey,paste,rebuilt,busy]);
 const call=async(data:Record<string,unknown>)=>(await importCall({...place,...data})).data;
 // The two jobs that are watched. The same one call either way.
 const watched=async(data:Record<string,unknown>)=>(await live.run(importCall,{...place,...data},{keep:true})).data;
 async function preparePictures(value:Rebuilt,images:string[],id:string):Promise<Rebuilt>{
  let next=structuredClone(value);const plans=importPicturePlans(next);
  // Illustrations are recreated three at a time rather than one after another: each takes
  // a minute or more, and they don't depend on each other.
  const todo=plans.filter(plan=>images[plan.sourceImage-1]);let done=0;
  const one=async(plan:typeof plans[number])=>{
   try{
    let r=await call({action:'rebuildPicture',requestId:id,picture:plan});
    for(let attempts=0;r.status==='running'&&attempts<170;attempts++){await new Promise(resolve=>setTimeout(resolve,2000));r=await call({action:'rebuildPictureStatus',requestId:id,picture:plan});}
    if(r.pictureId){setPrepared(old=>({...old,[r.pictureId!]:r as PreparedPicture}));if(r.status==='ready'&&r.preview)plan.asset=r.pictureId;else setError(r.summary||'The source picture isn’t ready. Check it or change its crop, then try again.');}
   }catch(e){setError((e as Error).message||'We couldn’t draw the picture again. Learners won’t see it until you fix it.');}
   finally{done++;if(mounted.current&&todo.length){setBusy(`Making the pictures: ${done} of ${todo.length} ready`);live.setStage('pictures',done,todo.length);}}
  };
  if(todo.length){setBusy(`Making the pictures: 0 of ${todo.length} ready`);live.setStage('pictures',0,todo.length);}
  const queue=[...todo];
  await Promise.all(Array.from({length:Math.min(3,queue.length)},async()=>{while(queue.length)await one(queue.shift()!);}));
  const readyRefs=new Set(importPicturePlans(next).filter(p=>p.asset).map(p=>p.ref));
  for(const t of next.tasks)for(const b of [t,...(Array.isArray(t.subTasks)?t.subTasks:[])]){const body=b as Record<string,Value>;for(const item of Array.isArray(body.inlineElements)?body.inlineElements:[]){const el=item as unknown as ImportElement,images=el.kind==='pq-label'?[String(el.data.image)]:el.kind==='pq-speaking'?el.data.images as string[]:[];if(el.kind==='picture'&&el.data.asset||images.length&&images.every(image=>image.startsWith('picture:')&&readyRefs.has(image.slice(8))))el.needs=(el.needs??[]).filter(n=>n!=='picture');}}
  return next;
 }
 async function prepareAgain(){if(!rebuilt)return;setError('');watchWork({title:'Making the pictures…',expected:['pictures'],paged:false,detail:(rebuilt?.tasks.length??0)>1?'Your tasks stay as they are.':'Your task stays as it is.'});try{setRebuilt(await preparePictures(rebuilt,sourcePreviews,requestId));setReviewed(false);setEditedTasks(new Set(rebuilt.tasks.map(t=>String(t.stageId))));}finally{live.settle();setBusy('');}}
 const close=async()=>{if(busy)return;if((rebuilt||paste||source||answerKey)&&!(await ask('Close this import? You’ll lose your changes to these tasks. Your original file and your lessons are safe.',{ok:'Close import',cancel:'Keep editing'})))return;onClose();};
 const reset=()=>{setRebuilt(null);setMoves([]);setReviewed(false);setSourceCheckUpdated(false);setError('');setPrepared({});setSourcePreviews([]);setRequestId('');setRecover(false);try{sessionStorage.removeItem(storageKey);}catch{}};
 async function upload(f:File){if(reading.current)return;setTooLong(null);const controller=new AbortController();reading.current=controller;setBusy('Reading your file locally');setError('');try{const s=await readMaterialSafely(f,pages,controller.signal);if(mounted.current&&reading.current===controller){reset();setRights(false);setPart(false);setSource(s);setWholeSource(null);setAnswerKey(null);setSourcePreviews(s.images);setPaste('');}}catch(e){if(mounted.current&&reading.current===controller){setError((e as Error).message);if(/page|slide/.test((e as Error).message))setTooLong(f);}}finally{if(reading.current===controller){reading.current=null;if(mounted.current)setBusy('');if(file.current)file.current.value='';}}}
 async function uploadAnswerKey(f:File){if(!source||reading.current)return;const controller=new AbortController();reading.current=controller;setBusy('Reading your answer key locally');setError('');try{const key=await readMaterialSafely(f,keyPages,controller.signal);const joined=combineMaterialSources(source,key);if(mounted.current&&reading.current===controller){reset();setAnswerKey(key);setSourcePreviews(joined.images);}}catch(e){if(mounted.current&&reading.current===controller)setError((e as Error).message);}finally{if(reading.current===controller){reading.current=null;if(mounted.current)setBusy('');if(keyFile.current)keyFile.current.value='';}}}

 // What is chosen now, also for pictures that arrive one after another from a phone.
 const chosen=useRef({source,wholeSource,answerKey});chosen.current={source,wholeSource,answerKey};
 const picturesNow=()=>{const {source:s,wholeSource:w}=chosen.current,base=w??s;return base&&!base.text.trim()&&base.name===PICTURES?base:null;};
 const room=Math.max(0,6-(picturesNow()?.images.length??0)-(answerKey?.images.length??0));
 // A picture from the phone is small already and joins the others at once.
 function addPhonePicture(picture:string){
  const now=picturesNow(),key=now?chosen.current.answerKey:null;
  if((now?.images.length??0)+(key?.images.length??0)>=6)return;
  const images=[...(now?.images??[]),picture],next:MaterialSource={name:PICTURES,text:'',images,imageLabels:images.map((_,i)=>`Screenshot or picture ${i+1}`),warnings:now?.warnings.length?now.warnings:[HOW_WE_READ.picture]};
  let joined:MaterialSource;try{joined=combineMaterialSources(next,key);}catch(e){setError((e as Error).message);return;}
  chosen.current={source:next,wholeSource:null,answerKey:key};
  reset();setRights(false);setSource(next);setWholeSource(null);setPart(false);setAnswerKey(key);setSourcePreviews(joined.images);setPaste('');setFromPhone(true);setTaken({kind:'good',text:'Picture taken'});
 }
 const phonePictures=usePhonePictures({lesson,room,onPicture:addPhonePicture});
 useEffect(()=>{if(sourceStep!==0||rebuilt)phonePictures.stop();},[sourceStep,rebuilt]); // eslint-disable-line react-hooks/exhaustive-deps

 // Screenshots and pictures: pasted, dropped or chosen, up to six, read together as one source.
 // Anything else (a PDF, a Word file…) is read on its own, as before.
 async function addFiles(list:File[]){
  if(!list.length||reading.current)return;
  const pics=list.filter(f=>f.type.startsWith('image/')||/\.(png|jpe?g|webp)$/i.test(f.name));
  if(!pics.length||pics.length<list.length){if(list.length>1){setError('Choose the worksheet first, then add its answer key in the separate field below.');return;}await upload(list[0]);return;}
  const keep=source&&!source.text.trim()&&source.name===PICTURES?source:null;
  if((keep?.images.length??0)+pics.length+(answerKey?.images.length??0)>6){setError('The worksheet and answer key can have up to six pages or pictures together. Remove one, or import the rest separately.');return;}
  const controller=new AbortController();reading.current=controller;setBusy('Reading your file locally');setError('');
  try{
   const out:MaterialSource={name:PICTURES,text:'',images:[...(keep?.images??[])],imageLabels:[...(keep?.imageLabels??[])],warnings:[]};
   for(const f of pics){const one=await readMaterialSafely(new File([f],f.name||'Screenshot.png',{type:f.type||'image/png'}),'',controller.signal);out.images.push(...one.images);out.imageLabels!.push(`Screenshot or picture ${out.images.length}`);if(!out.warnings.length)out.warnings.push(...one.warnings);}
   // Pictures the phone sent meanwhile come first.
   const now=picturesNow();if(now&&now!==keep&&chosen.current.source===now){const mine=out.images.slice(keep?.images.length??0);if(now.images.length+mine.length+(keep?answerKey?.images.length??0:0)>6)throw Error('You can add up to six pictures. Remove one, or import the rest separately.');out.images=[...now.images,...mine];out.imageLabels=out.images.map((_,i)=>`Screenshot or picture ${i+1}`);}
   const joined=combineMaterialSources(out,keep?answerKey:null);
   if(mounted.current&&reading.current===controller){reset();setRights(false);setSource(out);setWholeSource(null);setAnswerKey(keep?answerKey:null);setSourcePreviews(joined.images);setPaste('');}
  }catch(e){if(mounted.current&&reading.current===controller)setError((e as Error).message);}
  finally{if(reading.current===controller){reading.current=null;if(mounted.current)setBusy('');if(file.current)file.current.value='';}}
 }
 function removePicture(i:number){const base=picturesNow()??source;if(!base)return;const images=base.images.filter((_,k)=>k!==i);reset();setWholeSource(null);setPart(false);if(!images.length){setSource(null);setAnswerKey(null);setFromPhone(false);return;}const next={...base,images,imageLabels:(base.imageLabels??[]).filter((_,k)=>k!==i)};setSource(next);setSourcePreviews(combineMaterialSources(next,answerKey).images);}
 // A screenshot pasted anywhere in the dialog. Text pasted into a text box stays text.
 function onPaste(e:React.ClipboardEvent){
  if(rebuilt||busy)return;
  const files=Array.from(e.clipboardData.files).filter(f=>f.type.startsWith('image/'));
  if(!files.length)return;
  const inText=(e.target as HTMLElement).closest('textarea,input');
  if(inText&&e.clipboardData.getData('text/plain').trim())return;
  e.preventDefault();
  void addFiles(files.map((f,i)=>new File([f],f.name&&f.name!=='image.png'?f.name:`Screenshot ${i+1}.png`,{type:f.type})));
 }
 async function rebuild(){setError('');let s:MaterialSource;try{s=combineMaterialSources(source||{name:'Pasted materials',text:paste,images:[],warnings:[]},answerKey);}catch(e){setError((e as Error).message);return;}if(!rights||!s.text.trim()&&!s.images.length){setError(!rights?'Confirm below that you can use the materials.':'Add a file or a screenshot.');return;}const id=crypto.randomUUID();setRequestId(id);setRecover(true);try{sessionStorage.setItem(storageKey,id);}catch{}setBusy('Reading your source and writing the task');watchWork();const STEPS:Record<string,string>={generation:'Reading your source and writing the task',structure:'Checking the task’s questions and answers','source-review':'Checking the task against your source',storage:'Saving the task for you to check'};const watch=setInterval(()=>{if(live.live.heard)return;void call({action:'rebuildStatus',requestId:id,light:true}).then(x=>{const step=STEPS[String(x.phase)];if(step&&mounted.current&&x.status==='running'){setBusy(step);live.setStage(x.phase==='generation'?'write':'check');}}).catch(()=>{});},4000);try{const r=await watched({action:'rebuild',requestId:id,scope:itemId?'task':'item',creationType:type,source:s,instructions,rightsAccepted:true,rightsVersion:VERSION}).finally(()=>clearInterval(watch));if(r.rebuilt&&mounted.current){setSourcePreviews(s.images);setRebuilt(await preparePictures(normalizeReview(r.rebuilt),s.images,id));setChecks(r.checks??[]);setMoves([]);setEditedTasks(new Set());setRecover(false);setReviewed(false);live.finish();}else live.settle();}catch(e){live.settle();if(wasStopped(e)){setRequestId('');setRecover(false);try{sessionStorage.removeItem(storageKey);}catch{}}else setError((e as Error).message||'We couldn’t make the task. Your original is still here.');}finally{clearInterval(watch);setBusy('');}}
 async function check(){setBusy('Checking your saved import');watchWork({title:'Looking for your import…',expected:['read'],paged:false,words:{...suiteWork.importing.words,read:'Finding the saved task'}});setError('');try{const r=await call({action:'rebuildStatus',requestId});if(r.createdItemId){try{sessionStorage.removeItem(storageKey);}catch{}onDone(r.createdItemId,r.taskIds??[r.taskId||'']);return;}if(r.rebuilt){setSourcePreviews(r.sourcePreviews??[]);setRebuilt(await preparePictures(normalizeReview(r.rebuilt),r.sourcePreviews??[],requestId));setChecks(r.checks??[]);setMoves([]);setEditedTasks(new Set());setRecover(false);}else setError(r.status==='running'?'The task isn’t ready yet. Check again in a moment.':'We couldn’t finish the import. Choose Start again to retry.');}catch(e){setError((e as Error).message);}finally{live.settle();setBusy('');}}
 async function save(){if(!rebuilt||!reviewed)return;setBusy(`Checking your changes against the source and adding the ${several?'tasks':'task'}`);watchWork(several?{title:'Checking your tasks…',doneTitle:'Your tasks are ready to check again',expected:['check'],draftWord:'Your tasks'}:{title:'Checking your task…',doneTitle:'Your task is ready to check again',expected:['check'],draftWord:'Your task'});setError('');try{const r=await watched({action:'importCreate',requestId,scope:itemId?'task':'item',itemId,reviewed:true,rebuilt,...(moves.length?{moves}:{})});if(r.needsReview&&r.rebuilt){setRebuilt(normalizeReview(r.rebuilt));setChecks(r.checks??[]);setMoves([]);setEditedTasks(new Set());setReviewed(false);setSourceCheckUpdated(true);live.finish();return;}if(!r.createdItemId)throw Error('We don’t know whether the import was saved. Check the saved import before you try again.');try{sessionStorage.removeItem(storageKey);}catch{}onDone(r.createdItemId,r.taskIds??[r.taskId||'']);live.settle();}catch(e){live.settle();if(!wasStopped(e))setError((e as Error).message);}finally{setBusy('');}}
 // Joined with the task before it, or a new task started at a part (functions/ai/task-scope.js). No word changes and no AI
 // reads it again: the server makes the same moves.
 function move(next:Move){
  if(!rebuilt||busy)return;const tasks=rebuilt.tasks,name=(i:number)=>String(tasks[i].stageId);
  try{
   const now='join' in next?joinInList(tasks,next.join):splitInList(tasks,...next.split);
   if('join' in next){
    const to=name(next.join-1),both=[checkFor(checks,to),checkFor(checks,name(next.join))].filter((c):c is SourceCheck=>!!c);
    if(both.length)setChecks([...checks.filter(c=>c.stageId!==to&&c.stageId!==name(next.join)),{stageId:to,status:both.find(c=>c.status==='needsReview')?.status??both.find(c=>c.status==='repaired')?.status??'passed',summary:[...new Set(both.map(c=>c.summary))].join(' '),issues:both.flatMap(c=>c.issues)}]);
    if(editedTasks.has(name(next.join)))setEditedTasks(old=>new Set([...old,to]));
   }else if(editedTasks.has(name(next.split[0])))setEditedTasks(old=>new Set([...old,String(now[next.split[0]+1].stageId)]));
   setRebuilt({...rebuilt,tasks:now});setMoves(old=>[...old,next]);setReviewed(false);setError('');
  }catch(e){setError((e as Error).message);}
 }
 const requirement=!rights?'Confirm that you have permission to upload and adapt the materials.':!source&&!paste.trim()?'Add a file or a screenshot.':'';
 const step=rebuilt&&!(live.showing&&making.current)?2:sourceStep;
 const canGo=(next:number)=>!rebuilt&&!busy&&next<2&&(next===0||!!source||!!paste.trim());
 const several=(rebuilt?.tasks.length??0)>1,reviewNote=reviewed?(fileId?(several?'Ready to add to your lesson. Read every task through in the editor before you teach.':'Ready to add to your lesson. Read the task through in the editor before you teach.'):itemId?(several?'The tasks will be hidden from learners. Check every task in the editor, then show the tasks when you’re ready.':'The task will be hidden from learners. Check the task in the editor, then show it when you’re ready.'):'Learners can’t see the task until you show it, so you can keep editing first.'):sourceCheckUpdated?`Check the changes, then tick the box above to add the ${several?'tasks':'task'}.`:several?'Check the tasks, then tick the box above to add the tasks to your lesson.':'Check the task, then tick the box above to add it.';
 if(phone&&camera)return <PictureCamera auto lesson={lesson} left={room} shots={picturesNow()?.images??[]} note={taken} onPicture={addPhonePicture} onDone={()=>setCamera(false)} onClose={()=>source||phone==='page'?setCamera(false):onClose()}/>;
 // What the teacher reads first: only what is about this import. How files of each kind are read is in “What to check”.
 const many=(rebuilt?.tasks.length??0)>1,notes=[...(source?.warnings??[]).filter(w=>!isAboutReading(w)),...(answerKey?.warnings??[]).filter(w=>!isAboutReading(w)).map(w=>`Answer key: ${w}`),...(rebuilt?.warnings??[]),...(rebuilt?.rationale?[rebuilt.rationale]:[])],about=(source?.warnings??[]).filter(isAboutReading);
 // The check against the source is before the task when there is something to look at, and after it when all is well.
 const checkOf=(task:Rebuilt['tasks'][number])=>checkFor(checks,String(task.stageId)),fine=(task:Rebuilt['tasks'][number])=>!editedTasks.has(String(task.stageId))&&checkOf(task)?.status==='passed'&&!checkOf(task)?.issues.length;
 const sourceCheck=(task:Rebuilt['tasks'][number])=><aside className="mi-source-check" role="status"><strong>{editedTasks.has(String(task.stageId))?'Compare with the source again after your changes':checkOf(task)?.status==='repaired'?'Corrected and compared with the source':checkOf(task)?.status==='passed'?'We checked the task against your page':fileId?'Check this task':'Check this task · learners can’t see it'}</strong><p>{checkOf(task)?.summary||'We couldn’t check this task against the source.'}</p>{checkOf(task)?.issues.map((issue,j)=><div key={j}><p>{issue.problem} {issue.improvement}</p>{issue.sourceEvidence&&<blockquote>{issue.sourceEvidence}</blockquote>}</div>)}</aside>;
 const permit=(what:string)=><label className="mi-permit"><input type="checkbox" checked={rights} onChange={e=>setRights(e.target.checked)}/> {what}</label>;
 // What a source has to choose from: the steps on a computer and the one page on a phone share these.
 const pickers=<>{source?.images.length ? <SourceRegionPicker images={source.images} disabled={!!busy} onUse={(image,page)=>{if(!wholeSource)setWholeSource(source);reset();const marked={...source,name:source.name+' · selected part',text:'',images:[image],imageLabels:[`Selected part of page ${page+1}`],warnings:source.warnings};setSource(marked);setSourcePreviews(combineMaterialSources(marked,answerKey).images);setRights(false);}}/>:null}
 {(source?.text||paste)&&<SourceTextPicker text={source?.text||paste} disabled={!!busy} onUse={text=>{const original=source||{name:'Pasted materials',text:paste,images:[],warnings:[]};if(!wholeSource)setWholeSource(original);reset();const marked={...original,name:original.name+' · selected text',text,images:[],imageLabels:[]};setSource(marked);setSourcePreviews([]);setPaste('');setRights(false);}}/>}</>;
 const keyBlock=source&&<section className="mi-selected mi-answer-key" aria-label="Answer key (optional)">
  <strong>Answer key (optional)</strong><p className="hint">Add a separate answer key here. Learners won’t see it. If you don’t have the answers, leave this empty.</p>
  <label className="mi-field">Key pages or slides (optional)<input value={keyPages} onChange={e=>setKeyPages(e.target.value)} placeholder="All, up to six together · e.g. 2 or 2–3"/></label>
  <input ref={keyFile} hidden aria-label="Choose answer key file" type="file" accept={ACCEPT} onChange={e=>{const selected=e.target.files?.[0];if(selected)void uploadAnswerKey(selected);}}/>
  <button type="button" className="btn" onClick={()=>keyFile.current?.click()}>{answerKey?'Replace answer key':'Choose answer key'}</button>
  {answerKey&&<div className="mi-key-review"><strong>{answerKey.name}</strong><p>{answerKey.text.length.toLocaleString()} characters · {answerKey.images.length} page or picture previews</p><details><summary className="has-chevron"><Chevron side />Review answer key</summary><pre className="mi-source">{answerKey.text||'The key will be read from the page pictures.'}</pre><div className="mi-pages">{answerKey.images.map((src,i)=><img src={src} key={i} alt={`Answer key preview ${i+1}`}/>)}</div></details><button type="button" className="btn" onClick={()=>{reset();setAnswerKey(null);setSourcePreviews(source.images);}}>Remove answer key</button></div>}
 </section>;
 const focusField=<label className="mi-field">Changes or focus (optional)<textarea rows={2} maxLength={2000} value={instructions} onChange={e=>{reset();setInstructions(e.target.value);}} placeholder="Leave this empty to keep the content and the order of the tasks. For example: only make task 3, or adapt the instructions for A2."/></label>;
 const fileCard=source&&source.name!==PICTURES&&<section aria-label="Selected source" className="mi-selected"><strong>{source.name}</strong><p>{source.text.length.toLocaleString()} characters · {source.images.length} page or picture previews</p><ul>{source.warnings.map((x,i)=><li key={i}>{x}</li>)}</ul><details><summary className="has-chevron"><Chevron side />Check the text and page previews</summary><pre className="mi-source">{source.text||'The text will be read from the page pictures.'}</pre><div className="mi-pages">{source.images.map((src,i)=><img src={src} key={i} alt={`Source preview ${i+1}`}/>)}</div></details><button type="button" className="btn" onClick={()=>{reset();setSource(null);setWholeSource(null);setPart(false);setAnswerKey(null);}}>Remove source</button></section>;
 const pasteField=!source&&<label className="mi-field">Or paste text<textarea rows={7} maxLength={30000} value={paste} onChange={event=>{reset();setPaste(event.target.value);setRights(false);}} placeholder="Paste the task or a recording transcript here."/></label>;
 const onePage=phone&&step!==2,shots=picturesNow()?.images??[];
 return <Window kicker={phone?undefined:<span className="ai-action-kicker"><AiMark size={14}/>With AI</span>} title="Import a task" label="Import a task" sub={phone?undefined:'Make tasks from a worksheet, a screenshot or a page. AI chooses the question types. You check the tasks before anything is added.'} size="xl" steady hidden={activity.minimised} onClose={()=>void close()} closeDisabled={!!busy} onPaste={onPaste} className={'mi-win'+(phone?' on-phone':'')} bodyClassName="wn-split"
  headActions={(!phone||!!busy)&&<button type="button" className="win-btn" onClick={activity.minimise} aria-label="Minimise" data-tip="Minimise and carry on working"><WinMinimiseIcon/></button>}
  note={onePage?permit(shots.length||!source&&!paste.trim()?'I have permission to upload and adapt this page.':'I have permission to use and adapt these materials.'):<span id={step===2?'mi-review-requirement':'mi-requirement'}>{step===0?`You can import up to ${MOST_IMPORTED} tasks at once, or mark just the one you need next.`:step===1?(requirement||<CreditNote credits={1} after="you check the task before you add it"/>):reviewNote}</span>}
  actions={onePage?<AiButton className="btn primary" type="button" disabled={!!busy||!!requirement||recover} credits={1} uses="importTask" onClick={()=>void rebuild()}>Make the task</AiButton>:step===0?<button type="button" className="btn primary" disabled={!!busy||!source&&!paste.trim()} onClick={()=>setSourceStep(1)}>Next: mark the part</button>
   :step===1?<><button type="button" className="btn" disabled={!!busy} onClick={()=>setSourceStep(0)}>Back</button><AiButton className="btn primary" type="button" aria-describedby={requirement?'mi-requirement':undefined} disabled={!!busy||!!requirement||recover} credits={1} uses="importTask" onClick={()=>void rebuild()}>Make the task</AiButton></>
   :<><button type="button" className="btn" disabled={!!busy} onClick={()=>{setRebuilt(null);setReviewed(false);setSourceCheckUpdated(false);setRecover(true);setSourceStep(1);}}>Back to source</button><button type="button" className="btn primary" disabled={!!busy||!reviewed} aria-describedby={!reviewed?'mi-review-requirement':undefined} onClick={()=>void save()}><UiIcon name="plus"/> {sourceCheckUpdated?'Confirm and add':itemId?'Add to the lesson':'Add to the class'}</button></>}>
 {!phone&&<WinRail numbered label="Steps" value={String(step)} onChange={next=>{if(canGo(Number(next)))setSourceStep(Number(next));}} items={[{k:'0',label:'Choose source',about:'A file, a screenshot or pasted text'},{k:'1',label:'Mark the part',about:'The task you need, and its key'},{k:'2',label:many?'Check the tasks and answer keys':'Check the task and answer key',about:many?'Read every task before you add the tasks':'Read the task before you add it'}].map((item,index)=>({...item,disabled:index!==step&&!canGo(index)}))}/>}
 <div className="wn-pages"><div className="wn-page on mi-page" ref={pageBox}>
 {live.showing?<AiLive live={live} {...suiteWork.importing} {...work} classId={classId}/>:busy&&<div className="mi-reading"><AiLiveLine>{busy.replace(/ locally$/,'')+'…'}</AiLiveLine>{busy.endsWith(' locally')&&<button type="button" className="btn small-btn" onClick={()=>reading.current?.abort()}>Stop reading</button>}</div>}
 {error&&<AiNotice kind="error">{error}</AiNotice>}
 {sourceCheckUpdated&&rebuilt&&<AiNotice kind="info">We compared your {many?'tasks':'task'} with the source and made changes. Check the changes and notes below, then confirm again. Nothing is in the class yet.</AiNotice>}
 {!rebuilt&&phone?<fieldset disabled={!!busy} className="mi-main" hidden={live.showing}><legend>What to import</legend>
 <div className="mi-shots" role="group" aria-label="Pictures to import">{shots.map((src,i)=><figure key={i} className="mi-shot"><img src={src} alt={`Picture ${i+1}`}/><button type="button" className="mi-shot-x" aria-label={`Remove picture ${i+1}`} onClick={()=>removePicture(i)}><WinCloseIcon/></button></figure>)}
  {room>0&&<button type="button" className="mi-shot mi-another" onClick={()=>setCamera(true)}><UiIcon name="camera" size={26}/>{shots.length?'Take another':'Take a picture'}</button>}
  {room>0&&(!source||!!shots.length)&&<button type="button" className="mi-shot mi-another" onClick={()=>file.current?.click()}><UiIcon name="upload" size={26}/>{shots.length?'Choose another':'Choose a picture or a file'}</button>}</div>
 <input ref={file} hidden multiple aria-label="Upload existing materials" type="file" accept={ACCEPT} onChange={e=>void addFiles(Array.from(e.target.files??[]))}/>
 {tooLong&&<div className="mi-pages-again"><label className="mi-field">Which pages or slides? Up to six<input value={pages} inputMode="text" placeholder="For example 1-3 or 2, 4" onChange={e=>setPages(e.target.value)}/></label><button type="button" className="btn" disabled={!pages.trim()} onClick={()=>void upload(tooLong)}>Read these pages</button></div>}
 {!source&&<p className="hint">Up to six pictures, or one PDF, Word, PowerPoint, Excel or text file up to 20 MB.</p>}
 {!shots.length&&fileCard}{pasteField}
 {!shots.length&&(!!source||!!paste.trim())&&<><h3 className="mi-what" id="mi-what">What to import</h3>
 <div className="seg mi-what-seg" role="radiogroup" aria-labelledby="mi-what">
  <button type="button" role="radio" aria-checked={!part} className={part?'':'on'} onClick={()=>{setPart(false);if(wholeSource){reset();setSource(wholeSource);setSourcePreviews(combineMaterialSources(wholeSource,answerKey).images);setWholeSource(null);}}}>All of it</button>
  <button type="button" role="radio" aria-checked={part} className={part?'on':''} onClick={()=>setPart(true)}>Mark one part</button></div>
 {part&&<div className="mi-phone-part">{wholeSource?<p className="hint" role="status">We’ll import only the part you marked.</p>:pickers}</div>}</>}
 {!!shots.length&&<><h3 className="mi-what" id="mi-what">What to import</h3>
 <div className="seg mi-what-seg" role="radiogroup" aria-labelledby="mi-what">
  <button type="button" role="radio" aria-checked={!part} className={part?'':'on'} onClick={()=>{setPart(false);if(wholeSource){reset();setSource(wholeSource);setSourcePreviews(wholeSource.images);setWholeSource(null);}}}>{shots.length>1?'All the pages':'The whole page'}</button>
  <button type="button" role="radio" aria-checked={part} className={part?'on':''} onClick={()=>setPart(true)}>Mark one part</button></div>
 {part&&<div className="mi-phone-part"><SourceRegionPicker images={shots} onUse={(image,page)=>{const whole=picturesNow();if(!whole)return;reset();setWholeSource(whole);setSource({...whole,name:whole.name+' · selected part',images:[image],imageLabels:[`Selected part of page ${page+1}`]});setSourcePreviews([image]);}}/>
  <p className="hint" role="status">{wholeSource?'We’ll import only the part you marked.':''}</p></div>}</>}
 {recover&&<aside><p>You may have already saved this import. Check before you start another one.</p><button className="btn" type="button" onClick={()=>void check()}>Check saved import</button> <button className="btn" type="button" onClick={reset}>Start again</button></aside>}
 {(!!source||!!paste.trim())&&<details className="mi-rights mi-more"><summary className="has-chevron"><Chevron side />Answer key and changes</summary>{keyBlock}{focusField}</details>}
 <details className="mi-rights"><summary className="has-chevron"><Chevron side />{shots.length?'What happens to your pictures':'What happens to your materials'}</summary>{WHAT_HAPPENS}</details>
 </fieldset>:!rebuilt?<fieldset disabled={!!busy} className="mi-main" hidden={live.showing}><legend>{sourceStep===0?'Choose your source':'Choose the part you need'}</legend>
 <section className="mi-source-step" hidden={sourceStep!==0}>
 
 {phonePictures.phase?<PhonePanel phone={phonePictures} pictures={shots.length} full={room<1}/>:<div className={'mi-drop'+(over?' over':'')+(source?' has-source':'')} onDragOver={e=>{e.preventDefault();setOver(true);}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOver(false);}} onDrop={e=>{e.preventDefault();setOver(false);void addFiles(Array.from(e.dataTransfer.files));}}>
  <span className="mi-drop-icon" aria-hidden="true"><UiIcon name="upload" size={22}/></span>
  <span className="mi-drop-text"><strong>{source?.name===PICTURES?'Add another screenshot or picture':'Drop a file or a screenshot here'}</strong><span>Or paste a screenshot with {/Mac|iPhone|iPad/.test(navigator.platform)?'⌘V':'Ctrl+V'}. You can add up to six.</span></span>
  <span className="mi-drop-acts"><button type="button" className="btn" onClick={()=>file.current?.click()}>Choose a file</button><ScreenGrabButton disabled={!!busy} onGrab={f=>void addFiles([f])}/><button type="button" className="btn" disabled={!!busy||room<1} data-tip={room<1?'You have six pictures, which is the most':undefined} onClick={phonePictures.start}><UiIcon name="camera" size={17}/> Take a picture with your phone</button></span>
  <input ref={file} hidden multiple aria-label="Upload existing materials" type="file" accept={ACCEPT} onChange={e=>void addFiles(Array.from(e.target.files??[]))}/>
  <span className="mi-drop-hint">PDF (including scans), Word, PowerPoint, Excel, text and pictures (JPG, PNG, WebP). Up to 20 MB. For audio or video, paste a transcript.</span>
 </div>}
 {source?.name===PICTURES&&<div className={'mi-shots'+(fromPhone?' is-phone':'')} aria-label="Screenshots and pictures to import">{source.images.map((src,i)=><figure key={i} className="mi-shot"><img src={src} alt={`Screenshot or picture ${i+1}`}/><button type="button" className="mi-shot-x" aria-label={`Remove screenshot or picture ${i+1}`} onClick={()=>removePicture(i)}>×</button></figure>)}</div>}
 {phonePictures.phase!=='open'&&<details className="mi-pages-pick" open={!!pages}><summary className="has-chevron"><Chevron side />Only some pages of a PDF or slides of a PowerPoint?</summary><label className="mi-field">Pages or slides<input placeholder="All, up to six · e.g. 1-3 or 2, 4" value={pages} onChange={e=>setPages(e.target.value)}/></label><p className="hint">Choose the pages before you choose the file. You can import up to six pages or pictures and 30,000 characters.</p></details>}
 {fileCard}
 {phonePictures.phase!=='open'&&pasteField}
 {recover&&<aside><p>You may have already saved this import.</p><button className="btn" type="button" onClick={()=>void check()}>Check saved import</button></aside>}
 </section><section className="mi-source-step" hidden={sourceStep!==1}>
 {pickers}
 {wholeSource&&<button type="button" className="btn" onClick={()=>{reset();setSource(wholeSource);setSourcePreviews(combineMaterialSources(wholeSource,answerKey).images);setWholeSource(null);setRights(false);}}>Restore the whole source</button>}
 {keyBlock}


 {focusField}
 <aside className="mi-rights"><strong>Your materials</strong><p>Only import materials that you own or have permission to adapt. Remove personal or confidential details first.</p><details><summary className="has-chevron"><Chevron side />What happens to your materials</summary>{WHAT_HAPPENS}</details></aside>
 {recover&&<aside><p>You may have already saved this import. Check before you start another one.</p><button className="btn" type="button" onClick={()=>void check()}>Check saved import</button> <button className="btn" type="button" onClick={reset}>Start again</button></aside>}
 {permit('I have permission to use and adapt these materials.')}
 </section></fieldset>:
 <fieldset disabled={!!busy} className="mi-main" hidden={live.showing}><legend>{many?'Check the tasks and answer keys':'Check the task and answer key'}</legend><p className="mi-compare">{many?'Compare the tasks with your page.':'Compare the task with your page.'} {fileId?'Finish any missing parts in the editor before you teach.':many?'Learners can’t see the tasks until you show them.':'Learners can’t see the task until you show it.'}</p>
 {notes.length>0&&<ul className="mi-notes" aria-label={many?'Notes about these tasks':'Notes about this task'}>{notes.map((x,i)=><li key={i}>{x}</li>)}</ul>}
 {rebuilt.tasks.map((task,i)=><Fragment key={String(task.stageId??i)}>{i>0&&canJoin(rebuilt.tasks[i-1],task)&&<button type="button" className="btn small-btn mi-join" onClick={()=>move({join:i})}>Join with task {i}</button>}<details open={rebuilt.tasks.length===1} className="mi-task"><summary className="has-chevron"><Chevron side />{i+1}. {task.title}</summary><p className="mi-type-summary">{typeSummary(task)&&'In this task: '+typeSummary(task).replace('Source illustration','Picture').replaceAll(' · ',', ')}</p><Parts task={task} full={rebuilt.tasks.length>=MOST_IMPORTED} onSplit={part=>move({split:[i,part]})}/>{!fine(task)&&sourceCheck(task)}<ImportTaskPreview task={task} index={i} classId={classId} pictures={importPicturePlans(rebuilt)} assetUrls={Object.fromEntries(Object.entries(prepared).map(([id,p])=>[id,p.preview]))}/>{fine(task)&&sourceCheck(task)}<Editable training={training} name={`Task ${i+1}`} value={task} onChange={v=>{setEditedTasks(old=>new Set([...old,String(task.stageId)]));setRebuilt({...rebuilt,tasks:rebuilt.tasks.map((x,j)=>j===i?v as Rebuilt['tasks'][number]:x)});setReviewed(false);}}/></details></Fragment>)}
 <ImportPictures plans={importPicturePlans(rebuilt)} sourceImages={sourcePreviews} prepared={prepared} onPrepare={()=>void prepareAgain()} busy={!!busy} hides={!fileId}/>
 {!itemId&&<label className="mi-field">Lesson title<input value={rebuilt.title} onChange={e=>{setRebuilt({...rebuilt,title:e.target.value});setReviewed(false);}}/></label>}
 <details className="mi-rights"><summary className="has-chevron"><Chevron side />What to check</summary><p>Check every question, answer, table and instruction. A listening task with no recording, transcript or key has no answers yet. For other questions, check any answers AI suggested. Pictures are drawn again from your pages. Add any missing pictures and recordings yourself. AI also compares each task with the source and corrects mistakes where it can. Your changes are checked again before they’re saved.</p>{about.map((x,i)=><p key={i}>{x}</p>)}</details>
 <label className="mi-check"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I’ve checked the content, answer keys and notes.</label></fieldset>}
 </div></div>
 </Window>;
}
/** The steps of a task, and where another task could start. */
function Parts({task,full,onSplit}:{task:Rebuilt['tasks'][number];full:boolean;onSplit:(part:number)=>void}){
 const parts=Array.isArray(task.subTasks)?task.subTasks as {instructions?:string}[]:[];
 if(parts.length<2)return null;
 return <ol className="mi-parts" aria-label="Parts of this task">{parts.map((part,i)=><li key={i}><b>{String.fromCharCode(97+i)}</b><span>{part.instructions||'No instruction yet'}</span>{i>0&&!full&&<button type="button" className="btn small-btn" onClick={()=>onSplit(i)}>{i===parts.length-1?'Make this a task of its own':'Start a new task here'}</button>}</li>)}</ol>;
}
export function TaskStartChoice({onBlank,onImport,onClose}:{onBlank:()=>void;onImport:()=>void;onClose:()=>void}){
 return <Window title="Add a task" sub="Start with an empty task, or import one you already have." size="sm" onClose={onClose} actions={<><button type="button" className="btn" onClick={onClose}>Cancel</button><ImportMaterialsButton onClick={onImport}/><button type="button" className="btn primary" onClick={onBlank}><UiIcon name="plus"/> Start blank</button></>} bare/>;
}

export const MaterialImport = teacherPanel(MaterialImportPanel);
