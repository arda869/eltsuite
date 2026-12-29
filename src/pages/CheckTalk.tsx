import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { MainNav } from './ColleaguesPage';
import { PageFrame } from '../components/PageFrame';
import { TopBar } from '../components/TopBar';
import { CheckQueue, type CheckRow } from '../feedback/CheckQueue';
import { CheckText, useEdit } from '../feedback/CheckFields';
import { ClassMistakes } from '../feedback/ClassMistakes';
import { CriteriaFields } from '../feedback/CriteriaMarks';
import { TaskList, shortMark } from '../feedback/Given';
import { markOpened, mistakeRows, useChecks, type FeedbackCheck } from '../feedback/checks';
import { shortNote, taskTip, type TaskCheck } from '../../functions/ai/task-check.js';
import { db } from '../lib/firebase';
import { Transcript } from '../speaking/SpeakingActivity';
import { speakingCall } from '../speaking/api';
import { saidNothing, type ChoiceFeedback, type OldFeedback, type SpeakingFeedback, type SpeakingTurn } from '../speaking/types';

// The teacher checks what AI wrote about each conversation in one task, changes it and sends it. Until then the learner
// sees only that their teacher will check it.

type Edit = { well?: string; next?: string; tip?: string; quotes?: string[]; fix?: { better?: string; why?: string } | null; crit?: Record<string, number | null>; focusFeedback?: string; communication?: string; nextStep?: string; retryPrompt?: string; evidence?: string[] };
type Talk = FeedbackCheck<SpeakingFeedback, Edit> & { sessionId?: string; turns?: SpeakingTurn[]; level?: string };
const isChoice = (f: SpeakingFeedback): f is ChoiceFeedback => 'kind' in f;

const lacks = (task?: TaskCheck) => (task ? [...(task.length.state === 'short' ? ['A short conversation'] : []), ...task.parts.filter((p) => p.done !== 'yes').slice(0, 2).map((p) => `${p.done === 'look' ? 'Have a look' : p.done === 'no' ? 'Not there' : 'Partly there'}: ${p.asks}`)] : []);
export function talkRow(c: Talk): CheckRow {
  const d = c.draft, e = c.edit ?? {}, crit = isChoice(d) && d.kind === 'mark' ? { ...d.crit, ...e.crit } : null, guide = isChoice(d) ? d.guide : null;
  const unmarked = crit && guide ? guide.criteria.filter((x) => typeof crit[x.name] !== 'number').map((x) => x.name) : [];
  return {
    id: c.id, uid: c.uid, name: c.name, state: c.state, opened: !!c.opened, mark: crit && guide ? shortMark(guide, crit) : undefined,
    reasons: c.state === 'given' ? [] : [...(saidNothing(c.turns) ? ['Didn’t say anything'] : []), ...(unmarked.length ? [`You add ${unmarked.join(' and ').toLowerCase()}`] : []), ...lacks(isChoice(d) ? d.task : undefined)],
    brief: isChoice(d) ? <><span>{e.well ?? d.well}</span><span>{e.next ?? d.next}</span></> : <><span>{e.focusFeedback ?? d.focusFeedback}</span><span>{e.nextStep ?? d.nextStep}</span></>,
  };
}

export default function CheckTalk() {
  const { classId = '', activityId = '' } = useParams(), [params, setParams] = useSearchParams();
  const { checks, failed } = useChecks<SpeakingFeedback, Edit>(classId, `talk_${activityId}`), list = (checks ?? []) as Talk[], open = params.get('of');
  const now = list.find((c) => c.id === open);
  const { edit, change, flush, failed: unsaved } = useEdit<Edit>(classId, now?.id ?? null, now?.edit);
  const [className, setClassName] = useState('');
  useEffect(() => (classId ? onSnapshot(doc(db, 'classes', classId), (s) => setClassName(String(s.data()?.name ?? '')), () => {}) : undefined), [classId]);
  useEffect(() => { if (now && !now.opened) void markOpened(classId, now.id); }, [now?.id, now?.opened, classId]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (id: string | null) => { void flush(); setParams(id ? { of: id } : {}, { replace: !!open && !!id }); };
  const send = async (ids: string[]) => {
    await flush();
    await speakingCall({ classId, activityId, action: 'give', give: ids.map((id) => ({ sessionId: list.find((c) => c.id === id)!.sessionId, ...(id === now?.id && Object.keys(edit).length ? { edit } : {}) })) });
  };
  return (
    <div className="shell k-check">
      <TopBar app="feedback" title={list[0]?.title || 'Conversations to check'} path={[...(className ? [{ label: className, to: `/class/${classId}` }] : [{ label: 'AI Language Feedback', to: '/language-feedback' }])]}><MainNav on="" /></TopBar>
      <PageFrame kind="plain" label="Conversations to check">
        {failed ? <p role="alert">We couldn’t load the conversations. Check your connection and open this page again.</p>
          : !checks ? <p role="status">One moment…</p>
          : <CheckQueue rows={list.map(talkRow)} one="conversation" many="conversations" open={now ? open : null} onOpen={go} onSend={send}
              aside={list.length > 0 ? <ClassMistakes rows={mistakeRows(list)} many="conversations" onOpen={(uid) => go(list.find((c) => c.uid === uid)?.id ?? null)} /> : undefined}>
              {now && <TalkToCheck key={now.id} c={now} edit={edit} change={change} unsaved={unsaved} />}
            </CheckQueue>}
      </PageFrame>
    </div>
  );
}

function TalkToCheck({ c, edit, change, unsaved }: { c: Talk; edit: Edit; change: (p: Partial<Edit>) => void; unsaved: boolean }) {
  const d = c.draft, first = c.name.split(' ')[0];
  return (
    <div className="chw">
      <section className="chw-left" aria-label={`${c.name}’s conversation`}>
        <h2>{c.name}</h2>
        {saidNothing(c.turns) && <p>{first} didn’t say anything in this conversation.</p>}
        <Transcript turns={c.turns ?? []} />
      </section>
      <div className="chw-side">
        {isChoice(d) && d.task && <TaskList task={d.task} talk />}
        {isChoice(d) && d.kind === 'mark' && d.guide && <MarksToCheck d={d} edit={edit} change={change} />}
        <section className="chw-to">
          <h2>To {first}</h2>
          <p>{c.state === 'given' ? 'You’ve sent this feedback. You can still change it and send it again.' : 'This is a first draft from AI. Change anything you like. Your learner only sees the feedback when you press Send.'}</p>
          {isChoice(d) ? <ChoiceFields d={d} edit={edit} change={change} /> : <OldFields d={d} edit={edit} change={change} />}
          {unsaved && <p role="alert">We couldn’t save your changes. They’re still here, and they’ll be included when you send the feedback.</p>}
        </section>
      </div>
    </div>
  );
}
type Fields<D> = { d: D; edit: Edit; change: (p: Partial<Edit>) => void };
function MarksToCheck({ d, edit, change }: Fields<ChoiceFeedback>) {
  const first = d.crit ?? {}, value = { ...first, ...edit.crit }, guide = d.guide!, mark = shortMark(guide, value), note = shortNote(d.task, true);
  return (
    <section className="mkc">
      <p className="mkc-head"><b>{mark ? (guide.scale === 'bands' ? `Band ${mark}` : mark) : 'No whole mark yet'}</b><span>{guide.name}. We estimated the mark from the words only. You decide.</span></p>
      {note && <p className="mkc-note">{note}</p>}
      <CriteriaFields guide={guide} first={first} value={value} why={d.why} onChange={(name, m) => change({ crit: { ...edit.crit, [name]: m } })} />
    </section>
  );
}
function Quotes({ label, all, kept, onChange }: { label: string; all: string[]; kept: string[]; onChange: (q: string[]) => void }) {
  if (!all.length) return null;
  return <div className="chw-part"><b>{label}</b><ul>{all.map((q) => { const on = kept.includes(q); return <li key={q}><span style={on ? undefined : { textDecoration: 'line-through' }}>“{q}”</span><button type="button" className="btn link small" onClick={() => onChange(on ? kept.filter((x) => x !== q) : all.filter((x) => x === q || kept.includes(x)))}>{on ? 'Remove' : 'Restore'}</button></li>; })}</ul></div>;
}
function ChoiceFields({ d, edit, change }: Fields<ChoiceFeedback>) {
  const fix = edit.fix === null ? null : d.fix, tip = taskTip(d.task, true);
  return <>
    <CheckText label="What went well" value={edit.well ?? d.well} onChange={(well) => change({ well })} />
    <Quotes label="Their words" all={d.quotes} kept={edit.quotes ?? d.quotes} onChange={(quotes) => change({ quotes })} />
    {fix && <div className="chw-part"><b>Say it another way</b><ul><li><span>“{fix.said}”</span><button type="button" className="btn link small" onClick={() => change({ fix: null })}>Remove</button></li></ul>
      <CheckText label="Better" rows={1} max={300} value={edit.fix?.better ?? fix.better} onChange={(better) => change({ fix: { ...edit.fix, better } })} />
      <CheckText label="Why" rows={1} max={300} value={edit.fix?.why ?? fix.why ?? ''} onChange={(why) => change({ fix: { ...edit.fix, why } })} /></div>}
    {d.fix && !fix && <button type="button" className="btn small-btn" onClick={() => change({ fix: {} })}>Restore the correction</button>}
    {(tip || edit.tip) && <CheckText label="The task" rows={1} max={300} value={edit.tip ?? tip} onChange={(v) => change({ tip: v })} hint="You can leave this box empty." />}
    <CheckText label="Try this next" value={edit.next ?? d.next} onChange={(next) => change({ next })} />
  </>;
}
function OldFields({ d, edit, change }: Fields<OldFeedback>) {
  return <>
    <CheckText label="On today’s focus" max={1200} value={edit.focusFeedback ?? d.focusFeedback} onChange={(focusFeedback) => change({ focusFeedback })} />
    <Quotes label="Their words" all={d.evidence} kept={edit.evidence ?? d.evidence} onChange={(evidence) => change({ evidence })} />
    <CheckText label="How the conversation went" max={1200} value={edit.communication ?? d.communication} onChange={(communication) => change({ communication })} />
    <CheckText label="Try this next" max={1200} value={edit.nextStep ?? d.nextStep} onChange={(nextStep) => change({ nextStep })} />
    <CheckText label="Suggested first line" rows={1} value={edit.retryPrompt ?? d.retryPrompt} onChange={(retryPrompt) => change({ retryPrompt })} />
  </>;
}
