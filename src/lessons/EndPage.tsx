import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Chevron } from '../components/Chevron';
import { UiIcon } from '../components/UiIcon';
import { YoungBuddy } from './young';
import './lessonEnd.css';

export type EndRow = { id: string; label: string; says: string; to: string };

/** Every ending a learner sees is this page: a lesson finished, a live lesson over, an exam handed in, its results. */
export function EndPage({ young = false, ring, cheer = false, title, say, lists = [], acts, now }: {
  young?: boolean; /** What the ring shows: a tick, a part of a whole, or no ring. */ ring?: 'tick' | { done: number; of: number; says: string };
  /** Young learner: the friend is happy or cheers. */ cheer?: boolean; title: string; say: ReactNode; lists?: { title: string; rows: EndRow[] }[]; acts: ReactNode;
  /** When this changes the heading is read again. */ now: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // It opens at its top, whatever was scrolled in the task before it.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    for (let box = heading.current?.parentElement; box; box = box.parentElement) if (box.scrollTop) box.scrollTop = 0;
    window.scrollTo(0, 0);
  }, [now]);
  const r = 44, c = 2 * Math.PI * r, tick = ring === 'tick';
  return (
    <section className="le" aria-labelledby="le-h">
      {ring && (young ? <YoungBuddy mood={cheer ? 'cheer' : 'happy'} size={96} /> : (
        <span className={'le-ring' + (tick ? ' all' : '')} aria-hidden="true">
          <svg width="104" height="104" viewBox="0 0 104 104">
            <circle cx="52" cy="52" r={r} className="le-ring-bg" />
            {(tick || ring.done > 0) && <circle cx="52" cy="52" r={r} className="le-ring-fg" strokeDasharray={c} strokeDashoffset={tick || !ring.of ? 0 : c * (1 - Math.min(1, ring.done / ring.of))} />}
          </svg>
          {tick ? <UiIcon name="check" size={40} /> : <b className={ring.says.length > 4 ? 'long' : undefined}>{ring.says}</b>}
        </span>
      ))}
      <h1 id="le-h" ref={heading} tabIndex={-1}>{title}</h1>
      <div className="le-say" role="status">{say}</div>
      {lists.filter((l) => l.rows.length).map((l) => (
        <div className="le-todo" key={l.title}>
          <h2>{l.title}</h2>
          <ul>
            {l.rows.map((row) => (
              <li key={row.id}>
                <Link to={row.to}>
                  <span className="le-t">{row.label}</span>
                  <span className="hint">{row.says}</span>
                  <Chevron side />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="le-acts">{acts}</div>
    </section>
  );
}
