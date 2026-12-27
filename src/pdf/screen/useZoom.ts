import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PHONE } from '../../lib/useMedia';
import type { PageSize } from '../pdfData';

// How big the pages are: the whole page, the page's width, or a size where 100% is as big as on paper.
// Remembered on this device. What was in the middle stays in the middle.
export type Zoom = 'page' | 'width' | number;
export const SIZES = [50, 75, 80, 100, 125, 150, 200];
const PX = 96 / 72, SIDE = 24, TOP = 20;
// A phone starts each PDF at its own width, and keeps no size: two fingers change it.
const phone = () => window.matchMedia(PHONE).matches;
const kept = (): Zoom => { if (phone()) return 'width'; try { const v = localStorage.getItem('pdf.zoom'); return v === 'page' || v === 'width' ? v : Number(v) >= 25 ? Number(v) : 80; } catch { return 80; } };

type Held = { x: number; y: number; sx?: number; sy?: number };
export function useZoom(el: HTMLElement | null, page: PageSize | undefined, spread: boolean) {
  const [zoom, setRaw] = useState<Zoom>(kept);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!el) return;
    const f = () => setBox((b) => (b.w === el.offsetWidth && b.h === el.offsetHeight ? b : { w: el.offsetWidth, h: el.offsetHeight }));
    f();
    const ro = new ResizeObserver(f);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  const { w: pw, h: ph } = page ?? { w: 595, h: 842 }, small = box.w < 600, room = Math.max(200, box.w - (small ? 24 : 2 * SIDE + 12)), cols = spread ? 1 / 0.49 : 1;
  // A PDF is never wider than the window until a teacher makes it so.
  const first = (() => { try { return !phone() && localStorage.getItem('pdf.zoom') === null; } catch { return true; } })();
  const width = !box.w ? 0 : zoom === 'width' ? room : zoom === 'page' ? Math.min(room, Math.max(120, ((box.h - 2 * TOP) * pw) / ph) * cols) : ((first ? Math.min((zoom / 100) * pw * PX * cols, room) : (zoom / 100) * pw * PX * cols));
  const percent = Math.round((width / cols / (pw * PX)) * 100) || 80;
  const mid = useRef<Held | null>(null);
  const block = () => el?.querySelector<HTMLElement>('.pdf-block') ?? null;
  useEffect(() => {
    if (!el) return;
    const f = () => { const b = block()?.getBoundingClientRect(), r = el.getBoundingClientRect(); if (b?.height) mid.current = el.scrollTop < 8 ? null : { x: (r.left + r.width / 2 - b.left) / b.width, y: (r.top + r.height / 2 - b.top) / b.height }; };
    el.addEventListener('scroll', f, { passive: true });
    return () => el.removeEventListener('scroll', f);
  }, [el]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const b = block()?.getBoundingClientRect(), m = mid.current;
    if (!el || !b || !m) return;
    const r = el.getBoundingClientRect();
    el.scrollTop += b.top + m.y * b.height - (m.sy ?? r.top + r.height / 2);
    el.scrollLeft += b.left + m.x * b.width - (m.sx ?? r.left + r.width / 2);
  }, [width]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (z: Zoom) => { const v = typeof z === 'number' ? Math.round(Math.max(25, Math.min(400, z))) : z; if (!phone()) try { localStorage.setItem('pdf.zoom', String(v)); } catch { /* the size still changes */ } setRaw(v); };
  const step = (up: boolean) => { const next = up ? SIZES.concat(300, 400).find((s) => s > percent + 1) : [25, ...SIZES, 300].reverse().find((s) => s < percent - 1); if (next) set(next); };
  const now = useRef({ percent, set });
  now.current = { percent, set };
  // Ctrl (or ⌘) and the mouse wheel, or a pinch on a trackpad.
  useEffect(() => {
    if (!el) return;
    const wheel = (e: WheelEvent) => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); now.current.set(now.current.percent * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [el]);
  return { zoom, width, percent, set, step, /** Before `set`: this point of the pages stays here on the screen. */ hold: (m: Held) => { mid.current = m; } };
}
