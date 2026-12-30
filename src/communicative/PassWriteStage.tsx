import { useEffect, useState } from 'react';
import type { ActivityConfig } from './model';
import type { ActivityAction, ActivityState } from './state';
import { PASS_LINE_LENGTH, heldStory, passLines, passWriteFinished, type PassStory } from './passWrite';
import './writing-puzzles.css';

type Props = { c: ActivityConfig; s: ActivityState; selfId: string; teacher: boolean; canAct: boolean; send: (action: ActivityAction) => void };

// Pass and write (board 22): each learner reads only the last line of the story in front of them, writes the
// next one and passes it on. The teacher sees the stories grow and shows them all at the end.
export function PassWrite({ c, s, selfId, teacher, canAct, send }: Props) {
  const total = passLines(c), finished = passWriteFinished(c, s), nameOf = (id: string) => s.people.find(p => p.id === id)?.name ?? 'A classmate';
  if (s.phase === 'revealed') return <Stories stories={s.stories ?? []} nameOf={nameOf} selfId={selfId} />;
  if (teacher) return <TeacherStories c={c} s={s} canAct={canAct} send={send} nameOf={nameOf} />;
  if (!s.passOrder?.includes(selfId)) return <div className="ca-wait"><b>These stories started before you joined</b><span>You’ll read them all at the end.</span></div>;
  if (finished) return <div className="ca-wait"><b>All the stories are finished</b><span>{s.people.find(p => p.id === selfId)?.teacher ? 'Show them with the button in the pane.' : s.people.some(p => p.teacher) ? 'Your teacher will show them.' : 'Your teacher will show them to the class.'}</span></div>;
  return <LearnerLine key={`${s.startedAt}:${s.round}`} typing={s.phase === 'running'} story={s.stories?.[0]} round={s.round} total={total} passed={!!s.passed?.includes(selfId)} selfId={selfId} canAct={canAct} send={send} />;
}

function LearnerLine({ story, round, total, passed, selfId, typing, canAct, send }: { story?: PassStory; round: number; total: number; passed: boolean; selfId: string; typing: boolean; canAct: boolean; send: Props['send'] }) {
  const [draft, setDraft] = useState('');
  const last = story?.lines[0], hidden = story?.hidden ?? 0, mine = last?.by === selfId;
  const shown = last?.text ?? story?.starter ?? '';
  const pass = () => { const text = draft.replace(/\s+/g, ' ').trim(); if (text && canAct && !passed) send({ type: 'passLine', text, round }); };
  return <div className="pw-sheet">
    <span className="pw-kicker">Pass and write · {round + 1} of {total}</span>
    <h4 className="pw-head">{passed ? 'Passed on' : shown ? 'Read the last line. Write the next one.' : 'Start the story. Write the first line.'}</h4>
    {hidden > 0 && <div className="pw-hidden" role="img" aria-label={`${hidden} earlier ${hidden === 1 ? 'line is' : 'lines are'} hidden`}>{Array.from({ length: Math.min(hidden, 5) }, (_, n) => <i key={n} style={{ width: `${[92, 78, 86, 70, 82][n]}%` }} />)}</div>}
    {shown && <blockquote className={`pw-last ${mine ? 'mine' : ''}`}><small>{mine ? 'Your line' : last ? 'The last line' : 'The opening line'}</small>{shown}</blockquote>}
    {passed
      ? <p className="pw-passed" role="status">Wait for the next story. You’ll see it here when everyone has passed on their story.</p>
      : <><label className="pw-write"><span className="sr-only">Your line</span><textarea rows={3} data-rows="3" maxLength={PASS_LINE_LENGTH} placeholder="Write your line…" value={draft} disabled={!typing} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); pass(); } }} /></label>
        <span className="pw-count" aria-live="off">{draft.length} / {PASS_LINE_LENGTH}</span>
        <button type="button" className="btn primary ca-go pw-pass" disabled={!canAct || !draft.trim()} onClick={pass}>Pass it on</button></>}
    <p className="pw-note">Earlier lines stay hidden until the end.</p>
  </div>;
}

function TeacherStories({ c, s, canAct, send, nameOf }: { c: ActivityConfig; s: ActivityState; canAct: boolean; send: Props['send']; nameOf: (id: string) => string }) {
  const total = passLines(c), finished = passWriteFinished(c, s), order = s.passOrder ?? [];
  const [open, setOpen] = useState(false);
  useEffect(() => { if (finished) setOpen(true); }, [finished]);
  if (s.phase === 'ready' || !s.stories) return <div className="ca-wait"><b>{s.people.length} {s.people.length === 1 ? 'story' : 'stories'} will start</b><span>Each learner starts a story and passes it on in this order: {s.people.map(p => p.name).join(', ') || 'learners appear here as they join'}.</span></div>;
  const holder = (story: PassStory) => order.find(id => heldStory(s, id)?.id === story.id);
  return <div className="pw-teacher">
    <div className="pw-round">
      <span><b>{finished ? 'All the stories are finished.' : `Line ${s.round + 1} of ${total}`}</b>{!finished && <> · {s.passed?.length ?? 0} of {order.length} have passed it on</>}</span>
      {!finished && <button type="button" className="btn small-btn" disabled={!canAct} onClick={() => send({ type: 'passOn' })}>Pass the stories on</button>}
      <button type="button" className="btn small-btn" aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? 'Hide the stories' : 'Read the stories'}</button>
    </div>
    {!finished && <p className="hint">Learners only see the last line. “Pass the stories on” gives every story to the next learner, even if someone hasn’t written.</p>}
    {open ? <Stories stories={s.stories} nameOf={nameOf} holderOf={finished ? undefined : story => holder(story)} /> : <ul className="pw-progress">{s.stories.map(story => { const id = holder(story); return <li key={story.id}><b>{story.id.replace('story-', 'Story ')}</b><span>{story.lines.length} of {total} lines</span>{id && !finished && <small>With {nameOf(id)}{s.passed?.includes(id) ? ' · passed' : ''}</small>}</li>; })}</ul>}
  </div>;
}

function Stories({ stories, nameOf, selfId, holderOf }: { stories: PassStory[]; nameOf: (id: string) => string; selfId?: string; holderOf?: (story: PassStory) => string | undefined }) {
  if (!stories.length) return <div className="ca-wait"><b>No stories yet</b><span>The stories will appear here when the activity starts.</span></div>;
  return <div className="pw-stories">{stories.map(story => <article key={story.id} className="pw-story">
    <h4>{story.id.replace('story-', 'Story ')}</h4>
    {story.starter && <p className="pw-starter">{story.starter}</p>}
    <ol>{story.lines.map((line, n) => <li key={n}><span>{line.text}</span><small>{line.by === selfId ? 'You' : nameOf(line.by)}</small></li>)}</ol>
    {holderOf && holderOf(story) && <p className="hint">With {nameOf(holderOf(story)!)} now</p>}
  </article>)}</div>;
}
