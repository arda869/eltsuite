import { E, T, lessMotion } from '../lib/motion';
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection } from '@tiptap/pm/state';
import { zoomOf } from '../lib/zoom';
import { elementName } from './elementKinds';

// Moving a part of a task or document: it lifts off the page as a small card under the pointer, its old
// place stays as a soft outline, the parts around the landing place make room, and it settles where it is
// let go. One way for every part, whether it is picked up by the dots beside it, by the dots in its rail
// or by the part itself. Nothing in the document changes until it lands, and Escape puts it back.

/** The node at a place, or null when the document is now too short to have one (`nodeAt` throws there). */
export const nodeAtSafe = (doc: PMNode, pos: number | null | undefined): PMNode | null =>
  typeof pos === 'number' && pos >= 0 && pos < doc.content.size ? doc.nodeAt(pos) : null;

const calm = () => lessMotion();
const START = 4; // how far the pointer moves before a press becomes a drag
const ROOM = 26; // how far the parts below the landing place move down
const EDGE = 56; // near the top or bottom edge, the page scrolls
const CARD = 400; // the card's widest
const PAD = 14; // the space inside it, at the sides
const TALL = 300; // the tallest the part is in it: a taller one is drawn smaller, down to half, then fades out
const HALF = 0.5;

// Only for the person writing: hints, settings, and boxes that are still empty. The card shows the part itself.
const WRITERS = '.hint, .ar-empty, .mini-none, .bd-placeholder, .up-settings, .cal-settings, .ck-settings, .wb-bar, .cd-lock, .cd-icon, .cd-mode, .match-edit .icon-btn, .ne-bar, .instr-bar, .ca-rich-items, .deck-setup, .md-start, .sel-note, .as-side, .bd-head, .cal-add, .match-edit > .btn, .match-edit ~ .btn';
const EMPTY_FIELDS = '.tbox-title, .r-title, .mcq-prompt';
const EMPTY_LINES = '.tl-title-in, .tl-sentence-in, .dg-title-in, .cal-title-in, .ck-prompt-in, .tt-title';

const VARS = ['--accent', '--accent-text', '--tint', '--paper', '--card', '--ink', '--muted', '--soft', '--hair', '--hair-strong', '--surface', '--serif', '--sans', '--app-c', '--c'];

/** A quiet copy of what is on the page: no typing, playing or loading in it. */
export function stillCopy(dom: HTMLElement): HTMLElement {
  const copy = dom.cloneNode(true) as HTMLElement;
  const was = dom.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((c, i) => { try { c.getContext('2d')?.drawImage(was[i], 0, 0); } catch { /* an empty picture will do */ } });
  const typed = dom.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
  copy.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea').forEach((f, i) => { f.value = typed[i]?.value ?? ''; });
  copy.querySelectorAll('iframe, video, audio').forEach((m) => m.removeAttribute('src'));
  for (const n of [copy, ...Array.from(copy.querySelectorAll<HTMLElement>('*'))]) {
    n.classList.remove('el-lift', 'el-lift-inline', 'el-lift-line', 'is-selected', 'ProseMirror-selectednode');
    n.removeAttribute('id');
    n.removeAttribute('contenteditable');
    n.removeAttribute('draggable');
  }
  return copy;
}

function onlyThePart(copy: HTMLElement) {
  copy.querySelectorAll(WRITERS).forEach((e) => e.remove());
  copy.querySelectorAll<HTMLInputElement>(EMPTY_FIELDS).forEach((f) => { if ('value' in f && !f.value.trim()) f.remove(); });
  copy.querySelectorAll<HTMLElement>(EMPTY_LINES).forEach((f) => { if (!f.textContent?.trim() || f.querySelector('.is-editor-empty')) (f.closest('.dg-ed-head') ?? f).remove(); });
  copy.querySelectorAll('.bank-preview').forEach((e) => { if (!e.textContent?.trim()) e.remove(); });
}

/** Where there is something to see in it, in the window's pixels: words, pictures, and boxes with a line or a colour. */
function seenIn(root: HTMLElement) {
  const all = root.getBoundingClientRect(), box = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity }, clips = new Map<Element, DOMRect>();
  const add = (r: DOMRect, el: Element) => {
    if (r.width < 1 || r.height < 1) return;
    let { left: l, top: t, right: rr, bottom: b } = r;
    for (let e: Element | null = el; e && e !== root; e = e.parentElement) { const c = clips.get(e); if (c) { l = Math.max(l, c.left); t = Math.max(t, c.top); rr = Math.min(rr, c.right); b = Math.min(b, c.bottom); } }
    if (rr <= l || b <= t) return;
    box.l = Math.min(box.l, l); box.t = Math.min(box.t, t); box.r = Math.max(box.r, rr); box.b = Math.max(box.b, b);
  };
  const walk = (el: Element) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return;
    const r = el.getBoundingClientRect();
    if (/hidden|clip|auto|scroll/.test(s.overflowX + s.overflowY)) clips.set(el, r);
    const drawn = el !== root && (/^(svg|img|canvas|video|picture|input|textarea|button|hr)$/i.test(el.tagName) || (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') || s.backgroundImage !== 'none' || (s.boxShadow !== 'none') || [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].some((w) => parseFloat(w) > 0));
    if (drawn) add(r, el);
    if (el instanceof SVGElement && el.tagName === 'svg') return;
    for (const n of el.childNodes) {
      if (n instanceof Element) walk(n);
      else if (n.nodeType === 3 && n.nodeValue?.trim()) { const q = document.createRange(); q.selectNodeContents(n); for (const c of q.getClientRects()) add(c, el); }
    }
  };
  walk(root);
  return box.r > box.l ? { x: Math.max(0, box.l - all.left), y: box.t - all.top, w: Math.min(all.right, box.r) - Math.max(all.left, box.l), h: box.b - box.t } : null;
}

/** Puts a copy on the page's own styles, outside the page. */
export function dressCard(card: HTMLElement, view: Editor['view'], copy: HTMLElement) {
  const from = getComputedStyle(view.dom);
  for (const v of VARS) { const x = from.getPropertyValue(v); if (x) card.style.setProperty(v, x); }
  const doc = document.createElement('div');
  doc.className = 'doc';
  const page = document.createElement('div');
  page.className = view.dom.className.replace('ProseMirror-focused', '') + ' drag-card__page';
  page.style.font = from.font;
  page.style.color = from.color;
  page.append(copy);
  doc.append(page);
  card.append(doc);
  card.setAttribute('aria-hidden', 'true');
  card.inert = true;
}

function scrollerOf(el: HTMLElement): HTMLElement {
  for (let e = el.parentElement; e; e = e.parentElement) if (/(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight) return e;
  return document.scrollingElement as HTMLElement;
}

// After a drag, the button coming up must not count as a click on what it was over.
export function noClickAfter() {
  const stop = (e: MouseEvent) => (e.preventDefault(), e.stopPropagation());
  window.addEventListener('click', stop, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener('click', stop, true), 0);
}

type Press = { clientX: number; clientY: number };

export function dragBlock(editor: Editor, at: number, press: Press, { now = false, onStart, onEnd }: { /** Already moving: no need to wait for it. */ now?: boolean; onStart?: () => void; onEnd?: () => void } = {}) {
  const { view } = editor;
  let from = at;
  const node = nodeAtSafe(view.state.doc, from);
  const dom = node && (view.nodeDOM(from) as HTMLElement | null);
  if (!node || !node.isBlock || !(dom instanceof HTMLElement) || !editor.isEditable) return;
  let x = press.clientX;
  let y = press.clientY;
  let on = false;
  let frame = 0;
  let target: { pos: number; y: number; left: number; width: number } | null = null;
  const card = document.createElement('div');
  card.className = 'drag-card';
  const hole = document.createElement('div');
  hole.className = 'drag-hole';
  const line = document.createElement('div');
  line.className = 'block-drop-line';
  const scroller = scrollerOf(view.dom as HTMLElement);
  const z = zoomOf(view.dom);

  // The parts that have moved down to make room, and how far each is from its own place just now.
  const moved = new Map<HTMLElement, { y: number; a: Animation }>();
  const shiftOf = (el: HTMLElement) => {
    let sum = 0;
    for (let e: HTMLElement | null = el; e && e !== view.dom; e = e.parentElement) if (moved.has(e)) sum += parseFloat(getComputedStyle(e).translate.split(' ')[1] ?? '0') || 0;
    return sum * z;
  };
  const rectOf = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const s = shiftOf(el);
    return { top: r.top - s, bottom: r.bottom - s, left: r.left, width: r.width, height: r.height };
  };
  const shift = (el: HTMLElement, to: number) => {
    const was = moved.get(el);
    if ((was?.y ?? 0) === to) return;
    const start = getComputedStyle(el).translate;
    was?.a.cancel();
    // The animation API, not styles: the editor watches its own markup and would draw the part again.
    const a = el.animate([{ translate: start === 'none' ? '0 0' : start }, { translate: `0 ${to}px` }], { duration: calm() ? 0 : T.move, easing: E.move, fill: 'forwards' });
    moved.set(el, { y: to, a });
  };

  // The spaces between parts, at the top level or inside the sub-task under the pointer (not for a
  // sub-task itself: sub-tasks don't go inside each other).
  const find = () => {
    const doc = view.state.doc;
    const end = from + node.nodeSize;
    let base = 0;
    let parent: PMNode = doc;
    let box = view.dom.getBoundingClientRect();
    const hit = document.elementFromPoint(x, y)?.closest('.subtask-node .st-ed-body');
    if (hit && view.dom.contains(hit) && node.type.name !== 'subTask') {
      const $p = doc.resolve(view.posAtDOM(hit, 0));
      for (let d = $p.depth; d > 0; d--)
        if ($p.node(d).type.name === 'subTask') {
          const start = $p.before(d);
          if (start >= from && start < end) break; // not into the part being moved
          base = start + 1;
          parent = $p.node(d);
          box = hit.getBoundingClientRect();
          break;
        }
    }
    const parts: { pos: number; el: HTMLElement; r: ReturnType<typeof rectOf> }[] = [];
    parent.forEach((_n, off) => {
      const el = view.nodeDOM(base + off);
      if (el instanceof HTMLElement) parts.push({ pos: base + off, el, r: rectOf(el) });
    });
    const next = parts.findIndex((p) => y < p.r.top + p.r.height / 2);
    const i = next < 0 ? parts.length : next;
    const pos = next < 0 ? base + parent.content.size : parts[i].pos;
    const stays = pos === from || pos === end;
    const above = parts[i - 1]?.r.bottom;
    const below = parts[i]?.r.top;
    const room = stays || next < 0 ? 0 : ROOM;
    const edge = above !== undefined && below !== undefined ? (above + below) / 2 : below !== undefined ? below - 4 : (above ?? box.top) + 6;
    const down = new Set(stays ? [] : parts.slice(i).map((p) => p.el));
    for (const el of moved.keys()) if (!down.has(el)) shift(el, 0);
    for (const el of down) shift(el, ROOM / z);
    const left = parts.length ? Math.min(...parts.map((p) => p.r.left)) : box.left;
    const right = parts.length ? Math.max(...parts.map((p) => p.r.left + p.r.width)) : box.right;
    target = stays ? null : { pos, y: edge + room / 2, left, width: right - left };
    line.classList.toggle('is-on', !!target);
    if (target) {
      line.style.left = target.left + 'px';
      line.style.width = target.width + 'px';
      line.style.top = target.y + 'px';
    }
  };

  const step = () => {
    frame = 0;
    if (!on) return;
    const s = scroller === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
    const by = y < s.top + EDGE ? y - s.top - EDGE : y > s.bottom - EDGE ? y - s.bottom + EDGE : 0;
    const was = scroller.scrollTop;
    if (by) scroller.scrollTop += Math.max(-16, Math.min(16, by / 4));
    card.style.transform = `translate(${x + 14}px, ${y + 12}px)`;
    find();
    const r = dom.getBoundingClientRect();
    // Its old place ends where the page does, not over what is under it.
    const top = Math.max(s.top, r.top - 6), bottom = Math.min(s.bottom, r.bottom + 6);
    hole.style.cssText = `left:${r.left - 8}px;top:${top}px;width:${r.width + 16}px;height:${Math.max(0, bottom - top)}px`;
    if (scroller.scrollTop !== was) again();
  };
  const again = () => { frame ||= requestAnimationFrame(step); };

  const start = () => {
    on = true;
    onStart?.();
    const r = dom.getBoundingClientRect(), name = node.isTextblock || !node.isBlock ? '' : elementName(node);
    const copy = stillCopy(dom);
    onlyThePart(copy);
    copy.style.margin = '0';
    dressCard(card, view, copy);
    const doc = card.firstElementChild as HTMLElement, page = doc.firstElementChild as HTMLElement;
    if (name) {
      const label = document.createElement('div');
      label.className = 'drag-card__name';
      label.innerHTML = '<svg width="8" height="13" viewBox="0 0 8 13">' + [1.5, 6.5, 11.5].map((cy) => [1.5, 6.5].map((cx) => `<circle cx="${cx}" cy="${cy}" r="1.5" fill="currentColor"/>`).join('')).join('') + '</svg>';
      label.append(name);
      card.prepend(label);
    }
    document.body.append(hole, line, card);
    // Measured as wide as it is on the page, then the whole of it is drawn to fit the card, with no empty room round it.
    page.style.width = r.width / z + 'px';
    card.classList.add('is-measured');
    const seen = node.type.name === 'columnBreak' ? null : seenIn(page);
    card.classList.remove('is-measured');
    if (!seen || seen.h < 6) { doc.remove(); card.classList.add('is-name'); if (!name) card.textContent = node.textContent || '¶'; }
    else {
      const wide = CARD - 2 * PAD, scale = Math.min(1, wide / seen.w, Math.max(HALF, TALL / seen.h)), high = Math.min(TALL, seen.h * scale);
      doc.style.cssText = `width:${Math.ceil(seen.w * scale) + 1}px;height:${Math.ceil(high) + 1}px`;
      page.style.cssText += `;zoom:${scale};margin:${-seen.y}px 0 0 ${-seen.x}px`;
      card.classList.toggle('is-long', seen.h * scale > TALL + 1);
    }
    document.body.classList.add('is-dragging-block');
    card.style.transform = `translate(${x + 14}px, ${y + 12}px)`;
    if (!calm()) card.animate([{ opacity: 0, scale: '1.02', rotate: '0deg' }, { opacity: 1, scale: '1', rotate: '1.2deg' }], { duration: T.show, easing: E.out });
    again();
  };
  const move = (e: PointerEvent) => {
    x = e.clientX;
    y = e.clientY;
    if (!on && Math.hypot(x - press.clientX, y - press.clientY) >= START) start();
    if (on) { e.preventDefault(); again(); }
  };

  const finish = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('blur', cancel);
    window.removeEventListener('keydown', key, true);
    scroller.removeEventListener('scroll', again);
    editor.off('transaction', follow);
    cancelAnimationFrame(frame);
    if (!on) return;
    on = false;
    line.remove();
    hole.remove();
    document.body.classList.remove('is-dragging-block');
    onEnd?.();
  };
  // Everything slides from where it stood to where it stands now.
  const settle = (before: Map<HTMLElement, number>, mine: HTMLElement | null, cardAt: DOMRect) => {
    for (const { a } of moved.values()) a.cancel();
    moved.clear();
    card.remove();
    if (calm()) return;
    for (const [el, top] of before) {
      if (el === mine || !el.isConnected) continue;
      const by = (top - el.getBoundingClientRect().top) / z;
      if (Math.abs(by) > 1) el.animate([{ translate: `0 ${by}px` }, { translate: '0 0' }], { duration: T.move, easing: E.move });
    }
    if (!mine) return;
    const r = mine.getBoundingClientRect();
    mine.animate([{ translate: `${(cardAt.left - r.left) / z}px ${(cardAt.top - r.top) / z}px`, scale: '.9', opacity: 0.5, transformOrigin: '0 0' }, { translate: '0 0', scale: '1', opacity: 1, transformOrigin: '0 0' }], { duration: T.pane, easing: E.out });
  };
  const partsNow = () => new Map(Array.from(view.dom.querySelectorAll<HTMLElement>(':scope > *, .subtask-node .st-ed-body > * > *')).map((el) => [el, el.getBoundingClientRect().top]));
  const cancel = () => {
    if (!on) return finish();
    const cardAt = card.getBoundingClientRect();
    const before = partsNow();
    finish();
    settle(before, dom.isConnected ? dom : null, cardAt);
  };
  const up = (e: PointerEvent) => {
    if (!on) return finish();
    x = e.clientX;
    y = e.clientY;
    find();
    noClickAfter();
    const to = target?.pos;
    if (to === undefined) return cancel();
    const { state } = view;
    const tr = state.tr;
    const end = from + node.nodeSize;
    const moving = state.doc.nodeAt(from)!;
    // A sub-task always keeps a line: moving out its only part leaves an empty one.
    const $f = state.doc.resolve(from);
    if ($f.parent.type.name === 'subTask' && $f.parent.childCount === 1) tr.replaceWith(from, end, state.schema.nodes.paragraph.create());
    else tr.delete(from, end);
    const place = tr.mapping.map(to, -1);
    const $to = tr.doc.resolve(place);
    if (!$to.parent.canReplaceWith($to.index(), $to.index(), moving.type)) return cancel(); // it doesn't fit there
    tr.insert(place, moving);
    if (NodeSelection.isSelectable(moving)) tr.setSelection(NodeSelection.create(tr.doc, place));
    const cardAt = card.getBoundingClientRect();
    const before = partsNow();
    finish();
    view.dispatch(tr);
    view.focus();
    const landed = view.nodeDOM(place);
    settle(before, landed instanceof HTMLElement ? landed : null, cardAt);
    if (landed instanceof HTMLElement) landed.scrollIntoView({ block: 'nearest' });
  };
  const key = (e: KeyboardEvent) => {
    if (!on || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    cancel();
  };
  // Someone else may be editing: keep hold of the right part, or let go if it has gone.
  const follow = ({ transaction }: { transaction: import('@tiptap/pm/state').Transaction }) => {
    if (!transaction.docChanged) return;
    from = transaction.mapping.map(from, 1);
    const still = nodeAtSafe(transaction.doc, from);
    if (!still || still.type !== node.type || still.nodeSize !== node.nodeSize) cancel();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('blur', cancel);
  window.addEventListener('keydown', key, true);
  scroller.addEventListener('scroll', again);
  editor.on('transaction', follow);
  if (now) start();
}
