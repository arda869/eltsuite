import { memo, useContext, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { said } from '../../lib/said';
import { T } from '../../lib/motion';
import { Chevron } from '../../components/Chevron';
import { PhoneSheet } from '../../components/phone/PhoneSheet';
import type { GridEv } from './TimeGrid';
import { addDays, addMonths, dayDiff, isToday, mondayOf, monthStart, sameDay, span, startOfDay, VIEWS, type View } from './dates';
import { many, Strips } from './marks';
import { OffDay, OffName, useDayName } from './OffDays';
import { usePassing, type Passing } from './passing';
import { useStrip } from './strip';

// The top of the Calendar on a phone: one line with the month, Today when it is out of sight, and the view; and under it the days
// of the week, which go along with the hours or the list below (in 3 days and Week the columns' own heads are that strip).
type EvsIn = (from: number, to: number) => GridEv[];
/** How many days are side by side. */
const wide = (v: View) => (v === 'week' ? 7 : v === 'three-days' ? 3 : 1);
const longName = (d: number) => said(d, { weekday: 'long', day: 'numeric', month: 'long' });
/** “January”; in another year “Jan 2028”. */
const nameOf = (d: number) => said(d, new Date(d).getFullYear() === new Date().getFullYear() ? { month: 'long' } : { month: 'short', year: 'numeric' });

export function PhoneTop({ view, day, passing, nowSeen, evsIn, onMonth, onViews, onToday, onDay, open }: {
  view: View; /** The page's own day. */ day: number; passing: Passing; /** 1 when the present hour can be seen, 0 when not. */ nowSeen: Passing; evsIn: EvsIn;
  onMonth: () => void; onViews: () => void; onToday: () => void; onDay: (d: number) => void; /** Which sheet is open. */ open: 'month' | 'views' | null;
}) {
  const at = startOfDay(usePassing(passing) ?? day), seen = usePassing(nowSeen) !== 0, today = startOfDay(Date.now()), n = dayDiff(at, today);
  const here = view === 'month' ? monthStart(at) === monthStart(today) && sameDay(day, today) : n >= 0 && n < wide(view) && (view === 'schedule' || seen);
  const name = nameOf(view === 'week' ? addDays(at, 3) : at), label = VIEWS.find((v) => v.k === view)!.label;
  return (
    <header className="ttb-top" data-view={view}>
      <button type="button" className="ttb-top-month" aria-haspopup="dialog" aria-expanded={open === 'month'} aria-label={`${name}. Go to a date`} onClick={onMonth}>{name} <Chevron size={16} open={open === 'month'} /></button>
      {(view === 'day' || view === 'schedule') && <Week at={at} evsIn={evsIn} onDay={onDay} monday={view === 'schedule'} />}
      {view === 'day' && <OffName day={at} />}
      {!here && <button type="button" className="ttb-top-today" onClick={onToday}>Today</button>}
      <button type="button" className="ttb-top-view" aria-haspopup="dialog" aria-expanded={open === 'views'} aria-label={`${label}. View and calendars`} onClick={onViews}>{label} <Chevron size={16} open={open === 'views'} /></button>
    </header>
  );
}

/** The days of the week, without an end. Swiped, the day below is the same one of its week; in the Schedule, its Monday. */
function Week({ at, evsIn, onDay, monday }: { at: number; evsIn: EvsIn; onDay: (d: number) => void; monday: boolean }) {
  const [origin] = useState(() => mondayOf(at)), weekOf = (d: number) => Math.round(dayDiff(origin, mondayOf(d)) / 7), [drawn, setDrawn] = useState({ a: -1, b: 1, at: 0 });
  const box = useRef<HTMLDivElement>(null), rail = useRef<HTMLDivElement>(null), want = weekOf(at);
  const moves = useStrip(true, {
    el: box,
    draw: (x) => [[rail.current, `${-x * 100}% 0`]],
    wide: () => box.current?.getBoundingClientRect().width ?? 0,
    throws: 120, most: 1, longest: T.pane * 2, near: 2,
    need: (first, last) => setDrawn((d) => (first >= d.a && last <= d.b ? d : { ...d, a: first - 1, b: last + 1 })),
    rests: (x) => { setDrawn((d) => (d.at === x && d.a === x - 1 && d.b === x + 1 ? d : { at: x, a: x - 1, b: x + 1 })); if (x !== now.current.want) { const first = addDays(origin, x * 7); onDay(monday ? first : addDays(first, dayDiff(mondayOf(at), at))); } },
  });
  // Where the hours or the list are now. Moved by them, the strip follows; moved by a finger, they follow it.
  const now = useRef({ want }), was = useRef(want);
  now.current.want = want;
  useLayoutEffect(() => { if (was.current === want) return; was.current = want; if (moves.goal() !== want) moves.to(want); }, [want, moves]);
  const choose = useRef(onDay); choose.current = onDay;
  const today = startOfDay(Date.now());
  return (
    <div className="ttb-week" ref={box} data-swiped="" role="group" aria-label="Days">
      <div className="ttb-rail" data-swiped="" ref={rail}>
        {Array.from({ length: drawn.b - drawn.a + 1 }, (_, i) => drawn.a + i).map((i) => <Days key={i} from={addDays(origin, i * 7)} place={`${i * 100}%`} out={i !== drawn.at} on={i === want ? at : null} evsIn={evsIn} choose={choose} today={today} />)}
      </div>
    </div>
  );
}
const Days = memo(function Days({ from, place, out, on, evsIn, choose, today }: { from: number; place: string; out: boolean; on: number | null; evsIn: EvsIn; choose: MutableRefObject<(d: number) => void>; today: number }) {
  const all = evsIn(from, addDays(from, 7)), off = useContext(OffDay), named = useDayName();
  return (
    <div className="ttb-week-days" data-swiped="" style={{ left: place }} {...(out ? ({ inert: '' } as object) : {})}>
      {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
        const its = all.filter((e) => startOfDay(e.o.start) === d).sort((a, b) => a.o.start - b.o.start);
        return (
          <button key={d} type="button" className={'ttb-week-d' + (d < today ? ' past' : '') + (d === today ? ' today' : '') + (off(d) ? ' is-off' : named(d) ? ' is-public' : '')} aria-pressed={on === d} aria-current={d === today ? 'date' : undefined} aria-label={`${longName(d)}, ${named(d) ? `${named(d)}, ` : ''}${many(its.length)}`} onClick={() => choose.current(d)}>
            <small className="ttb-week-w">{said(d, { weekday: 'narrow' })}</small><span className="ttb-num">{new Date(d).getDate()}</span><Strips of={its} />
          </button>
        );
      })}
    </div>
  );
});

/** Opened from the month's name: the months in a line, and the days of the one chosen. */
export function GoSheet({ day, evsIn, onDay, onClose }: { day: number; evsIn: EvsIn; onDay: (d: number) => void; onClose: () => void }) {
  const [month, setMonth] = useState(() => monthStart(day)), line = useRef<HTMLDivElement>(null), first = monthStart(Date.now());
  const months = useMemo(() => { const from = Math.min(first, monthStart(day)), list: number[] = []; for (let m = addMonths(from, -12), end = addMonths(Math.max(first, monthStart(day)), 24); m <= end; m = addMonths(m, 1)) list.push(m); return list; }, [first, day]);
  useLayoutEffect(() => { const el = line.current!, on = el.querySelector<HTMLElement>('[aria-pressed="true"]')!; el.scrollLeft = on.offsetLeft - el.offsetLeft; }, []);
  const { from, to, days } = span('month', month), byDay = new Map<number, GridEv[]>();
  for (const e of evsIn(from, to)) { const d = startOfDay(e.o.start), l = byDay.get(d); if (l) l.push(e); else byDay.set(d, [e]); }
  return (
    <PhoneSheet title={said(month, { month: 'long', year: 'numeric' })} className="ttb-sheet ttb-go" onClose={onClose}>
      <div className="ttb-go-months" ref={line} role="group" aria-label="Choose a month">
        {months.map((m, i) => <button key={m} type="button" className="ttb-go-m" aria-pressed={m === month} aria-label={said(m, { month: 'long', year: 'numeric' })} onClick={() => setMonth(m)}><span>{said(m, { month: 'short' })}{(i === 0 || new Date(m).getMonth() === 0) && ` ${new Date(m).getFullYear()}`}</span></button>)}
      </div>
      <div className="ttb-go-g" role="group" aria-label="Choose a day">
        {days.slice(0, 7).map((d) => <small key={d} className="ttb-week-w" aria-hidden="true">{said(d, { weekday: 'narrow' })}</small>)}
        {days.map((d) => { const its = (byDay.get(d) ?? []).sort((a, b) => a.o.start - b.o.start); return <button key={d} type="button" className={'ttb-week-d' + (isToday(d) ? ' today' : '') + (monthStart(d) !== month ? ' out' : '')} aria-pressed={sameDay(d, day)} aria-current={isToday(d) ? 'date' : undefined} aria-label={`${longName(d)}, ${many(its.length)}`} onClick={() => onDay(d)}><span className="ttb-num">{new Date(d).getDate()}</span><Strips of={its} /></button>; })}
      </div>
    </PhoneSheet>
  );
}

/** Opened from the view: the five views, and everything else the calendar has beside its days. */
export function ViewSheet({ view, onView, onClose, children }: { view: View; onView: (v: View) => void; onClose: () => void; children: ReactNode }) {
  return (
    <PhoneSheet title="View and calendars" className="ttb-sheet ttb-views-sheet" onClose={onClose}>
      <div className="ttb-vs" role="radiogroup" aria-label="View">
        {VIEWS.map((v) => <button key={v.k} type="button" role="radio" aria-checked={view === v.k} className="ttb-vs-v" onClick={() => onView(v.k)}><Shape view={v.k} />{v.label}</button>)}
      </div>
      {children}
    </PhoneSheet>
  );
}
/** What each view looks like, small: its columns, its squares or its lines. */
const SHAPES: Record<View, string> = { day: 'M6 5h12v14H6z', 'three-days': 'M4 5h16v14H4zM9.3 5v14M14.7 5v14', week: 'M3 5h18v14H3zM7.5 5v14M12 5v14M16.5 5v14', month: 'M4 5h16v14H4zM4 9.7h16M4 14.3h16M9.3 5v14M14.7 5v14', schedule: 'M4 7h3M10.5 7H20M4 12h3M10.5 12H20M4 17h3M10.5 17H20' };
const Shape = ({ view }: { view: View }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={SHAPES[view]} /></svg>;
