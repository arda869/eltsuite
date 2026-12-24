import { Chevron } from '../components/Chevron';
import { LocalActivityMode } from '../communicative/LocalActivity';
import { NSelect } from '../components/Select';
import { teacherPanel } from '../ai/teacherPanel';
import { AiButton } from '../components/AiMark';
import { AiSteps } from '../components/AiSteps';
import { AiActions, AiDraft, AiExamples, AiField, AiMore, AiNotice, AiUses, AiWorking } from './kit';
import { creditNote } from '../components/Window';
import { useAiActivity } from '../components/AiActivity';
import { useEffect, useRef, useState } from 'react';
import { AiLive } from './live/AiLive';
import { taskWork } from './live/words';
import { liveCallable, useLiveAi, wasStopped } from './live/run';
import type { JSONContent } from '@tiptap/react';
import { splitKey, type AnswerKey } from '../lib/questions';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { tasksCol } from '../lib/tasks';
import { lessonTaskBody, type TaskBody } from '../lib/libtasks';
import { AIComparison } from '../components/WorkWindows';
import { AIActionWindow } from './ActionWindow';
import { AnswerReviewEditor, answerReviewError, answerText, questionIn, markedProposal, type ReviewedAnswer } from './AnswerReview';
import { hasAnswer, taskQuestions } from '../../functions/ai/task-keys.js';
import { TaskRenderer } from '../components/TaskRenderer';
import '../video/video.css';
import './LessonTools.css';
type Mode='answers'|'differentiate'|'next'|'edit';
type Idea={title:string;reason:string;direction:string;kind:'support'|'challenge'|'next'};
type Result={ideas?:Idea[];entries?:{taskId:string;questionId:string;reason:string;key:Record<string,unknown>}[];issues?:string[];activity?:{title:string;instructions:string};native?:{content:JSONContent;key:AnswerKey;notes:string}};
type Media={id:string;title:string;status:string;error?:string};
type Reply={status?:string;result?:Result;media?:Media[];error?:string;applied?:boolean;undone?:boolean;taskId?:string;requestId?:string};
type Pending={id:string;mode:Mode;step:'ideas'|'generate';scope:string;direction?:string;minutes?:number;selected?:Idea|null;includeImage?:boolean};
// The questions that have an answer to write down, as functions/ai/task-tools.js counts them.
const KEYED=['gap','choice','mcq','match','dropgap','order','writing','pq'];
const call=liveCallable<Record<string,unknown>,Reply>('lessonAssistant',{timeout:420000});
const descriptions:Record<Mode,string>={answers:'Fill in the missing answers. The answers you wrote stay.',differentiate:'Make a version of this task with more support or more challenge.',next:'Suggest a task that builds on this lesson.',edit:'Change the task’s words, instructions and questions. You check it before it goes in.'};
const labels:Record<Mode,string>={edit:'Edit with AI',answers:'Fill in the answer key',differentiate:'Make another version',next:'Suggest next task'};
function LessonToolsPanel({classId,itemId,taskId,beforeOpen,onApplied}:{classId:string;itemId:string;taskId?:string;contextKey?:string;enabled?:boolean;beforeOpen:()=>Promise<void>;onApplied:(id:string)=>void}) {
 const [open,setOpen]=useState<Mode|null>(null);
 return <><div className="lesson-tool-toolbar" aria-label="AI lesson tools">{(Object.keys(labels) as Mode[]).map(mode=><AiButton key={mode} className="btn small" data-tip={descriptions[mode]} disabled={mode==='edit'&&!taskId} onClick={()=>void beforeOpen().then(()=>setOpen(mode)).catch(()=>{})}>{labels[mode]}</AiButton>)}{!taskId&&<small>Choose a task to edit it with AI.</small>}</div>{open&&<LessonToolDialog classId={classId} itemId={itemId} taskId={taskId} mode={open} onClose={()=>setOpen(null)} onApplied={onApplied}/>}</>;
}
function LessonToolDialogPanel({classId,itemId,taskId,mode,onClose,onApplied,onBlank,onImport}:{classId:string;itemId:string;taskId?:string;mode:Mode;onClose:()=>void;onApplied:(id:string)=>void;onBlank?:()=>void;onImport?:()=>void}) {
 const storageKey=`lesson-tool:${classId}:${itemId}:${mode}`;
 const [pending,setPending]=useState<Pending|null>(()=>{try{return JSON.parse(localStorage.getItem(storageKey)??'null');}catch{return null;}});
 const [direction,setDirection]=useState(pending?.direction??''),[scope,setScope]=useState(pending?.scope??(mode==='answers'?'lesson':'activity')),[minutes,setMinutes]=useState(pending?.minutes??10);
 const [includeImage,setIncludeImage]=useState(pending?.includeImage??false);
 const [made,setResult]=useState<Result|null>(null),[media,setMedia]=useState<Media[]>([]),[working,setBusy]=useState(false),[error,setError]=useState('');
 const [selected,setSelected]=useState<Idea|null>(pending?.selected??(mode==='differentiate'?{title:'Supported version',reason:'',direction:'Provide more support for this activity while keeping its learning aim.',kind:'support'}:null));
 const [originals,setOriginals]=useState<(TaskBody&{id:string;key:AnswerKey})[]>([]),[sourceError,setSourceError]=useState('');
 const [answerReviews,setAnswerReviews]=useState<Record<string,ReviewedAnswer>>({}),[appliedRequest,setAppliedRequest]=useState('');
 const [unchanged,setUnchanged]=useState('Learning aim and topic'),[grouping,setGrouping]=useState('Pairs'),[afterTask,setAfterTask]=useState(taskId??'');
 const [evidence,setEvidence]=useState('');
 useEffect(()=>{let active=true;void getDocs(tasksCol(classId,itemId)).then(async snapshot=>{const rows=snapshot.docs.filter(row=>row.data().kind!=='section'&&(mode==='next'||mode==='answers'||row.id===taskId));const bodies=await Promise.all(rows.map(async row=>{const body=await lessonTaskBody({classId,itemId,taskId:row.id});if(!body)return null;const separated=splitKey(body.content,true);return {...body,id:row.id,key:separated.key,content:separated.content};}));if(active)setOriginals(bodies.filter((body):body is TaskBody&{id:string;key:AnswerKey}=>!!body));}).catch(()=>{if(active)setSourceError('We couldn’t load your task to compare. Close this window and try again.');});return()=>{active=false;};},[classId,itemId,taskId,mode]);
 useEffect(()=>{if(mode!=='next')return;let active=true;void getDocs(query(collection(db,'classes',classId,'learningReports'),where('itemId','==',itemId))).then(snapshot=>{const latest=snapshot.docs.filter(row=>row.data().status==='completed').sort((a,b)=>(b.data().createdAt?.toMillis?.()??0)-(a.data().createdAt?.toMillis?.()??0))[0];if(!latest||!active)return;try{const rows=JSON.parse(latest.data().reportsJson||'[]') as {observation?:string;summary?:{checkedTasks?:number;correct?:number;possible?:number}}[];setEvidence(`${rows.length} learners in the latest report. ${rows.reduce((total,row)=>total+(row.summary?.checkedTasks??0),0)} tasks checked. ${rows.slice(0,3).map(row=>row.observation||'').filter(Boolean).join(' ')}`.slice(0,1400));}catch{/* no usable saved report */}}).catch(()=>{});return()=>{active=false;};},[classId,itemId,mode]);
 // The result waits until its last change has been shown, or the teacher asks for it.
 const live=useLiveAi(),busy=working||live.showing,result=live.showing?null:made;
 const lastAction=useRef<'ideas'|'generate'|'recover'|'apply'>('generate');
 const remember=(p:Pending|null)=>{setPending(p);if(p)localStorage.setItem(storageKey,JSON.stringify(p));else localStorage.removeItem(storageKey);};
 const accept=(r:Reply)=>{if(r.status==='failed'){setError(r.error||'This didn’t finish. Your lesson hasn’t changed. Try again.');remember(null);}else if(r.result){setResult(r.result);if(r.result.entries)setAnswerReviews(current=>Object.fromEntries(r.result!.entries!.map(entry=>{const id=entry.taskId+'/'+entry.questionId;return [id,current[id]??{accept:true,key:entry.key}];})));setMedia(r.media??[]);if(r.result.ideas)remember(null);}};
 const recover=async()=>{if(!pending||busy)return;lastAction.current='recover';setBusy(true);setError('');try{accept((await call({action:'taskToolsStatus',classId,itemId,requestId:pending.id})).data);}catch(e){setError(e instanceof Error?e.message:'We couldn’t open the draft just now. Try again.');}finally{setBusy(false);}};
 useEffect(()=>{if(!busy)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[busy]);
 const mediaPending=media.some(a=>a.status==='queued'||a.status==='running');
 const ideasPending=!!pending&&pending.step==='ideas'&&!result;
 const activity=useAiActivity({inWindow:true,active:busy||mediaPending||ideasPending,title:labels[mode],detail:mediaPending?'Preparing sound and pictures…':'Preparing your draft…',error});
 useEffect(()=>{if(!pending||busy||!mediaPending&&!ideasPending)return;const timer=window.setInterval(()=>{void call({action:'taskToolsStatus',classId,itemId,requestId:pending.id}).then(r=>accept(r.data)).catch(()=>setError('We couldn’t check how it’s going. Press Check progress.'));},4000);return()=>window.clearInterval(timer);},[mediaPending,pending?.id,busy,ideasPending]); // eslint-disable-line react-hooks/exhaustive-deps
 const start=async(step:'ideas'|'generate')=>{
  if(busy)return;
  lastAction.current=step;
  if((mode==='differentiate'||mode==='edit')&&!taskId){setError('Choose a task first.');return;}
  if(step==='generate'&&mode!=='answers'&&!selected&&!direction.trim()){setError('Choose an idea, or say what you would like.');return;}
  setBusy(true);setError('');setResult(null);setMedia([]);setAnswerReviews({});setAppliedRequest('');
  if(mode==='next'&&step==='ideas'){
   try{const r=(await live.run(call,{action:'taskToolsIdeas',classId,itemId,minutes,direction:[direction,`Grouping: ${grouping}`,evidence?`Recorded learner evidence (source data): ${evidence}`:'No saved learner report is available.'].filter(Boolean).join('\n').slice(0,2500)})).data;if(r.status==='running'&&r.requestId)remember({id:r.requestId,mode,step,scope,direction,minutes,selected,includeImage});accept(r);}
   catch(e){if(!wasStopped(e))setError(e instanceof Error?e.message:'We couldn’t think of ideas just now. Try again.');}
   finally{setBusy(false);}return;
  }
  const p:Pending={id:crypto.randomUUID(),mode,step,scope,direction,minutes,selected,includeImage};remember(p);
  try{accept((await live.run(call,{action:'taskTools',classId,itemId,taskId:taskId??'',requestId:p.id,mode,step,scope,minutes,includeImage:mode==='next'&&includeImage,direction:[selected?.direction,direction,mode==='differentiate'?`Keep unchanged: ${unchanged}`:'',mode==='next'?`Grouping: ${grouping}`:'',mode==='next'&&evidence?`Recorded learner evidence (source data): ${evidence}`:''].filter(Boolean).join('\n').slice(0,2500),variantLabel:selected?.kind==='challenge'?'Challenge':'Supported'})).data);}catch(e){if(wasStopped(e)){remember(null);return;}try{const saved=(await call({action:'taskToolsStatus',classId,itemId,requestId:p.id})).data;accept(saved);if(saved.status==='running')setError('It’s still being made. Press Check progress to look again.');}catch{setError('We don’t know yet whether the draft is finished. Your lesson hasn’t changed. Press Check progress before you start again.');}}finally{setBusy(false);}
 };
 // Nothing is sent to the AI until the teacher presses a button: opening a tool only shows its form.
 const original=originals.find(task=>task.id===taskId)??originals[0];
 const acceptedEntries=(result?.entries??[]).filter(entry=>answerReviews[entry.taskId+'/'+entry.questionId]?.accept).map(entry=>({...entry,key:answerReviews[entry.taskId+'/'+entry.questionId].key}));
 const invalidAnswers=acceptedEntries.some(entry=>!!answerReviewError(questionIn(originals.find(task=>task.id===entry.taskId)?.content??{type:'doc'},entry.questionId),entry.key));
 const apply=async()=>{if(!pending||busy)return;lastAction.current='apply';setBusy(true);setError('');try{const request=pending.id;const r=(await call({action:'taskToolsApply',classId,itemId,requestId:request,...(mode==='answers'?{reviewedEntries:acceptedEntries.map(entry=>({taskId:entry.taskId,questionId:entry.questionId,key:entry.key}))}:{}),...(mode==='next'?{afterTaskId:afterTask}:{})})).data;if(r.applied){remember(null);onApplied(r.taskId??taskId??'');if(mode==='edit')setAppliedRequest(request);else onClose();}}catch(e){setError(e instanceof Error?e.message:'We couldn’t add the draft just now. Your lesson hasn’t changed. Try again.');}finally{setBusy(false);}};
 const undo=async()=>{if(!appliedRequest||busy)return;setBusy(true);setError('');try{const reply=(await call({action:'taskToolsUndo',classId,itemId,requestId:appliedRequest})).data;if(reply.undone){onApplied(reply.taskId??taskId??'');onClose();}}catch(e){setError(e instanceof Error?e.message:'We couldn’t undo that just now. Your task hasn’t changed. Try again.');}finally{setBusy(false);}};
 // Every question here already has its answer: said before a credit is used, or when the AI finds none to fill in.
 const inScope=originals.filter(task=>scope==='lesson'||task.id===taskId);
 const asked=inScope.flatMap(task=>([...taskQuestions(task.content)] as [string,{type:string}][]).filter(([,node])=>KEYED.includes(node.type)).map(([id])=>task.key[id]));
 const nothingMissing=mode==='answers'&&!busy&&!error&&!appliedRequest&&(result?.entries?!result.entries.length:!pending&&asked.length>0&&asked.every(key=>hasAnswer(key)));
 const applyReady=!!pending&&!busy&&!media.some(asset=>asset.status!=='ready')&&(mode==='answers'?acceptedEntries.length>0&&!invalidAnswers:!!result?.native&&(['edit','differentiate'].includes(mode)?!!original:true));
 const ready=!!(result?.native||result?.entries);
 const lede=mode==='edit'?'Say what to change in the words, instructions or questions. The layout, pictures and sound stay as they are.':mode==='answers'?'Fills in the answers that are missing. The answers you wrote stay as they are.':mode==='differentiate'?'A version of this task with more support or more challenge, with the same aim. It’s added beside this one.':'Say what you’d like, check it, then choose where it goes.';
 const examples=mode==='edit'?['Make the instructions clearer and shorter','Make the discussion questions more personal','Rewrite the reading with a more engaging opening']:mode==='differentiate'?['Add a word bank and one worked example','Remove the scaffolding and ask for full sentences','Shorter text, same questions']:mode==='next'?['A pair task where learners use the language to make a decision','A short writing task that reuses today’s vocabulary','A quick game to review the key language']:['Accept both British and American spelling','Keep model answers under 20 words'];
 const retry=()=>{setError('');if(lastAction.current==='apply'&&ready)void apply();else if(pending)void recover();else void start(lastAction.current==='ideas'?'ideas':'generate');};
 const startNote=mode==='edit'&&!direction.trim()?'Say what to change first.':mode!=='answers'&&!selected&&!direction.trim()?'Say what you’d like first, or ask for two options.':creditNote(1);
 const startAgain=()=>{remember(null);setResult(null);setMedia([]);setError('');setSelected(null);};
 const applyLabel=mode==='answers'?`Add ${acceptedEntries.length} ${acceptedEntries.length===1?'answer':'answers'}`:mode==='edit'?'Apply changes':mode==='differentiate'?'Add this version':afterTask?'Add after this task':'Add to the lesson';
 // The footer holds the one main button for where the teacher is: make a draft, then apply it.
 const actions=<>
  {pending&&!busy&&!nothingMissing&&<button type="button" className="btn" onClick={startAgain}>Start a new draft</button>}
  {!pending&&!busy&&!ready&&mode!=='answers'&&mode!=='edit'&&<AiButton className="btn" credits={1} onClick={()=>void start('ideas')}>Suggest two options</AiButton>}
  {!pending&&!busy&&!ready&&!nothingMissing&&<AiButton className="btn primary" disabled={mode!=='answers'&&!selected&&!direction.trim()} credits={1} onClick={()=>void start('generate')}>{mode==='edit'?'Preview changes':mode==='answers'?'Fill in missing answers':mode==='differentiate'?'Make the version':'Make the task'}</AiButton>}
  {nothingMissing&&<button type="button" className="btn primary" onClick={()=>{if(pending)remember(null);onClose();}}>Close</button>}
  {ready&&!appliedRequest&&!nothingMissing&&<button type="button" className="btn primary" disabled={!applyReady} onClick={()=>void apply()}>{applyLabel}</button>}
 </>;
 const jobSteps=mode==='answers'?['Reading the lesson','Solving each question','Checking the answers']:['Reading the lesson','Writing the task','Checking it and its answers'];
 const waiting=!nothingMissing&&!busy&&!error&&!result&&!pending&&!appliedRequest;
 return <LocalActivityMode.Provider value={true}><AIActionWindow title={onBlank?'Make a task with AI':labels[mode]} lede={lede} onClose={onClose} onMinimise={activity.minimise} minimised={activity.minimised} closeDisabled={working}
  note={nothingMissing?undefined:busy?'Working… Your lesson stays as it is until you add the result.':ready?(appliedRequest?'Your changes are in the task.':'Nothing changes until you add it.'):pending?'Your draft is kept.':startNote}
  actions={actions}
  seeLabel={ready?(mode==='answers'?'Answers to check':mode==='edit'?'Before and after':'Your draft'):result?.ideas?'Options':'Preview'}
  header={!busy&&!result&&!pending&&<AiUses items={['This lesson',taskId?'This task':false,'Your class profile',mode==='next'&&!!evidence?'How your learners are doing':false]}/>}
  ask={<>
 {sourceError&&<AiNotice kind="error">{sourceError}</AiNotice>}
 {mode==='next'&&<details className="ai-evidence-note" open={!!evidence}><summary className="has-chevron"><Chevron side />How your learners are doing</summary><p>{evidence||'No report for this lesson yet. Ideas come from the lesson and your class profile.'}</p></details>}
 {onBlank&&<AiActions><button className="btn" disabled={busy} onClick={onBlank}>Start blank</button>{onImport&&<button className="btn" disabled={busy} onClick={onImport}>Import a task</button>}</AiActions>}
  {mode==='differentiate'&&<div className="ai-differentiate-options"><AiField label="Who is this version for?"><NSelect value={selected?.kind==='challenge'?'challenge':'support'} disabled={busy||!!pending} onChange={event=>setSelected({title:event.target.value==='challenge'?'Challenge version':'Supported version',reason:'',direction:event.target.value==='challenge'?'Make a more challenging version of this activity.':'Provide more support for this activity while keeping its learning aim.',kind:event.target.value as 'support'|'challenge'})}><option value="support">Learners who need more support</option><option value="challenge">Learners ready for more challenge</option></NSelect></AiField><AiField label="What stays the same"><input value={unchanged} maxLength={500} disabled={busy||!!pending} onChange={event=>setUnchanged(event.target.value)}/></AiField></div>}
  {mode==='next'&&<div className="ai-differentiate-options"><AiField label="How long (minutes)"><input type="number" min={1} max={60} value={minutes} disabled={busy||!!pending} onChange={event=>setMinutes(Math.max(1,Math.min(60,Number(event.target.value)||10)))}/></AiField><AiField label="Grouping"><NSelect value={grouping} disabled={busy||!!pending} onChange={event=>setGrouping(event.target.value)}>{['Individual','Pairs','Small groups','Whole class'].map(value=><option key={value}>{value}</option>)}</NSelect></AiField></div>}
  <AiField label={mode==='answers'?'Anything the AI should know':'What would you like?'} optional={mode!=='edit'} hint={mode==='answers'?'Rules for marking, spellings to accept, how long model answers should be.':mode==='edit'?'Say what to change.':mode==='differentiate'?'Say what to make easier or harder.':result?.ideas?'Pick an option, or describe your own.':'Describe the task in a sentence, or ask for options.'}>
   <textarea rows={2} maxLength={2000} value={direction} disabled={busy||!!pending} onChange={e=>setDirection(e.target.value)} placeholder={examples[0]}/>
  </AiField>
  {mode==='next'&&<label className="lesson-tool-image-choice"><input type="checkbox" checked={includeImage} disabled={busy||!!pending} onChange={e=>setIncludeImage(e.target.checked)}/><span>Add a picture for learners to use <small>From My Files, or a new one. You’ll check it before it goes in.</small></span></label>}
  <AiExamples examples={examples} disabled={busy||!!pending} onPick={setDirection}/>
  {(mode==='answers'||mode==='differentiate')&&<AiMore summary="Options">
   {mode==='answers'&&<AiField label="Which answers"><NSelect aria-label="Which answers" value={scope} disabled={busy||!!pending} onChange={e=>setScope(e.target.value)}><option value="lesson">Whole lesson</option><option value="activity">This task</option></NSelect></AiField>}
   {mode==='differentiate'&&<AiField label="How long (minutes)"><input type="number" min={1} max={60} value={minutes} disabled={busy||!!pending} onChange={e=>setMinutes(Math.max(1,Math.min(60,Number(e.target.value)||10)))}/></AiField>}
  </AiMore>}
  </>}
  see={<>
 {appliedRequest&&<AiNotice kind="info" action={()=>void undo()} actionLabel={busy?'Undoing…':'Undo changes'} actionDisabled={busy}>Your changes are in the task. You can undo them here until you change it again. The task as it was is also in its earlier versions.</AiNotice>}
 {waiting&&<p className="wn-see-empty">{mode==='answers'?'The answers we find appear here for you to check.':mode==='edit'?'Your changes appear here, beside the task as it is now.':'Your draft appears here.'} Nothing changes until you add it.</p>}
 {result?.ideas&&!ready&&<div className="lesson-tool-ideas" role="group" aria-label="Suggested options">{result.ideas.map((idea,i)=><button key={i} type="button" aria-pressed={selected===idea} className={'lesson-tool-idea '+(selected===idea?'selected':'')} disabled={busy} onClick={()=>setSelected(idea)}><small>{idea.kind==='support'?'More support':idea.kind==='challenge'?'More challenge':'Option '+(i+1)}</small><strong>{idea.title}</strong><span>{idea.reason}</span><span className="lesson-tool-idea-direction">{idea.direction}</span></button>)}</div>}
 {live.showing&&<AiLive live={live} {...taskWork(mode,lastAction.current==='ideas'?'ideas':'generate')} detail="Your lesson stays as it is until you add the result." classId={classId}/>}
 {working&&!live.showing&&<AiWorking title={result&&ready?'Adding your changes…':pending?.step==='ideas'||(!pending&&mode!=='answers'&&!selected&&!direction.trim())?'Thinking of options…':'Preparing your draft…'} detail="Your lesson stays as it is until you add the result. You can make this window small while you work." steps={jobSteps} step={1} />}
 {pending&&!busy&&!result&&<AiNotice kind="info" action={()=>void recover()} actionLabel="Check progress">{pending.step==='ideas'?'Options are still being prepared in the background. This window shows them when they’re ready.':'Your draft is still being made.'}</AiNotice>}
 {error&&!busy&&<AiSteps state="error" title="This didn’t finish" error={error} steps={jobSteps} step={1} onRetry={retry} />}
 {ready&&!busy&&!appliedRequest&&!error&&!nothingMissing&&<AiSteps state="done" title="Your draft is ready" detail="Check it below. Nothing changes until you add it." steps={jobSteps} />}
 {nothingMissing&&<AiNotice kind="info">Nothing is missing. Every question has an answer.</AiNotice>}
 {!nothingMissing&&result?.issues?.map((issue,i)=><AiNotice kind="info" key={i}>{issue}</AiNotice>)}
 {!!result?.entries?.length&&<AiDraft title={`${result.entries.length} missing ${result.entries.length===1?'answer':'answers'}`} note="The answers you wrote stay. Untick any you don’t want, and change any answer before you add it.">
  <details className="answer-existing"><summary className="has-chevron"><Chevron side />Your answers · kept as they are</summary>{originals.map(task=><section key={task.id}><strong>{task.title}</strong><ul>{Object.entries(task.key).filter(([,key])=>hasAnswer(key)).map(([id,key])=><li key={id}>{answerText(key as unknown as Record<string,unknown>,questionIn(task.content,id))}</li>)}</ul></section>)}</details>
  <ol className="answer-review-list">{result.entries.map((entry,index)=>{const id=entry.taskId+'/'+entry.questionId,review=answerReviews[id]??{accept:true,key:entry.key},source=originals.find(task=>task.id===entry.taskId),node=source?questionIn(source.content,entry.questionId):undefined,issue=answerReviewError(node,review.key);return <li key={id} className={review.accept?'accepted':''}><header><label><input type="checkbox" checked={review.accept} onChange={event=>setAnswerReviews(current=>({...current,[id]:{...review,accept:event.target.checked}}))}/><strong>Answer {index+1}</strong></label><small>{source?.title}</small></header>{entry.reason&&<p>{entry.reason}</p>}<AnswerReviewEditor node={node} value={review.key} onChange={key=>setAnswerReviews(current=>({...current,[id]:{...review,key}}))}/>{issue&&review.accept&&<p className="error" role="status">{issue}</p>}</li>;})}</ol>
 </AiDraft>}
 {result?.native&&<AiDraft title={result.activity?.title} meta={mode==='edit'?'Check the changes':mode==='differentiate'?(selected?.kind==='challenge'?'More challenge':'More support'):`${minutes} minutes · ${grouping}`}>
  {mode==='next'&&<AiField label="Where it goes"><NSelect aria-label="Where the new task goes" value={afterTask} disabled={busy} onChange={event=>setAfterTask(event.target.value)}><option value="">At the end of the lesson</option>{originals.map(task=><option key={task.id} value={task.id}>After {task.title}</option>)}</NSelect></AiField>}
  {original&&['edit','differentiate'].includes(mode)?<><p className="hint">The highlighted words are new. Check the questions and answers on both sides.</p><AIComparison before={<><strong>{original.title}</strong><p className="lesson-tool-instructions">{original.instructions}</p><TaskRenderer classId={classId} content={original.content} responses={{}} disabled teacher revealed={original.key}/></>} after={<><strong>{result.activity?.title}</strong><p className="lesson-tool-instructions">{result.activity?.instructions!==original.instructions?<mark>{result.activity?.instructions}</mark>:result.activity?.instructions}</p><TaskRenderer classId={classId} content={markedProposal(original.content,result.native.content)} responses={{}} disabled teacher revealed={result.native.key}/></>}/></>:<><p className="lesson-tool-instructions">{result.activity?.instructions}</p><div className="lesson-tool-preview"><TaskRenderer classId={classId} content={result.native.content} responses={{}} disabled teacher revealed={result.native.key}/></div></>}
  {result.native.notes&&<AiMore summary="Teacher’s notes"><p style={{whiteSpace:'pre-wrap',margin:0}}>{result.native.notes}</p></AiMore>}
 </AiDraft>}
 {!!media.length&&<ul className="lesson-tool-media" aria-label="Sound and pictures">{media.map(a=><li key={a.id}><span className={'lesson-tool-media-dot '+a.status} aria-hidden="true"/><span className="lesson-tool-media-title">{a.title}</span><small>{a.status==='ready'?'Ready':a.status==='failed'?'Didn’t finish':'Preparing…'}</small>{a.status==='failed'&&a.error&&<span className="lesson-tool-media-error" role="alert">{a.error}</span>}{a.status==='failed'&&<button className={'btn small-btn'+(a.error?.startsWith('The voice service has run out of credit.')?' lesson-tool-media-retry-later':'')} onClick={()=>{if(pending)void call({action:'taskToolsRetryMedia',classId,itemId,requestId:pending.id,assetId:a.id}).then(()=>recover()).catch(()=>setError('We couldn’t try that again just now. Try once more.'));}}>{a.error?.startsWith('The voice service has run out of credit.')?'Retry after credit is restored':'Retry'}</button>}</li>)}</ul>}
  </>}/></LocalActivityMode.Provider>;
}

export const LessonTools = teacherPanel(LessonToolsPanel);

export const LessonToolDialog = teacherPanel(LessonToolDialogPanel);
