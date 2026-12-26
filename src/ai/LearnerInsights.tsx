import { Chevron } from '../components/Chevron';
import { NSelect } from '../components/Select';
import { teacherPanel } from '../ai/teacherPanel';
import { AiNotice } from './kit';
import { AiButton, AiMark } from '../components/AiMark';
import { MARK_LABEL, ProgressMarkIcon, WinMinimiseIcon, Window, type ProgressMark } from '../components/Window';
import { useAiActivity } from '../components/AiActivity';
import {useEffect,useRef,useState} from 'react';
import {collection,onSnapshot,query,where} from 'firebase/firestore';
import {AiLive} from './live/AiLive';
import {liveCallable,useLiveAi} from './live/run';
import {suiteWork} from './live/words';
import {db} from '../lib/firebase';
import {reportJson} from './reportRows';
import './LessonTools.css';
import './review-windows.css';
type Evidence={id:string;itemId:string;taskId:string;title:string;score:number;total:number;checked:boolean;activeMs:number|null;submissions:number|null;questions:{id:string;type:string;answered:boolean;marked:boolean;correct:number;possible:number;savedRevisions?:number;resubmissions?:number}[]};
// The kinds of question, as teachers know them (editor/addCatalogue.data.ts).
const QUESTION:Record<string,string>={gap:'Gap',dropgap:'Gap',choice:'Multiple choice',mcq:'Multiple choice',match:'Matching',order:'Put in order',writing:'Writing',survey:'Questionnaire',reflect:'Reflection',upload:'File upload'};
const when=(at:number)=>new Date(at).toLocaleString('en-GB',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}).replace(' at ',', ');
type LearnerReport={learnerId:string;name:string;summary:{lessonCount:number;checkedTasks:number;correct:number;possible:number;sufficientHistory:boolean;limitations:string[]};observation:string;likelyExperience:string;suggestions:{text:string;evidenceIds:string[]}[];evidenceIds:string[];records:Evidence[]};
type Report={id:string;kind:string;taskId?:string;status:string;aiStatus?:string;error?:string;reportsJson?:string;createdAt?:{toMillis:()=>number}};
// isOpen and onOpenChange: opened from the Actions panel, which has its own tile, so there is no button here.
function LearnerInsightsPanel({classId,itemId,taskId,beforeOpen,isOpen,onOpenChange}:{classId:string;itemId:string;taskId?:string;beforeOpen:()=>Promise<void>;isOpen?:boolean;onOpenChange?:(open:boolean)=>void}) {
 const [scope,setScope]=useState<'activity'|'lesson'>('lesson');
 const [ownOpen,setOwnOpen]=useState(false),controlled=isOpen!==undefined,open=controlled?isOpen:ownOpen,setOpen=(next:boolean)=>{if(onOpenChange)onOpenChange(next);if(!controlled)setOwnOpen(next);};
 const [reports,setReports]=useState<Report[]>([]),[selected,setSelected]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{if(!open)return;let news=0;const failed=()=>setError('We couldn’t load the reports just now. Close this window and open it again.');const stop=onSnapshot(query(collection(db,'classes',classId,'learningReports'),where('itemId','==',itemId)),s=>{const turn=++news;void Promise.all(s.docs.map(async d=>({...d.data(),id:d.id,reportsJson:await reportJson(d.data())} as Report))).then(all=>{if(turn===news)setReports(all.sort((a,b)=>(b.createdAt?.toMillis?.()??0)-(a.createdAt?.toMillis?.()??0)));},failed);},failed);return()=>{news=-1;stop();};},[open,classId,itemId]);
 const start=async(scope:'activity'|'lesson',sourceReportId?:string)=>{if(scope==='activity'&&!taskId){setError('Choose a task first.');return;}setBusy(true);setError('');try{await beforeOpen();const requestId=crypto.randomUUID();await liveCallable('lessonAssistant')({action:'readiness',classId,itemId,taskId:scope==='activity'?taskId:'',requestId,...(sourceReportId?{sourceReportId}:{})});setSelected(requestId);}catch(e){setError(e instanceof Error?e.message:'We couldn’t make the report just now. Try again.');}finally{setBusy(false);}};
 const report=reports.find(r=>r.id===selected)??reports[0];let learners:LearnerReport[]=[];try{learners=JSON.parse(report?.reportsJson??'[]');}catch{}
 const activity=useAiActivity({inWindow:true,active:busy||!!report&&['queued','running'].includes(report.status),title:'How your learners are doing',detail:'Reading your learners’ recent work…',error,enabled:open});
 const needsReview=learners.filter(learner=>learner.records.some(record=>record.questions.some(question=>question.answered&&!question.marked))).length;
 const checking=busy||!!report&&['queued','running'].includes(report.status);
 // The report is written on our side, so its steps come from its own record: what it has read, then the writing.
 const live=useLiveAi(),read=learners.length,at=busy||report?.status==='queued'?'':report?.status??'';
 useEffect(()=>{if(checking&&!live.showing){live.begin();live.setStage('read');}if(!checking&&live.showing)live.settle();},[checking]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(checking&&at==='running'&&read){live.note(`I’ve read the work of ${read} ${read===1?'learner':'learners'}.`,'read');live.setStage('write');}},[checking,at,read]); // eslint-disable-line react-hooks/exhaustive-deps
 // The grid (board 08, progress): a row for each learner, a column for each activity in the report.
 // Right and wrong only where the activity was checked; open answers are shown, not marked.
 const tasks:{id:string;title:string}[]=[];for(const learner of learners)for(const record of learner.records)if(!tasks.some(task=>task.id===record.taskId))tasks.push({id:record.taskId,title:record.title});
 const markOf=(record?:Evidence):ProgressMark=>!record||!record.questions.some(question=>question.answered)?'none':record.checked&&record.total>0?(record.score>=record.total?'right':record.score>0?'part':'wrong'):'open';
 const [helpFirst,setHelpFirst]=useState(false);
 const need=(learner:LearnerReport)=>learner.records.reduce((sum,record)=>{const mark=markOf(record);return sum+(mark==='wrong'?3:mark==='part'?2:mark==='open'?1:0);},0);
 const ordered=helpFirst?[...learners].sort((a,b)=>need(b)-need(a)):learners;
 const list=useRef<HTMLDivElement>(null);
 const cardId=(id:string)=>'insights-'+id.replace(/[^\w-]/g,'_');
 const show=(id:string)=>{const card=list.current?.querySelector<HTMLElement>('#'+cardId(id));if(!card)return;const evidence=card.querySelector('details');if(evidence)evidence.open=true;card.scrollIntoView({block:'start',behavior:'smooth'});card.focus({preventScroll:true});};
 const close=()=>setOpen(false);
 return <>{!controlled&&<AiButton className="btn small" data-tip="See how learners did in this task or lesson, with ideas for what to do next." onClick={()=>{setOpen(true);setError('');}}>How learners are doing</AiButton>}{open&&<Window kicker={<span className="ai-action-kicker"><AiMark size={14}/>With AI</span>} title="How your learners are doing" label="How your learners are doing" sub="See who needs help, and with what." size="xl" steady hidden={activity.minimised} outsideCloses={false} onClose={close} className="lesson-tool-dialog learner-insights-window"
  headActions={<button type="button" className="win-btn" onClick={activity.minimise} aria-label="Minimise" data-tip="Minimise: keep it running in the corner while you work"><WinMinimiseIcon/></button>}
  note="A report reads the last 300 answers in this class. Opening an earlier one uses no credits."
  actions={<>
   {report?.aiStatus==='unavailable'&&<AiButton className="btn" disabled={busy} credits={1} onClick={()=>void start('lesson',report.id)}>Ask for ideas again</AiButton>}
   <AiButton className="btn primary" disabled={checking} credits={1} onClick={()=>void start(scope)}>Check {scope==='activity'?'this task':'this lesson'}</AiButton>
  </>}>
  <div className="insights-bar"><span className="seg small-seg" role="radiogroup" aria-label="What to check"><button type="button" role="radio" aria-checked={scope==='activity'} className={scope==='activity'?'on':''} disabled={!taskId||checking} onClick={()=>setScope('activity')}>This task</button><button type="button" role="radio" aria-checked={scope==='lesson'} className={scope==='lesson'?'on':''} disabled={checking} onClick={()=>setScope('lesson')}>Whole lesson</button></span>
  {reports.length>0&&<label className="insights-saved">Earlier reports<NSelect value={report?.id??''} onChange={event=>setSelected(event.target.value)}>{reports.map(saved=><option key={saved.id} value={saved.id}>{saved.kind==='progress'?'After the lesson':saved.taskId?'This task':'Whole lesson'} · {when(saved.createdAt?.toMillis?.()??Date.now())}</option>)}</NSelect></label>}
  {learners.length>1&&<button type="button" className="wn-chip" aria-pressed={helpFirst} onClick={()=>setHelpFirst(value=>!value)}>Needs help first</button>}</div>
  {learners.length>0&&<div className="insights-counts" aria-label="The report in short"><div><strong>{learners.length}</strong><span>Learners in this report</span></div><div><strong>{learners.reduce((total,learner)=>total+learner.summary.checkedTasks,0)}</strong><span>Tasks checked</span></div><div><strong>{needsReview}</strong><span>With answers for you to mark</span></div></div>}
  {error&&<AiNotice kind="error">{error}</AiNotice>}
  {checking&&<AiLive live={live} {...suiteWork.report}/>}
  {report?.error&&<p role="status">{report.error}</p>}{report?.aiStatus==='unavailable'&&!report.error&&<p>The answers are here, but this report has no ideas from the AI.</p>}
  {!reports.length&&!busy&&<p>No reports for this lesson yet. Choose This task or Whole lesson, then press Check.</p>}{report?.status==='completed'&&!learners.length&&<p>No learner has answered anything here yet.</p>}
  {learners.length>0&&tasks.length>0&&<div className="pgt-wrap"><table className="pgt"><caption className="sr-only">Each learner’s mark for each task in this report</caption><thead><tr><th scope="col">Learner</th>{tasks.map(task=><th scope="col" key={task.id}>{task.title}</th>)}<th scope="col">Done</th></tr></thead><tbody>{ordered.map(learner=>{const marks=tasks.map(task=>markOf(learner.records.find(record=>record.taskId===task.id)));return <tr key={learner.learnerId}><th scope="row">{learner.name}</th>{tasks.map((task,index)=>{const record=learner.records.find(row=>row.taskId===task.id);return <td key={task.id}><button type="button" className="pgt-cell" aria-label={`${learner.name}, ${task.title}: ${MARK_LABEL[marks[index]]}${record?.checked&&record.total>0?`, ${record.score} of ${record.total}`:''}. See the answers`} data-tip={MARK_LABEL[marks[index]]+(record?.checked&&record.total>0?`, ${record.score} of ${record.total}`:'')} onClick={()=>show(learner.learnerId)}><ProgressMarkIcon mark={marks[index]}/></button></td>;})}<td><b>{marks.filter(mark=>mark!=='none').length} / {tasks.length}</b></td></tr>;})}</tbody></table><p className="pgt-legend"><span aria-hidden="true">✓</span> right · <span aria-hidden="true">~</span> partly right · <span aria-hidden="true">×</span> needs another look · <span aria-hidden="true">–</span> open answer, not marked · <span aria-hidden="true">·</span> not started. Press a mark to see the answers.</p></div>}
  <div className="insights-learners" ref={list}>{ordered.map(learner=>{const review=learner.records.some(record=>record.questions.some(question=>question.answered&&!question.marked));return <article key={learner.learnerId} id={cardId(learner.learnerId)} tabIndex={-1} className="lesson-tool-preview"><header><h3>{learner.name}</h3><span className={'insights-status'+(review?' review':'')}>{review?'Answers for you to mark':learner.records.length?'Has answered':'No answers yet'}</span></header><p>{learner.observation}</p>{learner.likelyExperience&&<p>{learner.likelyExperience}</p>}{report?.kind==='readiness'&&!learner.summary.sufficientHistory&&<p className="hint">We need at least three checked tasks from two lessons to say more. So far: {learner.summary.checkedTasks} checked {learner.summary.checkedTasks===1?'task':'tasks'}, {learner.summary.lessonCount} {learner.summary.lessonCount===1?'lesson':'lessons'}.</p>}{learner.suggestions?.length>0&&<ul>{learner.suggestions.map((suggestion,index)=><li key={index}>{suggestion.text} <small>From: {suggestion.evidenceIds.map(id=>learner.records.find(record=>record.id===id)?.title??'A task').join(', ')}</small></li>)}</ul>}<details><summary className="has-chevron"><Chevron side />See {learner.name}’s answers</summary>{learner.records.map(record=><section key={record.id}><h4><a href={`/class/${classId}/lesson/${record.itemId}?task=${record.taskId}`}>{record.title}</a></h4><p>{record.checked&&record.total>0?`${record.score} of ${record.total} right`:'Not checked by the app'} · {record.activeMs===null?'No time recorded':`about ${record.activeMs<90000?`${Math.round(record.activeMs/1000)} seconds`:`${Math.round(record.activeMs/60000)} minutes`} on it`} · {record.submissions===null?'We don’t know how often it was sent':`sent ${record.submissions} ${record.submissions===1?'time':'times'}`}</p><ul>{record.questions.map(question=><li key={question.id}>{QUESTION[question.type]??'Question'}: {!question.answered?'no answer':!question.marked?'for you to mark':`${question.correct} of ${question.possible} right`}{question.savedRevisions?` · changed ${question.savedRevisions} ${question.savedRevisions===1?'time':'times'}`:''}{question.resubmissions?` · corrected ${question.resubmissions} ${question.resubmissions===1?'time':'times'}`:''}</li>)}</ul></section>)}</details><details><summary className="has-chevron"><Chevron side />What these answers can’t tell you</summary><ul>{learner.summary.limitations.map(text=><li key={text}>{text}</li>)}</ul></details></article>;})}</div>
 </Window>}</>;

}

export const LearnerInsights = teacherPanel(LearnerInsightsPanel);
