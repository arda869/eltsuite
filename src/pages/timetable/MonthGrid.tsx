import { said } from '../../lib/said';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Anchor } from './Pop';
import type { GridEv } from './TimeGrid';
import { carry, mayCarry } from '../../lib/touch';
import { OffName, useDayName } from './OffDays';
import { heldMenu, LIFT, liftCard } from './liftCard';
import { addDays, atMinutes, clock, isToday, minutesOf, startOfDay } from './dates';

// The Month view: six weeks at most, each day with its sessions as short lines. A session can
// be dragged to another day and keeps its time; a click on empty space adds one that day.
// With a finger, a session held for a moment is lifted and moved; held still, it opens its menu.

const ROW = 22;

export function MonthGrid({ days, month, evs: raw, hold, picked, dir, onDay, onCreate, onEmptyMenu, onPick, onMore, onMove }: { days: number[]; month: number; evs: GridEv[]; hold: { key: string; start: number; mins: number } | null; picked: string | null; dir: number; onDay: (d: number) => void; onCreate: (day: number, at: Anchor) => void; onEmptyMenu: (e: React.MouseEvent, day: number, at: Anchor) => void; onPick: (ev: GridEv, at: Anchor) => void; onMore: (day: number, list: GridEv[], at: Anchor) => void; onMove: (ev: GridEv, start: number) => void }) {
  const evs = hold ? raw.map((e) => (e.key === hold.key ? { ...e, o: { ...e.o, start: hold.start, end: hold.start + hold.mins * 60000 } } : e)) : raw;
  const first = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(3);
  const [drag, setDrag] = useState<{ ev: GridEv; day: number | null } | null>(null);
  const eat = useRef(false);
  useLayoutEffect(() => {
    const el = first.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFit(Math.max(1, Math.floor((el.clientHeight - 30) / ROW))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [month, days.length]); // another month has other days: the one that was measured is gone
  const m = new Date(month).getMonth(), named = useDayName();
  const lift = (e: React.PointerEvent<HTMLElement>, ev: GridEv) => {
    const at = minutesOf(ev.o.start), from = startOfDay(ev.o.start), when = (day: number) => `${said(day, { weekday: 'short', day: 'numeric', month: 'short' })}, ${clock(atMinutes(day, at))}`;
    const { card, say } = liftCard(ev, when(from)), dayOf = (el: HTMLElement | null) => (el ? Number(el.dataset.day) : null);
    carry(e, {
      hold: LIFT,
      card,
      menu: heldMenu(e.currentTarget),
      // Its menu may still be closing over the days.
      onto: (x, y) => document.elementsFromPoint(x, y).map((el) => el.closest<HTMLElement>('[data-day]')).find(Boolean) ?? null,
      move: (place) => { const day = dayOf(place); setDrag((d) => (d?.ev === ev && d.day === day ? d : { ev, day })); say(when(day ?? from)); },
      drop: (place) => { const day = dayOf(place); setDrag(null); if (day != null && day !== from) onMove(ev, atMinutes(day, at)); },
    });
  };
  const begin = (e: React.PointerEvent<HTMLElement>, ev: GridEv) => {
    if (e.pointerType === 'touch' && ev.edit) return lift(e, ev);
    if (e.button !== 0 || e.pointerType === 'touch' || !ev.edit) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let cur: { ev: GridEv; day: number | null } | null = null;
    const move = (p: PointerEvent) => {
      if (!cur && Math.abs(p.clientX - x0) < 5 && Math.abs(p.clientY - y0) < 5) return;
      const cell = document.elementFromPoint(p.clientX, p.clientY)?.closest<HTMLElement>('[data-day]');
      cur = { ev, day: cell ? Number(cell.dataset.day) : null };
      setDrag(cur);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDrag(null);
      if (!cur) return;
      eat.current = true;
      window.setTimeout(() => (eat.current = false), 0);
      if (cur.day != null && cur.day !== startOfDay(ev.o.start)) onMove(ev, atMinutes(cur.day, minutesOf(ev.o.start)));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <div className={'ttb-month' + (drag ? ' dragging' : '')} ref={mayCarry}>
      <div className="ttb-month-wk" aria-hidden="true">
        {days.slice(0, 7).map((d) => (
          <span key={d}>{said(d, { weekday: 'short' })}</span>
        ))}
      </div>
      <div className="ttb-month-days ttb-slide" key={month} data-dir={dir} style={{ gridTemplateRows: `repeat(${days.length / 7}, minmax(0, 1fr))` }}>
        {days.map((d, i) => {
          const list = evs.filter((e) => startOfDay(e.o.start) === d).sort((a, b) => a.o.start - b.o.start);
          const room = named(d) ? Math.max(1, fit - 1) : fit; // a day's name takes a line
          const shown = list.length > room ? list.slice(0, room - 1) : list;
          const out = new Date(d).getMonth() !== m;
          return (
            <div
              key={d}
              ref={i === 0 ? first : undefined}
              data-day={d}
              className={'ttb-mday' + (out ? ' out' : '') + (isToday(d) ? ' today' : '') + (drag?.day === d ? ' drop' : '')}
              onClick={(e) => {
                if (eat.current || (e.target as HTMLElement).closest('button')) return;
                const r = e.currentTarget.getBoundingClientRect();
                onCreate(d, r);
              }}
              onContextMenu={(e) => !(e.target as HTMLElement).closest('button') && onEmptyMenu(e, d, e.currentTarget.getBoundingClientRect())}
            >
              <button type="button" className="ttb-mnum" onClick={() => onDay(d)} aria-label={said(d, { weekday: 'long', day: 'numeric', month: 'long' }) + ', open the day'}>
                {new Date(d).getDate() === 1 ? said(d, { day: 'numeric', month: 'short' }) : new Date(d).getDate()}
              </button>
              <OffName day={d} />
              {shown.map((ev) => (
                <button
                  key={ev.key}
                  type="button"
                  data-occ={ev.key}
                  data-called={`${ev.title}, ${clock(ev.o.start)}`}
                  className={'ttb-chip' + (picked === ev.key ? ' picked' : '') + (drag?.ev.key === ev.key ? ' lifted' : '') + (ev.o.end < Date.now() ? ' past' : '') + (ev.edit ? ' can' : '') + (ev.off ? ' off' : '')}
                  style={{ ['--ev' as string]: ev.color } as CSSProperties}
                  onPointerDown={(e) => begin(e, ev)}
                  onClick={(e) => !eat.current && onPick(ev, e.currentTarget.getBoundingClientRect())}
                  aria-label={`${ev.title}, ${clock(ev.o.start)}${ev.off ? ', ' + ev.where : ''}${ev.sub ? ', ' + ev.sub : ''}`}
                >
                  <i aria-hidden="true" />
                  <span className="ttb-chip-t">{clock(ev.o.start)}</span>
                  <b>{ev.title}</b>
                </button>
              ))}
              {list.length > shown.length && (
                <button type="button" className="ttb-more" onClick={(e) => onMore(d, list, e.currentTarget.getBoundingClientRect())}>
                  {list.length - shown.length} more
                </button>
              )}
              {drag?.day === d && startOfDay(drag.ev.o.start) !== d && (
                <span className="ttb-chip landing" style={{ ['--ev' as string]: drag.ev.color } as CSSProperties} aria-hidden="true">
                  <i />
                  <span className="ttb-chip-t">{clock(atMinutes(addDays(d, 0), minutesOf(drag.ev.o.start)))}</span>
                  <b>{drag.ev.title}</b>
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
