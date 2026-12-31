import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { byTouch, caught, doubleTap, glide, pinch, stretch, stretched, swipe, unstretch, useBackCloses, type Way } from '../lib/touch';
import { UiIcon } from './UiIcon';
import { within } from '../lib/buzz';
import './picture-viewer.css';

// A picture, larger, over the page: the one enlarger in ELT Suite. Two frames share it: pictures in a
// lesson open in a paper frame with their labels, and pictures in My Files (FilePictureViewer) open on a
// plain dark backdrop with their name, Download, Share and the pictures either side.
// With a finger (src/lib/touch.ts): two fingers or two taps make it larger, one finger moves it about, a swipe
// goes to the picture beside it, a pull down or the phone's Back closes it. The buttons do the same.

const PICTURE_ZOOMS = [1, 1.5, 2, 2.5, 3, 4], MOST = 4;
// The next picture comes in from the side the finger sent the last one away from.
let sent: Way = 0, sentAt = 0;

type Props = {
  /** The picture's name or description, shown at the top. */
  name: string;
  /** What the dialog is called for screen readers. */
  label: string;
  onClose: () => void;
  /** How large it opens. A page already as wide as the screen opens larger, at its top left. */
  start?: number;
  /** Opened larger, it shows its middle: a chart or a picture. */
  middle?: boolean;
  /** What is shown: a lesson's picture with its labels, or an <img> (dark). */
  children: ReactNode;
  /** In a lesson with several pictures, with a finger: which this is, and the ones beside it. */
  others?: { place: string; onPrev?: () => void; onNext?: () => void };
  /** The dark backdrop of My Files: the picture as large as fits, with its own buttons at the top. */
  dark?: {
    /** Which picture this is; a new one starts fitted again. */
    id: string;
    /** The picture's own size, once it has loaded. */
    size: { w: number; h: number } | null;
    /** “2 of 5”, when there are several. */
    place?: string;
    actions: ReactNode;
    /** In place of the picture: that it is coming, or that it didn’t come. */
    message?: ReactNode;
    /** Something that went wrong while the picture shows. */
    note?: string;
    onPrev?: () => void;
    onNext?: () => void;
    /** Another window is open on top: its keys are its own. */
    covered?: boolean;
  };
};

export function PictureViewer({ name, label, onClose, children, dark, others, start = 1, middle }: Props) {
  const [zoom, setZoom] = useState(start);
  const [finger] = useState(byTouch);
  useBackCloses(finger, onClose);
  const beside = dark ?? others;
  const [dragging, setDragging] = useState(false);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const art = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const byFinger = useRef(false);
  const larger = PICTURE_ZOOMS.find((z) => z > zoom + 0.01), smaller = PICTURE_ZOOMS.filter((z) => z < zoom - 0.01).at(-1);

  // Where the picture is looked at stays in place as it grows: the middle, or the point clicked.
  const zoomTo = (next: number | undefined, point?: { x: number; y: number }) => {
    if (next === undefined) return;
    const area = stage.current;
    const box = area?.getBoundingClientRect();
    const px = point && box ? point.x - box.left : (area?.clientWidth ?? 0) / 2;
    const py = point && box ? point.y - box.top : (area?.clientHeight ?? 0) / 2;
    const x = area?.scrollWidth ? (area.scrollLeft + px) / area.scrollWidth : .5;
    const y = area?.scrollHeight ? (area.scrollTop + py) / area.scrollHeight : .5;
    setZoom(next);
    requestAnimationFrame(() => {
      if (!area) return;
      area.scrollLeft = x * area.scrollWidth - area.clientWidth / 2;
      area.scrollTop = y * area.scrollHeight - area.clientHeight / 2;
    });
  };

  // What is under the fingers stays under them.
  const zoomAbout = (next: number, x: number, y: number, dx = 0, dy = 0) => {
    const area = stage.current, pic = art.current;
    if (!area || !pic) return;
    const a = pic.getBoundingClientRect(), fx = (x - dx - a.left) / a.width, fy = (y - dy - a.top) / a.height;
    flushSync(() => setZoom(within(zoom, next, 1, MOST)));
    const b = pic.getBoundingClientRect();
    area.scrollLeft += b.left + fx * b.width - x;
    area.scrollTop += b.top + fy * b.height - y;
  };

  const now = useRef({ onClose, dark, beside, zoom, larger, smaller, zoomTo, zoomAbout });
  now.current = { onClose, dark, beside, zoom, larger, smaller, zoomTo, zoomAbout };
  const shown = dark?.id;
  useEffect(() => {
    if (shown !== undefined) setZoom(1);
    const way = sent, pic = art.current;
    sent = 0;
    if (way && pic) glide(pic, { from: { translate: `${-way * window.innerWidth}px 0` }, to: { translate: '0px 0' }, speed: sentAt });
  }, [shown]);

  useEffect(() => {
    const area = stage.current, pic = art.current;
    if (!area || !pic) return;
    const still = () => now.current.zoom === 1 && !now.current.dark?.covered;
    // The dark frame's picture is pulled down; the paper frame comes down whole.
    const pulled = now.current.dark ? pic : dialog.current!;
    const at = (el: HTMLElement, x: number, y: number) => { el.style.translate = x || y ? `${x}px ${y}px` : ''; };
    const fade = (d: number) => backdrop.current?.style.setProperty('--pull', String(Math.min(1, Math.max(0, d) / 400)));
    // The picture may be going sideways and down in turn: what is caught one way isn't pulled the other.
    let mine = false, raw = 1;
    const take = (el: HTMLElement, axis: 'x' | 'y') => { const was = caught(el, axis); if (was) mine = true; return was; };
    const may = () => { const was = mine; mine = false; return !was && still(); };
    const offs = [
      swipe(area, {
        axis: 'x', may: still, can: (way) => !!(way > 0 ? now.current.beside?.onPrev : now.current.beside?.onNext), move: (d) => at(pic, d, 0),
        hold: () => { mine = false; const was = take(pic, 'x'); if (was) at(pic, was.at, 0); return was; },
        end: (way, d, speed) => { at(pic, 0, 0); if (d) glide(pic, { from: { translate: `${d}px 0` }, to: { translate: `${way * window.innerWidth}px 0` }, speed, leaves: !!way }, () => { if (!way) return; sent = way; sentAt = speed; (way > 0 ? now.current.beside?.onPrev : now.current.beside?.onNext)?.(); }); },
      }),
      swipe(area, {
        axis: 'y', may, can: (way) => way > 0, gives: () => true, move: (d) => { at(pulled, 0, d); fade(d); },
        hold: () => { const was = mine ? null : take(pulled, 'y'); if (was) { at(pulled, 0, was.at); fade(was.at); } return was; },
        end: (way, d, speed) => { at(pulled, 0, 0); if (!way) fade(0); if (d) glide(pulled, { from: { translate: `0 ${d}px` }, to: { translate: `0 ${way > 0 ? window.innerHeight : 0}px` }, speed, leaves: way > 0 }, () => { if (way > 0) now.current.onClose(); }); },
      }),
      pinch(area, { may: () => !now.current.dark?.covered, start: () => { raw = now.current.zoom; },
        // Past the smallest and the largest it gives a little, and goes back.
        move: (p) => { raw *= p.scale; pic.style.scale = ''; now.current.zoomAbout(raw, p.x, p.y, p.dx, p.dy); stretched(pic, stretch(raw, 1, MOST).more, p.x, p.y); },
        end: () => { unstretch(pic); if (now.current.zoom < 1.05) setZoom(1); } }),
      doubleTap(area, (x, y) => now.current.zoomAbout(now.current.zoom > 1 ? 1 : 2.5, x, y)),
    ];
    return () => offs.forEach((f) => f());
  }, []);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const { dark: d } = now.current;
      if (d?.covered) return;
      // The page behind has keys of its own (arrows, Delete, Escape); they wait while the picture is open.
      e.stopPropagation();
      const done = (go?: () => void) => { e.preventDefault(); go?.(); };
      if (e.key === 'Escape') return done(now.current.onClose);
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === '+' || e.key === '=') return done(() => now.current.zoomTo(now.current.larger));
        if (e.key === '-' || e.key === '_') return done(() => now.current.zoomTo(now.current.smaller));
        if (d && e.key === 'ArrowLeft') return done(d.onPrev);
        if (d && e.key === 'ArrowRight') return done(d.onNext);
      }
      if (e.key !== 'Tab') return;
      const focusable = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]') ?? [])].filter((el) => el.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!dialog.current?.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); document.body.style.overflow = oldOverflow; previous?.focus(); };
  }, []);

  // The whole picture shows first, whatever its shape: fitted to the room there is.
  const isDark = !!dark;
  const [shape, setShape] = useState(0), [most, setMost] = useState(0); // a lesson picture's height for its width, and the widest it opens
  useLayoutEffect(() => {
    const area = stage.current;
    if (!area) return;
    const pic = art.current!;
    const measure = () => { setRoom({ w: area.offsetWidth, h: area.offsetHeight }); if (isDark || pic.offsetHeight <= 1) return; setShape(pic.offsetHeight / pic.offsetWidth); setMost(Math.max(480, 2 * (pic.querySelector('img')?.naturalWidth || Infinity))); };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(area);
    if (!isDark) watch.observe(pic);
    return () => watch.disconnect();
  }, [isDark]);
  // Its size is known only now.
  const placed = !!room.w && shape;
  useLayoutEffect(() => {
    const area = stage.current;
    if (middle && placed && area) area.scrollTo((area.scrollWidth - area.clientWidth) / 2, (area.scrollHeight - area.clientHeight) / 2);
  }, [middle, placed]);
  const own = dark?.size;
  // A small picture grows too, up to three times its size: past that it only blurs.
  const fit = own && room.w ? Math.min(room.w / own.w, room.h / own.h, 3) : 0;
  const artStyle = !dark ? { width: shape && room.w ? Math.floor(Math.min(room.w, room.h / shape, most) * zoom) : `${zoom * 100}%` } : own && fit ? { width: Math.floor(own.w * fit * zoom), height: Math.floor(own.h * fit * zoom) } : { visibility: 'hidden' as const };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    byFinger.current = e.pointerType === 'touch';
    if (e.pointerType !== 'mouse' || e.button !== 0 || zoom === 1) return;
    const area = stage.current;
    if (!area) return;
    drag.current = { x: e.clientX, y: e.clientY, left: area.scrollLeft, top: area.scrollTop, moved: false };
    setDragging(true);
    area.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = drag.current, area = stage.current;
    if (!start || !area) return;
    if (Math.abs(e.clientX - start.x) + Math.abs(e.clientY - start.y) > 5) start.moved = true;
    area.scrollLeft = start.left + start.x - e.clientX;
    area.scrollTop = start.top + start.y - e.clientY;
  };
  const moved = useRef(false);
  const endDrag = () => { moved.current = !!drag.current?.moved; drag.current = null; setDragging(false); };
  // On the dark backdrop a click on the picture makes it larger where you click, and another fits it again.
  // A click beside it closes.
  const onStageClick = (e: React.MouseEvent) => {
    if (!dark) return;
    if (moved.current) { moved.current = false; return; }
    const box = art.current?.getBoundingClientRect();
    const onArt = !!box && e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
    if (!onArt) return onClose();
    if (byFinger.current) return; // two taps, then
    zoomTo(zoom > 1 ? 1 : 2, zoom > 1 ? undefined : { x: e.clientX, y: e.clientY });
  };
  const tools = (
    <div className="picture-viewer-tools" role="group" aria-label="Picture size">
      <button type="button" className="btn" aria-label="Zoom out" disabled={!smaller} onClick={() => zoomTo(smaller)}><UiIcon name="zoomOut" /></button>
      <span className="picture-viewer-percent" aria-live="polite">{Math.round(zoom * 100)}%</span>
      <button type="button" className="btn" aria-label="Zoom in" disabled={!larger} onClick={() => zoomTo(larger)}><UiIcon name="zoomIn" /></button>
      {!dark && <button type="button" className="btn picture-viewer-fit" onClick={() => zoomTo(1)}>{finger ? 'Fit' : 'Fit picture'}</button>}
      {!dark && others && <>
        <button type="button" className="btn picture-viewer-side" aria-label="Previous picture" disabled={!others.onPrev} onClick={others.onPrev}><UiIcon name="prev" /></button>
        <button type="button" className="btn" aria-label="Next picture" disabled={!others.onNext} onClick={others.onNext}><UiIcon name="next" /></button>
      </>}
      {!dark && <span className="picture-viewer-hint">{finger ? 'Pinch, or tap twice, to zoom' : 'Drag or scroll to see more'}</span>}
    </div>
  );
  return <div ref={backdrop} className={'picture-viewer-backdrop' + (dark ? ' is-dark' : '')} onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
    <section ref={dialog} className={'picture-viewer' + (finger ? ' is-touch' : '')} role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
      <div className="picture-viewer-head">
        <strong title={name}>{name}</strong>
        {beside?.place && <span className="picture-viewer-place" aria-live="polite"><span className="sr-only">{name}, </span>{beside.place}</span>}
        {dark && tools}
        {dark?.actions}
        <button ref={close} type="button" className={dark ? 'btn' : 'icon-tool'} aria-label={dark ? 'Close' : 'Close enlarged picture'} data-tip={dark ? 'Close (Esc)' : undefined} onClick={onClose}><UiIcon name="videoClose" /></button>
      </div>
      {!dark && tools}
      <div ref={stage} className="picture-viewer-stage" data-dragging={dragging || undefined} data-zoomed={zoom > 1 || undefined} style={{ touchAction: zoom > 1 ? 'pan-x pan-y' : 'none' }} tabIndex={0} role="group" aria-label={dark ? `${name}, picture. Scroll to see the whole picture` : 'Enlarged picture. Scroll to see the whole picture'} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onClick={onStageClick}>
        <div ref={art} className="picture-viewer-art" data-swiped="" style={{ ...artStyle, touchAction: zoom > 1 ? undefined : 'none' }}>{children}</div>
      </div>
      {dark?.message && <div className="picture-viewer-msg">{dark.message}</div>}
      {dark?.note && <p className="picture-viewer-note" role="alert">{dark.note}</p>}
      {dark && (dark.onPrev || dark.onNext) && <>
        <button type="button" className="btn picture-viewer-prev" aria-label="Previous picture" disabled={!dark.onPrev} onClick={dark.onPrev}><UiIcon name="prev" size={22} /></button>
        <button type="button" className="btn picture-viewer-next" aria-label="Next picture" disabled={!dark.onNext} onClick={dark.onNext}><UiIcon name="next" size={22} /></button>
      </>}
    </section>
  </div>;
}
