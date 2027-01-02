import { keyed } from '../minigames/together';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { zoomOf } from '../lib/zoom';
import './dominoes.css';

// Dominoes that feel like the real game, in the ELT Suite look. The line of tiles lies on a felt
// table and snakes round corners to fit the screen: a tile at a corner stands on its end, and the next
// row runs back the other way, so the halves that match always touch. Your tiles wait in a tray.
// Pick one up (it lifts and tilts as you move it), bring it near an open end (the end glows and pulls
// it in), and let go: it flies into place. A tile that doesn't fit shakes and goes back to your tray.

export type DominoFace = { a: ReactNode; b: ReactNode; label: string };
type Slot = { x: number; y: number; v: boolean; flip: boolean };

const G = 8; // the gap between tiles (px)
// Tile length and thickness: smaller on a phone.
export const tileSize = (width: number) => (width < 480 ? { L: 168, T: 78 } : { L: 196, T: 86 });

/** Where each place on the table is: a start slot, the tiles, and an end slot, along a snake. */
export function snake(count: number, width: number, L = 196, T = 86): { slots: Slot[]; height: number; wide: number } {
  const per = Math.max(1, Math.floor((width - T - 2 * G) / (L + G)));
  const slots: Slot[] = [];
  let x = 0, y = 0, dir = 1, inRow = 0;
  for (let i = 0; i < count; i++) {
    if (inRow < per) {
      slots.push({ x: dir > 0 ? x : x - L, y, v: false, flip: dir < 0 });
      x += dir * (L + G); inRow++;
    } else {
      // The corner: a tile on its end, then the row turns back.
      const cx = dir > 0 ? x : x - T;
      slots.push({ x: cx, y, v: true, flip: false });
      y += L - T; dir = -dir; x = dir > 0 ? cx + T + G : cx - G; inRow = 0;
    }
  }
  const minX = Math.min(0, ...slots.map((s) => s.x));
  slots.forEach((s) => { s.x -= minX; });
  const height = slots.reduce((h, s) => Math.max(h, s.y + (s.v ? L : T)), T);
  return { slots, height, wide: slots.reduce((w, s) => Math.max(w, s.x + (s.v ? T : L)), 0) };
}

/** The line for a table this wide, with tiles `k` times their size. A line long enough to turn at both sides needs a corner
 *  at the left too: the tiles are made a little smaller until it is all on the table. */
export function layLine(count: number, width: number, k = 1) {
  const base = tileSize(width);
  let L = Math.round(base.L * k), T = Math.round(base.T * k), laid = snake(count, Math.max(L + T + 2 * G, width), L, T);
  // A table that isn't shown has no width yet (less than none without its edges): there is nothing to fit the tiles to.
  for (let n = 0; n < 12 && width > 0 && laid.wide > width; n++) {
    const less = Math.min(0.97, width / laid.wide); L = Math.floor(L * less); T = Math.floor(T * less);
    laid = snake(count, Math.max(L + T + 2 * G, width), L, T);
  }
  return { L, T, ...laid };
}

function Tile({ face, v = false, flip = false, className = '', ...rest }: { face: DominoFace; v?: boolean; flip?: boolean; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={`dm-tile ${v ? 'is-v' : ''} ${flip ? 'is-flip' : ''} ${className}`} aria-label={face.label}>
      <span className="dm-half" data-fit-words="">{flip ? face.b : face.a}</span>
      <i className="dm-bar" aria-hidden="true"><b /></i>
      <span className="dm-half" data-fit-words="">{flip ? face.a : face.b}</span>
    </div>
  );
}

type Drag = { id: string; x: number; y: number; dx: number; dy: number; tilt: number; over: 'start' | 'end' | null };

export function DominoTable({ line, hand, faceOf, canPlace, onPlace, error, title, status, empty = 'All your tiles are on the table.' }: {
  line: string[]; hand: string[]; faceOf: (id: string) => DominoFace | null; canPlace: boolean;
  onPlace: (id: string, end: 'start' | 'end') => void; error?: string; title: ReactNode; status?: ReactNode; empty?: string;
}) {
  const table = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720), [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const el = table.current; if (!el) return;
    // In a frame that fits the activity (FitBox), the room's height counts too: 0 where the page scrolls.
    const view = el.closest<HTMLElement>('.fb-view');
    const measure = () => { setWidth(el.clientWidth - 32); setRoom(view?.parentElement?.classList.contains('fb-on') ? view.clientHeight : 0); };
    const ro = new ResizeObserver(measure);
    ro.observe(el); if (view) ro.observe(view); measure();
    return () => ro.disconnect();
  }, []);
  // In a short room the tiles are made smaller (down to two thirds; on a narrow table, where they are small already, to four fifths) before the table is too tall for it.
  const laid = (k: number) => layLine(line.length + 2, width, k);
  const tall = (t: { L: number; T: number; height: number }) => 35 + t.height + 32 + 14 + 38 + Math.max(1, Math.ceil((hand.length * (t.L + 14)) / Math.max(1, width))) * (t.T + 12) + 44;
  let fitted = laid(1);
  if (room) for (const k of width < 480 ? [0.9, 0.8] : [0.9, 0.8, 0.72, 0.65]) { if (tall(fitted) <= room) break; fitted = laid(k); }
  const { L, T, slots, height } = fitted;
  const startSlot = slots[0], endSlot = slots[slots.length - 1];
  const [drag, setDrag] = useState<Drag | null>(null);
  const [pending, setPending] = useState<{ id: string; end: 'start' | 'end'; at: number } | null>(null);
  const [shaking, setShaking] = useState('');
  const [picked, setPicked] = useState('');
  const floating = useRef<HTMLDivElement>(null);
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // A placed tile arrives in the line: the pending ghost gives way. If it doesn't arrive, it goes back.
  useEffect(() => { if (pending && line.includes(pending.id)) setPending(null); }, [line, pending]);
  useEffect(() => {
    if (!pending) return;
    const t = window.setTimeout(() => { setShaking(pending.id); setPending(null); window.setTimeout(() => setShaking(''), 600); }, 2200);
    return () => window.clearTimeout(t);
  }, [pending]);
  useEffect(() => { if (error && pending) { setShaking(pending.id); setPending(null); window.setTimeout(() => setShaking(''), 600); } }, [error]); // eslint-disable-line react-hooks/exhaustive-deps

  // Where an open end is on screen, to pull a dragged tile in when it comes close.
  const zoneRect = (slot: Slot) => {
    const r = table.current?.querySelector('.dm-felt')?.getBoundingClientRect();
    if (!r) return null;
    const w = slot.v ? T : L, h = slot.v ? L : T;
    const z = zoomOf(table.current);
    return { x: r.left + (16 + slot.x + w / 2) * z, y: r.top + (16 + slot.y + h / 2) * z };
  };
  const nearest = (x: number, y: number): 'start' | 'end' | null => {
    let best: 'start' | 'end' | null = null, dist = 150;
    for (const [end, slot] of [['start', startSlot], ['end', endSlot]] as const) {
      const c = zoneRect(slot); if (!c) continue;
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < dist) { dist = d; best = end; }
    }
    return best;
  };
  // With the keyboard: picked up, the end of the line has the keyboard; Escape puts the tile back.
  // In the same step as the tile is picked up, not a moment later: on a slow computer the next keys would still go to the tile, and Enter would put it back.
  const toLine = useRef(false);
  const take = (id: string) => { if (!canPlace) return; const on = picked !== id; toLine.current = on; setPicked(on ? id : ''); };
  useLayoutEffect(() => { if (!toLine.current) return; toLine.current = false; if (picked) table.current?.querySelector<HTMLElement>('.dm-end:not(:disabled)')?.focus({ preventScroll: true }); }, [picked]);
  const back = (e: ReactKeyboardEvent) => { if (e.key !== 'Escape' || !picked) return; e.preventDefault(); e.stopPropagation(); const at = hand.indexOf(picked); setPicked(''); table.current?.querySelectorAll<HTMLElement>('.dm-in-hand')[at]?.focus({ preventScroll: true }); };
  const place = (id: string, end: 'start' | 'end') => {
    setPending({ id, end, at: Date.now() }); setPicked('');
    onPlace(id, end);
  };
  const down = (id: string) => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canPlace || e.button > 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY };
    let moved = false, last = e.clientX;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 6) return;
      moved = true;
      const tilt = Math.max(-12, Math.min(12, (ev.clientX - last) * .9)); last = ev.clientX;
      setDrag({ id, x: ev.clientX, y: ev.clientY, dx: start.x - r.left, dy: start.y - r.top, tilt, over: nearest(ev.clientX, ev.clientY) });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (!moved) { setPicked((p) => (p === id ? '' : id)); return; }
      const end = nearest(ev.clientX, ev.clientY);
      // The tile flies on from where you let it go, not from the tray.
      const fr = floating.current?.querySelector('.dm-tile')?.getBoundingClientRect();
      if (fr) rects.current.set(id, fr);
      setDrag(null);
      if (end) place(id, end);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  // Every tile glides from where it was to where it is now: from the tray to the table, and along the
  // snake when the line grows at the start.
  const rects = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const els = [...(table.current?.querySelectorAll<HTMLElement>('[data-flip]') ?? [])];
    const next = new Map<string, DOMRect>();
    for (const el of els) {
      const key = el.dataset.flip!, r = el.getBoundingClientRect(), was = rects.current.get(key) ?? (drag?.id === key ? null : undefined);
      next.set(key, r);
      if (was && !reduce && (Math.abs(was.left - r.left) > 1 || Math.abs(was.top - r.top) > 1)) {
        el.animate([{ transform: `translate(${(was.left - r.left) / zoomOf(el)}px, ${(was.top - r.top) / zoomOf(el)}px) rotate(${(was.width > was.height) === (r.width > r.height) ? 0 : 90}deg)`, boxShadow: '0 18px 30px rgba(30,24,18,.3)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.25,1.12)' });
      }
    }
    for (const [k, r] of rects.current) if (!next.has(k)) next.set(k, r);
    rects.current = next;
  });
  const ghostFace = pending ? faceOf(pending.id) : null;
  const target = drag?.over ?? null;
  return (
    <div className="dm" ref={table} onKeyDown={back} style={{ ['--dm-l' as string]: `${L}px`, ['--dm-t' as string]: `${T}px` }}>
      <div className="dm-head">{title}{status}</div>
      <div className="dm-felt" data-keys="" style={{ height: height + 32 }} aria-label="The line of tiles on the table">
        {line.map((id, n) => {
          const f = faceOf(id); const slot = slots[n + 1];
          return f ? <Tile key={id} data-flip={id} face={f} v={slot.v} flip={slot.flip} className="dm-on-table" style={{ left: 16 + slot.x, top: 16 + slot.y }} /> : null;
        })}
        {(['start', 'end'] as const).map((end) => {
          const slot = end === 'start' ? startSlot : endSlot;
          const hot = target === end || (picked && canPlace);
          const isPending = pending?.end === end;
          return isPending && ghostFace
            ? <Tile key={end} data-flip={pending!.id} face={ghostFace} v={slot.v} flip={slot.flip} className="dm-on-table dm-arriving" style={{ left: 16 + slot.x, top: 16 + slot.y }} />
            : <button key={end} type="button" className={`dm-end ${slot.v ? 'is-v' : ''} ${hot ? 'hot' : ''} ${target === end ? 'pull' : ''}`} style={{ left: 16 + slot.x, top: 16 + slot.y }} disabled={!canPlace || !picked} onClick={() => picked && place(picked, end)} aria-label={end === 'start' ? 'Put your tile at the start of the line' : 'Put your tile at the end of the line'}><span>{end === 'start' ? 'Start' : 'End'}</span></button>;
        })}
      </div>
      <div className="dm-tray" data-keys="" aria-label="Your tiles">
        {hand.length ? hand.map((id, i) => {
          const f = faceOf(id); if (!f) return null;
          const hidden = pending?.id === id || drag?.id === id;
          return <Tile key={id} data-flip={hidden ? undefined : id} face={f} role="button" tabIndex={canPlace ? 0 : -1} aria-pressed={picked === id}
            className={`dm-in-hand ${picked === id ? 'picked' : ''} ${shaking === id ? 'shake' : ''} ${hidden ? 'hidden' : ''} ${canPlace ? 'can' : ''}`}
            style={{ ['--i' as string]: i, ['--n' as string]: hand.length }}
            onPointerDown={down(id)} onClick={(e) => { if (e.detail === 0) take(id); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); keyed(e.currentTarget); take(id); } }} />;
        }) : <p className="dm-empty">{empty}</p>}
      </div>
      {drag && (() => { const f = faceOf(drag.id); return f ? <div ref={floating} className="dm-floating" style={{ left: (drag.x - drag.dx) / zoomOf(table.current), top: (drag.y - drag.dy) / zoomOf(table.current), transform: reduce ? undefined : `rotate(${drag.tilt}deg) scale(1.06)` }}><Tile face={f} className={drag.over ? 'will-snap' : ''} /></div> : null; })()}
    </div>
  );
}
