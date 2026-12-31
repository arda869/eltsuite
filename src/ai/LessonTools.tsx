import { Chevron } from '../components/Chevron';
import { LocalActivityMode } from '../communicative/LocalActivity';
import { NSelect } from '../components/Select';
import { teacherPanel } from '../ai/teacherPanel';
import { AiButton } from '../components/AiMark';
import { AiSteps } from '../components/AiSteps';
import { AiNotice, AiWorking } from './kit';
import { showUndo } from '../components/UndoToast';
import { useAiActivity } from '../components/AiActivity';
import { useEffect, useRef, useState } from 'react';
import { AiLive } from './live/AiLive';
import { taskWork } from './live/words';
import { allHeard, hearKey, ListeningCheck, toHear, type Listening } from './ListeningCheck';
import { AddToLesson } from '../tools/AddToLesson';
import type { Place } from '../tools/toLesson';
import type { SentPoint } from '../lib/practiseAgain';
import { WayChoice } from '../media/WayChoice';
import { DEFAULT_WAY, type Way } from '../lib/listeningWays';
import { liveCallable, useLiveAi, wasStopped } from './live/run';
import type { JSONContent } from '@tiptap/react';
import { splitKey, type AnswerKey } from '../lib/questions';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { reportJson } from './reportRows';
import { tasksCol } from '../lib/tasks';
import { lessonTaskBody, type TaskBody } from '../lib/libtasks';
import { AiAsk, AiFact, AiTaskCard, AiTaskWindow, type AiPlace } from './TaskWindow';
import { AnswerReviewEditor, answerReviewError, questionIn, markedProposal, sentenceOf, type ReviewedAnswer } from './AnswerReview';
import { hasAnswer, taskQuestions } from '../../functions/ai/task-keys.js';
import { TaskRenderer } from '../components/TaskRenderer';
import '../video/video.css';
import './LessonTools.css';
type Mode='answers'|'differentiate'|'next'|'edit'|'practice';
type Idea={title:string;reason:string;direction:string;kind:'support'|'challenge'|'next'};
type Result={ideas?:Idea[];entries?:{taskId:string;questionId:string;reason:string;key:Record<string,unknown>}[];issues?:string[];activity?:{title:string;instructions:string};native?:{content:JSONContent;key:AnswerKey;notes:string}};
type Media={id:string;title:string;status:string;error?:string}&Omit<Listening,'id'|'title'|'status'>;
type Reply={status?:string;result?:Result;media?:Media[];error?:string;applied?:boolean;undone?:boolean;taskId?:string;requestId?:string};
type Pending={id:string;mode:Mode;step:'ideas'|'generate';scope:string;direction?:string;minutes?:number;selected?:Idea|null;includeImage?:boolean;way?:Way;/** What it practises, so a draft of the same choice opens again. */points?:string};
// The questions that have an answer to write down, as functions/ai/task-tools.js counts them.
const KEYED=['gap','choice','mcq','match','dropgap','order','writing','pq'];
// What is sent, and what teachers read: the same words as a task’s Interaction.
const GROUPS=[['Individual','On their own'],['Pairs or small groups','Pairs or groups'],['Whole class','Whole class']];
const call=liveCallable<Record<string,unknown>,Reply>('lessonAssistant',{timeout:420000});
const descriptions:Record<Mode,string>={answers:'Fill in the missing answers. Your own answers stay as they are.',differentiate:'Make a version of this task with more support or more challenge.',next:'Suggest a task to follow this lesson.',edit:'Change the words, instructions and questions. You check the task before it’s added.',practice:'Make a task from what learners got wrong.'};
const labels:Record<Mode,string>={edit:'Edit with AI',answers:'Fill in the answer key',differentiate:'Make another version',next:'Suggest next task',practice:'Make a practice task with AI'};
function LessonToolsPanel({classId,itemId,taskId,beforeOpen,onApplied}:{classId:string;itemId:string;taskId?:string;contextKey?:string;enabled?:boolean;beforeOpen:()=>Promise<void>;onApplied:(id:string)=>void}) {
 const [open,setOpen]=useState<Mode|null>(null);
 return <><div className="lesson-tool-toolbar" aria-label="AI lesson tools">{(Object.keys(labels) as Mode[]).filter(mode=>mode!=='practice').map(mode=><AiButton key={mode} className="btn small" data-tip={descriptions[mode]} disabled={mode==='edit'&&!taskId} onClick={()=>void beforeOpen().then(()=>setOpen(mode)).catch(()=>{})}>{labels[mode]}</AiButton>)}{!taskId&&<small>Choose a task to edit it with AI.</small>}</div>{open&&<LessonToolDialog classId={classId} itemId={itemId} taskId={taskId} mode={open} onClose={()=>setOpen(null)} onApplied={onApplied}/>}</>;
}
// `onApplied` says true when the page has put a changed task in as a step of its own Undo; if not, the notice here takes it back.
function LessonToolDialogPanel({classId,itemId,taskId,mode,points,onClose,onApplied}:{classId:string;itemId:string;taskId?:string;mode:Mode;/** `practice` only: what learners got wrong (components/PractiseAgain.tsx), with no names. */points?:SentPoint[];onClose:()=>void;onApplied:(id:string)=>void|Promise<boolean>}) {
 const storageKey=`lesson-tool:${classId}:${itemId}:${mode}`;
 const [pending,setPending]=useState<Pending|null>(()=>{try{return JSON.parse(localStorage.getItem(storageKey)??'null');}catch{return null;}});
 const [direction,setDirection]=useState(pending?.direction??''),[scope,setScope]=useState(pending?.scope??(mode==='answers'?'lesson':'activity')),[minutes,setMinutes]=useState(pending?.minutes??10);
 const [includeImage,setIncludeImage]=useState(pending?.includeImage??false);
 const [heard,setHeard]=useState<string[]>([]);
 const [way,setWay]=useState<Way>(pending?.way??DEFAULT_WAY);
 const [made,setResult]=useState<Result|null>(null),[media,setMedia]=useState<Media[]>([]),[working,setBusy]=useState(false),[error,setError]=useState('');
 const [selected,setSelected]=useState<Idea|null>(pending?.selected??(mode==='differentiate'?{title:'Supported version',reason:'',direction:'Provide more support for this activity while keeping its learning aim.',kind:'support'}:null));
 const [originals,setOriginals]=useState<(TaskBody&{id:string;key:AnswerKey})[]>([]),[sourceError,setSourceError]=useState('');
 const [answerReviews,setAnswerReviews]=useState<Record<string,ReviewedAnswer>>({});
 const [unchanged,setUnchanged]=useState('Learning aim and topic'),[grouping,setGrouping]=useState('Pairs or small groups'),[afterTask,setAfterTask]=useState(taskId??'');
 const [evidence,setEvidence]=useState(''),[elsewhere,setElsewhere]=useState(false),chosen=JSON.stringify(points??[],(k,v)=>k==='by'?undefined:v);
 useEffect(()=>{let active=true;void getDocs(tasksCol(classId,itemId)).then(async snapshot=>{if(mode==='practice'){if(active)setOriginals(snapshot.docs.filter(row=>row.data().kind!=='section'&&(!row.data().family||row.data().family===row.id)).sort((a,b)=>(a.data().order??0)-(b.data().order??0)).map(row=>({id:row.id,title:String(row.data().title??''),instructions:'',content:{type:'doc'},key:{}} as unknown as TaskBody&{id:string;key:AnswerKey})));return;}const rows=snapshot.docs.filter(row=>row.data().kind!=='section'&&(mode==='next'||mode==='answers'||row.id===taskId));const bodies=await Promise.all(rows.map(async row=>{const body=await lessonTaskBody({classId,itemId,taskId:row.id});if(!body)return null;const separated=splitKey(body.content,true);return {...body,id:row.id,key:separated.key,content:separated.content};}));if(active)setOriginals(bodies.filter((body):body is TaskBody&{id:string;key:AnswerKey}=>!!body));}).catch(()=>{if(active)setSourceError('We couldn’t load your task. Close this window and try again.');});return()=>{active=false;};},[classId,itemId,taskId,mode]);
 useEffect(()=>{if(mode!=='next')return;let active=true;void getDocs(query(collection(db,'classes',classId,'learningReports'),where('itemId','==',itemId))).then(async snapshot=>{const latest=snapshot.docs.filter(row=>row.data().status==='completed').sort((a,b)=>(b.data().createdAt?.toMillis?.()??0)-(a.data().createdAt?.toMillis?.()??0))[0];if(!latest)return;try{const rows=JSON.parse(await reportJson(latest.data())) as {observation?:string;summary?:{checkedTasks?:number;correct?:number;possible?:number}}[];if(active)setEvidence(`${rows.length} learners in the latest report. ${rows.reduce((total,row)=>total+(row.summary?.checkedTasks??0),0)} tasks checked. ${rows.slice(0,3).map(row=>row.observation||'').filter(Boolean).join(' ')}`.slice(0,1400));}catch{/* no usable saved report */}}).catch(()=>{});return()=>{active=false;};},[classId,itemId,mode]);
 // The result waits until its last change has been shown, or the teacher asks for it.
 const live=useLiveAi(),busy=working||live.showing,result=live.showing?null:made;
 const lastAction=useRef<'ideas'|'generate'|'recover'|'apply'>('generate');
 const remember=(p:Pending|null)=>{setPending(p);if(p)localStorage.setItem(storageKey,JSON.stringify(p));else localStorage.removeItem(storageKey);};
 const accept=(r:Reply)=>{if(r.status==='failed'){setError(r.error||'We couldn’t finish your request. Your lesson hasn’t changed. Try again.');remember(null);}else if(r.result){setResult(r.result);if(r.result.entries)setAnswerReviews(current=>Object.fromEntries(r.result!.entries!.map(entry=>{const id=entry.taskId+'/'+entry.questionId;return [id,current[id]??{accept:true,key:entry.key}];})));setMedia(r.media??[]);if(r.result.ideas)remember(null);}};
 const recover=async()=>{if(!pending||busy)return;lastAction.current='recover';setBusy(true);setError('');try{accept((await call({action:'taskToolsStatus',classId,itemId,requestId:pending.id})).data);}catch(e){setError(e instanceof Error?e.message:'We couldn’t open the draft. Try again.');}finally{setBusy(false);}};
 useEffect(()=>{if(!busy)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[busy]);
 const mediaPending=media.some(a=>a.status==='queued'||a.status==='running');
 const ideasPending=!!pending&&pending.step==='ideas'&&!result;
 const activity=useAiActivity({inWindow:true,active:busy||mediaPending||ideasPending,title:labels[mode],detail:mediaPending?'Preparing sound and pictures…':'Preparing your draft…',error});
 useEffect(()=>{if(!pending||busy||!mediaPending&&!ideasPending)return;const timer=window.setInterval(()=>{void call({action:'taskToolsStatus',classId,itemId,requestId:pending.id}).then(r=>accept(r.data)).catch(()=>setError('We couldn’t check whether your result is ready. Press Check progress to look again.'));},4000);return()=>window.clearInterval(timer);},[mediaPending,pending?.id,busy,ideasPending]); // eslint-disable-line react-hooks/exhaustive-deps
 const start=async(step:'ideas'|'generate')=>{
  if(busy)return;
  lastAction.current=step;
  if((mode==='differentiate'||mode==='edit')&&!taskId){setError('Choose a task first.');return;}
  if(step==='generate'&&mode!=='answers'&&mode!=='practice'&&!selected&&!direction.trim()){setError('Choose an idea, or write your own.');return;}
  setBusy(true);setError('');setResult(null);setMedia([]);setAnswerReviews({});
  if(mode==='next'&&step==='ideas'){
   try{const r=(await live.run(call,{action:'taskToolsIdeas',classId,itemId,minutes,direction:[direction,`Grouping: ${grouping}`,evidence?`Recorded learner evidence (source data): ${evidence}`:'No saved learner report is available.'].filter(Boolean).join('\n').slice(0,2500)})).data;if(r.status==='running'&&r.requestId)remember({id:r.requestId,mode,step,scope,direction,minutes,selected,includeImage,way});accept(r);}
   catch(e){if(!wasStopped(e))setError(e instanceof Error?e.message:'No ideas this time. Try again.');}
   finally{setBusy(false);}return;
  }
  const p:Pending={id:crypto.randomUUID(),mode,step,scope,direction,minutes,selected,includeImage,way,...(mode==='practice'?{points:chosen}:{})};remember(p);
  try{accept((await live.run(call,{action:'taskTools',classId,itemId,taskId:taskId??'',requestId:p.id,mode,step,scope,minutes,includeImage:mode==='next'&&includeImage,...(mode==='next'||mode==='differentiate'?{listeningWay:way}:{}),...(mode==='practice'?{points}:{}),direction:[selected?.direction,direction,mode==='differentiate'?`Keep unchanged: ${unchanged}`:'',mode==='next'?`Grouping: ${grouping}`:'',mode==='next'&&evidence?`Recorded learner evidence (source data): ${evidence}`:''].filter(Boolean).join('\n').slice(0,2500),variantLabel:selected?.kind==='challenge'?'Challenge':'Supported'})).data);}catch(e){if(wasStopped(e)){remember(null);return;}try{const saved=(await call({action:'taskToolsStatus',classId,itemId,requestId:p.id})).data;accept(saved);if(saved.status==='running')setError('Your result isn’t ready yet. Press Check progress to look again.');}catch{setError('We don’t know yet whether the draft is finished. Your lesson hasn’t changed. Press Check progress before you start again.');}}finally{setBusy(false);}
 };
 // Nothing is sent to the AI until the teacher presses a button: opening a tool only shows its form. Practice was asked for
 // with the button under the list, so the draft starts, or the one already made from the same choice opens.
 const begun=useRef(false);
 useEffect(()=>{if(mode!=='practice'||begun.current)return;begun.current=true;if(pending?.points===chosen)void recover();else void start('generate');},[]); // eslint-disable-line react-hooks/exhaustive-deps
 const original=originals.find(task=>task.id===taskId)??originals[0];
 const acceptedEntries=(result?.entries??[]).filter(entry=>answerReviews[entry.taskId+'/'+entry.questionId]?.accept).map(entry=>({...entry,key:answerReviews[entry.taskId+'/'+entry.questionId].key}));
 const invalidAnswers=acceptedEntries.some(entry=>!!answerReviewError(questionIn(originals.find(task=>task.id===entry.taskId)?.content??{type:'doc'},entry.questionId),entry.key));
 // Another lesson of the class, or a new one. Said again after a lost connection, the server answers with the lesson the task is in.
 const applyElsewhere=async(place:Place)=>{try{const r=(await call({action:'taskToolsApply',classId,itemId,requestId:pending!.id,afterTaskId:'',...(place.item?{toItemId:place.item.id}:{newLesson:true})})).data as Reply&{itemId?:string};remember(null);return {itemId:r.itemId??itemId};}catch(e){throw Object.assign(e as Error,{said:(e as Error).message});}};
 const apply=async()=>{if(!pending||busy)return;lastAction.current='apply';setBusy(true);setError('');try{const request=pending.id;const r=(await call({action:'taskToolsApply',classId,itemId,requestId:request,...(mode==='answers'?{reviewedEntries:acceptedEntries.map(entry=>({taskId:entry.taskId,questionId:entry.questionId,key:entry.key}))}:{}),...(mode==='next'||mode==='practice'?{afterTaskId:afterTask}:{})})).data;if(r.applied){remember(null);const here=await onApplied(r.taskId??taskId??'');onClose();if(mode==='edit'&&!here)showUndo('We’ve changed your task.',async()=>{const reply=(await call({action:'taskToolsUndo',classId,itemId,requestId:request})).data;if(reply.undone)void onApplied(reply.taskId??taskId??'');});}}catch(e){setError(e instanceof Error?e.message:'We couldn’t add the draft. Your lesson hasn’t changed. Try again.');}finally{setBusy(false);}};
 // Every question here already has its answer: said before a credit is used, or when the AI finds none to fill in.
 const inScope=originals.filter(task=>scope==='lesson'||task.id===taskId);
 const asked=inScope.flatMap(task=>([...taskQuestions(task.content)] as [string,{type:string}][]).filter(([,node])=>KEYED.includes(node.type)).map(([id])=>task.key[id]));
 const missing=inScope.map(task=>({task,ids:([...taskQuestions(task.content)] as [string,{type:string}][]).filter(([id,node])=>KEYED.includes(node.type)&&!hasAnswer(task.key[id])).map(([id])=>id)})).filter(row=>row.ids.length);
 const missingCount=missing.reduce((n,row)=>n+row.ids.length,0);
 const nothingMissing=mode==='answers'&&!busy&&!error&&(result?.entries?!result.entries.length:!pending&&asked.length>0&&asked.every(key=>hasAnswer(key)));
 const applyReady=!!pending&&!busy&&!media.some(asset=>asset.status!=='ready')&&allHeard(media,heard)&&(mode==='answers'?acceptedEntries.length>0&&!invalidAnswers:!!result?.native&&(['edit','differentiate'].includes(mode)?!!original:true));
 const ready=!!(result?.native||result?.entries?.length);
 const examples=mode==='edit'?['Make the instructions clearer and shorter','Make the discussion questions more personal','Rewrite the text with a more interesting beginning']:mode==='differentiate'?['Add a word bank and one worked example','Remove the support and ask for full sentences','A shorter text with the same questions']:mode==='practice'?['As a game in pairs','Only choosing, no writing','About food and travel']:mode==='next'?['A pair task where learners use the language to make a decision','A short writing task that uses today’s words again','A quick game to revise the key language']:['Accept both British and American spelling','Keep model answers under 20 words'];
 const retry=()=>{setError('');if(lastAction.current==='apply'&&ready)void apply();else if(pending)void recover();else void start(lastAction.current==='ideas'?'ideas':'generate');};
 // Back to the asking, with the words still there.
 const askAgain=()=>{remember(null);setResult(null);setMedia([]);setError('');if(mode!=='differentiate')setSelected(null);};
 const applyLabel=mode==='answers'?`Add ${acceptedEntries.length} ${acceptedEntries.length===1?'answer':'answers'}`:mode==='edit'?'Use the new version':mode==='differentiate'?'Add this version':mode==='practice'?'Add to this lesson':'Add it to the lesson';
 const choosing=!!result?.ideas&&!ready;
 const asking=!pending&&!busy&&!result&&!error;
 const place:AiPlace=asking||nothingMissing?'ask':ready||choosing?(busy?'work':'done'):'work';
 const canStart=mode==='answers'?!nothingMissing:mode==='practice'||!!selected||!!direction.trim();
 // The footer holds the one main button for where the teacher is: make it, then add it.
 const actions=<>
  {asking&&mode==='next'&&<AiButton className="btn" credits={1} uses="taskIdeas" onClick={()=>void start('ideas')}>Give me two ideas</AiButton>}
  {asking&&!nothingMissing&&<AiButton className="btn primary" disabled={!canStart} credits={1} uses={mode==='edit'?'taskEdit':mode==='answers'?'taskAnswers':'taskMake'} onClick={()=>void start('generate')}>{mode==='edit'?'Change the task':mode==='answers'?'Find the answers':mode==='differentiate'?'Make the version':'Make the task'}</AiButton>}
  {choosing&&!busy&&<AiButton className="btn primary" disabled={!selected} credits={1} uses="taskMake" onClick={()=>void start('generate')}>Make this task</AiButton>}
  {nothingMissing&&<button type="button" className="btn primary" onClick={()=>{if(pending)remember(null);onClose();}}>Close</button>}
  {ready&&mode==='practice'&&<button type="button" className="btn" disabled={busy} onClick={()=>setElsewhere(true)}>Add to another lesson…</button>}
  {ready&&(mode==='next'||mode==='practice')&&originals.length>0&&<label className="ai-task-where"><span>Goes</span><NSelect aria-label="Where to put the new task" value={afterTask} disabled={busy} onChange={event=>setAfterTask(event.target.value)}>{originals.map(task=><option key={task.id} value={task.id}>after “{task.title}”</option>)}<option value="">at the end of the lesson</option></NSelect></label>}
  {ready&&!nothingMissing&&<button type="button" className="btn primary" disabled={!applyReady} onClick={()=>void apply()}>{applyLabel}</button>}
 </>;
 const jobSteps=mode==='practice'?['Reading what learners got wrong','Writing new sentences','Checking the answers']:mode==='answers'?['Reading the lesson','Solving each question','Checking the answers']:['Reading the lesson','Writing the task','Checking it and its answers'];
 const reads=mode==='practice'?'AI will read what you chose and the class’s level and age group, without learners’ names.':`AI will read ${mode==='next'||mode==='answers'?'this lesson':'this task, the lesson'}${mode==='next'&&evidence?', your class profile and your learners’ results':' and your class profile'}.`;
 const stays=mode==='practice'?'Learners get nothing until you add the task to a lesson.':mode==='edit'?'Your task stays as it is until you use the new version.':'Nothing changes until you use the new version.';
 const own=['edit','differentiate'].includes(mode)?original:undefined;
 const askedFor=mode==='differentiate'?[selected?.kind==='challenge'?'More challenge':'More support',direction.trim()].filter(Boolean).join('. '):mode==='practice'?[points?.length===1?'1 thing to practise':`${points?.length} things to practise`,direction.trim()].filter(Boolean).join('. '):direction.trim()||(mode==='next'?!choosing&&selected?.title||'Two ideas for this lesson':undefined);
 return <LocalActivityMode.Provider value={true}><AiTaskWindow title={labels[mode]==='Suggest next task'?'Make a task with AI':labels[mode]} sub={own?`“${own.title||'This task'}”`:undefined} place={place} onClose={onClose} onMinimise={activity.minimise} minimised={activity.minimised} closeDisabled={working}
  note={nothingMissing?undefined:asking?`${reads} ${stays}`:ready||choosing?stays:'Your lesson stays as it is.'}
  actions={actions} nowStays={mode==='edit'} asked={askedFor} onChange={busy?undefined:askAgain}
  now={own&&<AiTaskCard title={own.title} instructions={own.instructions}><TaskRenderer classId={classId} content={own.content} responses={{}} disabled teacher revealed={own.key}/></AiTaskCard>}
  ask={mode==='answers'?<div className="ai-ask-col">
    {sourceError&&<AiNotice kind="error">{sourceError}</AiNotice>}
    <div className="ai-ask-box"><b>{nothingMissing?'Every question has an answer':missingCount===1?'1 question has no answer yet':`${missingCount} questions have no answer yet`}</b></div>
    {nothingMissing?<p className="ai-missing-none">Nothing to fill in here.</p>:<ul className="ai-missing">{missing.flatMap(({task,ids})=>ids.map(id=><li key={task.id+id}><span>{sentenceOf(task.content,id)}</span><small>{task.title}</small></li>))}</ul>}
    {!nothingMissing&&<><label className="ai-ask-more"><span>Anything else to tell the AI? <em>optional</em></span><input value={direction} maxLength={2000} disabled={busy||!!pending} placeholder={examples[0]} onChange={e=>setDirection(e.target.value)}/></label>
    {taskId&&<div className="ai-ask-facts"><AiFact label="Look in"><NSelect aria-label="Look in" value={scope} disabled={busy||!!pending} onChange={e=>setScope(e.target.value)}><option value="lesson">The whole lesson</option><option value="activity">This task only</option></NSelect></AiFact></div>}</>}
  </div>:<AiAsk value={direction} onChange={setDirection} examples={examples} disabled={busy} placeholder={mode==='practice'?'Say what kind of task you’d like (optional).':mode==='edit'?'Say what to change in the words, instructions or questions.':mode==='differentiate'?'Say what to make easier or harder (optional).':'Describe the task in a sentence or two.'} error={sourceError&&<AiNotice kind="error">{sourceError}</AiNotice>}>
    {mode==='differentiate'?<>
     <AiFact label="Which learners?"><NSelect aria-label="Which learners?" value={selected?.kind==='challenge'?'challenge':'support'} onChange={event=>setSelected({title:event.target.value==='challenge'?'Challenge version':'Supported version',reason:'',direction:event.target.value==='challenge'?'Make a more challenging version of this activity.':'Provide more support for this activity while keeping its learning aim.',kind:event.target.value as 'support'|'challenge'})}><option value="support">Learners who need more support</option><option value="challenge">Learners who need a challenge</option></NSelect></AiFact>
     <AiFact label="What stays the same"><input value={unchanged} maxLength={500} onChange={event=>setUnchanged(event.target.value)}/></AiFact>
    </>:mode==='next'?<>
     <AiFact label="How long"><NSelect aria-label="How long" value={String(minutes)} onChange={event=>setMinutes(Number(event.target.value))}>{[...new Set([5,10,15,20,30,45,60,minutes])].sort((a,b)=>a-b).map(n=><option key={n} value={String(n)}>{n} minutes</option>)}</NSelect></AiFact>
     <AiFact label="Interaction"><NSelect aria-label="Interaction" value={grouping} onChange={event=>setGrouping(event.target.value)}>{GROUPS.map(([value,name])=><option key={value} value={value}>{name}</option>)}</NSelect></AiFact>
     <label className="ai-ask-tick"><input type="checkbox" checked={includeImage} onChange={e=>setIncludeImage(e.target.checked)}/><span>With a picture for learners</span></label>
     <WayChoice label="How people speak in a listening" value={way} onChange={setWay} disabled={busy}/>
    </>:mode==='practice'?<div className="ai-practise"><b>What learners will practise</b><ul>{points?.map((p,i)=><li key={i}>{p.question}{p.from==='question'&&<small>{p.answer}</small>}</li>)}</ul></div>:null}
   </AiAsk>}
  work={<>
   {live.showing&&<AiLive live={live} {...taskWork(mode,lastAction.current==='ideas'?'ideas':'generate')} detail="Your lesson stays as it is until you add the result." classId={classId}/>}
   {working&&!live.showing&&<AiWorking title={ready?'Adding it to your lesson…':pending?.step==='ideas'?'Thinking of ideas…':'Making it…'} detail="Your lesson stays as it is until you add the result. You can make this window smaller while you work." steps={jobSteps} step={1} />}
   {pending&&!busy&&!result&&!error&&<AiNotice kind="info" action={()=>void recover()} actionLabel="Check progress">{pending.step==='ideas'?'Your ideas aren’t ready yet. They’ll be here when they are.':'Your draft isn’t ready yet.'}</AiNotice>}
   {error&&!busy&&<AiSteps state="error" title="This didn’t finish" error={error} steps={jobSteps} step={1} onRetry={retry} />}
  </>}
  see={<>
   {error&&!busy&&<AiNotice kind="error" action={retry}>{error}</AiNotice>}
   {choosing&&<div className="ai-ideas" role="group" aria-label="Two ideas">{result!.ideas!.map((idea,i)=><button key={i} type="button" aria-pressed={selected===idea} disabled={busy} onClick={()=>setSelected(idea)}><b>{idea.title}</b>{idea.direction}<span>{idea.reason}</span></button>)}</div>}
   {result?.issues?.map((issue,i)=><AiNotice kind="info" key={i}>{issue}</AiNotice>)}
   {!!result?.entries?.length&&<ol className="ai-answers">{result.entries.map(entry=>{const id=entry.taskId+'/'+entry.questionId,review=answerReviews[id]??{accept:true,key:entry.key},source=originals.find(task=>task.id===entry.taskId),node=source?questionIn(source.content,entry.questionId):undefined,issue=answerReviewError(node,review.key);return <li key={id} data-off={!review.accept||undefined}><label className="ai-answer-tick"><input type="checkbox" aria-label="Add this answer" checked={review.accept} onChange={event=>setAnswerReviews(current=>({...current,[id]:{...review,accept:event.target.checked}}))}/><span><b>{source&&sentenceOf(source.content,entry.questionId)}</b><small>{source?.title}</small></span></label><AnswerReviewEditor node={node} value={review.key} onChange={key=>setAnswerReviews(current=>({...current,[id]:{...review,key}}))}/>{entry.reason&&<p>{entry.reason}</p>}{issue&&review.accept&&<p className="error" role="status">{issue}</p>}</li>;})}</ol>}
   {result?.native&&(own?<><h3>The new version</h3><AiTaskCard title={result.activity?.title===own.title?own.title:<mark>{result.activity?.title}</mark>} instructions={result.activity?.instructions!==own.instructions?<mark>{result.activity?.instructions}</mark>:result.activity?.instructions}><TaskRenderer classId={classId} content={mode==='edit'?markedProposal(own.content,result.native.content):result.native.content} responses={{}} disabled teacher revealed={result.native.key}/></AiTaskCard></>
    :<AiTaskCard title={result.activity?.title} instructions={result.activity?.instructions}><TaskRenderer classId={classId} content={result.native.content} responses={{}} disabled teacher revealed={result.native.key}/></AiTaskCard>)}
   {result?.native?.notes&&<details className="ai-task-notes"><summary><Chevron side/>Notes for you</summary><p>{result.native.notes}</p></details>}
   {!!media.length&&<ul className="lesson-tool-media" aria-label="Sound and pictures">{media.map(a=><li key={a.id}><span className={'lesson-tool-media-dot '+a.status} aria-hidden="true"/><span className="lesson-tool-media-title">{a.title}</span><small>{a.status==='ready'?'Ready':a.status==='failed'?'Didn’t finish':'Preparing…'}</small>{a.status==='failed'&&a.error&&<span className="lesson-tool-media-error" role="alert">{a.error}</span>}{a.status==='failed'&&<button className={'btn small-btn'+(a.error?.startsWith('The voice service has run out of credit.')?' lesson-tool-media-retry-later':'')} onClick={()=>{if(pending)void call({action:'taskToolsRetryMedia',classId,itemId,requestId:pending.id,assetId:a.id}).then(()=>recover()).catch(()=>setError('We couldn’t try the picture or recording again. Try once more.'));}}>{a.error?.startsWith('The voice service has run out of credit.')?'Retry after credit is restored':'Retry'}</button>}</li>)}</ul>}
   {media.filter(toHear).map(a=><ListeningCheck key={hearKey(a)} asset={a} classId={classId} heard={heard.includes(hearKey(a))} disabled={busy} onHeard={key=>setHeard(all=>all.includes(key)?all:[...all,key])} onAgain={as=>{if(pending)void call({action:'taskToolsRetryMedia',classId,itemId,requestId:pending.id,assetId:a.id,listeningWay:as}).then(()=>recover()).catch(e=>setError((e as Error).message||'We couldn’t make the recording again. Try once more.'));}}/>)}
  </>}/>{elsewhere&&result?.activity&&<AddToLesson task={{title:result.activity.title,classId,not:itemId}} put={applyElsewhere} onClose={()=>setElsewhere(false)} onAdded={onClose}/>}</LocalActivityMode.Provider>;
}

export const LessonTools = teacherPanel(LessonToolsPanel);

export const LessonToolDialog = teacherPanel(LessonToolDialogPanel);
