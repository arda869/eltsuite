import type { Editor } from '@tiptap/react';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { PAGED } from '../collab/word/pageNumbers';
import { lessMotion } from '../lib/motion';

// The cursor slides to its next place instead of jumping there, stays solid while somebody types and fades softly when
// they rest. The browser's own cursor is hidden only while ours is certainly where it would be. With anything
// else (words chosen, a word being composed, a finger, forced colours, less motion, a place that could be on two
// lines) the browser's is there, as always. Nothing here changes the text: it is one mark over it, moved by transform.

const NEAR = 2.6; // lines: further than this it is simply there
const SOLID = 560, HALF = 530; // how long it stays after a key, and how long each half of a blink lasts
type Place = { left: number; top: number; height: number; color: string };

let byHand = false; // the last press was a finger or a pen
const forced = typeof window === 'undefined' ? null : window.matchMedia('(forced-colors: active)'), coarse = typeof window === 'undefined' ? null : window.matchMedia('(pointer: coarse)');
if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => { byHand = e.pointerType !== 'mouse'; }, true);

const rectOf = (node: Text, from: number, to: number) => { const r = document.createRange(); r.setStart(node, from); r.setEnd(node, to); return r.getClientRects(); };
/** Beside a place in the text, the words or thing next to it on that side, within the same paragraph. */
function beside(node: Node, side: 'nextSibling' | 'previousSibling', line: Element): Node | null {
  let n: Node | null = node;
  while (n && n !== line && !n[side]) n = n.parentNode;
  if (!n || n === line) return null;
  n = n[side];
  while (n && n.nodeType === 1 && (n as Element).tagName !== 'BR' && (n as HTMLElement).contentEditable !== 'false') { const inner: Node | null = side === 'nextSibling' ? n.firstChild : n.lastChild; if (!inner) break; n = inner; }
  return n;
}
// Letters written from right to left, among or beside those that aren't: where the two meet, a place can be drawn at either end.
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/, LTR = /[A-Za-z\u00c0-\u024f\u0370-\u052f]/;
function eitherEnd(line: Element, text: Text, at: number) {
  const all = line.textContent ?? '';
  if (!RTL.test(all)) return getComputedStyle(line).direction === 'rtl' && LTR.test(all);
  if (getComputedStyle(line).direction === 'rtl' && !/[A-Za-z0-9\u00c0-\u024f\u0370-\u052f]/.test(all)) return false;
  const a = text.data[at - 1] ?? '', b = text.data[at] ?? '';
  return !((RTL.test(a) && RTL.test(b)) || (LTR.test(a) && LTR.test(b)));
}
/** Where the browser draws its cursor now, or null when that isn't certain. */
export function caretPlace(dom: HTMLElement): Place | null {
  const s = document.getSelection(), node = s?.focusNode, at = s?.focusOffset ?? 0;
  if (!s || !node || !s.isCollapsed || !dom.contains(node)) return null;
  const el = node.nodeType === 1 ? (node as HTMLElement) : node.parentElement;
  if (!el?.isContentEditable) return null;
  let r: DOMRect | undefined;
  if (node.nodeType === 3) {
    const text = node as Text, rects = rectOf(text, at, at);
    if (!text.length || rects.length !== 1) return null;
    r = rects[0];
    const line = el.closest('p, h1, h2, h3, h4, h5, h6, pre, li, td, th, div') ?? dom, away = (o?: DOMRect) => !!o && (Math.abs(o.top - r!.top) > 1 || Math.abs(o.height - r!.height) > 1);
    if (eitherEnd(line, text, at)) return null;
    // Between two lines, or two sizes, the browser may draw it at either.
    if (at > 0 && at < text.length) { if (away([...rectOf(text, at - 1, at)].at(-1)) || away(rectOf(text, at, at + 1)[0])) return null; }
    else for (const side of ['previousSibling', 'nextSibling'] as const) {
      if (at === (side === 'nextSibling' ? 0 : text.length) && text.length) continue;
      const n = beside(text, side, line);
      if (!n || (n as Element).tagName === 'BR' || (n.nodeType === 1 && (n as Element).classList.contains('ProseMirror-separator'))) continue;
      if (n.nodeType === 3) { const t = n as Text; if (!t.length || away(side === 'nextSibling' ? rectOf(t, 0, 1)[0] : [...rectOf(t, t.length - 1, t.length)].at(-1))) return null; }
      else if (n.nodeType === 1) { const b = (n as Element).getBoundingClientRect(); if (b.height && (b.top > r.bottom - 2 || b.bottom < r.top + 2)) return null; }
    }
  } else {
    // An empty line, or the one after a line break: the break there has the height of its text.
    const br = node.childNodes[at] as Element | undefined;
    if (br?.nodeType !== 1 || br.tagName !== 'BR') return null;
    r = br.getClientRects()[0];
  }
  if (!r || !(r.height > 0)) return null;
  // Something in the text that scrolls by itself may have taken it out of sight.
  for (let e: HTMLElement | null = el; e && e !== dom; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) {
    if (getComputedStyle(e).overflow === 'visible') continue;
    const b = e.getBoundingClientRect();
    if (r.left < b.left - 1 || r.left > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1) return null;
  }
  // The browser keeps its own inside the paragraph, whole pixels from where that starts.
  const block = el.closest('p, h1, h2, h3, h4, h5, h6, pre'), b = block?.getBoundingClientRect(), from = b?.left ?? 0;
  const left = Math.round(from + Math.floor(Math.min(r.left, b && block!.scrollWidth <= block!.clientWidth ? b.right - 1 : Infinity) - from + .01));
  return { left, top: Math.round(r.top), height: r.height, color: getComputedStyle(el).color };
}

/** Our cursor for one editor. `place` puts it where the cursor is now: call it when the page has been drawn again. */
export function smoothCaret(editor: Editor) {
  const view = editor.view, dom = view.dom as HTMLElement;
  const layer = document.createElement('div'), mark = document.createElement('i');
  layer.className = 'tc-layer'; layer.setAttribute('aria-hidden', 'true'); mark.className = 'tc-caret'; layer.append(mark);
  let home: HTMLElement | null = null, was: { x: number; y: number; h: number } | null = null, rest = 0, composing = false, moving = false, frame = 0, slide = false;
  const setHome = () => {
    const now = dom.parentElement;
    if (now === home && layer.isConnected) return !!home;
    home?.removeAttribute('data-caret');
    home = now;
    if (home) { home.append(layer); home.dataset.caret = 'own'; }
    return !!home;
  };
  const mine = (on: boolean) => { const whose = on ? 'ours' : 'own'; if (home && home.dataset.caret !== whose) home.dataset.caret = whose; };
  const hide = (native: boolean) => { window.clearTimeout(rest); was = null; mark.className = 'tc-caret'; if (native) mine(false); };
  const usable = () => !editor.isDestroyed && editor.isEditable && !byHand && !composing && !view.composing && !coarse?.matches && !forced?.matches && !lessMotion(dom) && document.hasFocus() && view.hasFocus();
  const blink = () => { mark.classList.toggle('is-off'); window.clearTimeout(rest); rest = window.setTimeout(() => { const same = was; if (!moving) place(false, true); if (was && was === same) blink(); }, HALF); };
  function place(glide: boolean, looking = false) {
    if (!usable()) return hide(true);
    const sel = editor.state.selection;
    if (!(sel instanceof TextSelection)) return hide(!(sel instanceof NodeSelection));
    if (!sel.empty) return hide(false);
    const p = caretPlace(dom);
    if (!p || !setHome()) return hide(true);
    // Measured against its own layer, so that a page made larger, or scrolled, needs nothing more.
    const o = layer.getBoundingClientRect(), k = o.width / (parseFloat(getComputedStyle(layer).width) || o.width || 1) || 1;
    const x = (p.left - o.left) / k, y = (p.top - o.top) / k, h = p.height / k;
    if (was && Math.abs(was.x - x) < .4 && Math.abs(was.y - y) < .4 && Math.abs(was.h - h) < .4) { if (looking) return; }
    else {
      mark.classList.toggle('is-gliding', glide && !!was && Math.abs(was.y - y) < h * NEAR);
      mark.style.transform = `translate(${x}px, ${y}px)`; mark.style.height = h + 'px';
      was = { x, y, h };
    }
    if (mark.style.color !== p.color) mark.style.color = p.color;
    mark.classList.add('is-here'); mark.classList.remove('is-off');
    mine(true);
    window.clearTimeout(rest);
    rest = window.setTimeout(blink, SOLID);
  }
  const soon = (glide: boolean) => { slide = frame ? slide && glide : glide; frame ||= requestAnimationFrame(() => { frame = 0; if (!editor.isDestroyed) place(slide); }); };
  // The text is laid out again (a picture has come, the pane is wider): it is simply there.
  const size = new ResizeObserver(() => laid());
  size.observe(dom);
  const off = () => hide(true), scrolled = (e: Event) => { if (was && e.target instanceof Node && e.target !== dom && dom.contains(e.target)) place(false); };
  const start = () => { composing = true; hide(true); }, end = () => { composing = false; soon(false); };
  const laid = () => { if (was) place(false); };
  const selected = () => { if (view.hasFocus()) soon(true); };
  const on = { blur: off, focus: () => soon(false) };
  dom.addEventListener('compositionstart', start); dom.addEventListener('compositionend', end); dom.addEventListener('focusout', off);
  document.addEventListener('selectionchange', selected); window.addEventListener('blur', off); window.addEventListener(PAGED, laid); window.addEventListener('focus', on.focus); window.addEventListener('scroll', scrolled, { capture: true, passive: true });
  editor.on('focus', on.focus); editor.on('blur', on.blur);
  if (view.hasFocus()) soon(false);
  return {
    place, soon,
    /** Lines are moving into place: it waits until they are there before it looks again by itself. */
    hold: (v: boolean) => { moving = v; },
    stop() {
      cancelAnimationFrame(frame); hide(true); size.disconnect(); layer.remove(); home?.removeAttribute('data-caret');
      dom.removeEventListener('compositionstart', start); dom.removeEventListener('compositionend', end); dom.removeEventListener('focusout', off);
      document.removeEventListener('selectionchange', selected); window.removeEventListener('blur', off); window.removeEventListener(PAGED, laid); window.removeEventListener('focus', on.focus); window.removeEventListener('scroll', scrolled, { capture: true });
      editor.off('focus', on.focus); editor.off('blur', on.blur);
    },
  };
}
