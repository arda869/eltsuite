import { said } from '../../lib/said';
import { memo, useContext, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import type { Anchor } from './Pop';
import type { GridEv } from './TimeGrid';
import { SessionRow } from './Schedule';
import { byTouch, carry, mayCarry } from '../../lib/touch';
import { T } from '../../lib/motion';
import { OffDay, OffName, useDayName } from './OffDays';
import { heldMenu, LIFT, liftCard } from './liftCard';
import { addMonths, atMinutes, clock, isToday, longDay, minutesOf, monthDiff, monthStart, sameDay, span, startOfDay } from './dates';
import { useStrip, type StripHandle } from './strip';
import { Hills, many, Strips } from './marks';

/** One month: a dot for each session of a day. */
const Month = memo(function Month({ month, evsIn, day, out, place, choose }: { month: number; evsIn: (from: number, to: number) => GridEv[]; /** The chosen day, when it is in these weeks. */ day: number | null; out: boolean; place?: string; choose: MutableRefObject<(d: number) => void>; /** Drawn again when the day changes. */ today: number }) {
  const { from, to, days } = span('month', month), off = useContext(OffDay), named = useDayName(), m = new Date(month).getMonth();
  const byDay = new Map<number, GridEv[]>();
  for (const e of evsIn(from, to)) { const d = startOfDay(e.o.start); byDay.set(d, [...(byDay.get(d) ?? []), e]); }
  return (
    <div className="ttb-pm-days" data-month={month} data-swiped="" style={place === undefined ? undefined : { left: place }} role="group" aria-label="Choose a day" {...(out ? ({ inert: '' } as object) : {})}>
      {days.map((d) => {
        const its = (byDay.get(d) ?? []).sort((a, b) => a.o.start - b.o.start), n = its.length;
        return (
          <button key={d} type="button" data-day={d} aria-pressed={day !== null && sameDay(d, day)} aria-current={isToday(d) ? 'date' : undefined} className={(new Date(d).getMonth() !== m ? 'out' : '') + (isToday(d) ? ' today' : '') + (off(d) ? ' is-off' : named(d) ? ' is-public' : '')} onClick={() => choose.current(d)}
            aria-label={`${said(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${named(d) ? `${named(d)}, ` : ''}${many(n)}`}>
            <span className="ttb-num">{new Date(d).getDate()}</span>
            <Strips of={its} />
          </button>
        );
      })}
    </div>
  );
});

const rowsOf = (month: number) => span('month', month).days.length / 7;
const CELL = 50; // px a row is tall (--cell)
/** The months on a phone, side by side, and what the chosen day has under them. A session held for a moment is lifted out of
    that list and put on another day, at the same time. */
export function PhoneMonth({ day, evsIn, picked, handle, frame, starts, passes, rests, onSelect, onPick, onMove }: {
  /** The day whose sessions show. */ day: number; evsIn: (from: number, to: number) => GridEv[]; picked: string | null; handle: MutableRefObject<StripHandle | null>; frame: RefObject<HTMLElement>;
  starts: () => void; /** It passes this month. */ passes: (month: number) => void; rests: (month: number) => void;
  onSelect: (d: number) => void; onPick: (ev: GridEv, at: Anchor) => void; onMove: (ev: GridEv, start: number) => void;
}) {
  const [origin] = useState(() => monthStart(day)), monthAt = (i: number) => addMonths(origin, i);
  const [drawn, setDrawn] = useState({ a: -1, b: 1, at: 0 });
  const box = useRef<HTMLDivElement>(null), rail = useRef<HTMLDivElement>(null), list = useRef<HTMLElement>(null), base = useRef(0);
  const swipes = byTouch();
  /** How much lower the list is than where the month that rests has it: between two months, in between. */
  const known = useRef(new Map<number, number>()), rows = (n: number) => { const had = known.current.get(n) ?? rowsOf(monthAt(n)); known.current.set(n, had); return had; };
  const lower = (at: number) => { const i = Math.floor(at); return at === base.current || beside() ? 0 : (rows(i) + (rows(i + 1) - rows(i)) * (at - i) - rows(base.current)) * CELL; };
  const beside = () => window.innerWidth > window.innerHeight && window.innerHeight <= 500; // a phone on its side has them beside each other
  const moves = useStrip(swipes, {
    el: box,
    draw: (at) => [[rail.current, `${-at * 100}% 0`], [list.current, `0 ${lower(at)}px`]],
    wide: () => rail.current?.getBoundingClientRect().width ?? 0,
    throws: 120, most: 1, longest: T.pane * 2, near: 2,
    need: (first, last) => setDrawn((d) => (first >= d.a && last <= d.b ? d : { ...d, a: first - 1, b: last + 1 })),
    starts: () => { frame.current?.setAttribute('data-moving', ''); starts(); },
    passes: (at) => passes(monthAt(Math.round(at))),
    rests: (at) => { frame.current?.removeAttribute('data-moving'); setDrawn({ at, a: at - 1, b: at + 1 }); rests(monthAt(at)); },
  });
  const goTo = (t: number) => moves.to(monthDiff(origin, t));
  useLayoutEffect(() => { handle.current = { to: goTo, step: (n) => moves.to(moves.goal() + n) }; return () => { handle.current = null; }; });
  // The month that rests gives the height, and the list is where it belongs again, in the same picture.
  useLayoutEffect(() => { base.current = drawn.at; moves.paint(); }, [drawn.at, moves]);
  const choose = useRef<(d: number) => void>(() => {});
  choose.current = (d) => { onSelect(d); if (monthDiff(origin, d) !== moves.goal()) goTo(d); };
  useEffect(() => { list.current?.scrollTo({ top: 0 }); }, [day]);

  const today = startOfDay(Date.now()), its = evsIn(...weeks(day)).filter((e) => startOfDay(e.o.start) === startOfDay(day)).sort((a, b) => a.o.start - b.o.start);
  const lift = (e: React.PointerEvent<HTMLElement>, ev: GridEv) => {
    if (e.pointerType !== 'touch' || !ev.edit) return;
    const at = minutesOf(ev.o.start), from = startOfDay(ev.o.start), when = (d: number) => `${said(d, { weekday: 'short', day: 'numeric', month: 'short' })}, ${clock(atMinutes(d, at))}`;
    const { card, say } = liftCard(ev, when(from)), dayOf = (el: HTMLElement | null) => (el ? Number(el.dataset.day) : null);
    let was: HTMLElement | null = null;
    const mark = (el: HTMLElement | null) => { if (el === was) return; was?.removeAttribute('data-over'); el?.setAttribute('data-over', ''); was = el; };
    carry(e, {
      hold: LIFT, card, menu: heldMenu(e.currentTarget),
      onto: (x, y) => document.elementsFromPoint(x, y).map((el) => el.closest<HTMLElement>('[data-day]')).find(Boolean) ?? null,
      move: (place) => { mark(place); say(when(dayOf(place) ?? from)); },
      drop: (place) => { const d = dayOf(place); mark(null); if (d != null && d !== from) onMove(ev, atMinutes(d, at)); },
    });
  };
  return (
    <div className="ttb-pm" data-strip="" data-swiped="" ref={(el) => { (box as MutableRefObject<HTMLDivElement | null>).current = el; mayCarry(el); }}>
      <div className="ttb-pm-month">
        <div className="ttb-pm-wk" aria-hidden="true">{span('month', day).days.slice(0, 7).map((d) => <span key={d}>{said(d, { weekday: 'narrow' })}</span>)}</div>
        <div className="ttb-pm-win" style={{ ['--rows' as string]: rows(drawn.at) }}>
          <div className="ttb-rail" data-swiped="" ref={rail}>
            {Array.from({ length: drawn.b - drawn.a + 1 }, (_, i) => drawn.a + i).map((i) => {
              const month = monthAt(i), { from, to } = span('month', month);
              return <Month key={month} month={month} evsIn={evsIn} day={day >= from && day < to ? day : null} out={i !== drawn.at} place={`${i * 100}%`} choose={choose} today={today} />;
            })}
          </div>
        </div>
      </div>
      <section ref={list} className="ttb-pm-list" data-swiped="" aria-label={longDay(day)}>
        <h3>{longDay(day)}<OffName day={day} /></h3>
        {its.length ? its.map((ev) => <SessionRow key={ev.key} ev={ev} picked={picked === ev.key} onPick={onPick} onDown={(e) => lift(e, ev)} />) : <p className="ttb-none"><b>Nothing on this day</b><span>Add a class or a meeting with + Add.</span><Hills /></p>}
      </section>
    </div>
  );
}
const weeks = (day: number): [number, number] => { const { from, to } = span('month', day); return [from, to]; };
