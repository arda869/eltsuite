import type { CSSProperties } from 'react';
import type { Anchor } from './Pop';
import type { GridEv } from './TimeGrid';
import { SessionRow } from './Schedule';
import { carry, mayCarry } from '../../lib/touch';
import { heldMenu, LIFT, liftCard } from './liftCard';
import { atMinutes, clock, isToday, longDay, minutesOf, sameDay, startOfDay } from './dates';

/** The month on a phone: a dot for each session, and what the chosen day has under it. A session held for a moment is
    lifted out of that list and put on another day, at the same time. */
export function PhoneMonth({ days, month, day, evs, picked, dir, onSelect, onPick, onMove }: { days: number[]; month: number; /** The day whose sessions show. */ day: number; evs: GridEv[]; picked: string | null; dir: number; onSelect: (d: number) => void; onPick: (ev: GridEv, at: Anchor) => void; onMove: (ev: GridEv, start: number) => void }) {
  const of = (d: number) => evs.filter((e) => startOfDay(e.o.start) === d).sort((a, b) => a.o.start - b.o.start);
  const m = new Date(month).getMonth(), list = of(startOfDay(day));
  const lift = (e: React.PointerEvent<HTMLElement>, ev: GridEv) => {
    if (e.pointerType !== 'touch' || !ev.edit) return;
    const at = minutesOf(ev.o.start), from = startOfDay(ev.o.start), when = (d: number) => `${new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${clock(atMinutes(d, at))}`;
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
    <div className="ttb-pm" ref={mayCarry}>
      <div className="ttb-pm-month">
        <div className="ttb-pm-wk" aria-hidden="true">{days.slice(0, 7).map((d) => <span key={d}>{new Date(d).toLocaleDateString('en-GB', { weekday: 'narrow' })}</span>)}</div>
        <div className="ttb-pm-days ttb-slide" key={month} data-dir={dir} role="group" aria-label="Choose a day">
          {days.map((d) => {
            const its = of(d), n = its.length;
            return (
              <button key={d} type="button" data-day={d} aria-pressed={sameDay(d, day)} aria-current={isToday(d) ? 'date' : undefined} className={(new Date(d).getMonth() !== m ? 'out' : '') + (isToday(d) ? ' today' : '')} onClick={() => onSelect(d)}
                aria-label={`${new Date(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, ${n ? `${n} ${n === 1 ? 'session' : 'sessions'}` : 'nothing on'}`}>
                <span>{new Date(d).getDate()}</span>
                <i aria-hidden="true">{its.slice(0, 3).map((e) => <b key={e.key} style={{ ['--ev' as string]: e.color } as CSSProperties} />)}{n > 3 && <em>+</em>}</i>
              </button>
            );
          })}
        </div>
      </div>
      <section className="ttb-pm-list" aria-label={longDay(day)}>
        <h3>{longDay(day)}</h3>
        {list.length ? list.map((ev) => <SessionRow key={ev.key} ev={ev} picked={picked === ev.key} onPick={onPick} onDown={(e) => lift(e, ev)} />) : <p>Nothing on this day. Add a class or a meeting with + Add.</p>}
      </section>
    </div>
  );
}
