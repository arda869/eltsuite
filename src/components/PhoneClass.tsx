import { MARKING_AGAIN } from '../lib/markingAgain';
import { said } from '../lib/said';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Learner } from '../lib/learners';
import { tr } from '../lib/terms';
import { dayAndTime, dayDiff } from '../lib/days';
import { ENOUGH, fromPieces } from '../lib/reports';
import type { Activity } from '../lib/activity';
import { Avatar } from './avatars';
import { UiIcon } from './UiIcon';
import './phone-class.css';
import './class-page.css';

// A class's results on a phone (the drawings: Reports, one learner). The numbers come from Reports.tsx and LearnerDetail.tsx,
// which show the same ones as tables on a wider screen.

/** What a phone's bar says while something of the class is open over its tabs: its name, where it is, and the way back. */
export type Inside = { title: string; under: string; close: () => void; /** Its ⋯, in place of the class's. */ more?: () => void };
/** Tells the class's page what is open over its tabs, for as long as it is. Nothing where the page doesn't ask (a computer). */
export function useInside(tell: ((x: Inside | null) => void) | undefined, x: Inside | null) {
  const now = useRef({ tell, x });
  now.current = { tell, x };
  const more = !!x?.more;
  useEffect(() => {
    if (!x || !tell) return;
    tell({ title: x.title, under: x.under, close: () => now.current.x?.close(), more: more ? () => now.current.x?.more?.() : undefined });
    return () => now.current.tell?.(null);
  }, [!!tell, x?.title, x?.under, more]); // eslint-disable-line react-hooks/exhaustive-deps
}

const FEW = 8; // how much of what a learner did shows at first
const LOW = 50; // as the red of a low result in the tables (Reports.tsx)
/** “today”, “yesterday”, “Friday”, “3 Dec”: inside a line. */
export const dayWord = (t: number, now = Date.now()) => {
  const d = dayDiff(t, now);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : said(t, d < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'short' });
};
const Go = () => <UiIcon name="next" size={16} />;
const Help = () => <span className="pc-chip">Needs help</span>;

function Row({ onClick, to, state, under, children }: { under?: ReactNode; onClick?: () => void; to?: string; state?: unknown; children: ReactNode }) {
  return <li>{to ? <Link className="pc-row" to={to} state={state}>{children}<Go /></Link> : onClick ? <button type="button" className="pc-row" onClick={onClick}>{children}<Go /></button> : <span className="pc-row">{children}</span>}{under}</li>;
}

export type ResultRow = { learner: Learner; moved?: boolean; marking?: boolean; avg: number | null; /** How many pieces of work the average is from. */ from: number; last: string };
/** Everybody, with their average and the last thing they did. */
export function PhoneResults({ rows, faces, onOpen }: { rows: ResultRow[]; faces: Record<string, string | undefined>; onOpen: (l: Learner) => void }) {
  return (
    <ul className="cw-topic pc-list" aria-label={tr('Learners')}>
      {rows.map(({ learner: l, moved, marking, avg, from, last }) => (
        <Row key={l.id} onClick={() => onOpen(l)}>
          <span className="pc-face"><Avatar k={faces[l.id]} name={l.displayName} size={40} /></span>
          <span className="pc-what"><span className="pc-name"><b>{l.displayName}</b>{!marking && avg !== null && avg < LOW && from >= ENOUGH && <Help />}</span><small>{moved ? 'Moved to another class' : last}</small></span>
          <span className="pc-n">{marking ? <small>{MARKING_AGAIN}</small> : avg === null ? <><b className="none" aria-hidden="true">–</b><span className="sr-only">No average yet</span></> : <><b>{avg}%</b><small>average</small><small>{fromPieces(from)}</small></>}</span>
        </Row>
      ))}
    </ul>
  );
}

export type LessonRow = { id: string; title: string; type: string; line: string; marking?: boolean; avg: number | null; toMark: number };
/** Every lesson, with how many have done it and the class's average. */
export function PhoneLessons({ rows, onOpen }: { rows: LessonRow[]; onOpen: (id: string) => void }) {
  return (
    <ul className="cw-topic pc-list" aria-label="Lessons">
      {rows.map((r) => (
        <Row key={r.id} onClick={() => onOpen(r.id)}>
          <span className="pc-what"><b>{r.title}</b><small>{r.type} · {r.line}</small></span>
          {r.toMark ? <span className="pc-chip is-mark">{r.toMark} to mark</span> : <span className="pc-n">{r.marking ? <small>{MARKING_AGAIN}</small> : r.avg === null ? <><b className="none" aria-hidden="true">–</b><span className="sr-only">No average yet</span></> : <><b>{r.avg}%</b><small>average</small></>}</span>}
        </Row>
      ))}
    </ul>
  );
}

export type PersonRow = { id: string; name: string; face?: string; line: ReactNode; end?: ReactNode; under?: ReactNode; onOpen?: () => void };
/** Learners, each with one line and one figure: who did a lesson, who came, whose mistakes, who posted. */
export function PhonePeople({ rows, label }: { rows: PersonRow[]; label: string }) {
  return (
    <ul className="cw-topic pc-list" aria-label={label}>
      {rows.map((r) => (
        <Row key={r.id} onClick={r.onOpen} under={r.under}>
          <span className="pc-face"><Avatar k={r.face} name={r.name} size={40} /></span>
          <span className="pc-what"><b>{r.name}</b><small>{r.line}</small></span>
          {r.end != null && <span className="pc-n">{r.end}</span>}
        </Row>
      ))}
    </ul>
  );
}

/** Rows that lead to another part: Common mistakes, Discussion. */
export function PhoneMore({ rows }: { rows: { label: string; onClick: () => void }[] }) {
  return <ul className="cw-topic pc-list is-more">{rows.map((r) => <Row key={r.label} onClick={r.onClick}><span className="pc-what"><b>{r.label}</b></span></Row>)}</ul>;
}

export type WorkRow = { id: string; title: string; type: string; tasks: string; marking?: boolean; pct: number | null; toMark: number; started: boolean; status: string; to: string; onOpen?: () => void };
/** One learner: six numbers, every lesson, and what they did. */
export function PhoneLearner({ note, now, stats, work, activity: all, empty, lost, classId, filters, kindOf }: { /** The kinds of activity it can show alone. */ filters: string[]; kindOf: (a: Activity) => string; /** Said once, under their work. */ note?: string; now?: ReactNode; stats: [string, string][]; work: WorkRow[]; activity: Activity[] | null; /** Said when there is no activity. */ empty: string; lost?: ReactNode; classId: string }) {
  const [only, setOnly] = useState(filters[0]), activity = only === filters[0] ? all : all && all.filter((a) => kindOf(a) === only);
  const [every, setEvery] = useState(false), few = every || !activity || activity.length <= FEW + 2 ? activity : activity.slice(0, FEW);
  // What waits for the teacher first, then what went badly, then the rest from the newest; what isn't started is last.
  const rank = (w: WorkRow) => (w.toMark ? 0 : w.pct !== null && w.pct < LOW ? 1 : w.started ? 2 : 3);
  const rows = [...work].reverse().sort((a, b) => rank(a) - rank(b));
  // “Handed in Everybody welcome”, with the task on the line under it.
  const said = (a: Activity) => {
    const item = a.kind === 'submit' || a.kind === 'work' ? work.find((w) => w.id === a.itemId)?.title : undefined;
    return item && a.where?.startsWith(`${item} · `) ? { title: `${a.title} ${item}`, where: a.where.slice(item.length + 3) } : { title: a.title, where: a.where };
  };
  return (
    <div className="pc-one">
      {now && <p className="pc-now">{now}</p>}
      <dl className="pc-stats">{stats.map(([n, what]) => <div key={what}><dt>{what}</dt><dd>{n}</dd></div>)}</dl>
      <h2>Lessons and self-practice</h2>
      {work.length ? <ul className="cw-topic pc-list" aria-label="Lessons and self-practice">
        {rows.map((w) => (
          <Row key={w.id} onClick={w.onOpen} to={w.onOpen ? undefined : w.to}>
            <span className="pc-what"><b>{w.title}</b><small>{w.type} · {w.tasks}</small></span>
            {w.toMark ? <span className="pc-chip is-mark">{w.toMark} to mark</span> : <span className="pc-n">{w.pct === null ? <><b className="none" aria-hidden="true">–</b><span className="sr-only">{w.status}</span></> : w.marking ? <small>{MARKING_AGAIN}</small> : <b>{w.pct}%</b>}</span>}
          </Row>
        ))}
      </ul> : <p className="cw-topic rp-empty">Nothing in this class yet.</p>}
      {note && <p className="hint pc-note">{note}</p>}
      <h2>Activity</h2>
      {!!all?.length && <div className="pc-only" role="radiogroup" aria-label="What to show">{filters.map((f) => <button key={f} type="button" role="radio" aria-checked={only === f} onClick={() => setOnly(f)}>{f}</button>)}</div>}
      {lost}
      {activity === null ? <p className="cw-topic rp-empty" role="status">One moment…</p> : activity.length ? <ul className="cw-topic pc-list" aria-label="Activity">
        {few!.map((a, k) => (
          <Row key={k} to={a.itemId ? `/class/${classId}/lesson/${a.itemId}${a.taskId && a.taskId !== '__exam__' ? `?task=${encodeURIComponent(a.taskId)}` : ''}` : undefined}>
            <span className="pc-what"><b>{said(a).title}</b><small>{dayAndTime(a.at)}{said(a).where ? ` · ${said(a).where}` : ''}{a.late ? ' · late' : ''}</small></span>
            {a.pct != null && <span className="pc-n"><b>{a.pct}%</b></span>}
          </Row>
        ))}
        {few !== activity && <li><button type="button" className="rp-more" onClick={() => setEvery(true)}>Show all {activity.length}</button></li>}
      </ul> : !lost && <p className="cw-topic rp-empty">{all?.length ? 'Nothing of this kind yet.' : empty}</p>}
    </div>
  );
}
