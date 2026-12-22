import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { UiIcon } from './UiIcon';
import './picture-viewer.css';

// A picture, larger, over the page: the one enlarger in ELT Suite. Two frames share it: pictures in a
// lesson open in a paper frame with their labels, and pictures in My Files (FilePictureViewer) open on a
// plain dark backdrop with their name, Download, Share and the pictures either side.

const PICTURE_ZOOMS = [1, 1.5, 2, 2.5, 3, 4];

type Props = {
  /** The picture's name or description, shown at the top. */
  name: string;
  /** What the dialog is called for screen readers. */
  label: string;
  onClose: () => void;
  /** What is shown: a lesson's picture with its labels, or an <img> (dark). */
  children: ReactNode;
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

export function PictureViewer({ name, label, onClose, children, dark }: Props) {
  const [zoomIndex, setZoomIndex] = useState(() => (!dark && window.innerWidth <= 640 ? 4 : 0));
  const [dragging, setDragging] = useState(false);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(0);
  const zoom = PICTURE_ZOOMS[zoomIndex];

  // Where the picture is looked at stays in place as it grows: the middle, or the point clicked.
  const zoomTo = (next: number, point?: { x: number; y: number }) => {
    const area = stage.current;
    const box = area?.getBoundingClientRect();
    const px = point && box ? point.x - box.left : (area?.clientWidth ?? 0) / 2;
    const py = point && box ? point.y - box.top : (area?.clientHeight ?? 0) / 2;
    const x = area?.scrollWidth ? (area.scrollLeft + px) / area.scrollWidth : .5;
    const y = area?.scrollHeight ? (area.scrollTop + py) / area.scrollHeight : .5;
    setZoomIndex(Math.max(0, Math.min(PICTURE_ZOOMS.length - 1, next)));
    requestAnimationFrame(() => {
      if (!area) return;
      area.scrollLeft = x * area.scrollWidth - area.clientWidth / 2;
      area.scrollTop = y * area.scrollHeight - area.clientHeight / 2;
    });
  };

  const now = useRef({ onClose, dark, zoomIndex, zoomTo });
  now.current = { onClose, dark, zoomIndex, zoomTo };
  const shown = dark?.id;
  useEffect(() => { if (shown !== undefined) setZoomIndex(0); }, [shown]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const { dark: d, zoomIndex: at } = now.current;
      if (d?.covered) return;
      // The page behind has keys of its own (arrows, Delete, Escape); they wait while the picture is open.
      e.stopPropagation();
      const done = (go?: () => void) => { e.preventDefault(); go?.(); };
      if (e.key === 'Escape') return done(now.current.onClose);
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === '+' || e.key === '=') return done(() => now.current.zoomTo(at + 1));
        if (e.key === '-' || e.key === '_') return done(() => now.current.zoomTo(at - 1));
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

  // On the dark backdrop the picture is fitted to the room there is, whatever its shape.
  const isDark = !!dark;
  useLayoutEffect(() => {
    const area = stage.current;
    if (!isDark || !area) return;
    const measure = () => setRoom({ w: area.offsetWidth, h: area.offsetHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(area);
    return () => watch.disconnect();
  }, [isDark]);
  const own = dark?.size;
  // A small picture grows too, up to three times its size: past that it only blurs.
  const fit = own && room.w ? Math.min(room.w / own.w, room.h / own.h, 3) : 0;
  const artStyle = !dark ? { width: `${zoom * 100}%` } : own && fit ? { width: Math.floor(own.w * fit * zoom), height: Math.floor(own.h * fit * zoom) } : { visibility: 'hidden' as const };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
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
    if (Date.now() - swiped.current < 500) return;
    const art = stage.current?.querySelector('.picture-viewer-art')?.getBoundingClientRect();
    const onArt = !!art && e.clientX >= art.left && e.clientX <= art.right && e.clientY >= art.top && e.clientY <= art.bottom;
    if (!onArt) return onClose();
    zoomTo(zoomIndex ? 0 : 2, zoomIndex ? undefined : { x: e.clientX, y: e.clientY });
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const from = touch.current, to = e.changedTouches[0];
    touch.current = null;
    if (!dark || !from || !to || zoomIndex) return;
    const dx = to.clientX - from.x, dy = to.clientY - from.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swiped.current = Date.now();
    (dx > 0 ? dark.onPrev : dark.onNext)?.();
  };

  const tools = (
    <div className="picture-viewer-tools" role="group" aria-label="Picture size">
      <button type="button" className="btn" aria-label="Zoom out" disabled={zoomIndex === 0} onClick={() => zoomTo(zoomIndex - 1)}><UiIcon name="zoomOut" /></button>
      <span className="picture-viewer-percent" aria-live="polite">{Math.round(zoom * 100)}%</span>
      <button type="button" className="btn" aria-label="Zoom in" disabled={zoomIndex === PICTURE_ZOOMS.length - 1} onClick={() => zoomTo(zoomIndex + 1)}><UiIcon name="zoomIn" /></button>
      {!dark && <button type="button" className="btn picture-viewer-fit" onClick={() => zoomTo(0)}>Fit picture</button>}
      {!dark && <span className="picture-viewer-hint">Drag or scroll to see more</span>}
    </div>
  );
  return <div className={'picture-viewer-backdrop' + (dark ? ' is-dark' : '')} onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
    <section ref={dialog} className="picture-viewer" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
      <div className="picture-viewer-head">
        <strong title={name}>{name}</strong>
        {dark?.place && <span className="picture-viewer-place" aria-live="polite"><span className="sr-only">{name}, </span>{dark.place}</span>}
        {dark && tools}
        {dark?.actions}
        <button ref={close} type="button" className={dark ? 'btn' : 'icon-tool'} aria-label={dark ? 'Close' : 'Close enlarged picture'} data-tip={dark ? 'Close (Esc)' : undefined} onClick={onClose}><UiIcon name="videoClose" /></button>
      </div>
      {!dark && tools}
      <div ref={stage} className="picture-viewer-stage" data-dragging={dragging || undefined} data-zoomed={zoomIndex > 0 || undefined} tabIndex={0} role="group" aria-label={dark ? `${name}, picture. Scroll to see more when it’s larger` : 'Enlarged picture; scroll to see more'} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onClick={onStageClick} onTouchStart={(e) => { touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }} onTouchEnd={onTouchEnd}>
        <div className="picture-viewer-art" style={artStyle}>{children}</div>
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
