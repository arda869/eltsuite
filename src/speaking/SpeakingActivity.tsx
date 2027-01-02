import { saidOr } from '../lib/saidOr';
import { onDevice } from '../devices/base/where';
import { AI_IN_PREVIEW } from '../lib/aiYes';
import { AiButton } from '../components/AiMark';
import { AiLive } from '../ai/live/AiLive';
import { useLiveAi } from '../ai/live/run';
import { suiteWork } from '../ai/live/words';
import { useAiActivity } from '../components/AiActivity';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { collection, doc, onSnapshot, query, where, limit, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { speakingCall, speakingFeedback } from './api';
import { FeedbackBand, CriteriaList, SaidList, TaskList, TaskTip, TryNext, shortMark, type Said } from '../feedback/Given';
import { CriteriaMarks } from '../feedback/CriteriaMarks';
import { saidNothing, type ChoiceFeedback, type OldFeedback, type SpeakingConfig, type SpeakingFeedback, type SpeakingSession, type SpeakingTurn } from './types';
import { cleanFeedback, feedbackLine } from '../../functions/ai/feedback-choice.js';
import { readyGuide } from '../../functions/ai/guides.js';
import { shortNote, taskTip } from '../../functions/ai/task-check.js';
import { LocalActivityMode } from '../communicative/LocalActivity';
import './speaking.css';
import { TalkStage } from './talk/TalkStage';
import { ACTIVE, useTalk } from './talk/useTalk';
import { Portrait } from './talk/people';
import { MicCheck } from './talk/MicCheck';
import { partnerOf } from '../../functions/speaking/partners.js';
import { AttrWords } from '../communicative/richText';
import { Link } from 'react-router-dom';
import '../tools/tools.css';

// The teacher's words with their marks (richWords on the lesson's element). What learners are given comes
// from the saved task, so the marks show only while its words are still the lesson's.
function Marked({ attrs, f, t }: { attrs: Record<string, unknown>; f: string; t: string }) {
  const own = f.startsWith('focusOptions.') ? (attrs.focusOptions as string[] | undefined)?.[Number(f.slice(13))] : attrs[f];
  return own === t ? <AttrWords attrs={attrs} field={f} text={t} /> : <>{t}</>;
}
const minutes = (seconds: number) => `${seconds / 60} ${seconds === 60 ? 'minute' : 'minutes'}`;
const clock = (n: number) => `${Math.floor(Math.max(0,n)/60)}:${String(Math.max(0,n)%60).padStart(2,'0')}`;
export function SpeakingActivity({ config: initialConfig, classId, itemId = '', teacher: isTeacher = false, preview = false, disabled = false, classmates = [] }: { config: SpeakingConfig; classId: string; itemId?: string; teacher?: boolean; preview?: boolean; disabled?: boolean; classmates?: { id: string; name: string }[] }) {
  const { user } = useAuth();
  // Only looked at (the item in the editor, a preview): the learner's card as it is before they start.
  const looking=useContext(LocalActivityMode)&&isTeacher,teacher=isTeacher&&!looking;
  const [previewReply,setPreviewReply]=useState('');
  const [published,setPublished]=useState<SpeakingConfig|null>(null);
  const config=isTeacher?initialConfig:published||initialConfig;
  const own=initialConfig as unknown as Record<string,unknown>,choice=cleanFeedback(config.feedback);
  const [focusChoice,setFocusChoice]=useState<number|null>(null),[lessonFocus,setLessonFocus]=useState(config.focus);
  const [sessions,setSessions]=useState<SpeakingSession[]>([]),[enabled,setEnabled]=useState(false),[listError,setListError]=useState('');
  const live=useLiveAi();
  const [feedback,setFeedback]=useState<SpeakingFeedback|null>(null),[selected,setSelected]=useState('');
  const base={classId,activityId:config.id,...(itemId?{itemId}:{})};
  // Everyone's feedback waits for their teacher. A teacher trying it out sees theirs at once.
  const [held,setHeld]=useState(false),[wide,setStage]=useState(false);
  const talk=useTalk({config,base,preview,onDone:async(sessionId,turns)=>{
    const r=(await live.run(speakingFeedback,{...base,action:'finish',sessionId,turns})).data;
    if(r.feedback)setFeedback(r.feedback);else if(r.waiting||r.silent)setHeld(true);else throw Error('The feedback isn’t ready yet. Try again in a moment.');
  }}),{status,turns,sessionId}=talk;
  useEffect(()=>{
    if(!classId || !config.id || !user || looking)return;
    const path=doc(db,'classes',classId,'speakingActivities',config.id);
    const off=onSnapshot(path,s=>{setEnabled(s.exists()&&s.data().enabled===true);if(s.exists())setPublished({...s.data(),id:initialConfig.id} as SpeakingConfig);},()=>setEnabled(false));
    const offLesson=config.feedbackMode==='lesson'&&config.lessonId?onSnapshot(doc(db,'classes',classId,'items',config.lessonId),s=>setLessonFocus(s.data()?.speakingFocus||config.focus)):()=>{};
    const list=collection(path,'sessions');
    const q=teacher?query(list,orderBy('startedAt','desc'),limit(100)):query(list,where('uid','==',user.uid));
    const offSessions=onSnapshot(q,s=>{const rows=s.docs.map(d=>({...d.data(),id:d.id} as SpeakingSession)).sort((a,b)=>b.startedAt-a.startedAt);setSessions(rows);const current=rows.find(r=>r.id===sessionId.current);if(current?.feedback){setFeedback(current.feedback);setHeld(false);if(!talk.running())talk.setStatus('complete');}if(current?.status==='ended'&&talk.running())void talk.finish();},()=>setListError('We couldn’t load learners’ progress.'));
    return ()=>{off();offSessions();offLesson();};
  },[classId,config.id,config.lessonId,config.feedbackMode,user?.uid,teacher,looking]);
  const start=()=>{
    if(config.feedbackMode==='learner'&&focusChoice===null){talk.setError('Choose an area for feedback first.');return;}
    setFeedback(null);setHeld(false);setStage(true);void talk.start(focusChoice);
  };
  // Nothing began (no microphone, no connection): back to the card, which says why.
  useEffect(()=>{if(status==='ready')setStage(false);},[status,talk.error]);
  const active=ACTIVE.includes(status),chosenFocus=talk.focus,error=talk.error||listError;
  useAiActivity({active:status==='feedback',title:'Speaking feedback',detail:'Preparing your feedback…'});
  const who=partnerOf(config),now=status==='feedback'||status==='complete'||status==='ended',over=wide&&now,stage=wide&&active||over;
  const latestByUser=[...new Map(sessions.filter(s=>!s.preview).reverse().map(s=>[s.uid,s])).values()];
  const selectedSession=sessions.find(s=>s.id===selected),toCheck=sessions.filter(s=>s.feedbackState==='waiting'&&!s.feedback&&!s.preview).length,checkAt=`/language-feedback/conversations/${classId}/${config.id}`;
  const last=sessions[0],lastHeld=!active&&!feedback&&!!last&&!last.feedback&&!last.unopened&&!(talk.error&&status==='ready')&&(last.feedbackState==='waiting'||last.feedbackState==='silent'),quiet=saidNothing(held?turns:last?.turns);
  // Nothing to check and nothing finished: the learner said nothing.
  const talked=latestByUser.filter(s=>s.status==='complete'&&s.feedbackState!=='silent');
  // What there is after a conversation: over the scene at once, and on the card from then on.
  const spoken=turns.filter(t=>t.role==='learner').length;
  const again=status==='feedback'?null:<AiButton type="button" className="speak-start" disabled={onDevice||!looking&&(disabled||!enabled||(config.feedbackMode==='learner'&&focusChoice===null))} onPointerEnter={preview||looking?undefined:talk.wake} onFocus={preview||looking?undefined:talk.wake} onClick={start}>{sessions.length||now?'Practise again':'Start speaking'}</AiButton>;
  const done:ReactNode=<>
    {now&&(quiet?null:<div className="speak-sum"><h3>{talk.cut?'The connection stopped':'Well done'}</h3><p>{talk.cut?'Your conversation ended early. Everything you said is saved.':'You finished your conversation.'}</p><dl>{talk.spoke>2&&<div><dt>Your speaking time</dt><dd>{talk.spoke<60?`${talk.spoke} seconds`:`${Math.floor(talk.spoke/60)} min ${talk.spoke%60} s`}</dd></div>}<div><dt>Your turns</dt><dd>{spoken}</dd></div></dl></div>)}
    {status==='feedback'&&!quiet&&<AiLive live={live} {...suiteWork.feedback} stoppable={false}/>}
    {status==='ended'&&<div className="speak-held" role="alert"><p>{error}</p><button type="button" className="btn" onClick={()=>void talk.finish()}>Try again</button></div>}
    {(held&&!feedback||lastHeld&&!now)&&(quiet?<p className="speak-held" role="status"><b>We didn’t hear you.</b> There’s no feedback this time. Check your microphone, then try again.</p>:<p className="speak-held" role="status">{!now&&<b>Well done. You finished your conversation. </b>}Your teacher will check your feedback first. Then you’ll see it here. You can practise again now.</p>)}
    {feedback&&<Feedback value={feedback} teacherCrit={sessions.find(s=>s.id===sessionId.current)?.teacherCrit} checked={!!sessions.find(s=>s.id===sessionId.current)?.checkedBy}/>}
  </>;
  const conversation=now&&!!turns.length&&(stage?<div className="speak-transcript"><h4>Your conversation</h4><Transcript turns={turns} own/></div>:<details className="speak-transcript"><summary>Your conversation</summary><Transcript turns={turns} own/></details>);
  return <section className={'speak-card'+(teacher?' is-class':'')} aria-label="AI conversation">
    {teacher&&<div className="speak-heading"><h3><Marked attrs={own} f="title" t={config.title}/></h3><span className="speak-duration">{minutes(config.seconds)} · {config.level}</span></div>}
    {!teacher&&<div className="speak-meet"><div className="speak-window-in"><Portrait id={who}/></div><div className="speak-brief">
      <div className="speak-heading"><h3><Marked attrs={own} f="title" t={config.title}/></h3><span className="speak-duration">{minutes(config.seconds)} · {config.level}</span></div>
      <p className="speak-scenario"><Marked attrs={own} f="scenario" t={config.scenario}/></p>
      <dl className="speak-facts">
        <div><dt>You are</dt><dd><Marked attrs={own} f="learnerRole" t={config.learnerRole}/></dd></div>
        <div><dt>Your AI partner is</dt><dd><Marked attrs={own} f="partnerRole" t={config.partnerRole}/></dd></div>
        {choice?choice.kind!=='general'&&<div><dt>{choice.kind==='areas'?'You’re practising':'Marked with'}</dt><dd>{choice.kind==='areas'?choice.areas.join(', '):choice.guide?.name}</dd></div>:config.feedbackMode!=='learner'&&<div><dt>Today’s focus</dt><dd>{chosenFocus||(config.feedbackMode==='lesson'?lessonFocus:<Marked attrs={own} f="focus" t={config.focus}/>)}</dd></div>}
      </dl>
    </div></div>}
    {config.feedbackMode==='learner'&&!teacher&&!stage&&<fieldset className="speak-choices"><legend>Choose one area for your feedback</legend>{config.focusOptions?.map((option,i)=><label key={i} className={focusChoice===i?'selected':''}><input type="radio" name={'speaking-focus-'+config.id} checked={focusChoice===i} onChange={()=>{setFocusChoice(i);if(!looking&&!preview)talk.wake();}}/><span><Marked attrs={own} f={`focusOptions.${i}`} t={option}/></span></label>)}</fieldset>}
    {teacher ? <div className="speak-monitor">
      {!latestByUser.length?<p className="speak-note">No conversations yet. Learners appear here when they start. Only you and that learner can read the conversation.</p>:<><p className="speak-note">{latestByUser.length}{classmates.length?` of ${classmates.length}`:''} started, {talked.length} finished.{toCheck>0&&' Learners see their feedback after you check it.'}</p>{talked.length>0&&<Link className={'btn'+(toCheck?' primary':'')} to={checkAt}>{toCheck?`Check the feedback (${toCheck})`:'Feedback and common mistakes'}</Link>}<div className="speak-roster">{latestByUser.map(s=><button type="button" key={s.id} className={'speak-learner'+(s.help?' help':'')} onClick={()=>setSelected(s.id)}><span className="speak-avatar">{s.name.slice(0,1)}</span><span><strong>{s.name}</strong><small>{s.help?'Needs help':s.feedbackState==='silent'?'Didn’t say anything':s.feedbackState==='waiting'?'Waiting for you to check':s.status==='complete'?'Finished':Date.now()>s.deadline+15000?'Finished':s.status.replaceAll('-',' ')}</small></span><span>{s.turns.filter(t=>t.role==='learner').length} turns</span></button>)}</div></>}
      {selectedSession&&<div className="speak-review"><h4>{selectedSession.name}’s conversation</h4><p className="speak-note">{selectedSession.config?.feedback?`Learners get: ${feedbackLine(selectedSession.config.feedback)}`:<>Areas for the feedback: {selectedSession.config?.focus||config.focus}</>}</p><Transcript turns={selectedSession.turns}/>{selectedSession.feedback?<><Feedback value={selectedSession.feedback} teacherCrit={selectedSession.teacherCrit} teacher/>{'kind' in selectedSession.feedback&&selectedSession.feedback.kind==='mark'&&selectedSession.feedback.guide&&<CriteriaMarks key={selectedSession.id} guide={selectedSession.feedback.guide} first={selectedSession.feedback.crit??{}} given={selectedSession.teacherCrit??{}} why={selectedSession.feedback.why} note={shortNote(selectedSession.feedback.task,true)} onGive={async crit=>{await speakingCall({...base,action:'mark',sessionId:selectedSession.id,crit});}}/>}</>:selectedSession.feedbackState==='silent'?<p className="speak-note">{selectedSession.name} didn’t say anything, so there’s no feedback to check. They can try again.</p>:selectedSession.feedbackState==='waiting'?<Link className="btn" to={`${checkAt}?of=talk_${selectedSession.id}`}>Check this feedback</Link>:<button type="button" className="btn" onClick={()=>void speakingCall({...base,action:'finish',sessionId:selectedSession.id}).catch(e=>talk.setError(saidOr(e)))}>End and get feedback</button>}</div>}
    </div> : <>
      {stage&&<TalkStage talk={talk} config={config} who={who} preview={preview} onClose={()=>setStage(false)} after={over?<>{done}<div className="speak-controls">{status!=='feedback'&&again}</div>{conversation}</>:undefined}>
        {preview&&<form className="speak-preview-reply" onSubmit={e=>{e.preventDefault();if(talk.type(previewReply))setPreviewReply('');}}><label>Reply as the learner<input aria-label="Preview learner reply" value={previewReply} maxLength={2000} disabled={status==='connecting'||talk.phase==='closing'} onChange={e=>setPreviewReply(e.target.value)}/></label><button type="submit" className="btn" disabled={!previewReply.trim()||talk.phase!=='yours'}>{talk.phase==='speaking'?'Partner speaking…':'Send reply'}</button></form>}
      </TalkStage>}
      <audio ref={talk.audio} autoPlay playsInline />
      {!stage&&<>
        <div className="speak-controls">{again}{!onDevice&&!preview&&!looking&&enabled&&!disabled&&<MicCheck talk={talk}/>}</div>
        {onDevice&&<p className="speak-held" role="note"><b>{AI_IN_PREVIEW}</b> Your learners start the conversation with this button.</p>}
        {!onDevice&&!enabled&&!looking&&<p className="speak-note">You can start when your teacher opens this task.</p>}
        <p className="speak-note">{preview?'Listen to the AI partner and type what a learner might say. Your microphone stays off, and the conversation isn’t saved with your learners’ work.':'You talk to an AI voice, so use headphones in class. Your voice goes to our AI service. Your teacher reads what you said and checks your feedback before you see it. Other learners can’t read it.'}</p>
        {done}{conversation}
        {status!=='ended'&&sessions[0]&&!sessions[0].feedback&&sessions[0].feedbackState!=='waiting'&&sessions[0].status==='ended'&&<AiButton type="button" className="btn" onClick={()=>{talk.take(sessions[0].id,sessions[0].turns);void talk.finish();}}>Get feedback for your last conversation</AiButton>}
        {!feedback&&sessions.filter(s=>s.feedback).slice(0,1).map(s=><details key={s.id} open={!!s.checkedBy}><summary>Feedback from your last conversation</summary><Feedback value={s.feedback!} teacherCrit={s.teacherCrit} checked={!!s.checkedBy}/><Transcript turns={s.turns} own/></details>)}
      </>}
    </>}
    {error&&!stage&&<p className="speak-error" role="alert">{error}</p>}
  </section>;
}
export function Transcript({turns,own=false}:{turns:SpeakingTurn[];/** The learner reads it. */own?:boolean}){return <ol className="speak-turns">{turns.map((t,i)=><li key={i} className={t.role}><span>{t.role==='learner'?own?'You':'Learner':own?'Your partner':'AI partner'}{!own&&<> · {clock(Math.floor(t.at))}</>}</span><p>{t.text}</p></li>)}</ol>;}
/** What a learner gets back when their teacher chose it. The whole mark is there only when every criterion has one, and
 *  only a teacher can say how someone sounds. */
export function TalkFeedback({value,teacherCrit,teacher=false,example=false,checked=false}:{value:ChoiceFeedback;checked?:boolean;teacherCrit?:Record<string,number|null>;teacher?:boolean;example?:boolean}){
  const crit={...value.crit,...teacherCrit},mark=value.kind==='mark'?shortMark(value.guide,crit):'',said:Said[]=[...value.quotes.map(quote=>({quote})),...(value.fix?[{quote:value.fix.said,better:value.fix.better,why:value.fix.why}]:[])];
  const estimate=value.kind==='mark'&&(value.guide?.criteria??[]).some(c=>typeof value.crit?.[c.name]==='number'&&typeof teacherCrit?.[c.name]!=='number');
  return <div className="gfb">
    {example&&<p className="xt-eg">An example, not a real learner’s feedback.</p>}
    <FeedbackBand areas={value.kind==='areas'?value.areas:[]} mark={mark}>{value.well}</FeedbackBand>
    {teacher?value.task&&<TaskList task={value.task} talk/>:<TaskTip>{value.tip??taskTip(value.task,true)}</TaskTip>}
    {value.kind==='mark'&&value.guide&&!teacher&&<CriteriaList guide={value.guide} crit={crit}/>}
    <SaidList said={said}/>
    <TryNext>{value.next}</TryNext>
    {!example&&<small className="speak-note">{checked?'Your teacher has checked this feedback.':value.kind==='mark'&&estimate?'These marks are an estimate from AI. Your teacher can change them.':value.kind==='mark'?'Your teacher has given these marks.':'This feedback is from AI. Your teacher can read it too.'}{value.kind==='mark'&&value.guide&&readyGuide(value.guide.id)?' This was practice, not the exam.':''}</small>}
  </div>;
}
function Feedback({value,...more}:{value:SpeakingFeedback;checked?:boolean;teacherCrit?:Record<string,number|null>;teacher?:boolean}){return 'kind' in value?<div className="speak-given"><h4>{more.teacher?'Feedback for the learner':'Your feedback'}</h4><TalkFeedback value={value} {...more}/></div>:<OlderFeedback value={value} checked={more.checked}/>;}
function OlderFeedback({value,checked}:{value:OldFeedback;checked?:boolean}){return <div className="speak-feedback"><h4>Your feedback</h4><p>{value.focusFeedback}</p>{value.evidence.length>0&&<ul>{value.evidence.map((e,i)=><li key={i}>{e}</li>)}</ul>}<p>{value.communication}</p><div className="speak-next"><strong>Try this next</strong><p>{value.nextStep}</p><blockquote>{value.retryPrompt}</blockquote></div><small>{checked?'Your teacher has checked this feedback.':'This feedback is from AI and may have mistakes. Ask your teacher if you’re not sure.'}</small></div>;}
