import { said } from '../../lib/said';
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { onPhone, usePhone } from '../../lib/useMedia';
import { Hills, NoLesson, paperOf } from './marks';
import { OffName } from './OffDays';
import { UiIcon } from '../../components/UiIcon';
import type { Anchor } from './Pop';
import type { GridEv } from './TimeGrid';
import { addDays, addMonths, clock, clockRange, isToday, monthStart, sameDay, startOfDay } from './dates';

/** One session in a list: its time, its name and where it is. */
export function SessionRow({ ev, picked, onPick, onDown }: { ev: GridEv; picked: boolean; onPick: (ev: GridEv, at: Anchor) => void; onDown?: (e: React.PointerEvent<HTMLElement>) => void }) {
  if (onPhone()) {
    const past = ev.o.end < Date.now();
    return (
      <button type="button" data-occ={ev.key} data-called={`${ev.title}, ${clock(ev.o.start)}`} className={'ttb-srow' + (picked ? ' picked' : '') + (past ? ' past' : '') + (ev.off ? ' off' : '') + (ev.deep ? ' next' : '')} style={paperOf(ev)} onPointerDown={onDown} onClick={(e) => onPick(ev, e.currentTarget.getBoundingClientRect())}>
        {ev.deep && <Hills />}
        <span className="ttb-srow-t"><b>{clock(ev.o.start)}</b><span>{clock(ev.o.end)}</span></span>
        <span className="ttb-srow-n">
          <b>{ev.title}</b>
          <span className="hint">{(ev.off ? [ev.where, ev.sub] : [ev.soon, ev.sub === 'No lesson yet' || ev.sub === 'Meeting' ? '' : ev.sub, ev.where]).filter(Boolean).join(' · ')}</span>
        </span>
        <span className="ttb-srow-i">{ev.bare && <><NoLesson /><span className="ttb-sr">No lesson yet</span></>}{ev.online && <UiIcon name="video" size={18} />}</span>
      </button>
    );
  }
  return (
  <button type="button" data-occ={ev.key} data-called={`${ev.title}, ${clock(ev.o.start)}`} className={'ttb-srow' + (picked ? ' picked' : '') + (ev.o.end < Date.now() ? ' past' : '') + (ev.off ? ' off' : '')} style={{ ['--ev' as string]: ev.color } as CSSProperties} onPointerDown={onDown} onClick={(e) => onPick(ev, e.currentTarget.getBoundingClientRect())}>
    <i aria-hidden="true" />
    <span className="ttb-srow-t">{clockRange(ev.o.start, ev.o.end)}</span>
    <span className="ttb-srow-n">
      <b>{ev.title}</b>
      <span className="hint">{(ev.off ? [ev.where, ev.sub] : [ev.sub, ev.where]).filter(Boolean).join(' · ')}</span>
    </span>
    {ev.online && <UiIcon name="video" size={14} />}
  </button>
  );
}

// The Schedule view: the coming weeks as a list, a day at a time, today marked.
export function Schedule({ from, to, evs, picked, dir, onPick, onDay }: { from: number; to: number; evs: GridEv[]; picked: string | null; dir: number; onPick: (ev: GridEv, at: Anchor) => void; onDay: (d: number) => void }) {
  const byDay = new Map<number, GridEv[]>();
  [...evs].sort((a, b) => a.o.start - b.o.start).forEach((e) => byDay.set(startOfDay(e.o.start), [...(byDay.get(startOfDay(e.o.start)) ?? []), e]));
  const today = startOfDay(Date.now()), phone = usePhone();
  if (today >= from && today < to && !byDay.has(today)) byDay.set(today, []);
  const days = [...byDay.keys()].sort((a, b) => a - b);
  return (
    <div className="ttb-sched">
      <div className="ttb-sched-in ttb-slide" key={from} data-dir={dir}>
        {!evs.length && (
          <div className="ttb-empty">
            <UiIcon name="calendar" size={28} />
            <b>Nothing in these four weeks</b>
            <span className="hint">{phone ? 'Add a class or a meeting with + Add.' : 'Drag across the hours in the Day or Week view to add a class.'}</span>
          </div>
        )}
        {days.map((d, i) => <ScheduleDay key={d} d={d} list={byDay.get(d) ?? []} month={i === 0 || new Date(days[i - 1]).getMonth() !== new Date(d).getMonth()} today={isToday(d)} picked={picked} onPick={onPick} onDay={onDay} />)}
      </div>
    </div>
  );
}

function ScheduleDay({ d, list, month, today, picked, onPick, onDay }: { d: number; list: GridEv[]; /** The first of its month. */ month: boolean; today: boolean; picked: string | null; onPick: (ev: GridEv, at: Anchor) => void; onDay: (d: number) => void }) {
  return (
    <div data-sday={d}>
      {month && <h2 className="ttb-sched-m">{said(d, { month: 'long', year: 'numeric' })}</h2>}
      <section className={'ttb-sday' + (today ? ' today' : '')}>
        <button type="button" className="ttb-sday-d" onClick={() => onDay(d)} aria-label={said(d, { weekday: 'long', day: 'numeric', month: 'long' }) + ', open the day'}>
          <i>{new Date(d).getDate()}</i>
          <span>
            {said(d, { weekday: 'short' })}
            <span className="ttb-sday-mo"><br />{said(d, { month: 'short' })}</span>
          </span>
        </button>
        <div className="ttb-sday-l">
          <OffName day={d} />
          {!list.length && <span className="ttb-sday-none">{today ? 'Nothing today' : 'Nothing on this day'}</span>}
          {list.map((ev) => (
            <SessionRow key={ev.key} ev={ev} picked={picked === ev.key} onPick={onPick} />
          ))}
        </div>
      </section>
    </div>
  );
}
const sameList = (a: GridEv[], b: GridEv[]) => a.length === b.length && a.every((e, i) => e === b[i]);
// What a tap does is looked up when it is tapped, so a new one doesn't draw every day again.
const KeptDay = memo(ScheduleDay, (a, b) => a.d === b.d && a.month === b.month && a.today === b.today && sameList(a.list, b.list) && (a.picked === b.picked || ![...a.list].some((e) => e.key === a.picked || e.key === b.picked)));

const PART = 28, YEAR = 13; // days added at a time; and how many such parts are looked through for one with something in it
/** The Schedule on a touch screen: it goes on as far as there are sessions, down and up. Earlier days are put in above only
    while nothing moves, so what is being read stays where it is. */
export function EndlessSchedule({ empty, from, evsIn, picked, onPick, onDay, passes }: { /** What is there when nothing is on at all. */ empty?: ReactNode; from: number; evsIn: (from: number, to: number) => GridEv[]; picked: string | null; onPick: (ev: GridEv, at: Anchor) => void; onDay: (d: number) => void; /** This day is at the top. */ passes: (day: number) => void }) {
  const [parts, setParts] = useState({ a: -1, b: 1 }); // from `from`, in parts
  const box = useRef<HTMLDivElement>(null), later = useRef<HTMLDivElement>(null), tall = useRef<{ a: number; above: number } | null>(null), stands = useRef(0);
  const at = (n: number) => addDays(from, n * PART), part = (n: number) => evsIn(at(n), at(n + 1)).filter((e) => e.o.start >= at(n) && e.o.start < at(n + 1));
  const byDay = new Map<number, GridEv[]>();
  for (let n = parts.a; n < parts.b; n++) for (const e of part(n)) { const d = startOfDay(e.o.start), l = byDay.get(d); if (l) l.push(e); else byDay.set(d, [e]); }
  for (const l of byDay.values()) l.sort((a, b) => a.o.start - b.o.start);
  const none = !byDay.size, today = startOfDay(Date.now());
  if (!(none && empty) && today >= at(parts.a) && today < at(parts.b) && !byDay.has(today)) byDay.set(today, []);
  if (!none && !byDay.has(from)) byDay.set(from, []); // it begins at the day that was asked for
  const days = [...byDay.keys()].sort((a, b) => a - b);
  const now = useRef({ onPick, onDay, more: (_: 1 | -1) => {}, passes });
  const more = (way: 1 | -1) => {
    for (let i = 0; i < YEAR; i++) { const n = way > 0 ? parts.b + i : parts.a - 1 - i; if (part(n).length) return setParts((p) => (way > 0 ? { ...p, b: Math.max(p.b, n + 1) } : { ...p, a: Math.min(p.a, n) })); }
  };
  now.current = { onPick, onDay, more, passes };
  const pick = useRef((ev: GridEv, a: Anchor) => now.current.onPick(ev, a)).current, open = useRef((d: number) => now.current.onDay(d)).current;

  useLayoutEffect(() => {
    const el = box.current!, was = tall.current, above = () => later.current!.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop; // exact: whole pixels would move what is read
    later.current!.style.minHeight = none ? '' : `${el.clientHeight}px`; // the day it opens at can be at the top, however little comes after it
    // Until somebody has moved it, it stays where it opens, whatever comes in meanwhile.
    if (!was || Math.abs(el.scrollTop - stands.current) < 2) {
      el.scrollTop += later.current!.getBoundingClientRect().top - el.getBoundingClientRect().top - (onPhone() ? 16 : 0);
      // Today opens at what is on or next, with the one before it, faded, over it.
      const day = onPhone() && from === today ? el.querySelector(`[data-sday="${today}"]`) : null, row = day?.querySelector<HTMLElement>('.ttb-srow:not(.past)') ?? [...(day?.querySelectorAll<HTMLElement>('.ttb-srow') ?? [])].pop();
      const over = row?.previousElementSibling;
      if (over?.classList.contains('ttb-srow')) el.scrollTop += over.getBoundingClientRect().top - el.getBoundingClientRect().top - 16;
      stands.current = el.scrollTop;
    }
    else if (was.a !== parts.a) el.scrollTop += above() - was.above;
    tall.current = { a: parts.a, above: above() };
  });
  useEffect(() => {
    const el = box.current!;
    let frame = 0, rest = 0, held = false;
    const look = () => {
      frame = 0;
      if (el.scrollHeight - el.scrollTop - el.clientHeight < el.clientHeight * 2) now.current.more(1);
      const top = el.getBoundingClientRect().top + 24, first = [...el.querySelectorAll<HTMLElement>('[data-sday]')].find((d) => d.getBoundingClientRect().bottom > top);
      if (first) now.current.passes(Number(first.dataset.sday));
    };
    const still = () => { window.clearTimeout(rest); rest = window.setTimeout(() => { if (!held && el.scrollTop < el.clientHeight * 2) now.current.more(-1); }, 200); };
    const moved = () => { if (!frame) frame = requestAnimationFrame(look); still(); };
    const finger = (e: TouchEvent) => { held = e.touches.length > 0; if (!held) still(); };
    el.addEventListener('scroll', moved, { passive: true });
    for (const k of ['touchstart', 'touchend', 'touchcancel'] as const) el.addEventListener(k, finger, { passive: true });
    look(); still();
    return () => { cancelAnimationFrame(frame); window.clearTimeout(rest); el.removeEventListener('scroll', moved); for (const k of ['touchstart', 'touchend', 'touchcancel'] as const) el.removeEventListener(k, finger); };
  }, [parts, evsIn]);

  const row = (d: number, i: number) => <KeptDay key={d} d={d} list={byDay.get(d)!} month={i === 0 || new Date(days[i - 1]).getMonth() !== new Date(d).getMonth()} today={d === today} picked={picked} onPick={pick} onDay={open} />;
  const first = days.findIndex((d) => d >= from), cut = first < 0 ? days.length : first;
  return (
    <div className="ttb-sched is-endless" ref={box}>
      <div className="ttb-sched-in">{days.slice(0, cut).map((d, i) => row(d, i))}</div>
      <div className="ttb-sched-in" ref={later}>
        {none && (empty ?? (
          <div className="ttb-empty">
            <UiIcon name="calendar" size={28} />
            <b>Nothing in the calendar yet</b>
            <span className="hint">Add a class or a meeting with + Add.</span>
          </div>
        ))}
        {days.slice(cut).map((d, i) => row(d, cut + i))}
      </div>
    </div>
  );
}

// The small month on the left, to jump to any day. Days with something on have a dot.
export function MiniMonth({ anchor, from, to, busy, onPick }: { anchor: number; from: number; to: number; busy: (d: number) => boolean; onPick: (d: number) => void }) {
  const [shown, setShown] = useState(() => monthStart(anchor));
  const [seen, setSeen] = useState(anchor);
  if (seen !== anchor) {
    setSeen(anchor);
    if (monthStart(anchor) !== shown && !(anchor >= shown && anchor < addMonths(shown, 1))) setShown(monthStart(anchor));
  }
  const start = (() => {
    const d = new Date(shown);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.getTime();
  })();
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const m = new Date(shown).getMonth();
  return (
    <div className="ttb-mini">
      <div className="ttb-mini-h">
        <b>{said(shown, { month: 'long', year: 'numeric' })}</b>
        <span>
          <button type="button" className="ttb-mini-a" aria-label="The month before" onClick={() => setShown(addMonths(shown, -1))}>
            <UiIcon name="prev" size={14} />
          </button>
          <button type="button" className="ttb-mini-a" aria-label="The month after" onClick={() => setShown(addMonths(shown, 1))}>
            <UiIcon name="next" size={14} />
          </button>
        </span>
      </div>
      <div className="ttb-mini-g" role="group" aria-label="Choose a day">
        {cells.slice(0, 7).map((d) => (
          <span key={'h' + d} className="ttb-mini-w" aria-hidden="true">
            {said(d, { weekday: 'narrow' })}
          </span>
        ))}
        {cells.map((d) => {
          const band = !!to && d >= from && d < to;
          const dow = (new Date(d).getDay() + 6) % 7;
          return (
            <button key={d} type="button" className={'ttb-mini-d' + (new Date(d).getMonth() !== m ? ' out' : '') + (isToday(d) ? ' today' : '') + (band ? ' in' : '') + (band && (d === from || dow === 0) ? ' in-a' : '') + (band && (addDays(d, 1) >= to || dow === 6) ? ' in-b' : '') + (sameDay(d, anchor) ? ' picked' : '') + (busy(d) ? ' busy' : '')} onClick={() => onPick(d)} aria-label={said(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} aria-current={isToday(d) ? 'date' : undefined}>
              <span>{new Date(d).getDate()}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
