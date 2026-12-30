import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { ySyncPluginKey } from 'y-prosemirror';
import { linesOf } from './pagination';
import { focusRange, lineAt, type FocusSize } from './lineFocusCore';
import { Chevron } from '../components/Chevron';
import { useBackCloses } from '../lib/touch';
import { usePhone } from '../lib/useMedia';
import './doc-sheet.css';
import './word-tools.css';

// View → Line focus: a reading view where one, three or five lines stay clear and the rest of the
// document is shaded. ↑ and ↓ move it a line, Page Up and Page Down a band; a click moves it to
// that line. It follows the lines as they are drawn (zoom, a narrower window, someone else's edits).
// Escape leaves it and puts back the selection and the scroll. Only your screen changes: the shared
// document never does.
type Line = { top: number; bottom: number; left: number; right: number };

// Every line of text inside `root`, in page coordinates (client px).
function measureLines(root: HTMLElement): Line[] {
  const rects: { top: number; bottom: number; width: number; left: number; right: number }[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent?.trim() && !n.parentElement?.closest('[aria-hidden="true"], .ProseMirror-widget, style, script') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) if (r.width > 0.5 && r.height > 0.5) rects.push({ top: r.top, bottom: r.bottom, width: r.width, left: r.left, right: r.right });
  }
  const lines = linesOf(rects);
  return lines.map((l) => {
    const on = rects.filter((r) => r.bottom > l.top && r.top < l.bottom);
    return { ...l, left: Math.min(...on.map((r) => r.left)), right: Math.max(...on.map((r) => r.right)) };
  });
}

// The scrolling box the document is in.
function scrollerOf(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (/(auto|scroll)/.test(o) && p.scrollHeight > p.clientHeight + 2) return p;
  }
  return (document.scrollingElement as HTMLElement) ?? document.documentElement;
}

// The document area on screen: below the menus and the toolbar, to the bottom of the window.
function areaOf(el: HTMLElement): { top: number; bottom: number; left: number; right: number } {
  const r = ((el.closest('.cd-main') as HTMLElement | null) ?? el).getBoundingClientRect();
  const bar = el.closest('.cd')?.querySelector('.cd-bar');
  return { top: Math.max(0, r.top, bar ? bar.getBoundingClientRect().bottom : 0), bottom: window.innerHeight, left: r.left, right: r.right };
}

// While reading, no change made on this screen reaches the document; other people's edits still
// arrive. The toolbar and the menus rest until line focus ends (Undo there works on the shared text).
const READING = new PluginKey('lineFocusReading');
const readOnly = () => new Plugin({ key: READING, filterTransaction: (tr) => !tr.docChanged || !!tr.getMeta(ySyncPluginKey)?.isChangeOrigin });
function rest(root: HTMLElement | null, on: boolean) {
  const cd = root?.closest('.cd');
  const parts = [cd?.querySelector('.cd-bar'), document.querySelector('.document-menubar')];
  for (const el of parts) if (el) { if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert'); }
}

// `canWrite` says, when line focus ends, whether this person may still type: their access may have
// changed while they were reading, so the editor is never made editable again from what it was.
export function useLineFocus(editor: Editor | null, rootOf: () => HTMLElement | null, canWrite: () => boolean = () => true) {
  const [size, setSize] = useState<FocusSize | 0>(0);
  const saved = useRef<{ from: number; to: number; top: number; scroller: HTMLElement; editable: boolean } | null>(null);
  const start = useCallback((n: FocusSize | 0) => {
    const root = rootOf();
    if (n && !saved.current && root) {
      const scroller = scrollerOf(root);
      saved.current = { from: editor?.state.selection.from ?? 0, to: editor?.state.selection.to ?? 0, top: scroller.scrollTop, scroller, editable: !!editor?.isEditable };
      // Reading only: nothing typed while reading can reach the shared document.
      if (editor?.isEditable) editor.setEditable(false, false);
      if (editor && !editor.isDestroyed) { editor.unregisterPlugin(READING); editor.registerPlugin(readOnly()); }
      rest(root, true);
    }
    if (!n && saved.current) {
      const s = saved.current;
      saved.current = null;
      rest(rootOf(), false);
      if (editor && !editor.isDestroyed) {
        editor.unregisterPlugin(READING);
        if (s.editable && canWrite()) editor.setEditable(true, false);
        const max = editor.state.doc.content.size;
        try { editor.commands.setTextSelection({ from: Math.min(s.from, max), to: Math.min(s.to, max) }); } catch { /* the text changed */ }
        editor.view.focus();
      }
      requestAnimationFrame(() => { s.scroller.scrollTop = s.top; });
    }
    setSize(n);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, rootOf]);
  useEffect(() => () => {
    if (!saved.current) return;
    rest(rootOf(), false);
    if (editor && !editor.isDestroyed) { editor.unregisterPlugin(READING); if (saved.current.editable && canWrite()) editor.setEditable(true, false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);
  return { size, set: start, overlay: size ? <FocusOverlay size={size} rootOf={rootOf} onSize={(n) => start(n)} onClose={() => start(0)} /> : null };
}

function FocusOverlay({ size, rootOf, onSize, onClose }: { size: FocusSize; rootOf: () => HTMLElement | null; onSize: (n: FocusSize) => void; onClose: () => void }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [box, setBox] = useState<{ top: number; bottom: number; left: number; right: number } | null>(null);
  const [at, setAt] = useState(-1);
  const atRef = useRef(at);
  atRef.current = at;
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const bar = useRef<HTMLDivElement>(null), phone = usePhone();
  useBackCloses(phone, onClose);
  // Measure again whenever the text is drawn again: zoom, resize, scrolling, other people's edits.
  useLayoutEffect(() => {
    const root = rootOf();
    if (!root) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const found = measureLines(root);
        const r = areaOf(root);
        setLines(found);
        setBox({ top: Math.max(0, r.top), bottom: Math.min(window.innerHeight, r.bottom), left: r.left, right: r.right });
        // Start at the first line on screen, below the toolbars.
        setAt((cur) => (cur >= 0 ? Math.min(cur, found.length - 1) : Math.max(0, found.findIndex((l) => l.top >= Math.max(r.top, 160)))));
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    const mo = new MutationObserver(measure);
    mo.observe(root, { subtree: true, childList: true, characterData: true });
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { cancelAnimationFrame(frame); ro.disconnect(); mo.disconnect(); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [rootOf]);
  // Keep the clear lines on screen.
  const reveal = (i: number) => {
    const root = rootOf(), l = linesRef.current[i];
    if (!root || !l) return;
    const scroller = scrollerOf(root), view = scroller === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
    const top = Math.max(view.top, 140), bottom = view.bottom - (phone ? 160 : 80);
    if (l.top < top) scroller.scrollTop -= top - l.top + 24;
    else if (l.bottom > bottom) scroller.scrollTop += l.bottom - bottom + 24;
  };
  const move = (i: number) => { const n = Math.max(0, Math.min(linesRef.current.length - 1, i)); setAt(n); reveal(n); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, select, textarea, [role="dialog"]') && !bar.current?.contains(e.target as Node)) return;
      const i = atRef.current;
      const k = e.key;
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
      else if (k === 'ArrowDown') { e.preventDefault(); move(i + 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); move(i - 1); }
      else if (k === 'PageDown' || (k === ' ' && !e.shiftKey)) { e.preventDefault(); move(i + size); }
      else if (k === 'PageUp' || (k === ' ' && e.shiftKey)) { e.preventDefault(); move(i - size); }
      else if (k === 'Home' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); move(0); }
      else if (k === 'End' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); move(linesRef.current.length - 1); }
    };
    // A click on a line moves the focus there.
    const click = (e: MouseEvent) => {
      const root = rootOf();
      if (!root || !root.contains(e.target as Node)) return;
      setAt(lineAt(linesRef.current, e.clientY));
    };
    // No right-click menu on the text while reading: its commands would change the document.
    const menu = (e: MouseEvent) => { const root = rootOf(); if (root?.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation(); } };
    window.addEventListener('keydown', key, true);
    window.addEventListener('mousedown', click, true);
    window.addEventListener('contextmenu', menu, true);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('mousedown', click, true); window.removeEventListener('contextmenu', menu, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, onClose]);
  useEffect(() => { bar.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true }); }, []);
  const ok = lines.length > 0 && at >= 0 && box;
  const range = ok ? focusRange(lines.length, Math.min(at, lines.length - 1), size) : null;
  const band = range && ok ? { top: lines[range.from].top - 4, bottom: lines[range.to - 1].bottom + 4 } : null;
  return <>
    {band && box && <div className="lfo-shade" aria-hidden="true" style={{ left: box.left, width: box.right - box.left }}>
      <span style={{ top: box.top, height: Math.max(0, band.top - box.top) }} />
      <i className="lfo-band" style={{ top: band.top, height: band.bottom - band.top }} />
      <span style={{ top: band.bottom, height: Math.max(0, box.bottom - band.bottom) }} />
    </div>}
    <div ref={bar} className="lfo-bar" role="toolbar" aria-label="Line focus">
      <span className="lfo-title">Line focus</span>
      <span className="seg lfo-seg" role="radiogroup" aria-label="Lines to show">
        {([1, 3, 5] as const).map((n) => <button key={n} type="button" role="radio" aria-checked={size === n} className={size === n ? 'on' : ''} onClick={() => onSize(n)}>{n === 1 ? 'One line' : n === 3 ? 'Three lines' : 'Five lines'}</button>)}
      </span>
      <span className="lfo-hint" aria-live="polite">{ok && range ? `${range.to - range.from === 1 ? `Line ${range.from + 1}` : `Lines ${range.from + 1}–${range.to}`} of ${lines.length}.${phone ? '' : ' Press ↑ or ↓ to move, or Esc to leave.'}` : 'No text to read yet.'}</span>
      {phone && ok && <><button type="button" className="lfo-step" aria-label="Up" onClick={() => move(atRef.current - size)}><Chevron open size={18} /></button><button type="button" className="lfo-step" aria-label="Down" onClick={() => move(atRef.current + size)}><Chevron size={18} /></button></>}
      <button type="button" className="btn small-btn" onClick={onClose}>Leave line focus</button>
    </div>
  </>;
}
