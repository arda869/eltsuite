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
import { hasAnswer } from '../../functions/ai/task-keys.js';
import { TaskRenderer } from '../components/TaskRenderer';
import '../video/video.css';
import './LessonTools.css';
type Mode='answers'|'differentiate'|'next'|'edit';
type Idea={title:string;reason:string;direction:string;kind:'support'|'challenge'|'next'};
type Result={ideas?:Idea[];entries?:{taskId:string;questionId:string;reason:string;key:Record<string,unknown>}[];issues?:string[];activity?:{title:string;instructions:string};native?:{content:JSONContent;key:AnswerKey;notes:string}};
type Media={id:string;title:string;status:string;error?:string};
type Reply={status?:string;result?:Result;media?:Media[];error?:string;applied?:boolean;undone?:boolean;taskId?:string;requestId?:string};
type Pending={id:string;mode:Mode;step:'ideas'|'generate';scope:string;direction?:string;minutes?:number;selected?:Idea|null;includeImage?:boolean};
const call=liveCallable<Record<string,unknown>,Reply>('lessonAssistant',{timeout:420000});
const descriptions:Record<Mode,string>={answers:'Fill missing answers without replacing your existing answer key.',differentiate:'Make a supported or more challenging version of this activity.',next:'Suggest a purposeful activity that builds on this lesson.',edit:'Ask AI to revise the selected activity’s text, instructions and questions; review before applying.'};
const labels:Record<Mode,string>={edit:'Edit with AI',answers:'Fill in the answer key',differentiate:'Differentiate activity',next:'Suggest next activity'};
function LessonToolsPanel({classId,itemId,taskId,beforeOpen,onApplied}:{classId:string;itemId:string;taskId?:string;contextKey?:string;enabled?:boolean;beforeOpen:()=>Promise<void>;onApplied:(id:string)=>void}) {
 const [open,setOpen]=useState<Mode|null>(null);
 return <><div className="lesson-tool-toolbar" aria-label="AI lesson tools">{(Object.keys(labels) as Mode[]).map(mode=><AiButton key={mode} className="btn small" data-tip={descriptions[mode]} disabled={mode==='edit'&&!taskId} onClick={()=>void beforeOpen().then(()=>setOpen(mode)).catch(()=>{})}>{labels[mode]}</AiButton>)}{!taskId&&<small>Select an activity to edit it with AI.</small>}</div>{open&&<LessonToolDialog classId={classId} itemId={itemId} taskId={taskId} mode={open} onClose={()=>setOpen(null)} onApplied={onApplied}/>}</>;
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
 useEffect(()=>{let active=true;void getDocs(tasksCol(classId,itemId)).then(async snapshot=>{const rows=snapshot.docs.filter(row=>row.data().kind!=='section'&&(mode==='next'||mode==='answers'||row.id===taskId));const bodies=await Promise.all(rows.map(async row=>{const body=await lessonTaskBody({classId,itemId,taskId:row.id});if(!body)return null;const separated=splitKey(body.content,true);return {...body,id:row.id,key:separated.key,content:separated.content};}));if(active)setOriginals(bodies.filter((body):body is TaskBody&{id:string;key:AnswerKey}=>!!body));}).catch(()=>{if(active)setSourceError('Could not load the current activity for comparison. Close this window and try again.');});return()=>{active=false;};},[classId,itemId,taskId,mode]);
 useEffect(()=>{if(mode!=='next')return;let active=true;void getDocs(query(collection(db,'classes',classId,'learningReports'),where('itemId','==',itemId))).then(snapshot=>{const latest=snapshot.docs.filter(row=>row.data().status==='completed').sort((a,b)=>(b.data().createdAt?.toMillis?.()??0)-(a.data().createdAt?.toMillis?.()??0))[0];if(!latest||!active)return;try{const rows=JSON.parse(latest.data().reportsJson||'[]') as {observation?:string;summary?:{checkedTasks?:number;correct?:number;possible?:number}}[];setEvidence(`${rows.length} learners in the latest saved report. ${rows.reduce((total,row)=>total+(row.summary?.checkedTasks??0),0)} checked activity records. ${rows.slice(0,3).map(row=>row.observation||'').filter(Boolean).join(' ')}`.slice(0,1400));}catch{/* no usable saved report */}}).catch(()=>{});return()=>{active=false;};},[classId,itemId,mode]);
 // The result waits until its last change has been shown, or the teacher asks for it.
 const live=useLiveAi(),busy=working||live.showing,result=live.showing?null:made;
 const lastAction=useRef<'ideas'|'generate'|'recover'|'apply'>('generate');
 const remember=(p:Pending|null)=>{setPending(p);if(p)localStorage.setItem(storageKey,JSON.stringify(p));else localStorage.removeItem(storageKey);};
 const accept=(r:Reply)=>{if(r.status==='failed'){setError(r.error||'This request did not finish. Your lesson is unchanged.');remember(null);}else if(r.result){setResult(r.result);if(r.result.entries)setAnswerReviews(current=>Object.fromEntries(r.result!.entries!.map(entry=>{const id=entry.taskId+'/'+entry.questionId;return [id,current[id]??{accept:true,key:entry.key}];})));setMedia(r.media??[]);if(r.result.ideas)remember(null);}};
 const recover=async()=>{if(!pending||busy)return;lastAction.current='recover';setBusy(true);setError('');try{accept((await call({action:'taskToolsStatus',classId,itemId,requestId:pending.id})).data);}catch(e){setError(e instanceof Error?e.message:'Could not recover the draft.');}finally{setBusy(false);}};
 useEffect(()=>{if(!busy)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[busy]);
 const mediaPending=media.some(a=>a.status==='queued'||a.status==='running');
 const ideasPending=!!pending&&pending.step==='ideas'&&!result;
 const activity=useAiActivity({inWindow:true,active:busy||mediaPending||ideasPending,title:labels[mode],detail:mediaPending?'Preparing activity media…':'Preparing your draft…',error});
 useEffect(()=>{if(!pending||busy||!mediaPending&&!ideasPending)return;const timer=window.setInterval(()=>{void call({action:'taskToolsStatus',classId,itemId,requestId:pending.id}).then(r=>accept(r.data)).catch(()=>setError('Could not refresh preparation progress. Use Check progress.'));},4000);return()=>window.clearInterval(timer);},[mediaPending,pending?.id,busy,ideasPending]); // eslint-disable-line react-hooks/exhaustive-deps
 const start=async(step:'ideas'|'generate')=>{
  if(busy)return;
  lastAction.current=step;
  if((mode==='differentiate'||mode==='edit')&&!taskId){setError('Select an activity first.');return;}
  if(step==='generate'&&mode!=='answers'&&!selected&&!direction.trim()){setError('Choose an idea or describe the activity you want.');return;}
  setBusy(true);setError('');setResult(null);setMedia([]);setAnswerReviews({});setAppliedRequest('');
  if(mode==='next'&&step==='ideas'){
   try{const r=(await live.run(call,{action:'taskToolsIdeas',classId,itemId,minutes,direction:[direction,`Grouping: ${grouping}`,evidence?`Recorded learner evidence (source data): ${evidence}`:'No saved learner report is available.'].filter(Boolean).join('\n').slice(0,2500)})).data;if(r.status==='running'&&r.requestId)remember({id:r.requestId,mode,step,scope,direction,minutes,selected,includeImage});accept(r);}
   catch(e){if(!wasStopped(e))setError(e instanceof Error?e.message:'Could not prepare ideas. Please try again.');}
   finally{setBusy(false);}return;
  }
  const p:Pending={id:crypto.randomUUID(),mode,step,scope,direction,minutes,selected,includeImage};remember(p);
  try{accept((await live.run(call,{action:'taskTools',classId,itemId,taskId:taskId??'',requestId:p.id,mode,step,scope,minutes,includeImage:mode==='next'&&includeImage,direction:[selected?.direction,direction,mode==='differentiate'?`Keep unchanged: ${unchanged}`:'',mode==='next'?`Grouping: ${grouping}`:'',mode==='next'&&evidence?`Recorded learner evidence (source data): ${evidence}`:''].filter(Boolean).join('\n').slice(0,2500),variantLabel:selected?.kind==='challenge'?'Challenge':'Supported'})).data);}catch(e){if(wasStopped(e)){remember(null);return;}try{const saved=(await call({action:'taskToolsStatus',classId,itemId,requestId:p.id})).data;accept(saved);if(saved.status==='running')setError('The request is still running. Use Check progress to check again.');}catch{setError('We could not confirm whether the draft finished. Your lesson is unchanged. Use Check progress to check before starting again.');}}finally{setBusy(false);}
 };
 // Nothing is sent to the AI until the teacher presses a button: opening a tool only shows its form.
 const original=originals.find(task=>task.id===taskId)??originals[0];
 const acceptedEntries=(result?.entries??[]).filter(entry=>answerReviews[entry.taskId+'/'+entry.questionId]?.accept).map(entry=>({...entry,key:answerReviews[entry.taskId+'/'+entry.questionId].key}));
 const invalidAnswers=acceptedEntries.some(entry=>!!answerReviewError(questionIn(originals.find(task=>task.id===entry.taskId)?.content??{type:'doc'},entry.questionId),entry.key));
 const apply=async()=>{if(!pending||busy)return;lastAction.current='apply';setBusy(true);setError('');try{const request=pending.id;const r=(await call({action:'taskToolsApply',classId,itemId,requestId:request,...(mode==='answers'?{reviewedEntries:acceptedEntries.map(entry=>({taskId:entry.taskId,questionId:entry.questionId,key:entry.key}))}:{}),...(mode==='next'?{afterTaskId:afterTask}:{})})).data;if(r.applied){remember(null);onApplied(r.taskId??taskId??'');if(mode==='edit')setAppliedRequest(request);else onClose();}}catch(e){setError(e instanceof Error?e.message:'Could not apply the draft.');}finally{setBusy(false);}};
 const undo=async()=>{if(!appliedRequest||busy)return;setBusy(true);setError('');try{const reply=(await call({action:'taskToolsUndo',classId,itemId,requestId:appliedRequest})).data;if(reply.undone){onApplied(reply.taskId??taskId??'');onClose();}}catch(e){setError(e instanceof Error?e.message:'Could not undo the edit. Your current activity is unchanged.');}finally{setBusy(false);}};
 const applyReady=!!pending&&!busy&&!media.some(asset=>asset.status!=='ready')&&(mode==='answers'?acceptedEntries.length>0&&!invalidAnswers:!!result?.native&&(['edit','differentiate'].includes(mode)?!!original:true));
 const ready=!!(result?.native||result?.entries);
 const lede=mode==='edit'?'Describe changes to the wording, instructions or questions. Review the revised activity before applying it. Layout and media stay in place.':mode==='answers'?'Fills in missing inline answers and suggested responses. Answers you’ve written stay as they are.':mode==='differentiate'?'A version of this activity with more support or more challenge, keeping the same learning aim. It’s added as a separate version.':'Choose a purposeful next step, review it, then decide where to add it.';
 const examples=mode==='edit'?['Make the instructions clearer and shorter','Make the discussion questions more personal','Rewrite the reading with a more engaging opening']:mode==='differentiate'?['Add a word bank and one worked example','Remove the scaffolding and ask for full sentences','Shorter text, same questions']:mode==='next'?['A pair task where learners use the language to make a decision','A short writing task that reuses today’s vocabulary','A quick game to review the key language']:['Accept both British and American spelling','Keep model answers under 20 words'];
 const retry=()=>{setError('');if(lastAction.current==='apply'&&ready)void apply();else if(pending)void recover();else void start(lastAction.current==='ideas'?'ideas':'generate');};
 const startNote=mode==='edit'&&!direction.trim()?'Describe the changes you want to preview.':mode!=='answers'&&!selected&&!direction.trim()?'Choose an option or describe your activity to make a draft.':creditNote(1);
 const startAgain=()=>{remember(null);setResult(null);setMedia([]);setError('');setSelected(null);};
 const applyLabel=mode==='answers'?`Add ${acceptedEntries.length} ${acceptedEntries.length===1?'answer':'answers'}`:mode==='edit'?'Apply changes':mode==='differentiate'?'Add differentiated version':afterTask?'Add after this task':'Add activity to lesson';
 // The footer holds the one main button for where the teacher is: make a draft, then apply it.
 const actions=<>
  {pending&&!busy&&<button type="button" className="btn" onClick={startAgain}>Start a new draft</button>}
  {!pending&&!busy&&!ready&&mode!=='answers'&&mode!=='edit'&&<AiButton className="btn" credits={1} onClick={()=>void start('ideas')}>Suggest two options</AiButton>}
  {!pending&&!busy&&!ready&&<AiButton className="btn primary" disabled={mode!=='answers'&&!selected&&!direction.trim()} credits={1} onClick={()=>void start('generate')}>{mode==='edit'?'Preview changes':mode==='answers'?'Fill in missing answers':mode==='differentiate'?'Make the version':'Make the activity'}</AiButton>}
  {ready&&!appliedRequest&&<button type="button" className="btn primary" disabled={!applyReady} onClick={()=>void apply()}>{applyLabel}</button>}
 </>;
 const jobSteps=mode==='answers'?['Reading the lesson','Solving each question','Checking the answers']:['Reading the lesson','Writing the activity','Checking it and solving the key'];
 const waiting=!busy&&!error&&!result&&!pending&&!appliedRequest;
 return <LocalActivityMode.Provider value={true}><AIActionWindow title={onBlank?'Make an activity':labels[mode]} lede={onBlank?'Start blank, import material, or get ideas for the next activity.':lede} onClose={onClose} onMinimise={activity.minimise} minimised={activity.minimised} closeDisabled={working}
  note={busy?'Working… Your lesson stays as it is until you apply the result.':ready?(appliedRequest?'Changes applied.':'Nothing changes until you apply.'):pending?'Your draft is saved.':startNote}
  actions={actions}
  seeLabel={ready?(mode==='answers'?'Answers to check':mode==='edit'?'Before and after':'Your draft'):result?.ideas?'Options':'Preview'}
  header={!busy&&!result&&!pending&&<AiUses items={['This lesson',taskId?'The selected activity':false,'Your class profile',mode==='next'&&!!evidence?'Saved learner evidence':false]}/>}
  ask={<>
 {sourceError&&<AiNotice kind="error">{sourceError}</AiNotice>}
 {mode==='next'&&<details className="ai-evidence-note" open={!!evidence}><summary>Learner progress behind these suggestions</summary><p>{evidence||'No saved learner report is available for this lesson. Ideas will use the lesson and class profile.'}</p></details>}
 {onBlank&&<AiActions><button className="btn" disabled={busy} onClick={onBlank}>Start blank</button>{onImport&&<button className="btn" disabled={busy} onClick={onImport}>Upload existing material</button>}</AiActions>}
  {mode==='differentiate'&&<div className="ai-differentiate-options"><AiField label="Who is this version for?"><NSelect value={selected?.kind==='challenge'?'challenge':'support'} disabled={busy||!!pending} onChange={event=>setSelected({title:event.target.value==='challenge'?'Challenge version':'Supported version',reason:'',direction:event.target.value==='challenge'?'Make a more challenging version of this activity.':'Provide more support for this activity while keeping its learning aim.',kind:event.target.value as 'support'|'challenge'})}><option value="support">Learners who need more support</option><option value="challenge">Learners ready for more challenge</option></NSelect></AiField><AiField label="What stays the same"><input value={unchanged} maxLength={500} disabled={busy||!!pending} onChange={event=>setUnchanged(event.target.value)}/></AiField></div>}
  {mode==='next'&&<div className="ai-differentiate-options"><AiField label="Activity length (minutes)"><input type="number" min={1} max={60} value={minutes} disabled={busy||!!pending} onChange={event=>setMinutes(Math.max(1,Math.min(60,Number(event.target.value)||10)))}/></AiField><AiField label="Grouping"><NSelect value={grouping} disabled={busy||!!pending} onChange={event=>setGrouping(event.target.value)}>{['Individual','Pairs','Small groups','Whole class'].map(value=><option key={value}>{value}</option>)}</NSelect></AiField></div>}
  <AiField label={mode==='answers'?'Anything the AI should know':'What would you like?'} optional={mode!=='edit'} hint={mode==='answers'?'Rules for marking, spellings to accept, how long model answers should be.':result?.ideas?'Pick an option, or describe your own.':'Describe the activity in a sentence, or ask for options.'}>
   <textarea rows={2} maxLength={2000} value={direction} disabled={busy||!!pending} onChange={e=>setDirection(e.target.value)} placeholder={examples[0]}/>
  </AiField>
  {mode==='next'&&<label className="lesson-tool-image-choice"><input type="checkbox" checked={includeImage} disabled={busy||!!pending} onChange={e=>setIncludeImage(e.target.checked)}/><span>Add a picture for learners to use <small>AI can use a suitable picture from My Files or prepare a new one. You’ll review it before adding the activity.</small></span></label>}
  <AiExamples examples={examples} disabled={busy||!!pending} onPick={setDirection}/>
  <AiMore summary="Options">
   {mode==='answers'&&<AiField label="Answer-key scope"><NSelect aria-label="Answer-key scope" value={scope} disabled={busy||!!pending} onChange={e=>setScope(e.target.value)}><option value="lesson">Whole lesson</option><option value="activity">Selected activity</option></NSelect></AiField>}
   {mode==='differentiate'&&<AiField label="Activity length (minutes)"><input type="number" min={1} max={60} value={minutes} disabled={busy||!!pending} onChange={e=>setMinutes(Math.max(1,Math.min(60,Number(e.target.value)||10)))}/></AiField>}
  </AiMore>
  </>}
  see={<>
 {appliedRequest&&<AiNotice kind="info" action={()=>void undo()} actionLabel={busy?'Undoing…':'Undo changes'} actionDisabled={busy}>Changes applied. You can undo them here while the activity remains unchanged. The original is also in its saved versions.</AiNotice>}
 {waiting&&<p className="wn-see-empty">{mode==='answers'?'The answers we find appear here for you to check.':mode==='edit'?'Your changes appear here, beside the activity as it is now.':'Your draft appears here.'} Nothing changes until you apply.</p>}
 {result?.ideas&&!ready&&<div className="lesson-tool-ideas" role="group" aria-label="Suggested options">{result.ideas.map((idea,i)=><button key={i} type="button" aria-pressed={selected===idea} className={'lesson-tool-idea '+(selected===idea?'selected':'')} disabled={busy} onClick={()=>setSelected(idea)}><small>{idea.kind==='support'?'More support':idea.kind==='challenge'?'More challenge':'Option '+(i+1)}</small><strong>{idea.title}</strong><span>{idea.reason}</span><span className="lesson-tool-idea-direction">{idea.direction}</span></button>)}</div>}
 {live.showing&&<AiLive live={live} {...taskWork(mode,lastAction.current==='ideas'?'ideas':'generate')} detail="Your lesson stays as it is until you apply the result." classId={classId}/>}
 {working&&!live.showing&&<AiWorking title={result&&ready?'Saving your reviewed changes…':pending?.step==='ideas'||(!pending&&mode!=='answers'&&!selected&&!direction.trim())?'Thinking of options…':'Preparing your draft…'} detail="Your lesson stays unchanged until you apply the result. You can minimise this panel while you work." steps={jobSteps} step={1} />}
 {pending&&!busy&&!result&&<AiNotice kind="info" action={()=>void recover()} actionLabel="Check progress">{pending.step==='ideas'?'Options are still being prepared in the background. This panel updates when they’re ready.':'Your draft is saved and still being prepared.'}</AiNotice>}
 {error&&!busy&&<AiSteps state="error" title="This didn’t finish" error={error} steps={jobSteps} step={1} onRetry={retry} />}
 {ready&&!busy&&!appliedRequest&&!error&&<AiSteps state="done" title="Your draft is ready" detail="Check it below. Nothing changes until you apply it." steps={jobSteps} />}
 {result?.issues?.map((issue,i)=><AiNotice kind="info" key={i}>{issue}</AiNotice>)}
 {result?.entries&&<AiDraft title={`${result.entries.length} missing ${result.entries.length===1?'answer':'answers'} prepared`} note="Existing answers stay unchanged. Uncheck suggestions you don’t want, and edit any answer before adding it.">
  <details className="answer-existing"><summary>Existing answers · kept as they are</summary>{originals.map(task=><section key={task.id}><strong>{task.title}</strong><ul>{Object.entries(task.key).filter(([,key])=>hasAnswer(key)).map(([id,key])=><li key={id}>{answerText(key as unknown as Record<string,unknown>,questionIn(task.content,id))}</li>)}</ul></section>)}</details>
  <ol className="answer-review-list">{result.entries.map((entry,index)=>{const id=entry.taskId+'/'+entry.questionId,review=answerReviews[id]??{accept:true,key:entry.key},source=originals.find(task=>task.id===entry.taskId),node=source?questionIn(source.content,entry.questionId):undefined,issue=answerReviewError(node,review.key);return <li key={id} className={review.accept?'accepted':''}><header><label><input type="checkbox" checked={review.accept} onChange={event=>setAnswerReviews(current=>({...current,[id]:{...review,accept:event.target.checked}}))}/><strong>Answer {index+1}</strong></label><small>{source?.title}</small></header>{entry.reason&&<p>{entry.reason}</p>}<AnswerReviewEditor node={node} value={review.key} onChange={key=>setAnswerReviews(current=>({...current,[id]:{...review,key}}))}/>{issue&&review.accept&&<p className="error" role="status">{issue}</p>}</li>;})}</ol>
 </AiDraft>}
 {result?.native&&<AiDraft title={result.activity?.title} meta={mode==='edit'?'Review changes':mode==='differentiate'?(selected?.kind==='challenge'?'More challenge':'More support'):`${minutes} minutes · ${grouping}`}>
  {mode==='next'&&<AiField label="Add activity"><NSelect aria-label="New activity position" value={afterTask} disabled={busy} onChange={event=>setAfterTask(event.target.value)}><option value="">At the end of the lesson</option>{originals.map(task=><option key={task.id} value={task.id}>After {task.title}</option>)}</NSelect></AiField>}
  {original&&['edit','differentiate'].includes(mode)?<><p className="hint">Highlighted text differs from the current activity. Review questions and answers on both sides.</p><AIComparison before={<><strong>{original.title}</strong><p className="lesson-tool-instructions">{original.instructions}</p><TaskRenderer classId={classId} content={original.content} responses={{}} disabled teacher revealed={original.key}/></>} after={<><strong>{result.activity?.title}</strong><p className="lesson-tool-instructions">{result.activity?.instructions!==original.instructions?<mark>{result.activity?.instructions}</mark>:result.activity?.instructions}</p><TaskRenderer classId={classId} content={markedProposal(original.content,result.native.content)} responses={{}} disabled teacher revealed={result.native.key}/></>}/></>:<><p className="lesson-tool-instructions">{result.activity?.instructions}</p><div className="lesson-tool-preview"><TaskRenderer classId={classId} content={result.native.content} responses={{}} disabled teacher revealed={result.native.key}/></div></>}
  {result.native.notes&&<AiMore summary="Teacher notes"><p style={{whiteSpace:'pre-wrap',margin:0}}>{result.native.notes}</p></AiMore>}
 </AiDraft>}
 {!!media.length&&<ul className="lesson-tool-media" aria-label="Activity media">{media.map(a=><li key={a.id}><span className={'lesson-tool-media-dot '+a.status} aria-hidden="true"/><span className="lesson-tool-media-title">{a.title}</span><small>{a.status==='ready'?'Ready':a.status==='failed'?'Didn’t finish':'Preparing…'}</small>{a.status==='failed'&&a.error&&<span className="lesson-tool-media-error" role="alert">{a.error}</span>}{a.status==='failed'&&<button className={'btn small-btn'+(a.error?.startsWith('The voice service has run out of credit.')?' lesson-tool-media-retry-later':'')} onClick={()=>{if(pending)void call({action:'taskToolsRetryMedia',classId,itemId,requestId:pending.id,assetId:a.id}).then(()=>recover()).catch(()=>setError('We couldn’t retry this media. Please try again.'));}}>{a.error?.startsWith('The voice service has run out of credit.')?'Retry after credit is restored':'Retry'}</button>}</li>)}</ul>}
  </>}/></LocalActivityMode.Provider>;
}

export const LessonTools = teacherPanel(LessonToolsPanel);

export const LessonToolDialog = teacherPanel(LessonToolDialogPanel);
