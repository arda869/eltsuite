import { useEffect, useState } from 'react';
import type { Note } from '../lib/plain/types';
import './paste-notes.css';

// After a paste: what stayed as the teacher typed it, on which line, and what to write instead. It is quiet: nothing
// stops, nothing is lost, and it goes when the teacher closes it, or with the next paste.
type Shown = { id: number; title: string; notes: Note[]; find?: (typed: string) => void };
let push: ((s: Shown | null) => void) | null = null;
let next = 1;
export function showPasteNotes(notes: Note[], find?: Shown['find'], title?: string) {
  const left = notes.filter((n) => n.typed).length;
  push?.(notes.length ? { id: next++, notes, find, title: title ?? (left ? `Pasted. ${left === 1 ? 'One thing' : `${left} things`} didn’t convert, so ${left === 1 ? 'it’s' : 'they’re'} still as you typed ${left === 1 ? 'it' : 'them'}.` : 'Pasted. Please check:') } : null);
}

export function PasteNotesHost() {
  const [s, setS] = useState<Shown | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => { push = (x) => (setS(x), setAll(false)); return () => void (push = null); }, []);
  useEffect(() => {
    if (!s) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) setS(null); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [s]);
  const shown = s ? (all ? s.notes : s.notes.slice(0, 3)) : [];
  return <div className="paste-notes-wrap" role="status" aria-live="polite">
    {s && <section key={s.id} className="paste-notes" aria-label="Notes about what you pasted" onMouseDown={(e) => { if ((e.target as Element).closest('button')) e.preventDefault(); /* The caret stays in the task. */ }}>
      <header><b>{s.title}</b><button type="button" aria-label="Close" onClick={() => setS(null)}><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg></button></header>
      <ul>
        {shown.map((n, i) => <li key={i} className={n.line > 0 ? undefined : 'is-whole'}>
          {n.line > 0 && <span className="paste-notes__line">Line {n.line}</span>}
          <div>{n.typed && <code>{n.typed.split('\n')[0]}</code>}<p>{n.text}</p></div>
          {n.typed && s.find && <button type="button" className="btn small-btn" onClick={() => s.find!(n.typed!)}>Show</button>}
        </li>)}
      </ul>
      {s.notes.length > shown.length && <button type="button" className="btn small-btn paste-notes__more" onClick={() => setAll(true)}>Show {s.notes.length - shown.length} more</button>}
    </section>}
  </div>;
}
