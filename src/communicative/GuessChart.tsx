import { useState } from 'react';
import { NSelect } from '../components/Select';
import { chartBurst, chartInstruction, chartSpots, type ActivityConfig } from './model';
import type { ActivityAction, ActivityState } from './state';
import './guess-chart.css';

// Guess my answers ("Why did you write…?"): first everyone writes short answers in the numbered shapes
// of their own chart, following the instructions. Then the teacher swaps the charts: each learner sees a
// partner's answers, guesses what each one is about, and asks about it. The guesses are checked at once.

function Shape({ kind, n, children, state }: { kind: string; n: number; children: React.ReactNode; state?: 'right' | 'wrong' | '' }) {
  return (
    <div className={`gc-shape gc-${kind} ${state ? 'is-' + state : ''}`}>
      <svg viewBox="0 0 140 140" aria-hidden="true">
        {kind === 'circle' ? <circle cx="70" cy="70" r="64" /> : kind === 'square' ? <rect x="10" y="10" width="120" height="120" rx="4" /> : <path d="M70 6 134 124H6z" />}
      </svg>
      <b className="gc-n">{n + 1}</b>
      <div className="gc-in">{children}</div>
    </div>
  );
}

function Chart({ order, children }: { order: string[]; children: (id: string, n: number, kind: string) => React.ReactNode }) {
  const spots = chartSpots(order.length);
  return (
    <div className="gc-chart">
      <svg className="gc-under" viewBox="0 0 1000 640" preserveAspectRatio="none" aria-hidden="true">
        {spots.map((sp, n) => <line key={n} x1="500" y1="320" x2={sp.x} y2={sp.y} />)}
        <path d={chartBurst()} className="gc-burst" />
      </svg>
      <p className="gc-q">Why did you write…?</p>
      {spots.map((sp, n) => <div key={order[n]} className="gc-spot" style={{ left: `${(sp.x / 1000) * 100}%`, top: `${(sp.y / 640) * 100}%` }}>{children(order[n], n, sp.shape)}</div>)}
    </div>
  );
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
  const [draft, setDraft] = useState<Record<string, string>>({});
  const writing = s.round === 0;
  const prompts = [...c.items].sort((a, b) => a.title.localeCompare(b.title));

  if (s.phase === 'ready') return <p className="hint">The charts appear when your teacher starts the activity.</p>;
  return (
    <div className="gc">
      {teacher && <div className="gc-teacher">
        <label className="ca-setting">See<NSelect value={me} onChange={(e) => onInspect(e.target.value)}>{s.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</NSelect></label>
        {writing ? <button type="button" className="btn primary" disabled={!canAct} onClick={() => send({ type: 'swap' })}>Swap the charts</button> : <span className="hint">Charts swapped: learners are guessing.</span>}
      </div>}
      {writing ? <>
        <div className="gc-head"><b>{teacher ? `${nameOf(me)}’s chart` : 'Write your answers'}</b><span className="hint">A word or a few words in each shape. Keep your chart to yourself for now.</span></div>
        <div className="gc-layout">
          <ol className="gc-steps">{myOrder.map((id, n) => <li key={id}>{chartInstruction(n, title(id))}</li>)}</ol>
          <Chart order={myOrder}>{(id, n, kind) => <Shape kind={kind} n={n}>{teacher ? <span>{s.answers[me]?.[id] || '…'}</span> : <textarea aria-label={`Shape ${n + 1}`} maxLength={80} rows={2} disabled={!canAct} value={draft[id] ?? s.answers[me]?.[id] ?? ''} onChange={(e) => setDraft((d) => ({ ...d, [id]: e.target.value }))} onBlur={(e) => { if ((s.answers[me]?.[id] ?? '') !== e.target.value) send({ type: 'answer', itemId: id, value: e.target.value }); }} />}</Shape>}</Chart>
        </div>
      </> : <>
        <div className="gc-head"><b>{teacher ? `${nameOf(me)} is guessing ${nameOf(partner)}’s chart` : `${nameOf(partner)}’s chart`}</b><span className="hint">What is each answer about? Choose, then ask: “Why did you write…?”</span></div>
        <div className="gc-layout">
          <ol className="gc-guesses">{partnerOrder.map((id, n) => {
            const guess = s.details[me]?.[id] ?? '';
            return <li key={id} className={guess ? (guess === id ? 'is-right' : 'is-wrong') : ''}>
              <b className="gc-chip">{n + 1}</b>
              <span className="gc-said">{s.answers[partner]?.[id] || '—'}{guess && <em className="gc-verdict">{guess === id ? '✓ Right' : '✗ Try again'}</em>}</span>
              <NSelect aria-label={`What is answer ${n + 1} about?`} value={guess} disabled={!canAct || teacher} onChange={(e) => send({ type: 'guess', itemId: id, value: e.target.value })}><option value="">It’s…</option>{prompts.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</NSelect>
            </li>;
          })}</ol>
          <Chart order={partnerOrder}>{(id, n, kind) => {
            const guess = s.details[me]?.[id] ?? '';
            return <Shape kind={kind} n={n} state={guess ? (guess === id ? 'right' : 'wrong') : ''}><span className="gc-answer">{s.answers[partner]?.[id] || '—'}</span></Shape>;
          }}</Chart>
        </div>
        <p className="gc-score" role="status">{(() => { const right = partnerOrder.filter((id) => s.details[me]?.[id] === id).length, tried = partnerOrder.filter((id) => s.details[me]?.[id]).length; return tried ? `${right} of ${partnerOrder.length} right so far.` : 'Make your first guess.'; })()}</p>
        {guesser && <details className="gc-mine"><summary>{nameOf(guesser)}’s guesses about your chart</summary><ul>{myOrder.map((id, n) => { const g = s.details[guesser]?.[id]; return <li key={id}><b>{n + 1}</b> {s.answers[me]?.[id] || '—'} · {g ? (g === id ? <span className="ok">right: {title(id)}</span> : <span className="no">not {title(g)}</span>) : <span className="hint">no guess yet</span>}</li>; })}</ul></details>}
      </>}
    </div>
  );
}
