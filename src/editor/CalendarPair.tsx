import { useContext, useEffect, useRef, useState } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { calAttrs, calResponse, type CalAttrs, type CalResponse } from '../lib/calendar';
import { pairFree, pairLength, pairShared, pairSlotLabel, pairState, slotId, type PairRole, type PairView } from '../lib/calendarPair';
import { Grid } from './CalendarGrid';
import { Chevron } from '../components/Chevron';
import { PlayWith } from '../lib/playWith';
import { AttrWords } from '../communicative/richText';

// Find a time together (a Calendar question in slots mode). Each learner sees only their own
// week, from their own view document, which the activity service writes. Suggestions and
// confirmations go through the service too, so neither learner's device ever holds the other week.

export type PairContext = { classId?: string; itemId?: string; taskId?: string; teacher?: boolean };
const call = httpsCallable<Record<string, unknown>, unknown>(getFunctions(app, 'us-central1'), 'communicativeActivity');
const message = (e: unknown) => String((e as { message?: string })?.message ?? '').replace(/^.*?:\s*(?=[A-Z])/, '') || 'We couldn’t send your change. Check your connection and try again.';
const runOf = (ctx: PairContext, id: string) => doc(db, 'classes', ctx.classId!, 'activities', `${ctx.taskId}_cal-${id}`);

export function CalendarPair({ attrs, value, onChange, disabled, ctx, num }: {
  attrs: Record<string, unknown>; value: unknown; onChange?: (v: CalResponse) => void; disabled?: boolean; ctx?: PairContext; num?: React.ReactNode;
}) {
  const a = calAttrs(attrs);
  // “Play with …” (lib/playWith.tsx): the teacher is the learner's partner, and sees only a partner's week.
  const plays = useContext(PlayWith)?.uid;
  const live = !!ctx?.classId && !!ctx.itemId && !!ctx.taskId;
  return (
    <div className="cal-q cal-pair">
      {(a.title || num) && <div className="cal-title">{num}{a.title && <strong><AttrWords attrs={attrs} field="title" text={a.title} /></strong>}</div>}
      {!live ? <PairPreview a={a} /> : ctx.teacher ? plays ? <PairLearner key={plays} a={a} ctx={ctx} value={undefined} plays={plays} /> : <PairTeacher a={a} ctx={ctx} /> : <PairLearner a={a} ctx={ctx} value={value} onChange={onChange} disabled={disabled} />}
    </div>
  );
}

/** Outside a class (a lesson file, the editor's preview): Learner A's week, as a sample. */
function PairPreview({ a }: { a: CalAttrs }) {
  const free = pairFree(a).A;
  return (
    <>
      <p className="cal-how">In a class, each learner sees only their own week and agrees a time with their partner. This is Learner A’s week.</p>
      <Grid a={a} renderCell={c => free.includes(slotId(c.day, c.time)) ? <span className="cal-free on">Free</span> : <span className="cal-free">Busy</span>} />
    </>
  );
}

type Room = { id: string; name?: string; names?: Record<PairRole, string>; state?: unknown };
function PairTeacher({ a, ctx }: { a: CalAttrs; ctx: PairContext }) {
  const [rooms, setRooms] = useState<Room[] | null>(null);
  useEffect(() => onSnapshot(collection(runOf(ctx, a.id), 'rooms'), s => setRooms(s.docs.map(d => ({ id: d.id, ...d.data() } as Room))), () => setRooms([])), [ctx.classId, ctx.taskId, a.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = (rooms ?? []).filter(r => pairState(r.state).done).length;
  return (
    <div className="cal-pair-teacher">
      <p className="cal-how">Each learner sees only their own week. Pairs come from the groups you choose in Teach live.</p>
      {rooms === null ? <p className="hint" role="status">One moment…</p> : !rooms.length ? <p className="hint">No pairs yet. They’ll appear here when learners open this task.</p> : (
        <>
          <p className="cal-pair-count" role="status">{done} of {rooms.length} {rooms.length === 1 ? 'pair has' : 'pairs have'} agreed a time.</p>
          <ul className="cal-pair-rooms">
            {rooms.map(r => {
              const s = pairState(r.state), who = r.names ? `${r.names.A} and ${r.names.B}` : r.name;
              return <li key={r.id} className={s.done ? 'done' : ''}><b>{who}</b><span>{s.done ? `Agreed: ${pairSlotLabel(a, s.agreed)}` : s.offer ? `Suggested: ${pairSlotLabel(a, s.offer.slot)}` : 'No time suggested yet'}</span></li>;
            })}
          </ul>
        </>
      )}
    </div>
  );
}

type ViewDoc = { pending?: boolean; message?: string; calendarPair?: PairView };
function PairLearner({ a, ctx, value, onChange, disabled, plays }: { /** The learner a teacher plays with. */ plays?: string; a: CalAttrs; ctx: PairContext; value: unknown; onChange?: (v: CalResponse) => void; disabled?: boolean }) {
  const { user } = useAuth();
  const [live, setLive] = useState<ViewDoc | null>(null);
  // The view the service sent back when this learner opened the task: shown until the live document arrives.
  const [opened, setOpened] = useState<ViewDoc | null>(null);
  const view = live ?? opened;
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState(false);
  const [help, setHelp] = useState(false);
  const base = { classId: ctx.classId, itemId: ctx.itemId, taskId: ctx.taskId, activityId: 'cal-' + a.id, op: 'calendarPair', ...(plays ? { play: plays } : {}) };
  useEffect(() => {
    if (!user?.uid) return;
    let stop = () => {}, alive = true;
    setError('');
    // Opening asks the service for this learner's week; the view document then follows every change.
    call({ ...base, action: 'open' }).then(r => {
      if (!alive) return;
      // A teacher looking at the task as a learner has no pair of their own: show a sample week.
      const data = r.data as { ready?: boolean; view?: ViewDoc } | null;
      if (data?.ready) { setPreview(true); return; }
      setOpened(data?.view ?? null);
      stop = onSnapshot(doc(runOf(ctx, a.id), 'views', user.uid), s => setLive((s.data() as ViewDoc) ?? null), () => setError('We couldn’t open your week. Check your connection and try again.'));
    }).catch(e => alive && setError(message(e)));
    return () => { alive = false; stop(); };
  }, [user?.uid, ctx.classId, ctx.taskId, a.id, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = view?.calendarPair;
  const saved = calResponse(value).a ?? '';
  const lastAgreed = useRef('');
  useEffect(() => {
    // The agreed time goes into the learner's answer so they can check it; the score itself
    // comes from the service's record.
    if (p?.done && p.agreed && p.agreed !== saved && lastAgreed.current !== p.agreed && onChange && !disabled) { lastAgreed.current = p.agreed; onChange({ cal: { s: {}, e: [], a: p.agreed } }); }
  }, [p?.done, p?.agreed]); // eslint-disable-line react-hooks/exhaustive-deps
  // The learner has a partner in the class: the teacher helps, as always.
  if (preview && plays) return <PairTeacher a={a} ctx={ctx} />;
  if (preview) return <PairPreview a={a} />;
  if (error && !p) return <div className="cal-pair-note" role="alert"><p>{error}</p><button type="button" className="btn small" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>;
  if (!view) return <p className="hint" role="status">Opening your week…</p>;
  if (view.pending || !p) return <p className="cal-pair-note" role="status">{view.message || 'Your teacher will put you with a partner.'}</p>;
  const grid = calAttrs({ ...a, ...p.grid, mode: 'slots' });
  const label = (id: string) => pairSlotLabel(grid, id);
  const me = p.role, partner = p.partner, offer = p.offer;
  const mine = offer?.by === me, iConfirmed = p.confirmed.includes(me), theyConfirmed = p.confirmed.includes(me === 'A' ? 'B' : 'A');
  // A suggestion is not a confirmation: the one who suggested a time confirms it after their partner has.
  const canConfirm = !!offer && !iConfirmed && p.free.includes(offer.slot) && !p.done && (!mine || theyConfirmed);
  const send = async (action: 'offer' | 'confirm', slot: string) => {
    setBusy(true); setError('');
    try { await call({ ...base, action, revision: p.revision, slot }); if (action === 'offer') setPick(''); }
    catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  };
  const cell = (c: { day: number; time: string }) => {
    const id = slotId(c.day, c.time), free = p.free.includes(id);
    const tags = [p.done && p.agreed === id ? 'Agreed' : offer?.slot === id ? 'Suggested' : ''].filter(Boolean);
    if (!free) return <span className={'cal-free' + (offer?.slot === id ? ' offered' : '')}>Busy{tags.length ? <small>{tags[0]}</small> : null}</span>;
    return (
      <button type="button" className={'cal-free on' + (pick === id ? ' picked' : '') + (offer?.slot === id ? ' offered' : '') + (p.done && p.agreed === id ? ' agreed' : '')}
        aria-pressed={pick === id} disabled={disabled || p.done || busy} aria-label={`${label(id)}, free${tags.length ? `, ${tags[0].toLowerCase()}` : ''}`} onClick={() => setPick(pick === id ? '' : id)}>
        Free{tags.length ? <small>{tags[0]}</small> : null}
      </button>
    );
  };
  return (
    <>
      <p className="cal-pair-brief"><span className="cal-pair-role">Learner {me}</span> Find a time to meet {partner} for {pairLength(grid.step)}. Don’t show {partner} your week.</p>
      <Grid a={grid} renderCell={cell} className="cal-pair-grid" />
      <div className={'cal-pair-panel' + (p.done ? ' done' : '')} aria-live="polite">
        {p.done ? <p><b>You agreed a time.</b> {label(p.agreed)}</p>
          : offer ? <>
            <p className="cal-pair-offer"><span>{mine ? 'You suggested' : `${partner} suggests`}</span><b>{label(offer.slot)}</b></p>
            <p className="cal-pair-state">{iConfirmed ? 'Waiting for your partner to confirm.' : theyConfirmed ? `${partner} can meet then. Confirm the time.` : mine ? `Waiting for ${partner} to answer.` : !p.free.includes(offer.slot) ? 'You’re busy then. Choose a free time and suggest it.' : 'Can you meet then?'}</p>
          </>
          : <p className="cal-pair-state">Choose a time when you’re free. Then suggest it to {partner}.</p>}
        {!p.done && (
          <div className="cal-pair-actions">
            {canConfirm && !pick && <button type="button" className="btn primary" disabled={busy || disabled} onClick={() => void send('confirm', offer!.slot)}>Confirm time</button>}
            {pick && pick !== offer?.slot && <button type="button" className="btn primary" disabled={busy || disabled} onClick={() => void send('offer', pick)}>Suggest {label(pick)}</button>}
            {!pick && mine && !iConfirmed && !canConfirm && <button type="button" className="btn" disabled>Waiting for {partner}</button>}
          </div>
        )}
        {error && <p className="cal-pair-error" role="alert">{error}</p>}
      </div>
      <details className="cal-pair-help" onToggle={e => setHelp((e.currentTarget as HTMLDetailsElement).open)}><summary><Chevron side open={help} />Useful language</summary><ul><li>Could we meet on …?</li><li>I’m busy then. How about …?</li><li>So that’s … for {pairLength(grid.step)}. Is that right?</li></ul></details>
    </>
  );
}

/** The teacher's editor: choose each learner's free times and see where they meet. */
export function PairWeeks({ a, onChange }: { a: CalAttrs; onChange: (free: { A: string[]; B: string[] }) => void }) {
  const [who, setWho] = useState<PairRole>('A');
  const free = pairFree(a), shared = pairShared(free);
  const toggle = (id: string) => onChange({ ...free, [who]: free[who].includes(id) ? free[who].filter(x => x !== id) : [...free[who], id] });
  return (
    <div className="cal-pair-edit">
      <span className="seg small-seg" role="radiogroup" aria-label="Whose week">
        {(['A', 'B'] as const).map(r => <button key={r} type="button" role="radio" aria-checked={who === r} className={who === r ? 'on' : ''} onClick={() => setWho(r)}>Learner {r}’s week <small>{free[r].length} free</small></button>)}
      </span>
      <Grid a={a} className="cal-editing" renderCell={c => {
        const id = slotId(c.day, c.time), on = free[who].includes(id), both = shared.includes(id);
        return <button type="button" className={'cal-free' + (on ? ' on' : '') + (both ? ' both' : '')} aria-pressed={on} aria-label={`${pairSlotLabel(a, id)}: ${on ? 'free' : 'busy'} for Learner ${who}${both ? ', both free' : ''}`} onClick={() => toggle(id)}>{on ? 'Free' : 'Busy'}{both && <small>Both free</small>}</button>;
      }} />
    </div>
  );
}
