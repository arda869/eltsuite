import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { inPart, partOf, pressed, type Part } from './piece';
import type { Who } from './sound';

/** play: hear it now. who: one of the two alone, where they stand apart. Null lets go. */
export type OnPart = (part: Part | null, more?: { play?: boolean; who?: Who }) => void;
/** Choosing a part of a phrase in a picture of it: a press, a drag (from one line to the next too), or the keyboard. Both pictures
 *  use it. Each syllable is an element with data-i, and data-who where the voice and the recording stand apart. A swipe up or down
 *  is the page's (touch-action: pan-y): then the browser takes the pointer back, and nothing is chosen. */
export function usePieces(box: RefObject<HTMLElement | null>, n: number, part: Part | null, onPart: OnPart, off = false) {
  const from = useRef<{ i: number; to: number; who?: Who; id: number } | null>(null), [drag, setDrag] = useState<Part | null>(null), [here, setHere] = useState(0), anchor = useRef(0), shown = drag ?? part, stop = part ? part[0] : Math.min(here, n - 1);
  useEffect(() => { from.current = null; setDrag(null); }, [n, off]);
  const cell = (e: PointerEvent) => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-i]'); return el && box.current?.contains(el) ? { i: Number(el.dataset.i), who: el.dataset.who as Who | undefined } : null; };
  const go = (i: number, who?: Who) => { setHere(i); const el = box.current?.querySelector<HTMLElement>(`[data-i="${i}"]${who ? `[data-who="${who}"]` : ''}`); el?.focus(); };
  const press = (i: number, who?: Who) => { if (off) return; anchor.current = i; setHere(i); onPart(pressed(part, i), { play: true, who }); };
  const keys = (e: KeyboardEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-i]'), step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!el || off || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = Number(el.dataset.i), who = el.dataset.who as Who | undefined;
    if (step) {
      e.preventDefault(); e.stopPropagation();
      const to = Math.max(0, Math.min(n - 1, i + step));
      if (e.shiftKey) { if (!part) anchor.current = i; else if (!inPart(part, anchor.current)) anchor.current = i === part[0] ? part[1] : part[0]; onPart(partOf(anchor.current, to)); } else if (part) onPart(null);
      go(to, who);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); e.stopPropagation();
      if (e.repeat) return;
      if (!inPart(part, i)) anchor.current = i;
      onPart(inPart(part, i) ? part : [i, i], { play: true, who });
    }
  };
  return {
    shown,
    hold: {
      onKeyDown: keys,
      onPointerDown: (e: PointerEvent) => { const c = cell(e); if (!c || e.button || off || !e.isPrimary) return; from.current = { ...c, to: c.i, id: e.pointerId }; if (e.pointerType === 'mouse') box.current?.setPointerCapture(e.pointerId); },
      onPointerMove: (e: PointerEvent) => { const f = from.current, c = f && f.id === e.pointerId ? cell(e) : null; if (!f || !c || c.i === f.to) return; f.to = c.i; setDrag(partOf(f.i, c.i)); },
      onPointerUp: (e: PointerEvent) => { const f = from.current; if (!f || f.id !== e.pointerId) return; from.current = null; if (!drag) { press(f.i, f.who); return; } setDrag(null); anchor.current = f.i; setHere(f.to); onPart(partOf(f.i, f.to), { play: true, who: f.who }); },
      onPointerCancel: () => { from.current = null; setDrag(null); },
    },
    /** One stop for the Tab key: the arrows go on from there. */
    cell: (i: number, who?: Who) => ({ 'data-i': i, 'data-who': who, tabIndex: i === stop ? 0 : -1, 'aria-pressed': inPart(shown, i), onFocus: () => setHere(i), /** A screen reader's own press has no pointer. */ onClick: (e: { detail: number }) => { if (!e.detail) press(i, who); } }),
  };
}
