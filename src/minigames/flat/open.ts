import type { Engine, Room } from '../three/open';
import { APART, whenSeen } from '../seen';
import { fonts, Sheet } from './sheet';
import { bend, going, HELD, type Struck } from '../impact';
import { FLAT, Pace } from '../pace';
import { onGamePhone } from '../phone/phone';

// Draws a world of the simple look on a 2D canvas, behind the same interface as the 3D ones (three/open.ts): the size, and when
// to draw at all. Nothing here needs graphics hardware, and nothing large is fetched.

export type FlatWorld = { tick: (dt: number, now: number) => void; shape?: () => void; resize?: (r: Room) => void; dispose?: () => void };

export async function openFlat<A extends { calm: boolean }, W extends FlatWorld>(canvas: HTMLCanvasElement, make: (sheet: Sheet<A>) => W, api: A, room: Room, now: () => number, /** Laid out in the room's own pixels, as the card and grid games are, and not in a frame of 1000 by 750. */ own = false): Promise<Engine<W>> {
  await fonts();
  const g = canvas.getContext('2d', { alpha: false }); if (!g) throw new Error('No canvas');
  const s = new Sheet<A>(g, api), upright = (r: Room) => r.frame.h > r.frame.w;
  let at = room, box = { ...room.frame }, ratio = 1, sized = false, on = false, gone = false, raf = 0, last = 0, struck: Struck[] = [], held = 0;
  const frame = (r: Room) => { s.tall = upright(r); s.w = own ? r.w : s.tall ? 750 : 1000; s.h = own ? r.h : s.tall ? 1000 : 750; };
  frame(room);
  // A phone that can't keep up gets fewer dots, a step at a time (pace.ts).
  const pace = (window as { __miniQuality?: number }).__miniQuality === undefined && onGamePhone() ? new Pace(FLAT) : null;
  const size = () => { ratio = Math.min(window.devicePixelRatio || 1, pace?.step.ratio ?? 2); canvas.width = Math.round(at.w * ratio); canvas.height = Math.round(at.h * ratio); if (pace) canvas.dataset.step = String(pace.at); };
  const world = make(s);
  const draw = (dt: number, ms = performance.now()) => {
    const { w, h } = at, k = box.w / s.w;
    s.all = { l: -box.x / k, t: -box.y / k, r: (w - box.x) / k, b: (h - box.y) / k };
    // The pieces are cut for the size the frame comes to rest at, and only stretched on the way.
    struck = struck.length ? going(struck, [], ms) : struck;
    s.bends = struck.flatMap(({ hit, how, at: t, side }) => { const b = bend(how, (ms - t) / 1000, side); return b ? [{ ...b, x: hit.x * s.w, y: hit.y * s.h, w: hit.w * s.w, h: hit.h * s.h }] : []; });
    s.fresh((at.frame.w / s.w) * ratio);
    g.setTransform(ratio * k, 0, 0, ratio * k, ratio * box.x, ratio * box.y); g.imageSmoothingQuality = 'high'; world.tick(dt, now());
  };
  const setRoom = (r: Room) => {
    if (r.w < 2 || r.h < 2 || r.frame.w < 2) return;
    const turned = upright(r) !== s.tall, same = sized && !turned && r.w === at.w && r.h === at.h; at = r;
    if (turned || own) { frame(r); if (turned) world.shape?.(); } world.resize?.(r);
    if (same) { if (!on || api.calm) box = { ...r.frame }; return; }
    box = { ...r.frame }; sized = true; size();
  };
  const step = (ms: number) => {
    if (!on || gone) return;
    raf = requestAnimationFrame(step);
    if (last && ms - last < APART) return;
    if (ms < held) { last = ms; return; }
    const real = last ? (ms - last) / 1000 : 0.016, gap = Math.min(real, 0.1); last = ms;
    if (pace?.frame(real)) size();
    // The frame goes to its place in a moment when only that changes (answers opened under it).
    const k = 1 - Math.exp(-gap * 9); for (const x of ['x', 'y', 'w', 'h'] as const) box[x] = Math.abs(at.frame[x] - box[x]) < 0.5 ? at.frame[x] : box[x] + (at.frame[x] - box[x]) * k;
    draw(gap, ms);
  };
  // It runs when the game asks for it and somebody can see it.
  let asked = false, seenNow = true;
  const go = () => { const v = asked && seenNow; if (v === on || gone) return; on = v; last = 0; cancelAnimationFrame(raf); if (on) raf = requestAnimationFrame(step); };
  const unseen = whenSeen(canvas, (v) => { seenNow = v; go(); });
  setRoom(room);
  return {
    world,
    // A screen that is turned is drawn again at once, so what can be pressed is never where it was before.
    resize: (r) => { if (gone) return; const other = r.w !== at.w || r.h !== at.h; setRoom(r); if (!on || other) draw(0); },
    run: (v) => { asked = v; go(); },
    strike: (list) => { const ms = performance.now(), long = Math.max(0, ...list.map((x) => HELD[x.how] ?? 0)); struck = going(struck, list, ms); if (long && on) { draw(0, ms); held = ms + long * 1000; struck.forEach((x) => { x.at += long * 1000; }); } },
    dispose: () => { gone = true; on = false; unseen(); cancelAnimationFrame(raf); world.dispose?.(); canvas.width = canvas.height = 1; },
  };
}
