import { MOVE_AWAY } from '../edit/TextLayer';
import { useEffect, useRef } from 'react';
import type { Editor } from '@tiptap/core';
import { PhoneSheet } from '../../components/phone';
import { moreRef, openMore } from '../../components/ContextMenu';
import { doubleTap, pinch, stretch, stretched, unstretch } from '../../lib/touch';
import { READ, SPACE } from '../given/closeUp';
import { SizeButton } from '../SizeButton';
import { useAway } from '../useAway';
import { UiIcon } from '../../components/UiIcon';
import { TWO_FINGERS } from '../PdfNodes';
import { PdfThumb } from '../PdfStack';
import type { PagesProps } from './SidePanel';
import { Ic } from './ui';
import type { useZoom } from './useZoom';
import { within } from '../../lib/buzz';
import './phone-pdf.css';

// A PDF on a phone: it opens to be read, its words as wide as the screen. Two fingers make the pages larger (and only the
// pages), two taps or the button go close and back, and the page number opens all the pages.
const MAX = 5; // times the width of the screen

type Zoom = ReturnType<typeof useZoom>;
/** The pages this wide, with the point `from` of the screen at (x, y); at its opening size when that is as near as nothing. */
function sizeTo(stage: HTMLElement, z: Zoom, width: number, x: number, y: number, from = { x, y }) {
  const b = stage.querySelector<HTMLElement>('.pdf-block');
  if (!b) return;
  const r = b.getBoundingClientRect(), fit = stage.clientWidth, next = Math.max(fit, Math.min(fit * MAX, width));
  z.hold({ x: (from.x - r.left) / r.width, y: (from.y - r.top) / r.height, sx: x, sy: y });
  if (next <= fit + 1) z.set('width'); else z.set((z.percent * next) / z.width);
}
/** Closer, about this place, or back to how it opens. What two taps do, and the button. */
function closer(stage: HTMLElement, z: Zoom, x: number, y: number) {
  const b = stage.querySelector<HTMLElement>('.pdf-block');
  if (!b) return;
  window.getSelection()?.removeAllRanges();
  if (z.words) return sizeTo(stage, z, z.width * 2.2, x, y);
  const r = b.getBoundingClientRect();
  z.hold({ x: (x - r.left) / r.width, y: (y - r.top) / r.height, sx: x, sy: y }); z.set('words');
}

export function usePhoneTouch(on: boolean, stage: HTMLElement | null, zoom: Zoom, reading: boolean) {
  const now = useRef({ zoom, reading });
  now.current = { zoom, reading };
  useEffect(() => {
    if (!on || !stage) return;
    const block = () => stage.querySelector<HTMLElement>('.pdf-block');
    let by = 1, raw = 1, more = 1, at = { x: 0, y: 0 }, went = { x: 0, y: 0 };
    // While the fingers move, the drawn pages are stretched; let go, and they are drawn again at that size, sharp.
    const show = () => { const b = block(); if (b) b.style.transform = `translate(${went.x}px, ${went.y}px) scale(${by * more})`; };
    const offs = [
      pinch(stage, {
        // A line or a highlight the first finger began is not kept: it was two fingers all along.
        start: () => { window.dispatchEvent(new CustomEvent(TWO_FINGERS)); by = raw = more = 1; went = { x: 0, y: 0 }; const b = block(); if (b) { b.style.transformOrigin = '0 0'; b.style.willChange = 'transform'; } },
        move: (s) => {
          const b = block();
          if (!b) return;
          const fit = stage.clientWidth, full = now.current.zoom.width, least = fit / full, most = (fit * MAX) / full, next = within(by, raw *= s.scale, least, most), gives = stretch(raw, least, most).more, k = (next * gives) / (by * more), r = b.getBoundingClientRect();
          // The point between the fingers stays under them.
          went = { x: went.x + (s.x - r.left) * (1 - k) + s.dx, y: went.y + (s.y - r.top) * (1 - k) + s.dy };
          by = next; more = gives; at = { x: s.x, y: s.y };
          show();
        },
        end: () => {
          const b = block(), z = now.current.zoom;
          if (!b) return;
          const same = Math.abs(by - 1) < 0.02;
          if (!same) sizeTo(stage, z, z.width * by, at.x, at.y);
          b.style.transform = ''; b.style.willChange = '';
          if (same) stage.scrollBy(z.words ? 0 : -went.x, -went.y);
          // Past the smallest or the largest it gave a little: it goes back.
          stretched(b, more, at.x, at.y); unstretch(b);
        },
      }),
      doubleTap(stage, (x, y) => {
        if (!now.current.reading || document.elementFromPoint(x, y)?.closest('button, a, input, textarea, .pdf-box')) return;
        closer(stage, now.current.zoom, x, y);
      }),
    ];
    return () => offs.forEach((f) => f());
  }, [on, stage]);
}

/** Words being written in a box on the page are 16 px or more on the screen, and the box is above the keyboard. When the
 *  writing is done, the page goes back to the size it had. */
/** Room at the left of a PDF's own line for the handle that moves it (edit/TextLayer.tsx). */
const BESIDE = MOVE_AWAY + 4;
export function useCloseWriting(on: boolean, stage: HTMLElement | null, zoom: Zoom, editor: Editor | null, /** The PDF's own words being changed (edit/TextLayer.tsx), in place of a box. */ own?: string) {
  const now = useRef(zoom), was = useRef<Zoom['zoom'] | null>(null), beside = useRef<number | null>(null), going = useRef(0);
  now.current = zoom;
  useEffect(() => {
    if (!on || !stage || !editor) return;
    // From one line straight to another: the page stays as large as it is.
    cancelAnimationFrame(going.current);
    let tries = 0;
    const begin = () => {
      const at = editor.view.domAtPos(editor.state.selection.from).node, box = own ? stage.querySelector<HTMLElement>('.pte-open:not(.ghost) .pte-box') : (at instanceof Element ? at : at.parentElement)?.closest<HTMLElement>('.pdf-box'), z = now.current;
      // The PDF's own words stand in their box a moment after they are chosen.
      if (!box) { if (own && tries++ < 60) frame = requestAnimationFrame(begin); return; }
      const r = box.getBoundingClientRect(), s = stage.getBoundingClientRect(), k = r.width / (box.offsetWidth || 1), px = parseFloat(getComputedStyle(box).fontSize) * k;
      const caret = own ? window.getSelection()?.rangeCount ? window.getSelection()!.getRangeAt(0).getBoundingClientRect() : null : null;
      // The PDF's own lines are often as wide as the page: they are made large enough to read, about the place that is written at.
      const width = own ? z.width * (READ / px) : Math.min(z.width * (READ / px), (z.width * (s.width - 2 * SPACE)) / r.width);
      if (px >= READ - 0.5 || width < z.width * 1.05) { if (own && r.left - s.left < BESIDE) { beside.current = stage.scrollLeft; stage.scrollLeft += r.left - s.left - BESIDE; } return; }
      was.current ??= z.zoom;
      // From the start of the line, with the handle that moves it, unless the cursor would then be out of sight.
      const x = own ? BESIDE - Math.max(0, BESIDE + (caret?.height ? ((caret.left - r.left) * width) / z.width : 0) - s.width * 0.88) : SPACE;
      sizeTo(stage, z, width, s.left + x, s.top + Math.min(s.height * 0.3, 160), { x: r.left, y: r.top });
    };
    let frame = requestAnimationFrame(begin);
    return () => {
      cancelAnimationFrame(frame);
      if (beside.current !== null) stage.scrollLeft = beside.current;
      beside.current = null;
      if (was.current === null) return;
      going.current = requestAnimationFrame(() => { if (was.current !== null) now.current.set(was.current); was.current = null; });
    };
  }, [on, stage, editor, own]);
}

/** Where you are, on the page. Pressed, it opens all the pages; the round button beside it is the same as two taps. */
export function PageChip({ cur, count, pages, stage, zoom }: { cur: number; count: number; pages: () => void; stage: HTMLElement | null; zoom: Zoom }) {
  const away = useAway(stage);
  if (!count) return null;
  return (
    <div className="ppdf-top" data-away={away || undefined}>
      <SizeButton larger={!zoom.words && zoom.width > (stage?.clientWidth ?? 0) + 1} onClick={() => { if (stage) { const r = stage.getBoundingClientRect(); closer(stage, zoom, r.left + r.width / 2, r.top + r.height / 3); } }} />
      <button type="button" className="ppdf-chip" aria-haspopup="dialog" aria-label={`Page ${cur + 1} of ${count}. See all the pages`} onClick={pages}><span><Ic n="pages" size={16} />{cur + 1} of {count}</span></button>
    </div>
  );
}

/** Every page, in a sheet: the open one is marked, a press goes there, and what can be done with a page is under it. */
export function PagesSheet({ pages: p, find, onClose }: { pages: PagesProps; find: () => void; onClose: () => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' }); }, []);
  return (
    <PhoneSheet title="Pages" sub={`You’re on page ${p.cur + 1} of ${p.pages.length}`} onClose={onClose} className="ppdf-sheet">
      <button type="button" className="ppdf-find" onClick={() => { onClose(); find(); }}><Ic n="search" size={18} />Search the PDF</button>
      <div className="ppdf-pages" ref={list}>
        {p.pages.map((size, i) => {
          const u = p.units.find((x) => x.from === i + 1), was = p.units.find((x) => x.to === i), here = i === p.cur;
          return [
            (u || (was && !p.units.some((x) => i + 1 >= x.from && i + 1 <= x.to))) && <h3 key={'u' + i}>{u ? u.name : 'Other pages'}</h3>,
            <div key={i} className={'ppdf-page' + (here ? ' on' : '')} data-menu-row>
              <button type="button" className="ppdf-go" aria-current={here ? 'page' : undefined} aria-label={`Page ${i + 1}`} onClick={() => p.go(i)}><PdfThumb src={p.src} n={i + p.first} size={size} rev={p.rev} wide={112} over={i} /></button>
              <span><b>{i + 1}</b>{p.menu && <button type="button" ref={moreRef(() => p.menu!(i))} className="ppdf-more" aria-label={`Page ${i + 1}: more`} disabled={!!p.busy} onClick={(e) => openMore(e.currentTarget, p.menu!(i))}><UiIcon name="more" size={18} /></button>}</span>
            </div>,
          ];
        })}
      </div>
    </PhoneSheet>
  );
}
