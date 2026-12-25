import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { NSelect } from '../components/Select';
import type { ActivityConfig } from './model';
import { PAPER_SHAPES, thingToWrite } from './paperShapes';
import { rightGuesses } from './sameCard';
import type { ActivityAction, ActivityState } from './state';
import './guess-chart.css';

// Guess my answers: first everyone writes a short answer on each numbered piece of paper of their own chart,
// following the list. Then the teacher swaps the charts: each learner sees a partner's answers, guesses what each
// one is about, and asks about it. The guesses are checked at once. The pieces of paper are the same outlined
// shapes as on the worksheet (paperShapes.ts): a note, a card, a tag, a pad, a round label, a torn slip, a ticket,
// an envelope, coming round again for as many answers as the teacher wants.

function Thing({ n, children, state }: { n: number; children: React.ReactNode; state?: 'right' | 'wrong' | '' }) {
  const sh = PAPER_SHAPES[n % PAPER_SHAPES.length];
  return (
    <div className={`gc-thing ${state ? 'is-' + state : ''}`} style={{ '--gc-tilt': `${sh.tilt}deg` } as CSSProperties}>
      <svg viewBox="-1 -1 68 48" aria-hidden="true" dangerouslySetInnerHTML={{ __html: sh.art }} />
      <b className="gc-n" style={{ left: `${((sh.n[0] + 1) / 68) * 100}%`, top: `${((sh.n[1] + 1) / 48) * 100}%` }}>{n + 1}</b>
      <div className="gc-in">{children}</div>
    </div>
  );
}

/** Every piece of paper in one frame: more across as there are more of them. */
function Chart({ order, children }: { order: string[]; children: (id: string, n: number) => React.ReactNode }) {
  const count = order.length, across = Math.min(6, Math.max(1, Math.ceil(Math.sqrt(count)))), flat = count <= 4 ? Math.max(1, count) : Math.min(8, Math.ceil(count / (count > 16 ? 3 : 2)));
  return <div className={'gc-things' + (count > 9 ? ' many' : '')} style={{ '--gc-across': across, '--gc-flat': flat } as CSSProperties}>{order.map((id, n) => <div key={id} className="gc-spot">{children(id, n)}</div>)}</div>;
}

export function GuessChart({ c, s, selfId, teacher, canAct, send, respondent, onInspect }: {
  c: ActivityConfig; s: ActivityState; selfId: string; teacher: boolean; canAct: boolean; send: (a: ActivityAction) => void; respondent: string; onInspect: (id: string) => void;
}) {
  const title = (id: string) => c.items.find((i) => i.id === id)?.title ?? '';
  const nameOf = (id: string) => s.people.find((p) => p.id === id)?.name ?? 'your partner';
  const me = teacher ? respondent : selfId;
  const myOrder = s.cards[me] ?? c.items.map((i) => i.id);
  const partner = s.assignments[me]?.[0] ?? '';
  const partnerOrder = s.cards[partner] ?? [];
  const guesser = Object.entries(s.assignments).find(([, ids]) => ids?.[0] === me)?.[0] ?? '';
  // What is typed here stays as it is while it saves; a restart starts with empty paper.
  const [draft, setDraft] = useState<Record<string, string>>({});
  const sent = useRef<Record<string, string>>({});
  useEffect(() => { sent.current = {}; setDraft({}); }, [s.startedAt, me]);
  const writing = s.round === 0;
  const right = rightGuesses(s.answers[partner], s.details[me]), theirs = rightGuesses(s.answers[me], s.details[guesser]);
  const prompts = [...c.items].sort((a, b) => a.title.localeCompare(b.title));

  if (s.phase === 'ready') return <p className="hint">The charts appear when your teacher starts the activity.</p>;
  return (
    <div className={'gc' + (writing ? ' is-writing' : '')}>
      {teacher && <div className="gc-teacher">
        <label className="ca-setting">See<NSelect value={me} onChange={(e) => onInspect(e.target.value)}>{s.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</NSelect></label>
        {writing ? <button type="button" className="btn primary" disabled={!canAct} onClick={() => send({ type: 'swap' })}>Swap the charts</button> : <span className="hint">Charts swapped: learners are guessing.</span>}
      </div>}
      {writing ? <>
        <div className="gc-head"><b>{teacher ? `${nameOf(me)}’s chart` : 'Write your answers'}</b><span className="hint">A word or a few words on each piece of paper. Keep your chart to yourself for now.</span></div>
        <div className={'gc-layout' + ((writing ? myOrder : partnerOrder).length > 9 ? ' many' : '')}>
          <ol className={'gc-steps' + (myOrder.length > 8 ? ' many' : '')} aria-label="What to write">{myOrder.map((id, n) => <li key={id}><b>{n + 1}</b><span>{thingToWrite(title(id))}</span></li>)}</ol>
          <Chart order={myOrder}>{(id, n) => <Thing n={n}>{teacher ? <span>{s.answers[me]?.[id] || '…'}</span> : <textarea aria-label={`Answer ${n + 1}`} maxLength={80} rows={2} disabled={!canAct} value={draft[id] ?? s.answers[me]?.[id] ?? ''} onChange={(e) => setDraft((d) => ({ ...d, [id]: e.target.value }))} onBlur={(e) => { if ((sent.current[id] ?? s.answers[me]?.[id] ?? '') !== e.target.value) { sent.current[id] = e.target.value; send({ type: 'answer', itemId: id, value: e.target.value }); } }} />}</Thing>}</Chart>
        </div>
      </> : <>
        <div className="gc-head"><b>{teacher ? `${nameOf(me)} is guessing ${nameOf(partner)}’s chart` : `${nameOf(partner)}’s chart`}</b><span className="hint">What is each answer about? Choose, then ask your partner about it.</span></div>
        <div className={'gc-layout' + ((writing ? myOrder : partnerOrder).length > 9 ? ' many' : '')}>
          <ol className="gc-guesses">{partnerOrder.map((id, n) => {
            const guess = s.details[me]?.[id] ?? '';
            return <li key={id} className={guess ? (right.has(id) ? 'is-right' : 'is-wrong') : ''}>
              <b className="gc-chip">{n + 1}</b>
              <span className="gc-said">{s.answers[partner]?.[id] || '—'}{guess && <em className="gc-verdict">{right.has(id) ? '✓ Right' : '✗ Try again'}</em>}</span>
              <NSelect aria-label={`What is answer ${n + 1} about?`} value={guess} disabled={!canAct || teacher} onChange={(e) => send({ type: 'guess', itemId: id, value: e.target.value })}><option value="">It’s…</option>{prompts.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</NSelect>
            </li>;
          })}</ol>
          <Chart order={partnerOrder}>{(id, n) => {
            const guess = s.details[me]?.[id] ?? '';
            return <Thing n={n} state={guess ? (right.has(id) ? 'right' : 'wrong') : ''}><span className="gc-answer">{s.answers[partner]?.[id] || '—'}</span></Thing>;
          }}</Chart>
        </div>
        <p className="gc-score" role="status">{(() => { const sure = partnerOrder.filter((id) => right.has(id)).length, tried = partnerOrder.filter((id) => s.details[me]?.[id]).length; return tried ? `${sure} of ${partnerOrder.length} right so far.` : 'Make your first guess.'; })()}</p>
        {guesser && <details className="gc-mine"><summary>{nameOf(guesser)}’s guesses about your chart</summary><ul>{myOrder.map((id, n) => { const g = s.details[guesser]?.[id]; return <li key={id}><b>{n + 1}</b> {s.answers[me]?.[id] || '—'} · {g ? (theirs.has(id) ? <span className="ok">right: {title(id)}</span> : <span className="no">not {title(g)}</span>) : <span className="hint">no guess yet</span>}</li>; })}</ul></details>}
      </>}
    </div>
  );
}
