import type { Engine, Room } from '../three/open';
import { fonts, inksOf, Sheet } from './sheet';

// Draws a world of the simple look on a 2D canvas, behind the same interface as the 3D ones (three/open.ts): the size, when
// to draw at all, and the colours of the page. Nothing here needs graphics hardware, and nothing large is fetched.

export type FlatWorld = { tick: (dt: number, now: number) => void; shape?: () => void; dispose?: () => void };
export type Paper = Room & { /** The white sheet the frame stands on (shape.ts). */ sheet?: { x: number; y: number; w: number; h: number; r: number } };

export async function openFlat<A extends { calm: boolean }, W extends FlatWorld>(canvas: HTMLCanvasElement, make: (sheet: Sheet<A>) => W, api: A, room: Paper, now: () => number): Promise<Engine<W>> {
  await fonts();
  const g = canvas.getContext('2d'); if (!g) throw new Error('No canvas');
  const s = new Sheet<A>(g, api), root = canvas.parentElement ?? canvas, upright = (r: Paper) => r.frame.h > r.frame.w;
  let at = room, box = { ...room.frame }, ratio = 1, sized = false, on = false, gone = false, raf = 0, last = 0;
  const frame = (tall: boolean) => { s.tall = tall; s.w = tall ? 750 : 1000; s.h = tall ? 1000 : 750; };
  const inks = () => { s.c = inksOf(root); };
  frame(upright(room)); inks();
  const world = make(s);
  // The theme, or the class's colour, can change while a game is open.
  const watch = new MutationObserver(() => { inks(); if (!on && !gone) draw(0); }); watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style', 'class'] });
  const draw = (dt: number) => {
    const { w, h } = at, k = box.w / s.w, p = at.sheet;
    s.px = 1 / k; s.all = { l: ((p?.x ?? 0) - box.x) / k, t: ((p?.y ?? 0) - box.y) / k, r: ((p ? p.x + p.w : w) - box.x) / k, b: ((p ? p.y + p.h : h) - box.y) / k };
    g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, h); g.save();
    if (p) { g.beginPath(); g.roundRect(p.x, p.y, p.w, p.h, p.r); g.fillStyle = s.c.paper; g.fill(); g.save(); g.clip(); }
    g.translate(box.x, box.y); g.scale(k, k); world.tick(dt, now());
    if (p) { g.restore(); g.beginPath(); g.roundRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1, p.r); g.strokeStyle = s.c.hair; g.lineWidth = 1; g.setLineDash([]); g.stroke(); }
    g.restore();
  };
  const size = () => { ratio = Math.min(window.devicePixelRatio || 1, 2); canvas.width = Math.round(at.w * ratio); canvas.height = Math.round(at.h * ratio); };
  const setRoom = (r: Paper) => {
    if (r.w < 2 || r.h < 2 || r.frame.w < 2) return;
    const turned = upright(r) !== s.tall, same = sized && !turned && r.w === at.w && r.h === at.h; at = r;
    if (turned) { frame(upright(r)); world.shape?.(); }
    if (same) { if (!on || api.calm) box = { ...r.frame }; return; }
    box = { ...r.frame }; sized = true; size();
  };
  const step = (ms: number) => {
    if (!on || gone) return;
    raf = requestAnimationFrame(step);
    const gap = Math.min(last ? (ms - last) / 1000 : 0.016, 0.1); last = ms;
    // The frame goes to its place in a moment when only that changes (answers opened under it).
    const k = 1 - Math.exp(-gap * 9); for (const x of ['x', 'y', 'w', 'h'] as const) box[x] = Math.abs(at.frame[x] - box[x]) < 0.5 ? at.frame[x] : box[x] + (at.frame[x] - box[x]) * k;
    draw(gap);
  };
  setRoom(room);
  return {
    world,
    resize: (r) => { if (gone) return; setRoom(r); if (!on) draw(0); },
    run: (v) => { if (v === on || gone) return; on = v; last = 0; cancelAnimationFrame(raf); if (on) { inks(); raf = requestAnimationFrame(step); } },
    dispose: () => { gone = true; on = false; cancelAnimationFrame(raf); watch.disconnect(); world.dispose?.(); canvas.width = canvas.height = 1; },
  };
}
