import { saidOr } from '../lib/saidOr';
import { isHere } from '../lib/site';
import { allHeard, hearKey, ListeningCheck, toHear } from './ListeningCheck';
import { WayChoice } from '../media/WayChoice';
import { DEFAULT_WAY, type Way } from '../lib/listeningWays';
import { NSelect } from '../components/Select';
import { scrollPageTo } from '../lib/pageScroll';
import { teacherPanel } from '../ai/teacherPanel';
import { AiNotice } from './kit';
import { withReviewRecovery } from './reviewRecovery';
import { AiButton } from '../components/AiMark';
import { MediaPlayer } from '../media/Player';
import { audioUrl } from '../lib/media';
import { TrainingProfileFields, profileFromClass, defaultTrainingProfile, type TrainingProfile } from '../training/TrainingProfileFields';
import { StudioMark } from "./StudioMark";
import { AutoTextarea } from './AutoTextarea';
import { ClassProfileFields, defaultProfile, type LearningProfile } from './ClassProfileFields';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AiLive } from './live/AiLive';
import { liveCallable, useLiveAi, wasStopped } from './live/run';
import { lessonWork } from './live/words';
import { useAiActivity } from '../components/AiActivity';
import { TopBar } from '../components/TopBar';
import './assistant.css';
import { GenerationProgress } from './GenerationProgress';
import { useAiPilot } from './pilot';
import { ask } from '../lib/ask';

type Value = string | number | Value[] | { [key: string]: Value };
type RecordValue = { [key: string]: Value };
type Brief = { additionalObjectives?:string[]; topic: string; objectives: string; context: string; level: string; methodology: string; duration: number; listeningWay?: Way };
type Review = { checks: { criterion: string; score: number; evidence: string }[]; criticalErrors: string[]; suggestions: string[] };
type ActivityVisual = {title:string;headers:string[];rows:string[][]};
type ActivityBlock = {kind:string;title:string;text:string;items:string[]};
type ActivityPart = {instructions:string;input:string;blocks?:ActivityBlock[];visuals?:ActivityVisual[];questions:{prompt:string;options:string[];answer:string;explanation:string}[]};
function InputBlocks({body}:{body:{input:string;blocks?:ActivityBlock[]}}) {return <>{body.blocks?.length?body.blocks.map((b,i)=>b.kind==='numberedList'?<ol key={i}>{b.items.map((x,j)=><li key={j}>{x}</li>)}</ol>:b.kind==='bulletList'?<ul key={i}>{b.items.map((x,j)=><li key={j}>{x}</li>)}</ul>:b.kind==='dialogue'?<div key={i}>{b.title&&<strong>{b.title}</strong>}<div className="ai-preview-dialogue">{b.items.map((line,j)=><p key={j}>{line}</p>)}</div></div>:<div key={i}>{b.title&&<strong>{b.title}</strong>}<p className="ai-preserve">{b.text}</p></div>):<p className="ai-preserve">{body.input}</p>}</>;}
function SubtaskPreview({parts=[]}:{parts?:ActivityPart[]}) {return <>{parts.map((part,i)=><section key={i} aria-label={`Subtask ${i+1}`}><h4>{String.fromCharCode(97+i)}. {part.instructions}</h4><InputBlocks body={part}/><Visuals items={part.visuals}/><ol>{part.questions.map((q,j)=><li key={j}>{q.prompt}{q.options.length>0&&<ul>{q.options.map(o=><li key={o}>{o}</li>)}</ul>}<details><summary>Answer & rationale</summary><p>{q.answer}</p><p>{q.explanation}</p></details></li>)}</ol></section>)}</>;}
type ActivityVersion = {blocks?:ActivityBlock[];subTasks?:ActivityPart[];label:string;reason:string;instructions:string;input:string;visuals:ActivityVisual[];questions:{prompt:string;options:string[];answer:string;explanation:string}[]};
function Visuals({items=[]}:{items?:ActivityVisual[]}) {return <>{items.map((v,i)=><div className="ai-visual" key={i}><table><caption>{v.title}</caption><thead><tr>{v.headers.map((h,j)=><th key={j} scope="col">{h}</th>)}</tr></thead><tbody>{v.rows.map((r,j)=><tr key={j}>{r.map((c,k)=><td key={k}>{c}</td>)}</tr>)}</tbody></table></div>)}</>;}
type Activities = {title:string;rationale:string;differentiation:string;recycling:string;tasks:{blocks?:ActivityBlock[];subTasks?:ActivityPart[];visuals?:ActivityVisual[];versions?:ActivityVersion[];title:string;format:string;minutes:number;instructions:string;input:string;support:string;challenge:string;teacherOnlyInput:string;trainingTool?:string;roles:{label:string;input:string}[];questions:{prompt:string;answer:string;explanation:string;options:string[]}[]}[]};
type Evidence = {recent:{title:string;type:string;tasks:string[];result:{attempts:number;score:number;total:number}|null}[];skillLevels:Record<string,number>;counts:{items:number;submittedTasks:number;portfolioRecords:number};limitations:string};
type Memory = {id:string;name:string;text:string;item:string;task:string};
type MediaStatus={alt?:string;credit?:string;id:string;kind:string;title:string;status:string;completedLines:number;totalLines:number;error:string;mediaId:string;way?:Way;plain?:boolean;round?:number;againFailed?:{way:Way;error:string;paid?:boolean}};
function PreparedAsset({asset,classId}:{asset:MediaStatus;classId:string}) {
  const [url,setUrl]=useState('');
  useEffect(()=>{let active=true;if(asset.kind==='image'&&asset.mediaId)void audioUrl(classId,asset.mediaId).then(value=>{if(active)setUrl(value)}).catch(()=>{});return()=>{active=false}},[classId,asset.kind,asset.mediaId]);
  if(asset.status!=='ready')return null;
  return asset.kind==='audio'?<MediaPlayer classId={classId} mediaId={asset.mediaId} title={asset.title} scriptMode="none" teacher/>:<figure>{url?<img src={url} alt={asset.alt||asset.title} style={{maxWidth:'100%',maxHeight:360,objectFit:'contain'}}/>:<p>Loading photograph…</p>}{asset.credit&&<figcaption>{asset.credit}</figcaption>}</figure>;
}
type Result = { creationType?:string; revisionSummary?:string; brief?:Brief|null; media?:MediaStatus[]; memories?:Memory[]; activities?:Activities;createdItemId?:string;profileSaved?:boolean;classContext?:{name:string;level:string;kind:string;trainingProfile?:TrainingProfile|null;profile:LearningProfile|null};evidence?:Evidence; outline?: RecordValue; plan?: RecordValue; review?: Review; version?: number; drafts?: { id: string; title: string; version: number; creationType?:string }[]; draft?: { creationType?:string; brief: Brief; plan: RecordValue; version: number } };
const call = liveCallable<Record<string, unknown>, Result>('lessonAssistant', { timeout: 600000 });
const initial: Brief = { topic: '', objectives: '', context: '', level: 'B1', methodology: 'Recommend', duration: 60, listeningWay: DEFAULT_WAY };
const labels: Record<string, string> = { activityType: 'Activity', learnerAction: 'What learners do', material: 'What they use', outcome: 'What they achieve', id: 'Reference', mainAim: 'Main aim', subsidiaryAims: 'Subsidiary aims', assumedKnowledge: 'Assumed knowledge', languageAnalysis: 'Meaning, form, pronunciation and appropriacy', instructionChecks: 'Instruction checks', anticipatedProblems: 'Anticipated problems', materialIds: 'Material references', learnerMaterials: 'Learner materials', answerKey: 'Answer key or response criteria', accessibleAlternative: 'Accessible alternative' };
const briefFields:Record<string,{topic:string;objectives:string;context:string;topicHint:string;objectivesHint:string;contextHint:string}> = {
 lesson:{topic:'Topic',objectives:'Learning objective',context:'Context',topicHint:'What will learners explore or study?',objectivesHint:'What should learners be able to do by the end?',contextHint:'Pair or group work, resources and anything specific to this lesson'},
 homework:{topic:'What to practise',objectives:'Learning goals',context:'Instructions for working alone',topicHint:'What did learners do in class that they can use here?',objectivesHint:'What should they practise, produce or prepare?',contextHint:'Available resources, how to submit and any help they may use'},
 practice:{topic:'What to practise',objectives:'Success criteria',context:'Practice setup',topicHint:'Which language or skill do learners need to practise?',objectivesHint:'What should learners be able to do by the end?',contextHint:'Individual or paired, available support, repetition and feedback'}
};
const label = (key: string) => labels[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());

const MaterialNames=createContext<Record<string,string>>({});
const stageColumns = ['title', 'minutes', 'interaction'] as const;
function StageTable({ stages, onChange }: { stages: RecordValue[]; onChange: (v: Value[]) => void }) {
  const hasProcedures = stages.some(stage => 'procedures' in stage);
  const columns: string[] = ['title', ...(stages.some(s=>'activityType' in s)?['activity']:[]), 'aim', ...stageColumns.slice(1)];
  const edit = (index: number, key: string, value: Value) => onChange(stages.map((stage, i) => i === index ? { ...stage, [key]: value } : stage));
  return <fieldset className="ai-stage-editor"><legend>Stages</legend>
    <p className="hint ai-stage-hint">See what learners will read, hear, discuss or make before you approve the plan. You can edit any stage below.</p>
    <div className="ai-stage-scroll" role="region" aria-label="Editable lesson stages" tabIndex={0}>
      <table className={'ai-stage-table' + (hasProcedures ? ' with-procedures' : '')}>
        <caption className="sr-only">Lesson stages</caption>
        <thead><tr>{columns.map(key => <th key={key} scope="col" className={`ai-stage-${key}`}>{label(key)}</th>)}</tr></thead>
        {stages.map((stage, index) => {
          const notes = Object.fromEntries(Object.entries(stage).filter(([key]) => key!=='id'&&!columns.includes(key)&&!['activityType','learnerAction','material','outcome'].includes(key)));
          return <tbody key={index}>
            <tr>{columns.map(key => <td key={key} className={`ai-stage-${key}`}>
              {key === 'activity' ? <div className="ai-stage-activity-details">{['activityType','learnerAction','material','outcome'].map(field=><label key={field}><span>{label(field)}</span><AutoTextarea aria-label={`Stage ${index+1}: ${label(field)}`} value={String(stage[field]??'')} onChange={e=>edit(index,field,e.target.value)}/></label>)}</div> : key === 'minutes'
                ? <input aria-label={`Stage ${index + 1}: ${label(key)}`} type="number" min={1} max={180} value={Number(stage[key] ?? 1)} onChange={e => edit(index, key, Number(e.target.value))} />
                : <AutoTextarea aria-label={`Stage ${index + 1}: ${label(key)}`} value={String(stage[key] ?? '')} onChange={e => edit(index, key, e.target.value)} />}
            </td>)}</tr>
            {Object.keys(notes).length > 0 && <tr className="ai-stage-notes"><td colSpan={columns.length}>
              <details><summary>Stage {index + 1} · instructions, feedback and materials</summary>
                <Fields name={`Stage ${index + 1} notes`} value={notes} onChange={value => onChange(stages.map((old, i) => i === index ? { ...old, ...(value as RecordValue) } : old))} />
              </details>
            </td></tr>}
          </tbody>;
        })}
        <tfoot><tr><th scope="row" colSpan={columns.length-2}>Total time</th><td>{stages.reduce((total, stage) => total + Number(stage.minutes ?? 0), 0)} min</td><td colSpan={1} /></tr></tfoot>
      </table>
    </div>
  </fieldset>;
}

// Every content field stays editable; React renders model text without HTML interpretation.
function Fields({ value, onChange, name }: { value: Value; onChange: (v: Value) => void; name: string }) {
  const materialNames=useContext(MaterialNames);
  if(name==='Reference')return null;
  if(name.toLowerCase()==='source evidence'&&Array.isArray(value))return <details><summary>Research sources · {value.length}</summary>{value.map((v,i)=>{const source=v as RecordValue;return <section key={i}><h4>{String(source.title)}</h4><p>{String(source.url)}</p><p className="ai-preserve">{String(source.extract)}</p></section>})}</details>;
  if(name==='Material references'&&Array.isArray(value))return <fieldset><legend>Materials used</legend>{value.map((id,i)=><label className="ai-field" key={i}>Material {i+1}<NSelect value={String(id)} onChange={e=>onChange(value.map((old,j)=>i===j?e.target.value:old))}>{Object.entries(materialNames).map(([key,title])=><option key={key} value={key}>{title}</option>)}</NSelect></label>)}</fieldset>;
  if (typeof value === 'string' || typeof value === 'number') return <label className="ai-field"><span>{name}</span>{typeof value === 'number'
    ? <input type="number" min={1} max={180} value={value} onChange={e => onChange(Number(e.target.value))} />
    : <AutoTextarea aria-label={name} value={value} onChange={e => onChange(e.target.value)} />}</label>;
  if (Array.isArray(value)) return <fieldset><legend>{name}</legend>{value.length === 0 && <p>None needed for this plan.</p>}{value.map((v, i) => typeof v === 'object' && !Array.isArray(v) ? <details className="ai-edit-card" key={i} open={i===0}><summary>{String(v.title ?? `${name} ${i+1}`)}{v.minutes ? ` · ${v.minutes} min` : ''}</summary><Fields value={v} name={`${name} ${i+1}`} onChange={next=>onChange(value.map((old,j)=>j===i?next:old))}/></details> : <Fields key={i} value={v} name={`${name} ${i + 1}`} onChange={next => onChange(value.map((old, j) => j === i ? next : old))} />)}</fieldset>;
  return <fieldset><legend>{name}</legend>{Object.entries(value).map(([key, v]) => key === 'stages' && Array.isArray(v) && v.every(stage => stage && typeof stage === 'object' && !Array.isArray(stage))
    ? <StageTable key={key} stages={v as RecordValue[]} onChange={next => onChange({ ...value, [key]: next })} />
    : <Fields key={key} value={v} name={label(key)} onChange={next => onChange({ ...value, [key]: next })} />)}</fieldset>;
}

function RevisionPreview({value}:{value:Value}) {
  if(value===null||value===undefined)return null;
  if(typeof value!=='object')return <p className="ai-preserve">{String(value)}</p>;
  if(Array.isArray(value))return <ol>{value.map((v,i)=><li key={i}>{typeof v==='object'&&!Array.isArray(v)?<details><summary>{String(v.title??v.label??`Item ${i+1}`)}</summary><RevisionPreview value={v}/></details>:<RevisionPreview value={v}/>}</li>)}</ol>;
  return <dl>{Object.entries(value).filter(([key])=>!['id','stageId','sourceEvidence'].includes(key)).map(([key,v])=><div key={key}><dt><strong>{label(key)}</strong></dt><dd><RevisionPreview value={v}/></dd></div>)}</dl>;
}

function LessonAssistantPanel() {
  const { classId = '' } = useParams();
  const enabled = useAiPilot();
  const [classKind,setClassKind]=useState('language');
  const isTraining=classKind==='training';
  const [trainingProfile,setTrainingProfile]=useState<TrainingProfile>(defaultTrainingProfile);
  const [step,setStep]=useState(0);
  const [activeActivity,setActiveActivity]=useState(0);
  const [creationType,setCreationType]=useState('practice');
  const [profile,setProfile]=useState<LearningProfile>(defaultProfile);
  const [profileDirty,setProfileDirty]=useState(false);
  const [className,setClassName]=useState('Your class');
  const [evidence,setEvidence]=useState<Evidence|null>(null);
  const [useEvidence,setUseEvidence]=useState(true);
  const [useLearnerMemories,setUseLearnerMemories]=useState(false);
  const [memories,setMemories]=useState<Memory[]>([]);
  const [memoryIds,setMemoryIds]=useState<string[]>([]);
  const [activities,setActivities]=useState<Activities|null>(null);
  const [sourceRequestId,setSourceRequestId]=useState('');
  const [media,setMedia]=useState<MediaStatus[]>([]);
  const preparingMedia=media.some(m=>m.status==='queued'||m.status==='running');
  const [heard,setHeard]=useState<string[]>([]);
  const mediaDone=media.every(m=>m.status==='ready'),mediaReady=mediaDone&&allHeard(media,heard);
  const [createVariants,setCreateVariants]=useState(true);
  const [createdItemId,setCreatedItemId]=useState('');
  const [brief, setBrief] = useState<Brief>(initial);
  const [outline, setOutline] = useState<RecordValue | null>(null);
  const [plan, setPlan] = useState<RecordValue | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [reviewRetry,setReviewRetry]=useState<{action:string;extra:Record<string,unknown>}|null>(null);
  const [notice, setNotice] = useState('');
  const [reviewIssues,setReviewIssues]=useState<string[]>([]);
  const [revisionText,setRevisionText]=useState('');
  const [proposal,setProposal]=useState<{action:string;result:Result;base:string;requestId:string}|null>(null);
  const [tab, setTab] = useState('teacher');
  const [draftId, setDraftId] = useState<string>(() => crypto.randomUUID());
  const [version, setVersion] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [drafts, setDrafts] = useState<NonNullable<Result['drafts']>>([]);
  const pending = useRef<{ fingerprint: string; requestId: string } | null>(null);
  // An outline, a plan or activities being made take the page while they are written and checked.
  const live = useLiveAi(), livePlace = useRef<HTMLElement>(null), [liveAction, setLiveAction] = useState('outline');
  useAiActivity({inWindow:true,active:live.showing,title:'Lesson workspace',detail:'Preparing your teaching materials…'});
  useEffect(()=>{if(live.showing)livePlace.current?.scrollIntoView({block:'start'});},[live.showing,live.seen.length>0]);
  const locked = !!busy || preparingMedia || live.showing;
  const formFields=briefFields[creationType] ?? briefFields.lesson;
  useEffect(()=>{scrollPageTo(0);},[step]);
  const go = useNavigate(), leaving = useRef(false);
  useEffect(() => {
    if (!dirty && !locked) return;
    const message = locked
      ? 'Your lesson isn’t finished. If you leave now, you may lose it. Leave this page anyway?'
      : 'Leave this page? You’ll lose your unsaved changes to this lesson. You can’t undo this.';
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    // Navigation API covers SPA links, app navigation and browser Back/Forward.
    const navigation = (window as unknown as { navigation?: EventTarget }).navigation;
    const navigate = (event: Event) => {
      const e = event as Event & { destination?: { url: string; sameDocument: boolean } };
      if (!e.cancelable || !e.destination?.sameDocument) return;
      const destination = new URL(e.destination.url);
      if (destination.pathname === location.pathname && destination.search === location.search) return;
      // Back and Forward can't wait for an answer in the page, so the browser asks.
      if (!leaving.current && !window.confirm(message)) e.preventDefault();
    };
    // Links ask in our own window, then go.
    const click = (e: MouseEvent) => {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
      const destination = new URL(link.href);
      if (destination.pathname === location.pathname && destination.search === location.search) return;
      e.preventDefault(); e.stopPropagation();
      void ask(message, { ok: 'Leave this page', cancel: 'Stay here' }).then((ok) => {
        if (!ok) return;
        leaving.current = true;
        window.removeEventListener('beforeunload', warn);
        if (isHere(destination)) go(destination.pathname + destination.search + destination.hash);
        else location.assign(destination.href);
      });
    };
    leaving.current = false;
    window.addEventListener('beforeunload', warn);
    navigation?.addEventListener('navigate', navigate);
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      navigation?.removeEventListener('navigate', navigate);
      document.removeEventListener('click', click, true);
    };
  }, [dirty, locked]);
  useEffect(()=>{setProposal(null);setRevisionText('');setUseLearnerMemories(false);setMemoryIds([]);setMemories([]);if(enabled) void run('context');},[classId,enabled]);
  useEffect(()=>{if(!sourceRequestId||!preparingMedia)return;let cancelled=false;const timer=window.setInterval(()=>{void call({action:'mediaStatus',classId,sourceRequestId}).then(r=>{if(!cancelled)setMedia(r.data.media??[]);}).catch(()=>{if(!cancelled)setError('We couldn’t check the pictures and recordings, but they’re still being made.');});},3000);return()=>{cancelled=true;window.clearInterval(timer);};},[sourceRequestId,preparingMedia,classId]);
  async function run(action: string, extra: Record<string, unknown> = {}) {
    setBusy(action); setError(''); setNotice('');setReviewRetry(null);setReviewIssues([]);
    if(!extra.revision&&['outline','plan','activities','load'].includes(action))setProposal(null);
    try {
      const {previewBase,...apiExtra}=extra;
      const payload = { classId, brief, action, creationType, useEvidence, useLearnerMemories, memoryIds:useLearnerMemories?memoryIds:[], ...apiExtra };
      if (action === 'outline' || action === 'plan' || action === 'activities') {
        const fingerprint = JSON.stringify(payload);
        if (pending.current?.fingerprint !== fingerprint) pending.current = { fingerprint, requestId: crypto.randomUUID() };
        Object.assign(payload, { requestId: pending.current.requestId });
      }
      const result = (await withReviewRecovery(()=>['outline','plan','activities'].includes(action)?(setLiveAction(action),live.run(call,payload)):call(payload),()=>setNotice('Your draft is saved. We’re still checking it, so you don’t need to start again.'))).data;
      if ((action === 'load' && (result.draft?.creationType ?? 'lesson') === 'lesson') || (action === 'resumeActivities' && (result.creationType ?? 'lesson') === 'lesson')) {
        if (action === 'resumeActivities') localStorage.removeItem('ai-media-job:'+classId);
        setNotice('You can’t open this saved plan while AI lesson planning is turned off. Your draft is still saved.');
        return;
      }
      setNotice('');
      if(extra.revision){
        if(result.activities){const status=(await call({action:'mediaStatus',classId,sourceRequestId:pending.current?.requestId})).data;result.media=status.media??[];}
        setProposal({action,result,base:String(previewBase??JSON.stringify((extra.revision as {current:unknown}).current)),requestId:pending.current?.requestId??''});pending.current=null;setNotice('The new version is ready. Your current draft is still here too.');return;
      }
      if(result.activities) {setDirty(true);setStep(3);setActivities(result.activities);setActiveActivity(0);setMedia([]);setSourceRequestId(String(extra.sourceRequestId??pending.current?.requestId??''));try{localStorage.setItem('ai-media-job:'+classId,String(extra.sourceRequestId??pending.current?.requestId??''));}catch{}setCreatedItemId('');}
      if(result.media)setMedia(result.media);
      if(result.activities&&action!=='resumeActivities'){const status=(await call({action:'mediaStatus',classId,sourceRequestId:pending.current?.requestId})).data;setMedia(status.media??[]);}
      if(result.createdItemId) {setCreatedItemId(result.createdItemId);setDirty(false);setNotice('Saved in Classes. Learners can’t see the lesson until you show it, so check the activities first.');}
      if(result.classContext) {setClassKind(result.classContext.kind);setTrainingProfile(profileFromClass(result.classContext.trainingProfile,result.classContext.level));setClassName(result.classContext.name);setProfile({ ...defaultProfile, ...result.classContext.profile });setBrief(b=>({...b,objectives:b.objectives || result.classContext!.trainingProfile?.goals || result.classContext!.profile?.goals || '',context:b.context || result.classContext!.trainingProfile?.context || result.classContext!.profile?.needs || '',level:result.classContext!.kind==='training'?(result.classContext!.trainingProfile?.experience==='Mixed experience'?'Mixed experience':['Two to five years','Over five years'].includes(result.classContext!.trainingProfile?.experience ?? '')?'Experienced':result.classContext!.trainingProfile?.experience==='Under two years'?'Developing':'Foundation'):['A1','A2','B1','B2','C1','C2'].includes(result.classContext!.level)?result.classContext!.level:b.level}));}
      if(result.evidence) setEvidence(result.evidence);
      if(action==='context'){try{const saved=localStorage.getItem('ai-media-job:'+classId);if(saved)await run('resumeActivities',{sourceRequestId:saved});}catch{}}
      if(result.memories) setMemories(result.memories);
      if(result.profileSaved) {setProfileDirty(false);setNotice('Class settings updated. Your next lesson plans will use them too.');}
      pending.current = null;
      if (result.outline) { setStep(1);setOutline(result.outline); setDirty(true); }
      if(result.brief)setBrief(result.brief);
      if (result.plan) { setStep(action==='resumeActivities'?3:2);setPlan(result.plan); setReview(result.review ?? null); setDirty(true); }
      if (result.version) { setVersion(result.version); setDirty(false); setNotice('Saved. Only you can see this plan.'); }
      if (result.drafts) setDrafts(result.drafts.filter(d => d.creationType && d.creationType !== 'lesson'));
      if (result.draft) { setStep(2);setActivities(null);setMedia([]);setCreatedItemId(''); setCreationType(result.draft.creationType === 'exam' ? 'practice' : result.draft.creationType ?? 'lesson');setBrief(result.draft.brief); setPlan(result.draft.plan); setOutline(null); setReview(null); setVersion(result.draft.version); setDraftId(String(extra.draftId)); setDirty(false); }
      if (action === 'delete') { setDrafts(drafts.filter(d => d.id !== extra.draftId)); setNotice('Saved plan deleted.'); }
    } catch (e) {
      if(wasStopped(e)){pending.current=null;setNotice('You stopped this. Your draft hasn’t changed.');return;}
      const failure = e as { message?: string; code?: string; details?:{resumable?:boolean;review?:Review} };
      if(failure.details?.resumable)setReviewRetry({action,extra});
      if(failure.details?.review)setReviewIssues([...failure.details.review.criticalErrors,...failure.details.review.checks.filter(c=>c.score<4).map(c=>c.criterion+': '+c.evidence)].slice(0,8));
      setError(saidOr(failure, 'We couldn’t finish that. Your work is still here.'));
      // A timeout can hide a completed request: keep its ID for a safe retry.
      if (!['functions/deadline-exceeded', 'functions/internal', 'functions/unavailable'].includes(failure.code ?? '') && !failure.message?.includes('still running')) pending.current = null;
      if (failure.message?.includes('Start a new generation')) pending.current = null;
    } finally { setBusy(''); }
  }
  const discard = async () => !dirty || ask('Leave this draft? You’ll lose your unsaved changes. To keep them, save the draft first. You can’t undo this.', { ok: 'Leave draft', cancel: 'Keep editing' });
  const changeBrief=(next:Brief)=>{try{localStorage.removeItem('ai-media-job:'+classId);}catch{}setBrief(next);setOutline(null);setPlan(null);setActivities(null);setMedia([]);setCreatedItemId('');setReview(null);setDirty(true);};
  const changePlan = (next: RecordValue) => { setPlan(next); setActivities(null);setMedia([]);setCreatedItemId(''); setDirty(true); setReview(null); setNotice('You’ve edited this draft. Check it again.'); };
  const revisionAction=step===1?'outline':step===2?'plan':'activities';
  const revisionCurrent=step===1?outline:step===2?plan:step===3?activities:null;
  const proposalMatches=!!proposal&&proposal.action===revisionAction&&proposal.base===JSON.stringify(revisionCurrent);
  const askForChanges=()=>{
    if(!revisionText.trim()){setError('In the box, describe the changes you want.');return;}
    if(!revisionCurrent)return;
    const current=proposalMatches?proposal!.result[revisionAction as 'outline'|'plan'|'activities']:revisionCurrent;
    setProposal(null);
    void run(revisionAction,{...(revisionAction==='activities'?{plan}:{}),previewBase:JSON.stringify(revisionCurrent),revision:{instructions:revisionText,current}});
  };
  const applyProposal=()=>{
    if(!proposal||!proposalMatches)return;
    const result=proposal.result;
    if(result.outline){setOutline(result.outline);setPlan(null);setActivities(null);setMedia([]);setReview(null);setSourceRequestId('');}
    if(result.plan){setPlan(result.plan);setActivities(null);setMedia([]);setReview(result.review??null);setSourceRequestId('');}
    if(result.activities){setActivities(result.activities);setActiveActivity(0);setMedia(result.media??[]);setSourceRequestId(proposal.requestId);try{localStorage.setItem('ai-media-job:'+classId,proposal.requestId);}catch{}}
    if(!result.activities){try{localStorage.removeItem('ai-media-job:'+classId);}catch{}}
    setCreatedItemId('');setDirty(true);setProposal(null);setRevisionText('');setNotice('Changes added. You can keep editing the draft.');
  };
  if (!enabled) return <><TopBar /><main className="ai-assistant"><h1>Lesson assistant</h1><p>The pilot is not enabled yet.</p><Link to={`/class/${classId}`}>Back to class</Link></main></>;
  return <MaterialNames.Provider value={Object.fromEntries((Array.isArray(plan?.learnerMaterials)?plan.learnerMaterials:[]).map(m=>[String((m as RecordValue).id),String((m as RecordValue).title)]))}><TopBar /><main className="ai-assistant">
    <Link to={`/class/${classId}`}>Back to class</Link>
    <header className="ai-hero"><div><span className="ai-eyebrow">{isTraining?'TRAINER STUDIO':'LESSON ASSISTANT'} · {className}</span><h1>{isTraining?'Plan a training session.':'Plan activities for this class.'}<br/><em>{isTraining?'Start with an idea.':'Start with an idea.'}</em></h1><p>{isTraining?'Input, rehearsal and reflection for your trainees.':'Describe what you want and get activities to check and change.'}<br/>{isTraining?'Based on their course. You make the decisions.':'The activities are made for your class, and you choose which to add.'}</p></div><div className="ai-orbit" aria-hidden="true"><span>Discover</span><StudioMark/><div className="ai-orbit-labels"><span>Practise</span><span>Connect</span><span>Grow</span></div></div></header>
    <ol className="ai-progress" aria-label="Creation progress" role="tablist">{['Your brief','Lesson stages',isTraining?'Trainer plan':'Teaching plan',isTraining?'Training activities':'Class activities'].map((x,i)=><li role="presentation" key={x} className={i===step?'current':''}><button type="button" role="tab" tabIndex={i===step?0:-1} onKeyDown={e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const tabs=Array.from(e.currentTarget.closest('[role="tablist"]')!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));const at=tabs.indexOf(e.currentTarget),next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(at+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next]?.focus();tabs[next]?.click();}} id={`creation-tab-${i}`} aria-controls={`creation-panel-${i}`} aria-selected={i===step} disabled={locked || (i===1&&!outline) || (i===2&&!plan) || (i===3&&!activities)} aria-current={i===step?'step':undefined} onClick={()=>setStep(i)}><span>0{i+1}</span>{x}</button></li>)}</ol>
    {error && <AiNotice kind="error" action={reviewRetry?()=>void run(reviewRetry.action,reviewRetry.extra):undefined} actionLabel="Try the check again" actionDisabled={locked} onDismiss={()=>setError('')}><p>{error}</p>{reviewIssues.length>0&&<details><summary>Still needs checking</summary><ul>{reviewIssues.map((issue,i)=><li key={i}>{issue}</li>)}</ul></details>}</AiNotice>}{notice && <AiNotice kind="info">{notice}</AiNotice>}
    <div className="ai-actions"><button className="btn" disabled={locked} onClick={() => void run('list')}>Open saved plans</button>
      <button className="btn" disabled={locked} onClick={async () => { if (await discard()) { setProposal(null);setRevisionText('');try{localStorage.removeItem('ai-media-job:'+classId);}catch{}setStep(0);setBrief({...initial,level:brief.level,objectives:isTraining?trainingProfile.goals:profile.goals,context:isTraining?trainingProfile.context:profile.needs}); setActivities(null);setMedia([]);setCreatedItemId(''); setOutline(null); setPlan(null); setReview(null); setDraftId(crypto.randomUUID()); setVersion(0); setDirty(false); pending.current = null; } }}>Start a new plan</button></div>
    {drafts.length > 0 && <ul>{drafts.map(d => <li key={d.id}><button className="btn" disabled={locked} onClick={async () => { if (await discard()) void run('load', { draftId: d.id }); }}>{d.title}</button> <button className="btn" disabled={locked || d.id === draftId} onClick={async () => { if (await ask(`Delete the draft “${d.title}”? You can’t undo this.`, { ok: 'Delete draft' })) void run('delete', { draftId: d.id }); }}>Delete</button></li>)}</ul>}
    {live.showing&&<section ref={livePlace} className="ai-live-place"><AiLive live={live} {...lessonWork(liveAction,isTraining)} classId={classId}/></section>}
    {!live.showing&&step>0&&revisionCurrent&&<section className="ai-revision" aria-label="Ask AI to make changes">
      <h2>Ask AI to make changes</h2><p>Say what to change and what to keep. Check the new version before you use it. You can still edit the draft yourself.</p>
      <label className="ai-field"><span>Your changes</span><AutoTextarea aria-label="Your changes" maxLength={2000} disabled={locked} value={revisionText} onChange={e=>setRevisionText(e.target.value)} placeholder="Keep the story and information gap. Make the listening more challenging and add a timeline."/></label>
      <p className="hint">{revisionText.trim()?'Your draft won’t change until you choose Apply changes.':'Describe at least one change.'}</p>
      <AiButton type="button" className="btn" disabled={locked} credits={1} uses={revisionAction==='outline'?'lessonOutline':revisionAction==='plan'?'lessonPlan':'lessonTasks'} onClick={askForChanges}>{proposalMatches?'Change this version':'Suggest changes'}</AiButton>
      {proposal&&proposal.action===revisionAction&&<div className="ai-revision-proposal"><h3>New version</h3><p>To change this version, write in the box above. If you’re happy with it, choose Apply changes.</p><p>{proposal.result.revisionSummary||'Check the new draft below.'}</p><details><summary>View proposed {revisionAction}</summary><RevisionPreview value={(proposal.result[revisionAction as 'outline'|'plan'|'activities'] as unknown) as Value}/></details>
        {!proposalMatches&&<p role="status">This version is from before your last changes to the draft, so you can’t use it. Ask for the changes again.</p>}
        <div className="ai-actions"><button type="button" className="btn primary" disabled={locked||!proposalMatches} onClick={applyProposal}>Apply changes</button><button type="button" className="btn" disabled={locked} onClick={()=>{setProposal(null);setNotice('Your current version is unchanged.');}}>Keep current version</button></div>
      </div>}
    </section>}
    {!live.showing && step===0 && <form role="tabpanel" id="creation-panel-0" aria-labelledby="creation-tab-0" onSubmit={e => { e.preventDefault(); if(profileDirty) {setError('Save the class profile changes before generating.');return;} void run('outline'); }}><fieldset disabled={locked}><legend>1. Your brief</legend>
      <details className="ai-context"><summary>{isTraining?`Training profile · ${trainingProfile.programme} · ${trainingProfile.experience}`:`Your class · ${brief.level} · ${profile.courseType} · ${profile.ageGroup}`}</summary><p>These details come from Class settings. If you save changes here, your next lesson plans will use them too.</p>{isTraining?<TrainingProfileFields value={trainingProfile} onChange={v=>{setTrainingProfile(v);setProfileDirty(true);changeBrief({...brief,level:v.experience==='Mixed experience'?'Mixed experience':['Two to five years','Over five years'].includes(v.experience)?'Experienced':v.experience==='Under two years'?'Developing':'Foundation'});}}/>:<ClassProfileFields value={profile} onChange={v=>{setProfile(v);setProfileDirty(true);changeBrief({...brief,objectives:!brief.objectives || brief.objectives===profile.goals?v.goals:brief.objectives,context:!brief.context || brief.context===profile.needs?v.needs:brief.context});}}/>}<button type="button" className="btn ai-profile-save" disabled={!profileDirty} onClick={()=>void run('profile',{profile,trainingProfile,level:brief.level})}>Save to class settings</button></details>
      <details className="ai-context"><summary>Use earlier lessons {evidence?`· ${evidence.counts.items} recent items`:''}</summary><label><input type="checkbox" checked={useEvidence} onChange={e=>{setUseEvidence(e.target.checked);changeBrief(brief);}}/> Use class history and learners’ results</label><p>{evidence?.limitations ?? 'Loading your class history…'}</p>{evidence && <><p>{evidence.counts.submittedTasks} submitted task records · {evidence.counts.portfolioRecords} portfolio records</p><ul>{evidence.recent.map((x,i)=><li key={i}>{x.title}{x.result?` · ${Math.round(100*x.result.score/x.result.total)}% across ${x.result.attempts} task submissions`: ' · No scored submissions in this sample'}</li>)}</ul></>}</details>
      {!isTraining && <fieldset className="ai-context"><legend>Classroom memories</legend>
        <label><input type="checkbox" checked={useLearnerMemories} onChange={e=>{setUseLearnerMemories(e.target.checked);changeBrief(brief);}}/> Refer to learners’ previous responses</label>
        <p>We only use learners’ answers if you turn this setting on. Choose up to five answers below. We send the text and the learners’ names to the AI, and both may appear in new examples. Only choose answers your learners would be happy to share.</p>
        {useLearnerMemories && <><AiButton type="button" disabled={!!busy} onClick={()=>void run('memories')}>Read recent responses</AiButton>
          <p>Only writing handed in for this class. Check the examples before you share the lesson. Turning this setting off doesn’t remove learners’ answers from a plan you’ve already made.</p>
          {memories.length===0?<p>No answers here. Your learners may not have handed in any writing recently.</p>:memories.map(m=><label key={m.id} className="ai-field"><span><input type="checkbox" checked={memoryIds.includes(m.id)} disabled={!memoryIds.includes(m.id)&&memoryIds.length>=5} onChange={e=>{setMemoryIds(ids=>e.target.checked?[...ids,m.id]:ids.filter(id=>id!==m.id));changeBrief(brief);}}/> {m.name} · {m.item} · {m.task}</span><span>{m.text}</span></label>)}
        </>}
      </fieldset>}

      {(['objectives', 'context'] as const).map(k => <label className="ai-field" key={k}><span>{formFields[k]}</span><AutoTextarea aria-label={formFields[k]} placeholder={formFields[`${k}Hint`]} required maxLength={2000}  value={brief[k]} onChange={e => { changeBrief({ ...brief, [k]: e.target.value }); }} /></label>)}
      <div className="ai-objectives">{(brief.additionalObjectives??[]).map((objective,i)=><div className="ai-objective-row" key={i}><label className="ai-field"><span>Additional objective {i+1}</span><AutoTextarea aria-label={`Additional objective ${i+1}`} maxLength={2000} value={objective} onChange={e=>changeBrief({...brief,additionalObjectives:(brief.additionalObjectives??[]).map((x,j)=>j===i?e.target.value:x)})}/></label><button type="button" className="btn" aria-label={`Remove objective ${i+1}`} onClick={()=>changeBrief({...brief,additionalObjectives:(brief.additionalObjectives??[]).filter((_,j)=>j!==i)})}>Remove</button></div>)}<button type="button" className="btn" onClick={()=>changeBrief({...brief,additionalObjectives:[...(brief.additionalObjectives??[]),'']})}>+ Add another objective</button></div>
      {!isTraining&&<label className="ai-field">Level estimate<NSelect value={brief.level} onChange={e => {changeBrief({ ...brief, level: e.target.value });setProfileDirty(true);}}>{(isTraining?['Foundation','Developing','Experienced','Mixed experience']:['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).map(v => <option key={v}>{v}</option>)}</NSelect></label>}
      <label className="ai-field">{creationType==='lesson'?'Minutes':'Expected time (minutes)'}<input required type="number" min={15} max={180} value={brief.duration} onChange={e => changeBrief({ ...brief, duration: Number(e.target.value) })} /></label>
      {creationType==='lesson'&&<label className="ai-field">Approach<NSelect value={brief.methodology} onChange={e => changeBrief({ ...brief, methodology: e.target.value })}>{(isTraining?['Recommend','Experiential input','Exam preparation','Reflective practice','Workshop']:['Recommend', 'PPP', 'TTT', 'Task-based', 'Guided discovery', 'Text-based', 'Skills']).map(v => <option key={v}>{v}</option>)}</NSelect></label>}
      <WayChoice label="How people speak in a listening" value={brief.listeningWay??DEFAULT_WAY} onChange={listeningWay=>changeBrief({...brief,listeningWay})} disabled={locked}/>
      <p className="hint" role="status">{profileDirty?'Save your changes to the class profile above first.':!brief.objectives.trim()||!brief.context.trim()?'Add a learning objective and context. The topic and any more objectives are optional.':'Your brief is ready. You don’t have to add a topic or more objectives.'}</p><div className="ai-actions"><AiButton className="btn primary" type="submit" credits={1} uses="lessonOutline">Suggest an outline</AiButton></div></fieldset></form>}
    {!live.showing && step===1 && outline && <section role="tabpanel" id="creation-panel-1" aria-labelledby="creation-tab-1"><h2>2. Review the outline</h2><p>Edit the outcomes, approach and stages. The stage times must add up to {brief.duration} minutes.</p><fieldset disabled={locked}><Fields name="Outline" value={outline} onChange={v => { setOutline(v as RecordValue);setPlan(null);setActivities(null);setMedia([]);setCreatedItemId(''); setDirty(true); }} /><AiButton className="btn primary" credits={1} uses="lessonPlan" onClick={() => void run('plan', { outline, approved: true })}>Approve outline and make the plan</AiButton></fieldset></section>}
    {!live.showing && step===2 && plan && <section role="tabpanel" id="creation-panel-2" aria-labelledby="creation-tab-2"><h2>3. Review and edit</h2><p>Only you can see this draft. Check the language, tasks and answer keys before you teach.</p>
      <div className="ai-actions"><button className="btn" aria-pressed={tab === 'teacher'} onClick={() => setTab('teacher')}>{isTraining?'Trainer plan':'Teacher plan'}</button><button className="btn" aria-pressed={tab === 'learner'} onClick={() => setTab('learner')}>{isTraining?'Trainee materials':'Learner materials'}</button></div>
      <fieldset disabled={locked}>{tab === 'teacher' ? <Fields name={isTraining?'Trainer plan':'Teacher plan'} value={Object.fromEntries(Object.entries(plan).filter(([k]) => k !== 'learnerMaterials'))} onChange={v => changePlan({ ...(v as RecordValue), learnerMaterials: plan.learnerMaterials })} /> : <Fields name={isTraining?'Trainee materials':'Learner materials'} value={plan.learnerMaterials} onChange={v => changePlan({ ...plan, learnerMaterials: v })} />}</fieldset>
      {review ? <aside className="ai-review"><h3>Quality check</h3>{review.criticalErrors.length > 0 || review.checks.some(c=>c.score<4) ? <div className="ai-error"><strong>This earlier draft will be checked again when you make the activities.</strong><ul>{review.criticalErrors.map((e,i)=><li key={i}>{e}</li>)}</ul></div>:<p>Our automatic checks found no problems. Read the plan yourself before you teach.</p>}<details><summary>Review details · {review.checks.length} checks{review.suggestions.length>0?` · ${review.suggestions.length} suggestions`:''}</summary><ul>{review.checks.map((c,i)=><li key={i}><strong>{c.criterion}: {c.score}/5.</strong> {c.evidence.replace(/^Score:\s*\d\s*\/\s*5\.\s*/i,'')}</li>)}</ul>{review.suggestions.length>0&&<><h4>Suggestions</h4><ul>{review.suggestions.map((text,i)=><li key={i}>{text}</li>)}</ul></>}</details></aside> : <p>Your changes will be checked automatically when you make the activities.</p>}
      <div className="ai-actions"><button className="btn" disabled={locked} onClick={() => void run('save', { plan, draftId, version })}>Save private draft</button><AiButton className="btn primary" disabled={locked} credits={1} uses="lessonTasks" onClick={()=>void run('activities',{plan})}>{activities?'Rebuild activities':isTraining?'Prepare training activities':'Prepare class activities'} →</AiButton></div>
    </section>}
    {!live.showing && step===3 && activities && <section role="tabpanel" id="creation-panel-3" aria-labelledby="creation-tab-3" className="ai-ready"><span className="ai-eyebrow">04 · CLASS ACTIVITIES</span><button className="btn" disabled={locked} onClick={()=>setStep(2)}>← Back to {isTraining?'trainer':'teaching'} plan</button><h2>{activities.title}</h2><details className="ai-context"><summary>Teaching decisions</summary><p>{activities.rationale}</p><div className="ai-decisions"><article><h3>Support & stretch</h3><p>{activities.differentiation}</p></article><article><h3>Reconnect & recycle</h3><p>{activities.recycling}</p></article></div></details><div className="ai-activity-browser"><nav aria-label="Activity preview">{activities.tasks.map((t,i)=><button className="btn" key={i} aria-pressed={i===activeActivity} onClick={()=>setActiveActivity(i)}>{i+1}. {t.title}</button>)}</nav><div className="ai-task-cards">{activities.tasks.map((t,i)=>i===activeActivity&&<details key={i} open><summary><span className="ai-task-number">{String(i+1).padStart(2,'0')}</span><strong>{t.title}</strong><span>{t.format} · {t.minutes} min</span></summary><p>{t.instructions}</p>{t.trainingTool&&<p><strong>Trainee completion form:</strong> {t.trainingTool}</p>}<InputBlocks body={t}/><Visuals items={t.visuals}/><SubtaskPreview parts={t.subTasks}/>{t.versions?.map(v=><details key={v.label}><summary>{v.label} · alternative task</summary><p>{v.reason}</p><p>{v.instructions}</p><InputBlocks body={v}/><Visuals items={v.visuals}/><SubtaskPreview parts={v.subTasks}/>{v.questions.map((q,j)=><div key={j}><p>{q.prompt}</p>{q.options.length>0&&<ul>{q.options.map(o=><li key={o}>{o}</li>)}</ul>}<details><summary>Answer &amp; rationale</summary><p>{q.answer}</p><p>{q.explanation}</p></details></div>)}</details>)}{t.roles?.map(r=><details key={r.label}><summary>Role {r.label} · separate version</summary><p className="ai-preserve">{r.input}</p></details>)}{t.teacherOnlyInput&&<details><summary>Teacher-only reference & reveal prompts</summary><p className="ai-preserve">{t.teacherOnlyInput}</p></details>}{t.questions.map((q,j)=><div key={j}><p>{q.prompt}</p>{q.options.length>0&&<ul>{q.options.map(o=><li key={o}>{o}</li>)}</ul>}<details><summary>Answer & rationale</summary><p>{q.answer}</p><p>{q.explanation}</p></details></div>)}{t.support&&<p><strong>Optional support:</strong> {t.support}</p>}{t.challenge&&<p><strong>Optional challenge:</strong> {t.challenge}</p>}</details>)}</div></div>{creationType!=='exam'&&!createdItemId&&<label><input type="checkbox" checked={createVariants} onChange={e=>setCreateVariants(e.target.checked)}/> Make the suggested easier or harder tasks too. Everyone starts with Standard. You choose who gets another version in Classes.</label>}<section className="ai-media-status" aria-label="Lesson media"><h3>Images &amp; recordings</h3>{media.length===0?<p>This lesson doesn’t need any more pictures or recordings.</p>:media.map(m=><div key={m.id}><strong>{m.title}</strong><span>{m.status==='ready'?'Saved and ready':m.status==='failed'?m.error:m.status==='running'?'Preparing…':'Queued'}</span>{toHear(m)?<ListeningCheck key={hearKey(m)} asset={m} classId={classId} heard={heard.includes(hearKey(m))} disabled={!!busy||!!createdItemId} onHeard={key=>setHeard(all=>all.includes(key)?all:[...all,key])} onAgain={listeningWay=>void run('retryMedia',{sourceRequestId,assetId:m.id,listeningWay})}/>:<PreparedAsset asset={m} classId={classId}/>}{m.status==='failed'&&<button className="btn" disabled={!!busy} onClick={()=>void run('retryMedia',{sourceRequestId,assetId:m.id})}>Retry {m.kind}</button>}</div>)}</section><div className="ai-create-bar"><p>You can edit all the activities. Learners can’t see them until you share them.</p>{!mediaReady&&<p role="status">{mediaDone?'Listen to each Fast and messy recording above before you make the lesson.':'Finish the pictures and recordings above before you make the lesson. If one fails, try again.'}</p>}{createdItemId?<Link className="btn primary" to={`/class/${classId}/lesson/${createdItemId}`}>Open in Classes →</Link>:<button className="btn primary" disabled={locked||!mediaReady} onClick={()=>void run('create',{sourceRequestId,createVariants})}>Make the {isTraining&&creationType==='lesson'?'session':creationType} in Classes →</button>}</div></section>}
    {(busy||preparingMedia) && !live.showing && <GenerationProgress backHref={`/class/${classId}`} action={busy||'media'} media={media} useEvidence={useEvidence} evidenceCount={evidence?.counts.items ?? 0}/>} 
  </main></MaterialNames.Provider>;
}

export const LessonAssistant = teacherPanel(LessonAssistantPanel);
