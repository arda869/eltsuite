import { said } from '../../lib/said';
import { memo, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MutableRefObject, type RefObject } from 'react';
import type { Occurrence } from '../../lib/sessions';
import { byTouch, carry, mayCarry, pinch } from '../../lib/touch';
import { UiIcon } from '../../components/UiIcon';
import type { Anchor } from './Pop';
import { addDays, atMinutes, clock, clockRange, dayDiff, hourLabel, isToday, lengthText, minutesOf, mondayOf, snap, snapDown, SNAP, startOfDay } from './dates';
import { buzz, within } from '../../lib/buzz';
import { OffName, useDayName } from './OffDays';
import { PublicDays } from './publicDays';
import { heldMenu, LIFT, liftCard } from './liftCard';
import { useStrip, type StripHandle } from './strip';
import { lessMotion, T } from '../../lib/motion';
import { Hills, NoLesson, paperOf } from './marks';

// The Day and Week views: hours down the side, a column a day. Drag across empty time to add a
// session over it; drag a session to move it, or its lower edge to make it longer or shorter.
// Everything snaps to 15 minutes and shows where it will land while you drag. With a finger, a session
// held for a moment is lifted and moved; held still, it opens its menu.
// On a touch screen the days are one strip without an end (strip.ts): a few more than are seen are drawn, each side.

export const HOUR = 48; // px an hour is tall, until two fingers make it taller or shorter
export const HOURS_FROM = 32, HOURS_TO = 112;
export const hourFits = (px: number) => Math.max(HOURS_FROM, Math.min(HOURS_TO, px));
const LEAST = 20, LEAST_PHONE = 28; // px: the shortest a session is drawn, so its name can be read and clicked
/** Days drawn ready on each side, and how a flick goes: one day at a time in Day, several where several are seen. */
const READY: Record<number, number> = { 1: 2, 3: 3, 7: 4 };
const EDGE_OF = 30, EDGE_WAIT = 600; // px from the side where what is carried waits, and for how many ms, before the days move on
const LEAN = 4; // px a pointer moves before a press becomes a drag

export type GridEv = { o: Occurrence; title: string; lesson?: string; color: string; sub: string; where: string; online: boolean; deep?: string; /** What is on now, or comes next, and when: “In 40 minutes” (a phone). */ soon?: string; /** No lesson chosen for it yet (a phone). */ bare?: boolean; edit: boolean; key: string; /** It is cancelled. */ off?: boolean };
type Drag =
  | { kind: 'create'; day: number; a: number; b: number; moved: boolean }
  | { kind: 'move'; ev: GridEv; dd: number; dm: number; moved: boolean; finger?: boolean }
  | { kind: 'resize'; ev: GridEv; mins: number; moved: boolean };

/** What a touch screen needs for days without an end. */
export type DayStrip = { /** The sessions of any days. */ evsIn: (from: number, to: number) => GridEv[]; handle: MutableRefObject<StripHandle | null>; frame: RefObject<HTMLElement>; starts: () => void; /** It passes this day, at the left. */ passes: (day: number) => void; rests: (day: number) => void; /** The look on a phone; and it is told whether the present hour can be seen. */ look: boolean; nowSeen: (seen: boolean) => void };
export function TimeGrid({
  days,
  evs,
  pending,
  hold,
  picked,
  dir,
  onCreate,
  onEmptyMenu,
  onPick,
  onChange,
  onDay,
  reveal,
  hour = HOUR,
  onHour,
  strip,
}: {
  strip?: DayStrip;
  days: number[];
  evs: GridEv[];
  pending: { start: number; end: number; title?: string } | null;
  hold: { key: string; start: number; mins: number } | null;
  picked: string | null;
  dir: number;
  onCreate: (start: number, end: number, at: Anchor) => void;
  onEmptyMenu: (e: React.MouseEvent, start: number, end: number, at: Anchor) => void;
  onPick: (ev: GridEv, at: Anchor) => void;
  onChange: (ev: GridEv, start: number, mins: number) => void;
  onDay: (day: number) => void;
  reveal?: number | null;
  hour?: number;
  onHour?: (px: number) => void;
}) {
  const PX = hour / 60;
  const scroll = useRef<HTMLDivElement | null>(null);
  const cols = useRef(new Map<number, HTMLDivElement>());
  const see = days.length, [origin] = useState(days[0]), ready = READY[see] ?? 3;
  // The days drawn, counted from the first one there was: with no strip, the ones that are seen.
  const [drawn, setDrawn] = useState({ a: -ready, b: see - 1 + ready, at: 0 });
  const grid = useRef<HTMLDivElement>(null), win = useRef<HTMLDivElement>(null), rails = useRef<(HTMLDivElement | null)[]>([]);
  const carried = useRef<number | null>(null); // the day something was taken from: it stays there as long as the finger has it
  const dayAt = (i: number) => addDays(origin, i);
  const stripOn = !!strip;
  const moves = useStrip(stripOn, {
    el: grid,
    draw: (at) => rails.current.map((el) => [el, `${(-at * 100) / see}% 0`]),
    wide: () => (win.current?.getBoundingClientRect().width ?? 0) / see,
    throws: see === 1 ? 180 : 320, most: see === 1 ? 3 : 2 * see + 1, longest: see === 1 ? T.pane * 2 : T.pane * 3.5, near: Math.max(3, 2 * see),
    need: (first, last) => setDrawn((d) => (first - 1 >= d.a && last + see <= d.b ? d : { ...d, a: first - ready, b: last + see - 1 + ready })),
    starts: () => { strip!.frame.current?.setAttribute('data-moving', ''); strip!.starts(); },
    passes: (at) => { strip!.passes(dayAt(Math.round(at))); label(Math.round(at)); },
    rests: (at) => { arrives(at); if (at === drawn.at) strip!.frame.current?.removeAttribute('data-moving'); setDrawn((d) => (d.at === at && d.a === at - ready && d.b === at + see - 1 + ready ? d : { at, a: at - ready, b: at + see - 1 + ready })); strip!.rests(dayAt(at)); },
  });
  useLayoutEffect(() => { if (strip) strip.handle.current = { to: (t) => moves.to(dayDiff(origin, t)), step: (n) => moves.to(moves.goal() + n), start: () => rollTo(nowTop()) }; return () => { if (strip) strip.handle.current = null; }; });
  // What was said about the days that were left is gone once the page has the new ones.
  useEffect(() => { strip?.frame.current?.removeAttribute('data-moving'); }, [drawn.at, days[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  // A phone. Days that aren't today start at their first session, or at the usual time; today is at the present hour. So nothing
  // of a morning is out of sight above without a sign, and coming back to today is coming back to now.
  const look = !!strip?.look, nowMark = useRef<HTMLSpanElement>(null);
  const has = (at: number) => { const n = dayDiff(dayAt(at), startOfDay(Date.now())); return n >= 0 && n < see; };
  const nowTop = () => Math.max(0, (minutesOf(Date.now()) / 60) * hour - (scroll.current?.clientHeight ?? 0) * 0.3);
  const firstTop = (at: number) => { const d = dayAt(at), its = strip!.evsIn(d, addDays(d, see)).filter((e) => e.o.start >= d); return Math.max(0, (Math.min(...its.map((e) => minutesOf(e.o.start) / 60), its.length ? 24 : 8) - 0.5) * hour); };
  const rollTo = (top: number) => scroll.current?.scrollTo({ top, behavior: lessMotion(scroll.current) ? 'auto' : 'smooth' });
  const arrives = (at: number) => {
    label(at);
    if (!look || at === drawn.at || carried.current !== null || !scroll.current) return;
    if (has(at)) { if (!has(drawn.at)) rollTo(nowTop()); } else if (firstTop(at) < scroll.current.scrollTop) rollTo(firstTop(at));
  };
  /** The present time is beside the hours while today is in sight. */
  const label = (at: number) => { if (nowMark.current) nowMark.current.hidden = !has(at); };
  useEffect(() => {
    const el = scroll.current;
    if (!look || !el) return;
    let frame = 0;
    const seen = () => { frame = 0; const y = (minutesOf(Date.now()) / 60) * hour; strip!.nowSeen(y > el.scrollTop && y < el.scrollTop + el.clientHeight); };
    const moved = () => { frame ||= requestAnimationFrame(seen); };
    seen(); el.addEventListener('scroll', moved, { passive: true });
    return () => { cancelAnimationFrame(frame); el.removeEventListener('scroll', moved); };
  }, [look, hour]); // eslint-disable-line react-hooks/exhaustive-deps
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const eat = useRef(false); // the click after a drag is not a click
  const [over, setOver] = useState<{ day: number; a: number } | null>(null); // the empty time under the mouse
  const [sbw, setSbw] = useState(0);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 30000);
    return () => window.clearInterval(t);
  }, []);
  // The header lines up with the columns under it, whatever the scrollbar.
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSbw(el.offsetWidth - el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Open at the morning, or near now if it is later, or at the first session if it is earlier.
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el) return;
    if (look) { el.scrollTop = has(0) ? nowTop() : firstTop(0); return; }
    const first = Math.min(...evs.map((e) => minutesOf(e.o.start) / 60), 8);
    const now = days.some(isToday) ? new Date().getHours() : 0;
    const view = el.clientHeight / hour;
    const h = now && now > first + view - 2 ? now - 2 : first - 0.5;
    el.scrollTop = Math.max(0, h * hour);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Two fingers make the hours taller or shorter, about the time between them. From the buttons: about the middle.
  const keep = useRef<{ mins: number; y: number } | null>(null), exact = useRef(hour), was = useRef(hour);
  if (Math.round(exact.current) !== hour) exact.current = hour;
  const size = useRef({ hour, onHour });
  size.current = { hour, onHour };
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el || was.current === hour) return;
    const at = keep.current ?? { mins: (el.scrollTop + el.clientHeight / 2) / (was.current / 60), y: el.clientHeight / 2 };
    was.current = hour; keep.current = null;
    el.scrollTop = at.mins * PX - at.y;
  }, [hour, PX]);
  useEffect(() => {
    const el = scroll.current;
    if (!el || !byTouch()) return;
    return pinch(el, {
      may: () => !!size.current.onHour,
      move: ({ scale, y, dy }) => {
        const top = el.getBoundingClientRect().top, now = size.current.hour;
        exact.current = within(exact.current, exact.current * scale, HOURS_FROM, HOURS_TO);
        const next = Math.round(exact.current);
        if (next === now) { el.scrollTop -= dy; return; }
        keep.current = { mins: (el.scrollTop + y - dy - top) / (now / 60), y: y - top };
        size.current.onHour!(next);
      },
    });
  }, []);

  // A session just added out of sight: the hours scroll to it.
  useEffect(() => {
    const el = scroll.current;
    if (!el || !reveal) return;
    const y = minutesOf(reveal) * PX;
    if (y < el.scrollTop || y > el.scrollTop + el.clientHeight - hour) el.scrollTo({ top: Math.max(0, y - hour), behavior: 'smooth' });
  }, [reveal]);
  const set = (d: Drag | null) => ((dragRef.current = d), setDrag(d));
  /** The day under this point, or the nearest one that is seen. */
  const colAt = (x: number) => {
    const r = win.current?.getBoundingClientRect(), at = r ? Math.max(r.left + 1, Math.min(r.right - 1, x)) : x;
    let best = days[0], left = -Infinity;
    for (const [d, c] of cols.current) { const l = c.getBoundingClientRect().left; if (at >= l && l > left) (best = d, left = l); }
    return best;
  };
  const minsAt = (day: number, y: number) => {
    const c = cols.current.get(day);
    return c ? Math.max(0, Math.min(1440, (y - c.getBoundingClientRect().top) / PX)) : 0;
  };
  const anchorFor = (day: number, a: number, b: number): Anchor => {
    const r = cols.current.get(day)!.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top + a * PX, bottom: r.top + b * PX };
  };
  // Near the top or bottom while dragging, the hours scroll along.
  const edge = useRef<{ y: number; raf: number } | null>(null);
  const roll = () => {
    const el = scroll.current;
    const e = edge.current;
    if (!el || !e) return;
    const r = el.getBoundingClientRect();
    const v = e.y < r.top + 36 ? -10 : e.y > r.bottom - 36 ? 10 : 0;
    if (v) el.scrollTop += v;
    e.raf = requestAnimationFrame(roll);
  };

  const begin = (e: React.PointerEvent, d: Drag, col: number) => {
    if (e.button !== 0) return;
    const touch = e.pointerType === 'touch';
    const x0 = e.clientX;
    const y0 = e.clientY;
    const m0 = minsAt(col, y0);
    set(touch ? null : d);
    if (!touch) edge.current = { y: y0, raf: requestAnimationFrame(roll) };
    let last = d, went = touch && !!strip?.frame.current?.hasAttribute('data-moving'); // a finger that has been somewhere, or that stopped the days, adds nothing
    const move = (ev: PointerEvent) => {
      if (touch) { went ||= Math.abs(ev.clientX - x0) > 8 || Math.abs(ev.clientY - y0) > 8; return; }
      if (edge.current) edge.current.y = ev.clientY;
      const far = Math.abs(ev.clientX - x0) > LEAN || Math.abs(ev.clientY - y0) > LEAN;
      if (!last.moved && !far) return;
      const c = last.kind === 'create' || last.kind === 'resize' ? col : colAt(ev.clientX);
      const m = minsAt(c, ev.clientY);
      if (last.kind === 'create') last = { ...last, b: m, moved: true };
      else if (last.kind === 'move') last = { ...last, dd: dayDiff(col, c), dm: snap(m - m0), moved: true };
      else {
        const st = minutesOf(last.ev.o.start);
        last = { ...last, mins: Math.max(SNAP, Math.min(1440 - st, snap(m) - st)), moved: true };
      }
      set(last);
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('contextmenu', cancel, true);
      if (edge.current) cancelAnimationFrame(edge.current.raf), (edge.current = null);
      set(null);
      if (touch && (went || Math.abs(ev.clientX - x0) > 8 || Math.abs(ev.clientY - y0) > 8)) return;
      if (last.kind === 'create') {
        const a = snapDown(Math.min(last.a, last.moved ? last.b : last.a));
        const b = last.moved ? Math.max(a + SNAP, snapDown(Math.max(last.a, last.b)) + SNAP) : Math.min(1440, a + 60);
        onCreate(atMinutes(col, a), atMinutes(col, b), anchorFor(col, a, b));
        return;
      }
      if (!last.moved) return;
      eat.current = true;
      window.setTimeout(() => (eat.current = false), 0);
      const o = last.ev.o;
      if (last.kind === 'move') {
        const start = startOf(last);
        if (start !== o.start) onChange(last.ev, start, Math.round((o.end - o.start) / 60000));
      } else if (last.mins !== Math.round((o.end - o.start) / 60000)) onChange(last.ev, o.start, last.mins);
    };
    const cancel = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('contextmenu', cancel, true);
      if (edge.current) cancelAnimationFrame(edge.current.raf), (edge.current = null);
      set(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    // A long press opened a menu: lifting the finger adds nothing.
    if (touch) window.addEventListener('contextmenu', cancel, { once: true, capture: true });
  };

  // Where a session that is moved would start.
  const startOf = (d: Extract<Drag, { kind: 'move' }>) => atMinutes(addDays(startOfDay(d.ev.o.start), d.dd), Math.max(0, Math.min(1440 - SNAP, minutesOf(d.ev.o.start) + d.dm)));
  const lift = (e: React.PointerEvent<HTMLElement>, ev: GridEv, col: number) => {
    const el = e.currentTarget, box = scroll.current!, o = ev.o, long = o.end - o.start, m0 = minsAt(col, e.clientY);
    const when = (start: number) => `${see > 1 || startOfDay(start) !== startOfDay(o.start) ? said(start, { weekday: 'short' }) + ', ' : ''}${clockRange(start, start + long)}`;
    const { card, say } = liftCard(ev, when(o.start));
    let start = o.start, at = { x: e.clientX, y: e.clientY }, wait = 0, side = 0, again = 0;
    const look = (place: boolean) => {
      const c = colAt(at.x), d = { kind: 'move' as const, ev, dd: dayDiff(col, c), dm: snap(minsAt(c, at.y) - m0), moved: true, finger: true }, now = place ? startOf(d) : o.start;
      const had = dragRef.current;
      if (!place) { if (had) set(null); } else if (had?.kind !== 'move' || had.dd !== d.dd || had.dm !== d.dm) set(d);
      if (now === start) return;
      start = now;
      say(when(now));
      buzz('tick');
    };
    // At the side it waits a little, and the days move on by one; still there, by one more.
    const along = (to: number) => {
      if (to === side) return;
      side = to; window.clearTimeout(wait);
      if (!to) return;
      const on = () => { strip!.handle.current?.step(to); again = window.setTimeout(() => look(true), T.pane * 1.6); wait = window.setTimeout(on, EDGE_WAIT + T.pane); };
      wait = window.setTimeout(on, EDGE_WAIT);
    };
    const over = () => { along(0); window.clearTimeout(again); carried.current = null; window.removeEventListener('pointerup', over); window.removeEventListener('pointercancel', over); };
    carried.current = col;
    window.addEventListener('pointerup', over); window.addEventListener('pointercancel', over);
    carry(e, {
      hold: LIFT,
      card,
      rise: Math.min(120, Math.max(14, e.clientY - el.getBoundingClientRect().top + 10)), // above the place it would take
      menu: heldMenu(el),
      onto: (x, y) => { const r = box.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? box : null; },
      move: (place, x, y) => {
        at = { x, y };
        look(!!place);
        if (!strip) return;
        const r = win.current!.getBoundingClientRect();
        along(!place ? 0 : x > r.right - EDGE_OF ? 1 : x < r.left + EDGE_OF / 2 ? -1 : 0);
      },
      drop: (place) => { if (place && again) look(true); over(); set(null); if (place && start !== o.start) onChange(ev, start, Math.round(long / 60000)); },
    });
  };

  // While "This one, or every week?" is asked, the session waits where it was dropped.
  const shown = strip ? Array.from({ length: drawn.b - drawn.a + 1 }, (_, i) => dayAt(drawn.a + i)) : days;
  if (carried.current !== null && !shown.includes(carried.current)) shown.push(carried.current);
  const all = strip ? [...new Map([...new Set(shown.map(mondayOf))].flatMap((w) => strip.evsIn(w, addDays(w, 7))).map((e) => [e.key, e])).values()] : evs;
  const placed = hold ? all.map((e) => (e.key === hold.key ? { ...e, o: { ...e.o, start: hold.start, end: hold.start + hold.mins * 60000 } } : e)) : all;
  const byDay = new Map<number, GridEv[]>(shown.map((d) => [d, []]));
  for (const e of placed) for (let d = startOfDay(e.o.start), one = true; one || d < e.o.end; d = addDays(d, 1), one = false) byDay.get(d)?.push(e); // and what goes on past midnight
  // The same list as before when nothing in it has changed: then that day isn't drawn again.
  const lists = useRef(new Map<number, GridEv[]>());
  for (const [d, l] of byDay) { const had = lists.current.get(d); if (had && had.length === l.length && had.every((e, i) => e === l[i])) byDay.set(d, had); }
  lists.current = byDay;
  const cs = { gridTemplateColumns: strip ? '56px minmax(0, 1fr)' : `56px repeat(${days.length}, minmax(0, 1fr))` };
  const now = Date.now(), minute = Math.floor(now / 60000);
  const ghost = drag?.kind === 'create' ? { day: drag.day, a: snapDown(Math.min(drag.a, drag.moved ? drag.b : drag.a)), b: drag.moved ? Math.max(snapDown(Math.min(drag.a, drag.b)) + SNAP, snapDown(Math.max(drag.a, drag.b)) + SNAP) : snapDown(drag.a) + 60 } : null;
  const wait = !ghost && pending ? { day: startOfDay(pending.start), a: minutesOf(pending.start), b: minutesOf(pending.start) + (pending.end - pending.start) / 60000 } : null;
  const moving = drag?.kind === 'move' && drag.moved ? drag : null, sizing = drag?.kind === 'resize' && drag.moved ? drag : null;
  const landsOn = moving && addDays(startOfDay(moving.ev.o.start), moving.dd);
  // What a day does is always what it does now, without drawing it again.
  const acts = useRef<Acts>(null!);
  acts.current = { PX, minsAt, anchorFor, begin, lift, setOver: (o) => setOver((was) => (was?.day === o?.day && was?.a === o?.a ? was : o)), still: () => !dragRef.current, pick: (ev, at) => { if (!eat.current) onPick(ev, at); }, onEmptyMenu, onDay };
  const put = (d: number) => (strip ? { width: `${100 / see}%`, left: `${(dayDiff(origin, d) * 100) / see}%` } : undefined);
  // Out of sight it can't be reached or read. Not the day something is carried from: its finger is still on it.
  const out = (d: number) => !!strip && (dayDiff(origin, d) < drawn.at || dayDiff(origin, d) >= drawn.at + see) && carried.current !== d;
  const heads = shown.map((d) => <DayHead key={d} d={d} today={isToday(d)} past={d < startOfDay(now)} dir={strip ? undefined : dir} left={put(d)?.left} width={put(d)?.width} out={out(d)} acts={acts} />);
  const columns = shown.map((d) => {
    const list = byDay.get(d)!, g = ghost?.day === d ? ghost : wait?.day === d ? wait : null, has = (key?: string | null) => (key && list.some((e) => e.key === key) ? key : null);
    return <DayCol key={d} d={d} list={list} hour={hour} minute={minute} today={isToday(d)} dir={strip ? undefined : dir} left={put(d)?.left} width={put(d)?.width} out={out(d)} acts={acts}
      cols={cols} see={look ? see : 0} picked={has(picked)} lifted={has(moving?.ev.key)} landing={landsOn === d ? moving : null} sizing={sizing && has(sizing.ev.key) ? sizing : null} a={g?.a} b={g?.b} title={(!ghost && pending?.title) || ''} over={over?.day === d && !drag && !pending && !picked ? over.a : null} />;
  });
  return (
    <div ref={grid} className={'ttb-grid' + (drag?.moved ? ' dragging' : '')} data-cols={days.length} data-strip={strip ? '' : undefined} data-swiped={strip ? '' : undefined}>
      <div className="ttb-heads" style={{ ...cs, paddingRight: sbw }}>
        <span className="ttb-tz" />
        {strip ? <div className="ttb-win"><div className="ttb-rail" data-swiped="" ref={(el) => (rails.current[1] = el)}>{heads}</div></div> : heads}
      </div>
      <div className="ttb-scroll" data-swiped={strip ? '' : undefined} ref={(el) => { scroll.current = el; mayCarry(el); }} tabIndex={0} role="region" aria-label="Calendar times">
        <div className="ttb-body" style={{ ...cs, height: 24 * hour, ['--hour' as string]: `${hour}px` }}>
          <div className="ttb-hours" aria-hidden="true">
            {Array.from({ length: 23 }, (_, i) => (
              <span key={i} className={look && has(drawn.at) && Math.abs((i + 1) * hour - (minutesOf(now) / 60) * hour) < 18 ? 'is-near' : undefined} style={{ top: (i + 1) * hour }}>
                {hourLabel(i + 1)}
              </span>
            ))}
            {look && <span ref={nowMark} className="ttb-now-at" hidden={!has(drawn.at)} style={{ top: (minutesOf(now) / 60) * hour }}>{clock(now)}</span>}
          </div>
          {strip ? <div className="ttb-win" ref={win}><div className="ttb-rail" data-swiped="" ref={(el) => (rails.current[0] = el)}>{columns}</div></div> : columns}
        </div>
      </div>
    </div>
  );
}

type Acts = {
  PX: number;
  minsAt: (day: number, y: number) => number;
  anchorFor: (day: number, a: number, b: number) => Anchor;
  begin: (e: React.PointerEvent, d: Drag, day: number) => void;
  lift: (e: React.PointerEvent<HTMLElement>, ev: GridEv, day: number) => void;
  setOver: (o: { day: number; a: number } | null) => void;
  /** Nothing is being dragged. */ still: () => boolean;
  pick: (ev: GridEv, at: Anchor) => void;
  onEmptyMenu: (e: React.MouseEvent, start: number, end: number, at: Anchor) => void;
  onDay: (day: number) => void;
};
type OfDay = { d: number; today: boolean; dir?: number; left?: CSSProperties['left']; width?: CSSProperties['width']; out: boolean; acts: MutableRefObject<Acts> };
const placeOf = ({ left, width }: OfDay): CSSProperties | undefined => (left === undefined ? undefined : { left, width });
const inert = (out: boolean) => (out ? ({ inert: '' } as object) : {}); // React 18 knows it only as an attribute

/** A day's name and number over its column. */
const DayHead = memo(function DayHead({ past, ...o }: OfDay & { past: boolean }) {
  const { d, today, dir, out, acts } = o, named = useDayName()(d), pub = useContext(PublicDays);
  return (
    <button type="button" data-dir={dir} {...inert(out)} style={placeOf(o)} className={'ttb-head-day' + (dir === undefined ? '' : ' ttb-slide') + (today ? ' today' : '') + (past ? ' past' : '')} onClick={(e) => ((e.target as HTMLElement).closest('[data-public]') ? pub.open(d) : acts.current.onDay(d))} aria-label={`${said(d, { weekday: 'long', day: 'numeric', month: 'long' })}${named && `, ${named}`}, open the day`}>
      <b>{said(d, { weekday: 'short' })}</b>
      <i>{new Date(d).getDate()}</i>
      <OffName day={d} inside />
    </button>
  );
});

/** A day, with its sessions. */
const DayCol = memo(function DayCol({ see, list, hour, minute, cols, picked, lifted, landing, sizing, a, b, title, over, ...o }: OfDay & {
  /** A phone: how many days are side by side. */ see: number; list: GridEv[]; hour: number; /** Now: what is over, and the line. */ minute: number; cols: MutableRefObject<Map<number, HTMLDivElement>>; picked: string | null; lifted: string | null;
  landing: Extract<Drag, { kind: 'move' }> | null; sizing: Extract<Drag, { kind: 'resize' }> | null; /** From and to, in minutes: what is being added. */ a?: number; b?: number; title: string; /** The empty time under the mouse. */ over: number | null;
}) {
  const { d, today, dir, out, acts } = o, PX = hour / 60, now = minute * 60000, least = see ? LEAST_PHONE : LEAST, [l, w] = see === 7 ? [1, 3] : see === 3 ? [2, 4] : [4, 16];
  return (
    <div
      data-day={d}
      ref={(el) => void (el ? cols.current.set(d, el) : cols.current.delete(d))}
      data-dir={dir}
      data-swiped=""
      {...inert(out)}
      style={placeOf(o)}
      className={'ttb-col' + (dir === undefined ? '' : ' ttb-slide') + (today ? ' today' : '')}
      onPointerMove={(e) => acts.current.setOver(e.pointerType === 'mouse' && acts.current.still() && !(e.target as HTMLElement).closest('.ttb-ev') ? { day: d, a: snapDown(acts.current.minsAt(d, e.clientY)) } : null)}
      onPointerLeave={() => acts.current.setOver(null)}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest('.ttb-ev')) return;
        const a = snapDown(acts.current.minsAt(d, e.clientY)), b = Math.min(1440, a + 60);
        e.currentTarget.dataset.called = `${said(d, { weekday: 'short', day: 'numeric', month: 'short' })}, ${clock(atMinutes(d, a))}`;
        acts.current.onEmptyMenu(e, atMinutes(d, a), atMinutes(d, b), acts.current.anchorFor(d, a, b));
      }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('.ttb-ev')) return;
        if (e.pointerType !== 'touch') e.preventDefault();
        const m = acts.current.minsAt(d, e.clientY);
        acts.current.begin(e, { kind: 'create', day: d, a: m, b: m, moved: false }, d);
      }}
    >
      {lanes(list, PX, least).map(({ ev, lane, of }) => {
        const o = ev.o;
        const resizing = sizing?.ev.key === ev.key ? sizing : null;
        const on = o.start < d; // the rest of one that began the day before
        const mins = on ? (o.end >= addDays(d, 1) ? 1440 : minutesOf(o.end)) : resizing ? resizing.mins : (Math.min(o.end, addDays(d, 1)) - o.start) / 60000;
        const st = on ? 0 : minutesOf(o.start);
        const style = { top: st * PX, height: Math.max(least, mins * PX - 2), ...(see ? { left: `calc((100% - ${w}px) * ${lane / of} + ${l}px)`, width: `calc((100% - ${w}px) / ${of} - ${lane < of - 1 ? (see === 1 ? 4 : 2) : 0}px)`, ...paperOf(ev) } : { left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - ${of > 1 ? 3 : 8}px)`, ['--ev' as string]: ev.color }) } as CSSProperties;
        return <Block key={ev.key} ev={ev} tall={see ? Math.max(least, mins * PX - 2) : 0} narrow={see === 7} half={of > 1} on={on} style={style} mins={mins} start={o.start} cls={(lifted === ev.key ? ' lifted' : '') + (resizing ? ' sizing' : '') + (picked === ev.key ? ' picked' : '') + (o.end < now ? ' past' : '')} onDown={(e, kind) => ev.edit && (e.pointerType === 'touch' ? acts.current.lift(e, ev, d) : acts.current.begin(e, kind === 'resize' ? { kind, ev, mins: Math.round((o.end - o.start) / 60000), moved: false } : { kind: 'move', ev, dd: 0, dm: 0, moved: false }, d))} onClick={(el) => acts.current.pick(ev, el)} />;
      })}
      {landing && (() => {
        const o = landing.ev.o;
        const mins = (o.end - o.start) / 60000;
        const st = Math.max(0, Math.min(1440 - SNAP, minutesOf(o.start) + landing.dm));
        const start = atMinutes(d, st);
        return <Block ev={landing.ev} preview style={{ top: st * PX, height: Math.max(least, Math.min(mins, 1440 - st) * PX - 2), left: see ? l : '2px', width: `calc(100% - ${see ? w : 8}px)`, ['--ev' as string]: landing.ev.color } as CSSProperties} mins={mins} start={start} cls={' landing' + (landing.finger ? ' by-finger' : '')} />;
      })()}
      {over !== null && (
        <div className="ttb-slot" style={{ top: over * PX, height: Math.min(60, 1440 - over) * PX - 2 }} aria-hidden="true">
          <UiIcon name="plus" size={14} /> Add
        </div>
      )}
      {a !== undefined && b !== undefined && (
        <div className="ttb-ghost" style={{ top: a * PX, height: Math.max(least, (b - a) * PX - 2) }}>
          <b>{title || '(No title)'}</b>
          <span>{clockRange(atMinutes(d, a), atMinutes(d, b))}</span>
        </div>
      )}
      {today && <span className="ttb-now" style={{ top: minutesOf(now) * PX }} aria-hidden="true" />}
    </div>
  );
});

function Block({ ev, tall = 0, narrow = false, half = false, style, mins, start, cls, preview, on, onDown, onClick }: { ev: GridEv; /** A phone: how high it is drawn, in px. What fits is shown. */ tall?: number; /** In a week: the name and the time. */ narrow?: boolean; /** Beside another one. */ half?: boolean; style: CSSProperties; mins: number; start: number; cls: string; preview?: boolean; on?: boolean; onDown?: (e: React.PointerEvent<HTMLElement>, kind: 'move' | 'resize') => void; onClick?: (at: Anchor) => void }) {
  const o = ev.o;
  const short = tall ? tall < 36 : mins <= 35, tight = tall ? (tall < 36 ? ' tight' : tall < 50 ? ' snug' : '') : mins <= 20 ? ' tight' : '';
  const end = start + mins * 60000;
  const when = clockRange(start, preview || cls.includes('sizing') ? end : o.end);
  const time = on ? `Until ${clock(o.end)}` : clock(start);
  const label = `${ev.soon && !preview ? `${ev.soon}: ` : ''}${ev.title}, ${said(start, { weekday: 'long', day: 'numeric', month: 'long' })}, ${when}, ${ev.where}${ev.sub ? ', ' + ev.sub : ''}${ev.bare && ev.sub !== 'No lesson yet' ? ', no lesson yet' : ''}`;
  const body = tall ? (
    <>
      {ev.deep && <Hills />}
      {short ? <span className="ttb-ev-line"><b>{ev.title}</b>{narrow ? '' : `, ${time}`}</span> : (
        <>
          <b>{ev.title}</b>
          {narrow ? <span className="ttb-ev-wk">{time}</span> : <span>{[time, ev.soon ?? ev.lesson ?? ev.where].join(' · ')}</span>}
          {tall >= 68 && !narrow && <span>{ev.soon ? (ev.online && ev.sub) || ev.where : ev.lesson ? ev.where : ev.sub}</span>}
        </>
      )}
      {(ev.bare || (ev.online && !short)) && !(narrow && half) && <span className="ttb-ev-i">{ev.bare && <NoLesson />}{ev.online && !short && <UiIcon name="video" size={16} />}</span>}
    </>
  ) : (
    <>
      {short ? (
        <span className="ttb-ev-line">
          <b>{ev.title}</b>, {time}
        </span>
      ) : (
        <>
          <b>{ev.title}</b>
          <span>{preview ? `${when} · ${lengthText(Math.round(mins))}` : `${time} · ${(mins < 75 && ev.lesson) || ev.where}` /* an hour has room for one of them */}</span>
          {mins >= 75 && ev.sub && <span>{ev.sub}</span>}
        </>
      )}
      {ev.online && !short && <UiIcon name="video" size={12} />}
    </>
  );
  if (preview) {
    return (
      <div className={'ttb-ev' + cls + tight + (ev.online && !short ? ' ic' : '')} style={style} aria-hidden="true">
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      className={'ttb-ev' + cls + tight + (ev.deep ? ' deep' : '') + (ev.off ? ' off' : '') + (o.s.id.startsWith('i:') ? ' lone' : '') + (ev.edit ? ' can' : '') + (ev.online && !short ? ' ic' : '')}
      style={ev.deep ? ({ ...style, ['--evd' as string]: ev.deep } as CSSProperties) : style}
      data-occ={ev.key}
      data-called={`${ev.title}, ${clock(o.start)}`}
      aria-label={label}
      onPointerDown={(e) => onDown?.(e, 'move')}
      onClick={(e) => onClick?.(e.currentTarget.getBoundingClientRect())}
    >
      {body}
      {cls.includes('sizing') && <span className="ttb-ev-len">{lengthText(Math.round(mins))}</span>}
      {ev.edit && !on && !o.s.id.startsWith('i:') && (
        <span
          className="ttb-ev-grip"
          aria-hidden="true"
          onPointerDown={(e) => {
            if (e.pointerType === 'touch') return; // a finger moves it, wherever it is held
            e.stopPropagation();
            onDown?.(e, 'resize');
          }}
        />
      )}
    </button>
  );
}

// Sessions at the same time sit side by side. A very short one ends where it is drawn to end.
function lanes(list: GridEv[], px: number, least: number) {
  const drawnEnd = (o: Occurrence) => Math.max(o.end, o.start + ((least + 2) / px) * 60000);
  const sorted = [...list].sort((a, b) => a.o.start - b.o.start || drawnEnd(b.o) - drawnEnd(a.o));
  const out: { ev: GridEv; lane: number; of: number }[] = [];
  let cluster: { ev: GridEv; lane: number; of: number }[] = [];
  let ends: number[] = [];
  let clusterEnd = 0;
  const flush = () => {
    const n = Math.max(1, ends.length);
    cluster.forEach((x) => (x.of = n));
    out.push(...cluster);
    cluster = [];
    ends = [];
  };
  for (const ev of sorted) {
    if (ev.o.start >= clusterEnd && cluster.length) flush();
    let lane = ends.findIndex((e) => e <= ev.o.start);
    if (lane < 0) lane = ends.length;
    ends[lane] = drawnEnd(ev.o);
    cluster.push({ ev, lane, of: 1 });
    clusterEnd = Math.max(clusterEnd, drawnEnd(ev.o));
  }
  flush();
  return out;
}
