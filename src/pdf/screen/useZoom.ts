import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PHONE } from '../../lib/useMedia';
import type { PageSize } from '../pdfData';
import { useTrim, WHOLE } from '../trim';
import { keepPhonePlace, phonePlace } from '../phonePlace';

// How big the pages are: the whole page, the page's width, or a size where 100% is as big as on paper.
// Remembered on this device. What was in the middle stays in the middle.
export type Zoom = 'page' | 'width' | /** A phone: the words as wide as the screen (trim.ts). */ 'words' | number;
export const SIZES = [50, 75, 80, 100, 125, 150, 200];
const PX = 96 / 72, SIDE = 24, TOP = 20;
// A phone opens each PDF with its words as wide as the screen, or where it was left; two fingers change the size.
const phone = () => window.matchMedia(PHONE).matches;
const kept = (): Zoom => { if (phone()) return 'words'; try { const v = localStorage.getItem('pdf.zoom'); return v === 'page' || v === 'width' ? v : Number(v) >= 25 ? Number(v) : 80; } catch { return 80; } };

type Held = { x: number; y: number; sx?: number; sy?: number };
export function useZoom(el: HTMLElement | null, page: PageSize | undefined, spread: boolean, /** What the place is kept under on a phone. */ name = '') {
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
  const { w: pw, h: ph } = page ?? { w: 595, h: 842 }, small = box.w < 600, hand = phone(), room = Math.max(200, box.w - (hand ? 0 : small ? 24 : 2 * SIDE + 12)), cols = spread ? 1 / 0.49 : 1;
  const shown = useTrim(el, hand, box.w, name) ?? WHOLE;
  // A PDF is never wider than the window until a teacher makes it so.
  const first = (() => { try { return !phone() && localStorage.getItem('pdf.zoom') === null; } catch { return true; } })();
  const width = !box.w ? 0 : zoom === 'width' || (zoom === 'words' && (!hand || spread)) ? room : zoom === 'words' ? box.w / (shown.r - shown.l) : zoom === 'page' ? Math.min(room, Math.max(120, ((box.h - 2 * TOP) * pw) / ph) * cols) : ((first ? Math.min((zoom / 100) * pw * PX * cols, room) : Math.max((zoom / 100) * pw * PX * cols, hand ? box.w : 0)));
  const percent = Math.round((width / cols / (pw * PX)) * 100) || 80;
  const mid = useRef<Held | null>(null), was = useRef(box), words = zoom === 'words' && hand && !spread;
  was.current = box;
  // A phone that is turned changes its width first and its height some time later: until it is touched again, the place stays.
  const turned = useRef({ w: 0, on: false, h: 0 }), turning = () => turned.current.on;
  if (box.w && turned.current.w !== box.w) turned.current = { w: box.w, on: hand && turned.current.w > 0, h: 0 };
  if (turning()) turned.current.h = box.h;
  const tall = turned.current.h;
  const block = () => el?.querySelector<HTMLElement>('.pdf-block') ?? null;
  useEffect(() => {
    if (!el) return;
    const f = () => { if (phone() && (was.current.w !== el.offsetWidth || turning())) return; /* just turned: what was in the middle comes back to it */ const b = block()?.getBoundingClientRect(), r = el.getBoundingClientRect(); if (b?.height) mid.current = el.scrollTop < 8 ? null : { x: (r.left + r.width / 2 - b.left) / b.width, y: (r.top + r.height / 2 - b.top) / b.height }; };
    const touched = () => { turned.current.on = false; };
    el.addEventListener('scroll', f, { passive: true });
    for (const e of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(e, touched, { passive: true, capture: true });
    return () => { el.removeEventListener('scroll', f); for (const e of ['pointerdown', 'wheel', 'keydown']) window.removeEventListener(e, touched, true); };
  }, [el]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const b = block()?.getBoundingClientRect(), m = mid.current;
    if (words && el && b) el.scrollLeft = shown.l * b.width;
    if (!el || !b || !m) return;
    const r = el.getBoundingClientRect();
    el.scrollTop += b.top + m.y * b.height - (m.sy ?? r.top + r.height / 2);
    if (!words) el.scrollLeft += b.left + m.x * b.width - (m.sx ?? r.left + r.width / 2);
  }, [width, hand ? box.w : 0, tall, words, words ? shown.l : 0]); // eslint-disable-line react-hooks/exhaustive-deps
  // A phone goes on where this PDF was left, once its pages are there, and keeps where it is.
  const left = useRef({ words, width, w: box.w });
  left.current = { words, width, w: box.w };
  const ready = !!name && hand && box.w > 0;
  useEffect(() => {
    if (!el || !ready) return;
    let frame = 0, timer = 0, on = false;
    const until = Date.now() + 8000, had = phonePlace(name);
    const keep = () => { const b = block()?.getBoundingClientRect(), r = el.getBoundingClientRect(), n = left.current; if (!on || !b?.height || n.w !== el.offsetWidth) return; keepPhonePlace(name, { x: (r.left + r.width / 2 - b.left) / b.width, y: el.scrollTop < 8 ? 0 : (r.top + r.height / 2 - b.top) / b.height, ...(n.words ? {} : { size: n.width / n.w }) }); };
    const start = () => {
      const b = block();
      if (!b?.querySelector('.pdf-page') || b.offsetHeight < 50) { if (Date.now() < until) frame = requestAnimationFrame(start); return; }
      on = true;
      if (!had) return;
      if (had.y > 0 || had.size) mid.current = { x: had.x, y: had.y };
      if (had.size) { now.current.set((now.current.percent * had.size * left.current.w) / left.current.width); return; }
      const r = el.getBoundingClientRect(), at = b.getBoundingClientRect();
      if (had.y > 0) el.scrollTop += at.top + had.y * at.height - (r.top + r.height / 2);
    };
    frame = requestAnimationFrame(start);
    const soon = () => { window.clearTimeout(timer); timer = window.setTimeout(keep, 300); };
    el.addEventListener('scroll', soon, { passive: true }); window.addEventListener('pagehide', keep);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(timer); keep(); el.removeEventListener('scroll', soon); window.removeEventListener('pagehide', keep); };
  }, [el, ready, name]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (z: Zoom) => { const v = typeof z === 'number' ? Math.round(Math.max(phone() ? 10 : 25, Math.min(400, z))) : z; if (!phone()) try { localStorage.setItem('pdf.zoom', String(v)); } catch { /* the size still changes */ } setRaw(v); };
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
  return { zoom, width, percent, set, step, /** The words are as wide as the screen. */ words, phone: hand, /** Before `set`: this point of the pages stays here on the screen. */ hold: (m: Held) => { mid.current = m; } };
}
