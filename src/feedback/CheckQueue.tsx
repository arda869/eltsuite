import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '../components/avatars';
import { UiIcon } from '../components/UiIcon';
import './check.css';

// One queue for one task: the teacher looks through the list, opens what needs it, and sends. Nothing AI wrote reaches a
// learner any other way. Writing, conversations and pronunciation use it; each says what one piece looks like.

export type CheckRow = {
  id: string; uid: string; name: string;
  /** Why to look at it before the others: “166 of 250 words”. It can't be sent from the list until it has been opened. */ reasons: string[];
  /** What the learner will read, short enough for the list. */ brief: ReactNode;
  /** Shown at the right: only when learners get a mark and it is whole. */ mark?: string;
  /** none: there is nothing to send yet. */ state: 'none' | 'waiting' | 'given'; opened: boolean;
};
export const canSend = (r: CheckRow) => r.state === 'waiting' && (r.opened || !r.reasons.length);
/** The next one that waits, after this one and then from the top. */
export function nextRow(rows: CheckRow[], id: string): CheckRow | undefined {
  const at = rows.findIndex((r) => r.id === id);
  return [...rows.slice(at + 1), ...rows.slice(0, Math.max(0, at))].find((r) => r.state !== 'given');
}

export function CheckQueue({ rows: all, one, many, open, onOpen, onSend, own, aside, tools, still = 'Still to read', children }: {
  rows: CheckRow[]; /** “conversation” */ one: string; /** “conversations” */ many: string;
  /** Those with nothing to send yet. */ still?: string; open: string | null; onOpen: (id: string | null) => void; /** Rejects when they weren't sent. */ onSend: (ids: string[]) => Promise<void>; /** The teacher can also write it all themselves, with no draft. */ own?: boolean;
  /** Beside the list: the class summary. */ aside?: ReactNode; /** Above the list: a button that asks for first drafts. */ tools?: ReactNode; /** The open one, to read and change. */ children?: ReactNode;
}) {
  // Those to look at first come first, here and when going through them one by one.
  const rows = [...all].sort((a, b) => Number(b.reasons.length > 0) - Number(a.reasons.length > 0));
  const [ticked, setTicked] = useState<string[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState(''), [said, setSaid] = useState('');
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { setError(''); if (open) { top.current?.scrollIntoView?.({ block: 'start' }); } }, [open]);
  const send = async (ids: string[]) => {
    setBusy(true); setError(''); setSaid('');
    try { await onSend(ids); setTicked([]); setSaid(ids.length === 1 ? `Sent to ${rows.find((r) => r.id === ids[0])?.name}.` : `Sent to ${ids.length} learners.`); return true; }
    catch (e) { console.error(e); const m = (e as { code?: string; message?: string }); setError(m.code === 'functions/invalid-argument' && m.message ? m.message : 'We couldn’t send that just now. Check your connection and try again. Your changes are still here.'); return false; }
    finally { setBusy(false); }
  };
  const current = rows.find((r) => r.id === open);
  if (open && current) {
    const next = nextRow(rows, open), first = (n: string) => n.split(' ')[0];
    return (
      <div className="chq-one" ref={top}>
        <nav aria-label="Go through them"><button type="button" className="btn small-btn" onClick={() => onOpen(null)}>All {many}</button><span>{rows.indexOf(current) + 1} of {rows.length}</span></nav>
        {children}
        <footer className="chq-foot">
          {error && <p role="alert">{error}</p>}<span className="sr" role="status">{said}</span>
          {next && <button type="button" className="btn" disabled={busy} onClick={() => onOpen(next.id)}>{current.state === 'given' ? `Next: ${first(next.name)}` : `${first(next.name)}, without sending`}</button>}
          {(own || current.state !== 'none') && <button type="button" className="btn primary" disabled={busy} onClick={() => void send([current.id]).then((ok) => { if (ok) onOpen(next?.id ?? null); })}>{busy ? 'Sending…' : current.state === 'given' ? 'Send again' : next ? 'Send and next' : `Send to ${first(current.name)}`}</button>}
        </footer>
      </div>
    );
  }
  const ready = rows.filter(canSend), chosen = ticked.filter((id) => ready.some((r) => r.id === id));
  const groups: [string, CheckRow[]][] = [
    ['Look at these first', rows.filter((r) => r.state === 'waiting' && r.reasons.length > 0 && !r.opened)],
    ['Ready to send', ready],
    [still, rows.filter((r) => r.state === 'none')],
    ['Sent', rows.filter((r) => r.state === 'given')],
  ];
  return (
    <div className="chq">
      <div className="chq-list">
        {tools}
        {error && <p className="chq-err" role="alert">{error}</p>}<p className="chq-said" role="status">{said}</p>
        {groups.map(([name, list]) => list.length > 0 && (
          <section key={name} aria-label={name}>
            <header><h2>{name} <span>{list.length}</span></h2>
              {name === 'Ready to send' && <span className="chq-acts">
                <button type="button" className="btn small-btn" disabled={busy} onClick={() => setTicked(chosen.length === ready.length ? [] : ready.map((r) => r.id))}>{chosen.length === ready.length ? 'Tick none' : 'Tick all'}</button>
                <button type="button" className="btn small-btn primary" disabled={busy || !chosen.length} onClick={() => void send(chosen)}>{busy ? 'Sending…' : chosen.length ? `Send ${chosen.length === 1 ? 'this one' : `these ${chosen.length}`}` : 'Send'}</button>
              </span>}
            </header>
            <ul>{list.map((r) => (
              <li key={r.id}>
                {name === 'Ready to send' && <input type="checkbox" aria-label={`Send ${r.name}’s feedback`} checked={ticked.includes(r.id)} disabled={busy} onChange={() => setTicked((t) => (t.includes(r.id) ? t.filter((x) => x !== r.id) : [...t, r.id]))} />}
                <button type="button" className="chq-row" onClick={() => onOpen(r.id)}>
                  <Avatar name={r.name} size={32} />
                  <span className="chq-who"><b>{r.name}</b>{r.reasons.length > 0 && <i>{r.reasons.map((x) => <em key={x}>{x}</em>)}</i>}<span className="chq-brief">{r.brief}</span></span>
                  {r.mark && <strong>{r.mark}</strong>}<UiIcon name="right" size={16} />
                </button>
              </li>
            ))}</ul>
          </section>
        ))}
        {!rows.length && <div className="empty"><strong>Nothing to check yet</strong><p>Each {one} appears here when a learner finishes it.</p></div>}
      </div>
      {aside}
    </div>
  );
}
