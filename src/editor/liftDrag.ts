import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection } from '@tiptap/pm/state';
import { zoomOf } from '../lib/zoom';

// Moving a part of a task or document: it lifts off the page as a small card under the pointer, its old
// place stays as a soft outline, the parts around the landing place make room, and it settles where it is
// let go. One way for every part, whether it is picked up by the dots beside it, by the dots in its rail
// or by the part itself. Nothing in the document changes until it lands, and Escape puts it back.

/** The node at a place, or null when the document is now too short to have one (`nodeAt` throws there). */
export const nodeAtSafe = (doc: PMNode, pos: number | null | undefined): PMNode | null =>
  typeof pos === 'number' && pos >= 0 && pos < doc.content.size ? doc.nodeAt(pos) : null;

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.2, .8, .3, 1)';
const START = 4; // how far the pointer moves before a press becomes a drag
const ROOM = 26; // how far the parts below the landing place move down
const EDGE = 56; // near the top or bottom edge, the page scrolls
const CARD = 360; // the card's widest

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
    const a = el.animate([{ translate: start === 'none' ? '0 0' : start }, { translate: `0 ${to}px` }], { duration: calm() ? 0 : 170, easing: EASE, fill: 'forwards' });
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
    card.style.transform = `translate(${x + 14}px, ${y - 20}px)`;
    find();
    const r = dom.getBoundingClientRect();
    hole.style.cssText = `left:${r.left - 8}px;top:${r.top - 6}px;width:${r.width + 16}px;height:${r.height + 12}px`;
    if (scroller.scrollTop !== was) again();
  };
  const again = () => { frame ||= requestAnimationFrame(step); };

  const start = () => {
    on = true;
    onStart?.();
    const r = dom.getBoundingClientRect();
    const scale = Math.max(0.72, Math.min(1, CARD / r.width));
    const width = Math.min(CARD, r.width * scale + 30);
    const copy = stillCopy(dom);
    copy.style.margin = '0';
    dressCard(card, view, copy);
    const page = card.firstElementChild as HTMLElement;
    page.style.cssText = `width:${r.width / z}px;zoom:${scale * z}`;
    card.style.width = width + 'px';
    card.classList.toggle('is-long', r.height * scale > 200);
    document.body.append(hole, line, card);
    document.body.classList.add('is-dragging-block');
    card.style.transform = `translate(${x + 14}px, ${y - 20}px)`;
    if (!calm()) card.animate([{ opacity: 0, scale: '1.06', rotate: '0deg' }, { opacity: 1, scale: '1', rotate: '1.2deg' }], { duration: 180, easing: EASE });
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
      if (Math.abs(by) > 1) el.animate([{ translate: `0 ${by}px` }, { translate: '0 0' }], { duration: 220, easing: EASE });
    }
    if (!mine) return;
    const r = mine.getBoundingClientRect();
    mine.animate([{ translate: `${(cardAt.left - r.left) / z}px ${(cardAt.top - r.top) / z}px`, scale: '.9', opacity: 0.5, transformOrigin: '0 0' }, { translate: '0 0', scale: '1', opacity: 1, transformOrigin: '0 0' }], { duration: 260, easing: EASE });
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
