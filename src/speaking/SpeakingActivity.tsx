import { AiButton } from '../components/AiMark';
import { AiLive } from '../ai/live/AiLive';
import { useLiveAi } from '../ai/live/run';
import { suiteWork } from '../ai/live/words';
import { useAiActivity } from '../components/AiActivity';
import { useContext, useEffect, useRef, useState } from 'react';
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
import { TalkLookChoice } from './talk/look';
import { TalkStage, type Bubble, type Phase } from './talk/TalkStage';
import { Meter } from './talk/voice';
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
  const [previewReply,setPreviewReply]=useState(''),[partnerTalking,setPartnerTalking]=useState(false);
  const [published,setPublished]=useState<SpeakingConfig|null>(null);
  const config=isTeacher?initialConfig:published||initialConfig;
  const own=initialConfig as unknown as Record<string,unknown>,choice=cleanFeedback(config.feedback);
  const [focusChoice,setFocusChoice]=useState<number|null>(null),[chosenFocus,setChosenFocus]=useState(''),[lessonFocus,setLessonFocus]=useState(config.focus);
  const [sessions,setSessions]=useState<SpeakingSession[]>([]),[enabled,setEnabled]=useState(false);
  const [status,setStatus]=useState('ready'),[error,setError]=useState(''),[remaining,setRemaining]=useState(config.seconds),[help,setHelp]=useState(false),[muted,setMuted]=useState(false);
  const live=useLiveAi();
  const [feedback,setFeedback]=useState<SpeakingFeedback|null>(null),[turns,setTurns]=useState<SpeakingTurn[]>([]),[selected,setSelected]=useState('');
  const pc=useRef<RTCPeerConnection|null>(null),stream=useRef<MediaStream|null>(null),dc=useRef<RTCDataChannel|null>(null),audio=useRef<HTMLAudioElement>(null);
  const sessionId=useRef(''),deadline=useRef(0),turnRef=useRef<SpeakingTurn[]>([]),running=useRef(false),wrapping=useRef(false),closing=useRef(false),responding=useRef(false),finishing=useRef(false),mounted=useRef(true),queue=useRef(Promise.resolve());
  const inputSpeaking=useRef(false);
  const look=useContext(TalkLookChoice),voices=useRef({theirs:new Meter(),mine:new Meter()}),[phase,setPhase]=useState<Phase>('connecting'),[saying,setSaying]=useState<{learner:string|null;partner:string|null}>({learner:null,partner:null}),saidUpTo=useRef(0);
  const helpRef=useRef(false),statusRef=useRef('ready');
  const liveStatus=(s:string)=>{statusRef.current=s;setStatus(s);};
  const base={classId,activityId:config.id,...(itemId?{itemId}:{})};
  // Everyone's feedback waits for their teacher. A teacher trying it out sees theirs at once.
  const [held,setHeld]=useState(false);
  const disconnect=()=>{running.current=false;voices.current.theirs.stop();voices.current.mine.stop();stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;dc.current?.close();dc.current=null;pc.current?.close();pc.current=null;if(audio.current)audio.current.srcObject=null;};
  const progress=()=>{
    if(!sessionId.current)return;
    const payload={...base,action:'progress',sessionId:sessionId.current,turns:[...turnRef.current],status:statusRef.current,help:helpRef.current};
    queue.current=queue.current.then(async()=>{await speakingCall(payload);}).catch(()=>{if(mounted.current)setError('Your teacher can’t see the conversation right now. It’s still here.');});
  };
  const finish=async()=>{
    if(finishing.current || !sessionId.current)return;
    finishing.current=true;running.current=false;
    const wasSpeaking=inputSpeaking.current;
    stream.current?.getTracks().forEach(t=>t.stop());
    if(audio.current)audio.current.pause();
    if(wasSpeaking&&dc.current?.readyState==='open')dc.current.send(JSON.stringify({type:'input_audio_buffer.commit'}));
    liveStatus('feedback');setError('');
    // Let pending final transcription events arrive before closing the data channel.
    await new Promise(resolve=>window.setTimeout(resolve,1000));disconnect();
    try {await queue.current;const r=(await live.run(speakingFeedback,{...base,action:'finish',sessionId:sessionId.current,turns:turnRef.current})).data;if(mounted.current){if(r.feedback){setFeedback(r.feedback);liveStatus('complete');}else if(r.waiting||r.silent){setHeld(true);liveStatus('complete');}else{liveStatus('ended');setError('The feedback isn’t ready yet. Try again in a moment.');}}}
    catch(e){if(mounted.current){setError((e as Error).message);liveStatus('ended');}}
    finally{finishing.current=false;}
  };
  const send=(event:unknown)=>{if(dc.current?.readyState==='open')dc.current.send(JSON.stringify(event));};
  const append=(role:SpeakingTurn['role'],text:string)=>{
    if(!text.trim() || turnRef.current.length>=100)return;
    turnRef.current=[...turnRef.current,{role,text:text.slice(0,2000),at:Math.min(320,Math.max(0,(Date.now()-(deadline.current-config.seconds*1000))/1000))}];setTurns(turnRef.current);progress();
  };
  const finalTurn=()=>{
    if(closing.current || responding.current || !running.current)return;
    closing.current=true;
    send({type:'session.update',session:{type:'realtime',audio:{input:{turn_detection:null}}}});
    if(inputSpeaking.current){send({type:'input_audio_buffer.commit'});inputSpeaking.current=false;}
    stream.current?.getAudioTracks().forEach(t=>t.enabled=false);setMuted(true);
    send({type:'response.create',response:{instructions:'The speaking task time has ended. In your assigned role, say one natural brief closing sentence and goodbye. No question, no feedback, no further conversation.',max_output_tokens:100}});
  };
  useEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;disconnect();};
  },[]);
  useEffect(()=>{
    if(!classId || !config.id || !user || looking)return;
    const path=doc(db,'classes',classId,'speakingActivities',config.id);
    const off=onSnapshot(path,s=>{setEnabled(s.exists()&&s.data().enabled===true);if(s.exists())setPublished({...s.data(),id:initialConfig.id} as SpeakingConfig);},()=>setEnabled(false));
    const offLesson=config.feedbackMode==='lesson'&&config.lessonId?onSnapshot(doc(db,'classes',classId,'items',config.lessonId),s=>setLessonFocus(s.data()?.speakingFocus||config.focus)):()=>{};
    const list=collection(path,'sessions');
    const q=teacher?query(list,orderBy('startedAt','desc'),limit(100)):query(list,where('uid','==',user.uid));
    const offSessions=onSnapshot(q,s=>{const rows=s.docs.map(d=>({...d.data(),id:d.id} as SpeakingSession)).sort((a,b)=>b.startedAt-a.startedAt);setSessions(rows);const current=rows.find(r=>r.id===sessionId.current);if(current?.feedback){setFeedback(current.feedback);setHeld(false);if(!running.current)liveStatus('complete');}if(current?.status==='ended'&&running.current)void finish();},()=>setError('We couldn’t load learners’ progress.'));
    return ()=>{off();offSessions();offLesson();};
  },[classId,config.id,config.lessonId,config.feedbackMode,user?.uid,teacher,looking]);
  useEffect(()=>{
    if(!['connecting','listening','speaking','wrapping-up'].includes(status))return;
    const timer=window.setInterval(()=>{
      if(!running.current || !deadline.current)return;
      const seconds=Math.ceil((deadline.current-Date.now())/1000);setRemaining(seconds);
      if(seconds<=20 && !wrapping.current){wrapping.current=true;liveStatus('wrapping-up');send({type:'conversation.item.create',item:{type:'message',role:'system',content:[{type:'input_text',text:'TIME CHECK: about 20 seconds remain. Bring this scenario to a natural conclusion in the next short exchange. Do not introduce another topic.'}]}});progress();}
      if(seconds<=0)finalTurn();
      if(seconds<=-10)void finish();
    },250);
    return ()=>window.clearInterval(timer);
  },[status,config.seconds]);
  const start=async()=>{
    if(running.current || status==='connecting')return;
    if(config.feedbackMode==='learner'&&focusChoice===null){setError('Choose an area for feedback first.');return;}
    liveStatus('connecting');setPhase('connecting');setSaying({learner:null,partner:null});setError('');setFeedback(null);setHeld(false);setTurns([]);turnRef.current=[];wrapping.current=false;closing.current=false;responding.current=false;finishing.current=false;helpRef.current=false;setHelp(false);setMuted(false);sessionId.current='';deadline.current=0;
    try {
      if((!preview&&!navigator.mediaDevices?.getUserMedia) || !window.RTCPeerConnection)throw Error('Use an up-to-date browser and allow the microphone.');
      if(!preview)stream.current=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
      if(!mounted.current){disconnect();return;}
      if(look)voices.current.mine.listen(stream.current);
      const connection=new RTCPeerConnection();pc.current=connection;
      const channel=connection.createDataChannel('oai-events');dc.current=channel;
      connection.ontrack=e=>{if(audio.current){audio.current.srcObject=e.streams[0];if(look)voices.current.theirs.listen(e.streams[0]);void audio.current.play().catch(()=>setError('Tap Play partner audio to hear your partner.'));}};
      if(preview)connection.addTransceiver('audio',{direction:'recvonly'});else stream.current!.getTracks().forEach(t=>connection.addTrack(t,stream.current!));
      channel.onopen=()=>{running.current=true;liveStatus('listening');progress();send({type:'response.create'});};
      channel.onmessage=e=>{
        try {const event=JSON.parse(e.data);
          if(look)switch(event.type){
            case 'input_audio_buffer.speech_started':setPhase('hearing');setSaying(s=>({...s,learner:''}));break;
            case 'input_audio_buffer.speech_stopped':case 'response.created':setPhase(p=>p==='closing'?p:'thinking');break;
            case 'conversation.item.input_audio_transcription.delta':setSaying(s=>({...s,learner:(s.learner??'')+(event.delta||'')}));break;
            case 'conversation.item.input_audio_transcription.completed':setSaying(s=>({...s,learner:null}));break;
            case 'output_audio_buffer.started':setPhase(closing.current?'closing':'speaking');break;
            case 'response.output_audio_transcript.delta':setSaying(s=>({...s,partner:(s.partner??'')+(event.delta||'')}));break;
            case 'response.output_audio_transcript.done':saidUpTo.current=turnRef.current.length;setPhase(p=>p==='thinking'?'speaking':p);setSaying(s=>({...s,partner:event.transcript||null}));break;
            case 'output_audio_buffer.stopped':case 'output_audio_buffer.cleared':setPhase(p=>p==='hearing'?p:'yours');setSaying(s=>({...s,partner:null}));break;
          }
          if(event.type==='input_audio_buffer.speech_started'){inputSpeaking.current=true;if(!wrapping.current)liveStatus('speaking');progress();}
          if(event.type==='input_audio_buffer.speech_stopped'){inputSpeaking.current=false;if(!wrapping.current)liveStatus('listening');progress();}
          if(event.type==='conversation.item.input_audio_transcription.completed')append('learner',event.transcript || '');
          if(event.type==='response.output_audio_transcript.done')append('partner',event.transcript || '');
          if(event.type==='response.created'){responding.current=true;setPartnerTalking(true);}
          if(event.type==='output_audio_buffer.cleared'||(event.type==='response.done'&&event.response?.status!=='completed')){responding.current=false;setPartnerTalking(false);}
          if(event.type==='output_audio_buffer.stopped'){responding.current=false;setPartnerTalking(false);if(closing.current)void finish();else if(Date.now()>=deadline.current)finalTurn();}
          if(event.type==='error')setError('We lost the connection to your partner. You can end the task and keep your transcript.');
        }catch{/* ignore non-JSON control events */}
      };
      connection.onconnectionstatechange=()=>{if(['failed','disconnected'].includes(connection.connectionState)&&running.current){setError('We lost the voice connection. Your transcript is safe.');void finish();}};
      const offer=await connection.createOffer();await connection.setLocalDescription(offer);
      const response=await speakingCall<{sdp:string;sessionId:string;deadline:number;seconds:number;focus:string}>({...base,action:'start',sdp:offer.sdp,focusChoice,preview});
      if(!mounted.current){disconnect();void speakingCall({...base,action:'finish',sessionId:response.sessionId,turns:[]}).catch(()=>{});return;}
      sessionId.current=response.sessionId;deadline.current=response.deadline;setRemaining(response.seconds);setChosenFocus(response.focus);
      await connection.setRemoteDescription({type:'answer',sdp:response.sdp});
    }catch(e){disconnect();liveStatus('ready');setError((e as Error).name==='NotAllowedError'?'Allow your microphone to begin. Nothing is recorded yet.':(e as Error).message);if(sessionId.current)void speakingCall({...base,action:'finish',sessionId:sessionId.current,turns:[]}).catch(()=>{});}
  };
  // The words on show: the turns, with the one being said now as the last. Its place in the list is its key, so it stays the same bubble.
  const said:Bubble[]=turns.map((t,i)=>({key:String(i),who:t.role,text:t.text,live:t.role==='partner'&&saying.partner!==null&&i>=saidUpTo.current}));
  if(saying.partner!==null&&!said.some(b=>b.live))said.push({key:String(said.length),who:'partner',text:saying.partner,live:true});
  if(saying.learner!==null)said.push({key:String(said.length),who:'learner',text:saying.learner,live:true});
  const mute=()=>{const next=!muted;stream.current?.getAudioTracks().forEach(t=>t.enabled=!next);setMuted(next);},askHelp=()=>{helpRef.current=!helpRef.current;setHelp(helpRef.current);progress();};
  const active=['connecting','listening','speaking','wrapping-up'].includes(status);
  useAiActivity({active:status==='feedback',title:'Speaking feedback',detail:'Preparing your feedback…'});
  const latestByUser=[...new Map(sessions.filter(s=>!s.preview).reverse().map(s=>[s.uid,s])).values()];
  const selectedSession=sessions.find(s=>s.id===selected),toCheck=sessions.filter(s=>s.feedbackState==='waiting'&&!s.feedback&&!s.preview).length,checkAt=`/language-feedback/conversations/${classId}/${config.id}`;
  const last=sessions[0],lastHeld=!active&&!feedback&&!!last&&!last.feedback&&(last.feedbackState==='waiting'||last.feedbackState==='silent'),quiet=saidNothing(held?turns:last?.turns);
  // Nothing to check and nothing finished: the learner said nothing.
  const talked=latestByUser.filter(s=>s.status==='complete'&&s.feedbackState!=='silent');
  return <section className={'speak-card'+(teacher?' is-class':'')} aria-label="AI conversation">
    <div className="speak-heading"><h3><Marked attrs={own} f="title" t={config.title}/></h3><span className="speak-duration">{minutes(config.seconds)} · {config.level}</span></div>
    {!teacher&&<>
      <p className="speak-scenario"><Marked attrs={own} f="scenario" t={config.scenario}/></p>
      <dl className="speak-facts">
        <div><dt>You are</dt><dd><Marked attrs={own} f="learnerRole" t={config.learnerRole}/></dd></div>
        <div><dt>Your AI partner is</dt><dd><Marked attrs={own} f="partnerRole" t={config.partnerRole}/></dd></div>
        {choice?choice.kind!=='general'&&<div><dt>{choice.kind==='areas'?'You’re practising':'Marked with'}</dt><dd>{choice.kind==='areas'?choice.areas.join(', '):choice.guide?.name}</dd></div>:(config.feedbackMode!=='learner'||chosenFocus||focusChoice!==null)&&<div><dt>{config.feedbackMode==='learner'?'Your feedback is about':'Today’s focus'}</dt><dd>{chosenFocus||(config.feedbackMode==='learner'?<Marked attrs={own} f={`focusOptions.${focusChoice}`} t={config.focusOptions?.[focusChoice??0]??''}/>:config.feedbackMode==='lesson'?lessonFocus:<Marked attrs={own} f="focus" t={config.focus}/>)}</dd></div>}
      </dl>
    </>}
    {config.feedbackMode==='learner'&&!teacher&&!active&&status!=='feedback'&&<fieldset className="speak-choices"><legend>Choose your feedback areas</legend>{config.focusOptions?.map((option,i)=><label key={i} className={focusChoice===i?'selected':''}><input type="radio" name={'speaking-focus-'+config.id} checked={focusChoice===i} onChange={()=>{setFocusChoice(i);setChosenFocus('');}}/><span><Marked attrs={own} f={`focusOptions.${i}`} t={option}/></span></label>)}</fieldset>}
    {teacher ? <div className="speak-monitor">
      {!latestByUser.length?<p className="speak-note">No conversations yet. Learners appear here when they start. Only you and that learner can read the conversation.</p>:<><p className="speak-note">{latestByUser.length}{classmates.length?` of ${classmates.length}`:''} started, {talked.length} finished.{toCheck>0&&' Learners see their feedback after you check it.'}</p>{talked.length>0&&<Link className={'btn'+(toCheck?' primary':'')} to={checkAt}>{toCheck?`Check the feedback (${toCheck})`:'Feedback and common mistakes'}</Link>}<div className="speak-roster">{latestByUser.map(s=><button type="button" key={s.id} className={'speak-learner'+(s.help?' help':'')} onClick={()=>setSelected(s.id)}><span className="speak-avatar">{s.name.slice(0,1)}</span><span><strong>{s.name}</strong><small>{s.help?'Needs help':s.feedbackState==='silent'?'Didn’t say anything':s.feedbackState==='waiting'?'Waiting for you to check':s.status==='complete'?'Finished':Date.now()>s.deadline+15000?'Finished':s.status.replaceAll('-',' ')}</small></span><span>{s.turns.filter(t=>t.role==='learner').length} turns</span></button>)}</div></>}
      {selectedSession&&<div className="speak-review"><h4>{selectedSession.name}’s conversation</h4><p className="speak-note">{selectedSession.config?.feedback?`Learners get: ${feedbackLine(selectedSession.config.feedback)}`:<>Areas for the feedback: {selectedSession.config?.focus||config.focus}</>}</p><Transcript turns={selectedSession.turns}/>{selectedSession.feedback?<><Feedback value={selectedSession.feedback} teacherCrit={selectedSession.teacherCrit} teacher/>{'kind' in selectedSession.feedback&&selectedSession.feedback.kind==='mark'&&selectedSession.feedback.guide&&<CriteriaMarks key={selectedSession.id} guide={selectedSession.feedback.guide} first={selectedSession.feedback.crit??{}} given={selectedSession.teacherCrit??{}} why={selectedSession.feedback.why} note={shortNote(selectedSession.feedback.task,true)} onGive={async crit=>{await speakingCall({...base,action:'mark',sessionId:selectedSession.id,crit});}}/>}</>:selectedSession.feedbackState==='silent'?<p className="speak-note">{selectedSession.name} didn’t say anything, so there’s no feedback to check. They can try again.</p>:selectedSession.feedbackState==='waiting'?<Link className="btn" to={`${checkAt}?of=talk_${selectedSession.id}`}>Check this feedback</Link>:<button type="button" className="btn" onClick={()=>void speakingCall({...base,action:'finish',sessionId:selectedSession.id}).catch(e=>setError(e.message))}>End and get feedback</button>}</div>}
    </div> : <>
      {active&&look&&<TalkStage look={look} title={config.title} phase={phase} bubbles={said} voices={voices} remaining={remaining} seconds={config.seconds} deadline={deadline} muted={muted} help={help} canMute={!preview} ready={!!sessionId.current&&status!=='connecting'} error={error} onMute={mute} onHelp={askHelp} onFinish={()=>void finish()}/>}
      {active&&!look?<div className={'speak-live'+(wrapping.current?' wrapping':'')}><div className="speak-orb" aria-hidden="true"><span/><span/><span/><span/><span/></div><div><strong>{status==='connecting'?'Connecting your microphone…':status==='wrapping-up'?'Ending the conversation':status==='speaking'?'Your turn. I’m listening':'Talk naturally with your partner'}</strong><p>{status==='connecting'?'A moment to get ready.':'Pause for a moment to let your partner answer.'}</p></div><output aria-label="Time remaining">{remaining>0?clock(remaining):'Closing…'}</output></div>:null}
      <div className="speak-controls">{!active&&status!=='feedback'?<AiButton type="button" className="speak-start" disabled={!looking&&(disabled||!enabled||(config.feedbackMode==='learner'&&focusChoice===null))} onClick={()=>void start()}>{sessions.length?'Practise again':'Start speaking'}</AiButton>:status==='feedback'?<AiLive live={live} {...suiteWork.feedback} stoppable={false}/>:<>{!preview&&<button type="button" className="btn" disabled={status==='connecting'||closing.current} onClick={mute}>{muted?'Unmute microphone':'Mute microphone'}</button>}<button type="button" className="btn" disabled={!sessionId.current} onClick={askHelp}>{help?'Help requested':'Ask teacher for help'}</button><button type="button" className="btn" disabled={!sessionId.current} onClick={()=>void finish()}>Finish</button></>}
      {status==='ended'&&<button type="button" className="btn" onClick={()=>void finish()}>Retry feedback</button>}</div>
      {preview&&active&&<form className="speak-preview-reply" onSubmit={e=>{e.preventDefault();if(!previewReply.trim()||closing.current||responding.current)return;append('learner',previewReply.trim());send({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',text:previewReply.trim()}]}});send({type:'response.create'});setPreviewReply('');}}><label>Reply as the learner<input aria-label="Preview learner reply" value={previewReply} maxLength={2000} disabled={status==='connecting'||closing.current} onChange={e=>setPreviewReply(e.target.value)}/></label><button type="submit" className="btn" disabled={!previewReply.trim()||closing.current||partnerTalking}>{partnerTalking?'Partner speaking…':'Send reply'}</button></form>}
      <audio ref={audio} autoPlay playsInline />
      {error.includes('Play partner audio')&&<button type="button" className="btn" onClick={()=>void audio.current?.play().then(()=>setError(''))}>Play partner audio</button>}
      {!enabled&&!active&&!looking&&<p className="speak-note">You can start when your teacher opens this task.</p>}
      <p className="speak-note">{preview?'Listen to the AI partner and type what a learner might say. Your microphone stays off, and the conversation isn’t saved with your learners’ work.':'You talk to an AI voice, so use headphones in class. Your voice goes to our AI service. Your teacher reads what you said and checks your feedback before you see it. Other learners can’t read it.'}</p>
      {(held&&!feedback||lastHeld)&&(quiet?<p className="speak-held" role="status"><b>We didn’t hear you.</b> There’s no feedback this time. Check your microphone, then try again.</p>:<p className="speak-held" role="status"><b>Well done. You finished your conversation.</b> Your teacher will check your feedback first. Then you’ll see it here. You can practise again now.</p>)}
      {feedback&&<Feedback value={feedback} teacherCrit={sessions.find(s=>s.id===sessionId.current)?.teacherCrit} checked={!!sessions.find(s=>s.id===sessionId.current)?.checkedBy}/>}
      {!!turns.length&&<details className="speak-transcript"><summary>Your conversation · {turns.filter(t=>t.role==='learner').length} speaking turns</summary><Transcript turns={turns}/></details>}
      {!active&&sessions[0]&&!sessions[0].feedback&&sessions[0].feedbackState!=='waiting'&&sessions[0].status==='ended'&&<AiButton type="button" className="btn" onClick={()=>{sessionId.current=sessions[0].id;turnRef.current=sessions[0].turns;void finish();}}>Get feedback for your last conversation</AiButton>}
      {!active&&!feedback&&sessions.filter(s=>s.feedback).slice(0,1).map(s=><details key={s.id} open={!!s.checkedBy}><summary>Feedback from your last conversation</summary><Feedback value={s.feedback!} teacherCrit={s.teacherCrit} checked={!!s.checkedBy}/><Transcript turns={s.turns}/></details>)}
    </>}
    {error&&<p className="speak-error" role="alert">{error}</p>}
  </section>;
}
export function Transcript({turns}:{turns:SpeakingTurn[]}){return <ol className="speak-turns">{turns.map((t,i)=><li key={i} className={t.role}><span>{t.role==='learner'?'Learner':'AI partner'} · {clock(Math.floor(t.at))}</span><p>{t.text}</p></li>)}</ol>;}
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
