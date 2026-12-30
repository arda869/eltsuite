import { Select } from './Select';
import { useEffect, useState } from 'react';
import { downloadCsv, newQ, shareResults, summarise, toCsv, useResponses, useSharedResults, type SurveyQ } from '../lib/survey';
import { setLive, type LiveState } from '../lib/live';
import { newId } from '../lib/tasks';
import { LearnerSurvey, ResultsView } from './Survey';
import { PhoneSheet, usePhone } from './phone';
import './class-tools.css';

// A quick poll while teaching, in the Tools tab under the tools: the task stays in view while learners answer.
type Kind = { id: string; label: string; make: () => SurveyQ };
const KINDS: Kind[] = [
  { id: 'thumbs', label: 'Thumbs up or down', make: () => newQ('thumbs', 'Did that make sense?') },
  { id: 'emoji', label: 'Faces', make: () => newQ('emoji', 'How are you feeling?') },
  { id: 'scale', label: 'A number from 1 to 5', make: () => ({ ...newQ('scale', 'How confident do you feel about this?'), low: 'Not at all', high: 'Very' }) },
  { id: 'yes', label: 'Yes or no', make: () => ({ ...newQ('single', 'Have you ever …?'), options: ['Yes', 'No'] }) },
  { id: 'single', label: 'One from a list', make: () => ({ ...newQ('single', ''), options: ['', '', ''] }) },
  { id: 'multi', label: 'Several from a list', make: () => ({ ...newQ('multi', ''), options: ['', '', ''] }) },
  { id: 'rank', label: 'Put a list in order', make: () => ({ ...newQ('rank', ''), options: ['', '', ''] }) },
  { id: 'text', label: 'Their own words', make: () => newQ('text', 'One word that describes today:') },
];
const listed = (q: SurveyQ) => q.type === 'single' || q.type === 'multi' || q.type === 'rank';

export function PollPane({ classId, poll, here }: { classId: string; poll?: LiveState['poll']; here: number }) {
  const [kind, setKind] = useState(KINDS[0].id), [q, setQ] = useState<SurveyQ>(() => KINDS[0].make()), [names, setNames] = useState(false);
  // A question the teacher has written stays when they choose another way to answer it.
  const pick = (id: string) => { const was = KINDS.find((k) => k.id === kind)!.make().prompt, next = KINDS.find((k) => k.id === id)!.make(); setKind(id); setQ({ ...next, prompt: q.prompt && q.prompt !== was ? q.prompt : next.prompt }); };
  const start = () => setLive(classId, { poll: { id: 'p' + newId(), q: { ...q, options: q.options?.filter((o) => o.trim()) }, anonymous: !names, open: true, at: Date.now() } });
  if (poll) return <PollNow classId={classId} poll={poll} here={here} />;
  return (
    <form className="poll-pane" aria-label="Poll" onSubmit={(e) => { e.preventDefault(); void start(); }}>
      <label className="field"><span>Question</span><textarea rows={2} value={q.prompt} placeholder="Ask the class something" onChange={(e) => setQ({ ...q, prompt: e.target.value })} /></label>
      <label className="field"><span>How learners answer</span><Select label="How learners answer" search={false} value={kind} onChange={pick} options={KINDS.map((k) => ({ v: k.id, label: k.label }))} /></label>
      {listed(q) && <div className="pp-lines">
        {(q.options ?? []).map((o, k) => <input key={k} aria-label={`Answer ${k + 1}`} value={o} placeholder={`Answer ${k + 1}`} onChange={(e) => setQ({ ...q, options: (q.options ?? []).map((x, j) => (j === k ? e.target.value : x)) })} />)}
        <button type="button" className="btn link small" onClick={() => setQ({ ...q, options: [...(q.options ?? []), ''] })}>Add an answer</button>
      </div>}
      {q.type === 'scale' && <div className="pp-ends">
        <input aria-label="What 1 means" value={q.low ?? ''} placeholder="1 means" onChange={(e) => setQ({ ...q, low: e.target.value })} />
        <input aria-label="What 5 means" value={q.high ?? ''} placeholder="5 means" onChange={(e) => setQ({ ...q, high: e.target.value })} />
      </div>}
      <label className="switch-row"><span>Show me each learner’s answer</span><input type="checkbox" className="switch" checked={names} onChange={() => setNames((v) => !v)} /></label>
      <button type="submit" className="btn primary" disabled={!q.prompt.trim() || (listed(q) && (q.options ?? []).filter((o) => o.trim()).length < 2)}>Start the poll</button>
    </form>
  );
}

// The poll on now, or just stopped: its answers come in where it was started.
function PollNow({ classId, poll, here }: { classId: string; poll: NonNullable<LiveState['poll']>; here: number }) {
  const answers = useResponses(classId, poll.id), shared = useSharedResults(classId, poll.id), summary = summarise([poll.q], answers);
  const now = JSON.stringify(summary);
  useEffect(() => { if (shared) shareResults(classId, poll.id, summary).catch(() => {}); }, [now]); // eslint-disable-line react-hooks/exhaustive-deps
  const who = poll.anonymous ? '' : answers.map((r) => (r.name ?? '').split(' ')[0]).filter(Boolean).join(', ');
  return (
    <section className="poll-pane" aria-label="Poll">
      <div className="pp-count"><b>{answers.length}</b><span className="hint">{answers.length === 1 ? 'answer' : 'answers'}{poll.open ? ` · ${Math.max(here, answers.length)} here` : ''}</span></div>
      <ResultsView questions={[poll.q]} summary={summary} />
      {who && <span className="hint">From {who}</span>}
      <label className="switch-row"><span>Show the results to the class</span><input type="checkbox" className="switch" checked={!!shared} onChange={() => void shareResults(classId, poll.id, shared ? null : summary)} /></label>
      {poll.open
        ? <button type="button" className="btn primary" onClick={() => setLive(classId, { poll: { ...poll, open: false } })}>Stop the poll</button>
        : <>
          <button type="button" className="btn primary" onClick={() => setLive(classId, { poll: null })}>Ask something else</button>
          <span className="pp-after">
            <button type="button" className="btn link small" onClick={() => setLive(classId, { poll: { ...poll, open: true } })}>Open it again</button>
            <button type="button" className="btn link small" disabled={!answers.length} onClick={() => downloadCsv(poll.q.prompt || 'Poll', toCsv([poll.q], answers, poll.anonymous))}>Download the results</button>
          </span>
        </>}
    </section>
  );
}

/** On a phone a poll comes when the learner is not in the middle of a word: once the field is left, or they stop for a moment. */
function useNotWriting(id: string) {
  const [ready, setReady] = useState('');
  useEffect(() => {
    if (!id) return;
    let timer = 0;
    const writing = () => !!document.activeElement?.matches('input, textarea, [contenteditable="true"]');
    const look = () => { window.clearTimeout(timer); timer = window.setTimeout(() => setReady(id), writing() ? 3000 : 0); };
    look();
    const events = ['input', 'focusout'] as const;
    events.forEach((e) => document.addEventListener(e, look, true));
    return () => { window.clearTimeout(timer); events.forEach((e) => document.removeEventListener(e, look, true)); };
  }, [id]);
  return !!id && ready === id;
}

// Learner: the poll slides up; it goes away once answered (or when the teacher closes it).
export function PollCard({ classId, itemId, poll, me }: { classId: string; itemId: string; poll?: LiveState['poll']; me: { uid: string; learnerId: string; name: string } }) {
  const [hidden, setHidden] = useState(''), phone = usePhone(), on = !!poll && hidden !== poll.id, ready = useNotWriting(phone && on ? poll.id : '');
  if (!poll || !on) return null;
  const inside = poll.open ? <LearnerSurvey classId={classId} itemId={itemId} surveyId={poll.id} questions={[poll.q]} anonymous={poll.anonymous} me={me} /> : <span className="hint">The poll is closed.</span>;
  if (phone) return ready ? <PhoneSheet title="Poll" className="poll-sheet" onClose={() => setHidden(poll.id)}>{inside}</PhoneSheet> : null;
  return (
    <div className="poll-card" role="dialog" aria-label="Poll from your teacher">
      <span className="poll-card-head">
        <span className="eyebrow accent">Poll</span>
        <button type="button" className="icon-btn" aria-label="Close" onClick={() => setHidden(poll.id)}>
          ×
        </button>
      </span>
      {inside}
    </div>
  );
}
