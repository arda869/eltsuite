import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { AiButton, AiMark } from '../../components/AiMark';
import { AiSteps } from '../../components/AiSteps';
import { Chevron } from '../../components/Chevron';
import { PhoneSheet } from '../../components/phone/PhoneSheet';
import { NSelect } from '../../components/Select';
import { TaskRenderer } from '../../components/TaskRenderer';
import { Window, WinMinimiseIcon } from '../../components/Window';
import { keyLabel } from '../../lib/keys';
import { useMedia, usePhone } from '../../lib/useMedia';
import { Field, Head, More, Rule } from '../../media/make/bits';
import { makeKeys } from '../../media/make/keys';
import { WayChoice } from '../../media/WayChoice';
import { aimsIn, LEVELS, TASK_AIMS, type TaskAim } from '../../../functions/ai/task-kinds.js';
import { allHeard, hearKey, ListeningCheck, toHear } from '../ListeningCheck';
import type { AiUse } from '../week';
import { AiExamples, AiNotice } from '../kit';
import { AiLive } from '../live/AiLive';
import { taskWork } from '../live/words';
import { AiTaskCard } from '../TaskWindow';
import { ideasFor, type Near } from './ideas';
import type { MadeMedia, TaskJob } from './useTaskJob';
import '../../media/make/make.css';
import './make-task.css';

// “Make a task with AI”, in a class’s lesson and in one in My Files: the same window as Make a listening and Make a song.
// One screen to say what learners should do, then the task is written there, and is kept or changed in one more box.

const AIMS: Record<TaskAim, string> = { reading: 'Reading', listening: 'Listening', speaking: 'Speaking', writing: 'Writing', grammar: 'Grammar', vocabulary: 'Vocabulary', pronunciation: 'Pronunciation', game: 'A game' };
// What is sent, and what teachers read: the same words as a task’s Interaction.
const GROUPS = [['Individual', 'On their own'], ['Pairs or small groups', 'Pairs or groups'], ['Whole class', 'Whole class']];
const DECIDE = 'AI decides', COUNTS = [0, 1, 2, 3], TIMES = [5, 10, 15, 20, 30, 45, 60];
const tasksOf = (n: number) => (n === 1 ? 'task' : `${n} tasks`);
// The voice service has no credit: trying now would only fail again.
const noVoice = (a: MadeMedia) => !!a.error?.startsWith('The voice service has run out of credit.');

export function MakeTaskWindow({ job, lesson = '', near, classId, sound, place, adding, onAdd, onClose, onMinimise, minimised, detail }: {
  job: TaskJob; lesson?: string; /** The tasks already in the lesson, for the ideas. */ near: Near[]; classId: string;
  /** Its pictures and recordings, where the lesson can have them (a class). */
  sound?: { onRetry: (a: MadeMedia, way?: MadeMedia['way']) => void };
  /** Where it goes, when that isn’t settled already. */
  place?: { value: string; onChange: (id: string) => void; tasks: { id: string; title: string }[] };
  adding: boolean; /** `leaveOut`: the places of the tasks that stay out. */ onAdd: (leaveOut: number[]) => void; onClose: () => void; onMinimise?: () => void; minimised?: boolean; detail: string;
}) {
  const [out, setOut] = useState<number[]>([]), phone = usePhone(), narrow = useMedia('(max-width: 860px)') || phone, box = useRef<HTMLElement | null>(null);
  const [sheet, setSheet] = useState(false), [change, setChange] = useState(''), [heard, setHeard] = useState<string[]>([]);
  const { request: r, patch, draft, busy } = job, at = draft ? 'done' : busy ? 'work' : 'ask', off = busy || adding;
  const listens = !!sound && (r.aim === 'listening' || aimsIn(r.direction).includes('listening'));
  const ideas = useMemo(() => ideasFor({ tasks: near, lesson, level: r.level, aim: r.aim, listens: !!sound }), [near, lesson, r.level, r.aim, !!sound]);
  const aims = TASK_AIMS.filter((a) => sound || a !== 'listening');
  const start = () => { setHeard([]); setSheet(false); void job.start(); };
  const again = () => { setHeard([]); setSheet(false); void job.start(change.trim()).then((done) => { if (done) setChange(''); }); };
  // A picture and a recording are jobs of their own: the button counts the ones that were asked for. A recording is counted as about a minute and a half.
  const adds: AiUse[] = [...(sound && r.includeImage ? ['taskPicture' as const] : []), ...(listens ? [['lessonAudio', 1200] as AiUse] : [])];
  const media = draft?.media ?? [], waiting = media.some((a) => a.status !== 'ready'), listenFirst = !allHeard(media, heard), n = draft?.tasks.length ?? 1, changeIt = n > 1 ? 'Change the tasks' : 'Change the task', going = n - out.length;
  useEffect(() => setOut([]), [draft?.tasks.length]);

  const way = <WayChoice label="How people speak" value={r.way} onChange={(v) => patch({ way: v })} disabled={off} />;
  const pane = at !== 'done' ? <>
    {!narrow && <Head>Settings</Head>}
    <Field label="Kind of task"><NSelect aria-label="Kind of task" disabled={off} value={r.aim} onChange={(e) => patch({ aim: e.target.value as TaskAim | '' })}><option value="">{DECIDE}</option>{aims.map((a) => <option key={a} value={a}>{AIMS[a]}</option>)}</NSelect></Field>
    <Field label="Level"><NSelect aria-label="Level" disabled={off} value={r.level} onChange={(e) => patch({ level: e.target.value })}><option value="">{DECIDE}</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}</NSelect></Field>
    <Count value={r.howMany} onChange={(howMany) => patch({ howMany })} disabled={off} />
    {listens && way}
    <More>
      <Field label="How long"><NSelect aria-label="How long" disabled={off} value={String(r.minutes)} onChange={(e) => patch({ minutes: Number(e.target.value) })}><option value="0">{DECIDE}</option>{TIMES.map((m) => <option key={m} value={String(m)}>{m} minutes</option>)}</NSelect></Field>
      <Field label="Interaction"><NSelect aria-label="Interaction" disabled={off} value={r.grouping} onChange={(e) => patch({ grouping: e.target.value })}><option value="">{DECIDE}</option>{GROUPS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</NSelect></Field>
      {sound && !listens && way}
      {sound && <label className="mkt-tick"><input type="checkbox" checked={r.includeImage} disabled={off} onChange={(e) => patch({ includeImage: e.target.checked })} /><span>With a picture for learners</span></label>}
    </More>
  </> : <>
    {!narrow && <Head>{changeIt}</Head>}
    <label className="mks-f"><span>What should change?</span><textarea className="mkt-change" data-rows="" rows={3} maxLength={2000} value={change} disabled={off} placeholder={n > 1 ? 'Make task 2 shorter.' : 'Make the text shorter.'} onChange={(e) => setChange(e.target.value)} /></label>
    <AiButton type="button" className="btn" credits={1} uses={[['taskMake', n - 1]]} disabled={off || !change.trim()} onClick={again}>{changeIt}</AiButton>
    {place && place.tasks.length > 0 && <><Rule />
      <Field label="Place in the lesson"><NSelect aria-label="Place in the lesson" disabled={off} value={place.value} onChange={(e) => place.onChange(e.target.value)}>{place.tasks.map((t) => <option key={t.id} value={t.id}>After “{t.title || 'Untitled task'}”</option>)}<option value="">At the end of the lesson</option></NSelect></Field></>}
  </>;
  const row = at === 'done' ? (place?.tasks.length ? (n > 1 ? 'Change the tasks or their place' : 'Change the task or its place') : changeIt) : [r.aim ? AIMS[r.aim] : 'Any kind', r.level || 'Any level', r.howMany === 1 ? '1 task' : r.howMany ? tasksOf(r.howMany) : 'AI decides how many'].filter(Boolean).join(' · ');

  const left = at === 'ask' ? <>
    <h3 className="mks-q" id="mkt-what" tabIndex={-1}>What should learners do?</h3>
    <textarea className="mks-topic" data-rows="" rows={3} aria-labelledby="mkt-what" value={r.direction} maxLength={2000} disabled={off} placeholder="Read a short text about a night market and answer questions." onChange={(e) => patch({ direction: e.target.value })} />
    <AiExamples label={near.length ? 'Ideas for this lesson' : 'Try one of these'} examples={ideas} disabled={off} onPick={(direction) => { patch({ direction }); box.current?.querySelector<HTMLElement>('.mks-topic')?.focus(); }} />
  </> : at === 'work' ? (job.live.showing ? <AiLive live={job.live} {...taskWork('next', 'generate', r.howMany)} detail={detail} classId={classId} />
    : <AiSteps title={r.howMany > 1 ? `Making your ${r.howMany} tasks…` : 'Making your task…'} detail={job.error || detail} steps={['Reading the lesson', r.howMany > 1 ? 'Writing the tasks' : 'Writing the task', 'Checking the answers']} step={1} />)
    : <div className="mkt-made">
      {!!draft!.leftOut && <AiNotice kind="info">{draft!.leftOut === 1 ? 'We left out one question because it had a mistake that we couldn’t correct.' : `We left out ${draft!.leftOut} questions because they had mistakes that we couldn’t correct.`}</AiNotice>}
      {!!media.length && <ul className="lesson-tool-media" aria-label="Sound and pictures">{media.map((a) => <li key={a.id}><span className={'lesson-tool-media-dot ' + a.status} aria-hidden="true" /><span className="lesson-tool-media-title">{a.title}</span><small>{a.status === 'ready' ? 'Ready' : a.status === 'failed' ? 'Didn’t finish' : 'Preparing…'}</small>
        {a.status === 'failed' && a.error && <span className="lesson-tool-media-error" role="alert">{a.error}</span>}
        {a.status === 'failed' && <button type="button" className={'btn small-btn' + (noVoice(a) ? ' lesson-tool-media-retry-later' : '')} disabled={off} onClick={() => sound?.onRetry(a)}>{noVoice(a) ? 'Retry after credit is restored' : 'Retry'}</button>}</li>)}</ul>}
      {media.filter(toHear).map((a) => <ListeningCheck key={hearKey(a)} asset={a} classId={classId} heard={heard.includes(hearKey(a))} disabled={off} onHeard={(key) => setHeard((all) => (all.includes(key) ? all : [...all, key]))} onAgain={(as) => sound?.onRetry(a, as)} />)}
      {draft!.tasks.map((t, i) => <section key={i} className={'mkt-one' + (out.includes(i) ? ' left-out' : '')} aria-label={n > 1 ? `Task ${i + 1}` : undefined}>
        {n > 1 && <span className="mkt-n"><span>{out.includes(i) ? `Task ${i + 1} · left out` : `Task ${i + 1}`}</span>{(out.includes(i) || going > 1) && <button type="button" className="btn small-btn" aria-label={out.includes(i) ? `Put task ${i + 1} back` : `Leave task ${i + 1} out`} disabled={off} onClick={() => setOut((all) => (all.includes(i) ? all.filter((x) => x !== i) : [...all, i]))}>{out.includes(i) ? 'Put back' : 'Leave out'}</button>}</span>}
        <AiTaskCard title={t.title} instructions={t.instructions}><TaskRenderer classId={classId} content={t.content as JSONContent} responses={{}} disabled teacher reviewAllParts revealed={t.key} /></AiTaskCard>
        {t.notes && <details className="ai-task-notes"><summary><Chevron side />Notes for you</summary><p>{t.notes}</p></details>}
      </section>)}
    </div>;

  const tell: ReactNode = at === 'ask' ? (r.direction.trim() ? `AI reads this lesson. You check the ${r.howMany > 1 ? 'tasks' : 'task'} before anything is added.` : 'Leave the box empty to get the task that fits this lesson best.')
    : at === 'work' ? 'Your lesson stays as it is.' : job.preparing ? 'The sound and pictures are on their way.' : waiting ? 'A recording or picture didn’t finish. Press Retry, or change the task.' : listenFirst ? `Listen to the recording, then add the ${n > 1 ? 'tasks' : 'task'} to your lesson.` : `Check the ${n > 1 ? 'tasks, then add them' : 'task, then add it'} to your lesson.`;
  return <Window title={<span className="ai-task-title"><AiMark size={18} />Make a task with AI</span>} label="Make a task with AI" steady className={'mks mkt mkt-at-' + at} bodyClassName="mks-body" hidden={minimised} contained="keys" outsideCloses={false} onClose={onClose} initial=".mks-topic"
    box={{ ref: (el) => { box.current = el; }, ...makeKeys(box) }}
    headActions={!phone && onMinimise ? <button type="button" className="win-btn" onClick={onMinimise} aria-label="Minimise" title="Minimise to the corner while you work"><WinMinimiseIcon /></button> : undefined}
    note={job.error && at !== 'work' ? <span className="mks-problem" role="alert">{job.error}</span> : <span role="status">{tell}</span>}
    actions={<>
      {at === 'work' && phone && <button type="button" className="btn" onClick={onMinimise ?? onClose}>Carry on in the background</button>}
      {at === 'done' && <button type="button" className="btn" disabled={off} onClick={job.again}>Back</button>}
      {at !== 'work' && <span className="mks-go" data-tip={phone ? undefined : keyLabel('Ctrl+Enter')}>{at === 'ask'
        ? <AiButton type="button" className="btn primary mks-main" credits={1 + adds.length} uses={[['taskMake', Math.max(0, r.howMany - 1)], ...adds]} disabled={off} onClick={start}>{`Make ${r.howMany > 1 ? tasksOf(r.howMany) : 'the task'}`}</AiButton>
        : <button type="button" className="btn primary mks-main" disabled={off || waiting || listenFirst} onClick={() => onAdd(out)}>{adding ? 'Adding…' : n > 1 ? `Add ${going === 1 ? '1 task' : `${going} tasks`}` : 'Add to the lesson'}</button>}</span>}
    </>}>
    <div className="mks-two">
      <div className="mks-left" {...(at === 'done' ? { tabIndex: 0, role: 'region', 'aria-label': n > 1 ? 'Your new tasks' : 'Your new task' } : {})}>{left}</div>
      {at !== 'work' && (narrow ? <button type="button" className="mks-more mks-fold" aria-haspopup="dialog" onClick={() => setSheet(true)}><span>{row}</span><Chevron /></button>
        : <aside className="mks-right" aria-label={at === 'done' ? changeIt : 'Settings'}>{pane}</aside>)}
    </div>
    {narrow && sheet && at !== 'work' && <PhoneSheet title={at === 'done' ? changeIt : 'Settings'} className="mks-sheet mks" onClose={() => setSheet(false)}>{pane}{at === 'ask' && <button type="button" className="btn primary mks-done" onClick={() => setSheet(false)}>Done</button>}</PhoneSheet>}
  </Window>;
}

/** How many tasks: AI decides, or the teacher does. */
function Count({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled: boolean }) {
  const move = (e: React.KeyboardEvent, i: number) => {
    const by = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const to = (i + by + COUNTS.length) % COUNTS.length;
    onChange(COUNTS[to]);
    (e.currentTarget.parentElement?.children[to] as HTMLElement | undefined)?.focus();
  };
  return <div className="mks-f" role="radiogroup" aria-labelledby="mkt-count"><span id="mkt-count">How many tasks</span>
    <span className="seg mks-seg mkt-count">{COUNTS.map((c, i) => <button key={c} type="button" role="radio" aria-checked={value === c} className={value === c ? 'on' : ''} tabIndex={value === c ? 0 : -1} disabled={disabled} onKeyDown={(e) => move(e, i)} onClick={() => onChange(c)}>{c || DECIDE}</button>)}</span></div>;
}
