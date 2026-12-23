import { useEffect, useRef, useState, type RefObject } from 'react';
import { onDisconnect, onValue, ref, remove, set } from 'firebase/database';
import { rtdb } from '../lib/firebase';
import type { Me } from './data';

// The teacher's pointer: a bright dot with a short tail that everyone on the page sees in the same place, whatever
// their screen or zoom. Nothing is written on the page. The places go out a few times a second, each with the way
// between them, and are cleared when the pointer is put away or the connection drops.
//   notebookPoint/{class}/{page}/{uid} = { n, w: name, p: 'x,y,ms;x,y,ms…' }   places on the page, and when
const EVERY = 125, STAYS = 2500, FADES = 400, TAIL = 380, MOST = 12;
type Spot = { x: number; y: number; at: number };
type Said = { n: number; w: string; p: string };
type Mark = { name: string; path: Spot[]; until: number };
type Off = { uid: string; name: string; x: number; y: number; turn: number };

export function Laser({ classId, pid, me, on, scroller, sheet, zoom, onDone }: {
  classId: string; pid: string; me: Me; on: boolean; scroller: RefObject<HTMLDivElement>; sheet: RefObject<HTMLDivElement>; zoom: number; onDone: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const marks = useRef(new Map<string, Mark>());
  const kick = useRef(() => {});
  const z = useRef(zoom);
  z.current = zoom;
  const [off, setOff] = useState<Off[]>([]); // pointing somewhere this screen isn't showing

  // ------------------------------------------------------------------ drawing
  useEffect(() => {
    let raf = 0, was = '';
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const draw = () => {
      raf = 0;
      const c = canvas.current, el = scroller.current, s = sheet.current;
      if (!c || !el || !s) return;
      const now = performance.now(), w = el.clientWidth, h = el.clientHeight, d = Math.min(2, window.devicePixelRatio || 1), k = z.current;
      if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); c.style.width = `${w}px`; c.style.height = `${h}px`; }
      const g = c.getContext('2d')!, away: Off[] = [];
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
      const at = (p: Spot) => [p.x * k - el.scrollLeft, p.y * k - el.scrollTop] as const;
      for (const [uid, m] of marks.current) {
        const left = m.until - now;
        if (left < -FADES) { marks.current.delete(uid); continue; }
        // Where they are now, a moment behind, so the way between two messages is smooth.
        const i = m.path.findIndex((p) => p.at > now), next = m.path[i], prev = m.path[i < 0 ? m.path.length - 1 : i - 1] ?? next;
        if (!prev) continue;
        const t = calm || !next || next === prev ? 0 : (now - prev.at) / Math.max(1, next.at - prev.at), head: Spot = next ? { x: prev.x + (next.x - prev.x) * t, y: prev.y + (next.y - prev.y) * t, at: now } : { ...prev, at: now };
        const [x, y] = at(head), alpha = left > 0 ? 1 : calm ? 0 : 1 + left / FADES;
        if (uid !== me.uid && left > 0 && (x < 0 || y < 0 || x > w || y > h)) {
          const ex = Math.max(16, Math.min(w - 16, x)), ey = Math.max(24, Math.min(h - 24, y));
          away.push({ uid, name: m.name, x: Math.round(ex), y: Math.round(ey), turn: Math.round((Math.atan2(y - ey, x - ex) * 180) / Math.PI) });
          continue;
        }
        g.globalAlpha = alpha;
        if (!calm) {
          drawTail(g, [...m.path.filter((p) => p.at <= now && now - p.at < TAIL), head].map(at), alpha);
        }
        const glow = g.createRadialGradient(x, y, 4, x, y, 26);
        glow.addColorStop(0, `${COLOUR}80`); glow.addColorStop(1, `${COLOUR}00`);
        g.fillStyle = glow; g.beginPath(); g.arc(x, y, 26, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill();
        g.fillStyle = COLOUR; g.beginPath(); g.arc(x, y, 7.5, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
      const sig = JSON.stringify(away);
      if (sig !== was) { was = sig; setOff(away); }
      if (marks.current.size) raf = requestAnimationFrame(draw);
    };
    kick.current = () => { if (!raf) raf = requestAnimationFrame(draw); };
    kick.current();
    return () => cancelAnimationFrame(raf);
  }, [pid, me.uid, scroller, sheet]);

  // ------------------------------------------------------------------ hearing the others
  useEffect(() => {
    let seen: Record<string, number> | null = null; // what was pointed at before this page opened is over
    const stop = onValue(ref(rtdb, `notebookPoint/${classId}/${pid}`), (s) => {
      const all = (s.val() ?? {}) as Record<string, Said>, first = !seen, now = performance.now();
      for (const uid of marks.current.keys()) if (uid !== me.uid && !all[uid]) marks.current.get(uid)!.until = Math.min(marks.current.get(uid)!.until, now);
      for (const [uid, v] of Object.entries(all)) {
        if (uid === me.uid || first || v.n === seen![uid]) continue;
        const spots = String(v.p).split(';').slice(0, MOST).map((q) => q.split(',').map(Number)).filter((q) => q.length === 3 && q.every(Number.isFinite));
        if (!spots.length) continue;
        const m = marks.current.get(uid), start = Math.max(now, m?.path.at(-1)?.at ?? 0);
        const path = [...(m?.path ?? []).filter((q) => now - q.at < TAIL * 2), ...spots.map(([x, y, ms]) => ({ x, y, at: Math.min(start, now + 250) + Math.min(EVERY * 2, ms) }))];
        marks.current.set(uid, { name: String(v.w ?? '').split(' ')[0], path, until: path.at(-1)!.at + STAYS });
      }
      seen = Object.fromEntries(Object.entries(all).map(([uid, v]) => [uid, v.n]));
      kick.current();
    }, () => {});
    return () => { stop(); marks.current.clear(); setOff([]); };
  }, [classId, pid, me.uid]);

  // ------------------------------------------------------------------ pointing
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const el = scroller.current, s = sheet.current;
    if (!on || !el || !s) return;
    const mine = ref(rtdb, `notebookPoint/${classId}/${pid}/${me.uid}`), gone = onDisconnect(mine);
    void gone.remove().catch(() => {});
    let wait: Spot[] = [], timer = 0, last = 0, n = Date.now();
    const send = () => {
      timer = 0;
      if (!wait.length) return;
      last = performance.now();
      const step = Math.max(1, Math.ceil(wait.length / MOST)), some = wait.filter((_, i) => (wait.length - 1 - i) % step === 0), t0 = wait[0].at;
      n = Math.max(n + 1, Date.now());
      void set(mine, { n, w: me.name.split(' ')[0].slice(0, 40), p: some.map((q) => `${Math.round(q.x)},${Math.round(q.y)},${Math.round(q.at - t0)}`).join(';') }).catch(() => {});
      wait = [];
    };
    const move = (e: PointerEvent) => {
      const r = s.getBoundingClientRect(), now = performance.now(), at = { x: (e.clientX - r.left) / z.current, y: (e.clientY - r.top) / z.current, at: now };
      const own = marks.current.get(me.uid);
      marks.current.set(me.uid, { name: '', path: [...(own?.path ?? []).filter((q) => now - q.at < TAIL), at], until: now + STAYS });
      kick.current();
      wait.push(at);
      if (!timer) timer = window.setTimeout(send, Math.max(0, EVERY - (now - last)));
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done.current(); } };
    el.addEventListener('pointermove', move); el.addEventListener('pointerdown', move);
    window.addEventListener('keydown', key, true);
    return () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerdown', move); window.removeEventListener('keydown', key, true);
      window.clearTimeout(timer); void gone.cancel().catch(() => {}); void remove(mine).catch(() => {});
      const own = marks.current.get(me.uid);
      if (own) own.until = Math.min(own.until, performance.now());
    };
  }, [on, classId, pid, me.uid, me.name, scroller, sheet]);

  const go = (uid: string) => {
    const p = marks.current.get(uid)?.path.at(-1), el = scroller.current;
    if (p && el) el.scrollTo({ left: p.x * z.current - el.clientWidth / 2, top: p.y * z.current - el.clientHeight / 2, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  return <>
    <canvas ref={canvas} className="cnb-laser" aria-hidden="true" />
    {off.map((o) => <button key={o.uid} type="button" className="cnb-laser-off" style={{ left: `clamp(8px, ${o.x}px, calc(100% - 8px))`, top: o.y, transform: `translate(${o.x < 80 ? '0' : '-100%'}, -50%)` }} onClick={() => go(o.uid)}>
      <i style={{ transform: `rotate(${o.turn}deg)` }} aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h15M13 6l6 6-6 6" /></svg></i>{o.name} is pointing here
    </button>)}
  </>;
}
/** The way it came: one smooth shape, wide at the dot and thin where it began. */
function drawTail(g: CanvasRenderingContext2D, pts: (readonly [number, number])[], alpha: number) {
  const way: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
    if (Math.hypot(c[0] - b[0], c[1] - b[1]) < .5) continue;
    for (let n = 0; n < 6; n++) {
      const t = n / 6, on = (k: 0 | 1) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      way.push([on(0), on(1)]);
    }
  }
  if (way.length < 2) return;
  const end = pts[pts.length - 1];
  way.push([end[0], end[1]]);
  const left: [number, number][] = [], right: [number, number][] = [];
  way.forEach(([x, y], i) => {
    const p = way[Math.max(0, i - 1)], q = way[Math.min(way.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, w = (6 * i) / (way.length - 1);
    left.push([x - ((q[1] - p[1]) / l) * w, y + ((q[0] - p[0]) / l) * w]); right.unshift([x + ((q[1] - p[1]) / l) * w, y - ((q[0] - p[0]) / l) * w]);
  });
  g.globalAlpha = alpha * .55; g.fillStyle = COLOUR; g.beginPath();
  [...left, ...right].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.fill('nonzero'); g.globalAlpha = alpha;
}
/** One colour that is nobody's own, strong on light and dark pages. Not red or green: they mean wrong and right. */
const COLOUR = '#e5178f';
