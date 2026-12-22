import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';
import { NodeSelection, Plugin, PluginKey, TextSelection, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Select } from '../components/Select';
import { BlockMenu } from './BlockMenu';
import { DOTS, dragInline } from './nodes';
import { dragBlock, nodeAtSafe } from './liftDrag';
import { BAR_EDITORS, ELEMENT_STATE, elementKind, elementName, kindFlag, OPEN_SETTINGS, type BarChoice, type ElementProps } from './elementKinds';
export { openElementSettings } from './elementKinds';
import { presetName, presetsHere, untouchedPreset } from './startAs';
import './element-bar.css';

// The name inside a sentence: “Move gap”, but “Move IPA”.
const inSentence = (name: string) => name.split(' ').map((w) => (w.length > 1 && w === w.toUpperCase() ? w : w.toLowerCase())).join(' ');

// One edit window for every element in a task. Click an element (a gap, a picture, a table, a text
// box, matching…) and it stays as learners see it, lifted like a card picked up from the desk, and this
// window opens beside it: a header with its name and “Only you
// see this”, its main choices (Example and No correct answer where they apply), then all its
// settings (built from src/editor/ElementPanel.tsx), and ⋯ (Duplicate, Copy, Cut, Delete). Changes are
// kept as they are made: click away, or press Escape, to finish. Its six dots stand at its left edge:
// a block's in the margin outside its ring (the `el-lift` decoration below), and one in a line has a small
// strip on the edge itself, grey while you point at it and in the class colour when it is chosen.


// The room above the page that bars and panels keep clear of: under the app's top bar.
function roof(): number {
  let top = 8;
  for (const bar of Array.from(document.querySelectorAll<HTMLElement>('.topbar, .lesson-topbar, .rhl-head, .suite-topbar'))) {
    const r = bar.getBoundingClientRect();
    if (r.height && r.top <= 8 && r.bottom > top && r.bottom < window.innerHeight / 3) top = r.bottom + 8;
  }
  return top;
}

type Box = { left: number; top: number; right: number; bottom: number };
// Bars that the element bar and its Settings must never cover: the task's formatting bar, the
// instruction's bar and a card field's bar (they show while you write; hidden ones take no room).
const KEEP_CLEAR = '.task-editor > .toolbar, .instr-bar, .cf-pic-bar';
function barsInView(mine: readonly (Element | null)[]): Box[] {
  const out: Box[] = [];
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(KEEP_CLEAR))) {
    if (mine.some((m) => m && (m === el || m.contains(el)))) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom <= 0 || r.top >= window.innerHeight) continue;
    const css = getComputedStyle(el);
    if (css.visibility === 'hidden' || css.display === 'none' || css.opacity === '0') continue;
    out.push(r);
  }
  return out;
}
const meets = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
type Desc = { node?: PMNode; posBefore?: number; dom?: Node };
// The innermost element (one with a bar) around a place in the page.
function elementAt(editor: Editor, el: Node | null, skip: readonly string[]): number | null {
  const root = editor.view.dom;
  for (let n: Node | null = el; n && n !== root; n = n.parentNode) {
    const desc = (n as unknown as { pmViewDesc?: Desc }).pmViewDesc;
    if (desc?.node && desc.dom === n && hasElementBar(desc.node.type.name, skip)) {
      try {
        const pos = desc.posBefore;
        if (typeof pos === 'number' && nodeAtSafe(editor.state.doc, pos) === desc.node) return pos;
      } catch {
        /* not in the document any more */
      }
    }
  }
  return null;
}

function fromSelection(editor: Editor, skip: readonly string[]): number | null {
  const sel = editor.state.selection;
  if (sel instanceof NodeSelection && hasElementBar(sel.node.type.name, skip)) return sel.from;
  const $f = sel.$from;
  for (let d = $f.depth; d > 0; d--) {
    const type = $f.node(d).type.name;
    if (elementKind(type)?.within && !skip.includes(type)) return $f.before(d);
  }
  return null;
}

const inside = (el: EventTarget | null, sel: string) => el instanceof Element && !!el.closest(sel);
const OURS = '.el-win, .el-rail, .el-strip, .el-bar, .el-panel, .block-menu, .menu, .sel-list, .nsel-pop, [role="listbox"], .modal, .win, .ask, [role="dialog"], .lesson-tools-row';

// The element with the bar is lifted (element-bar.css): a node decoration, so ProseMirror draws the class
// itself and nobody else's edits take it away.
const LIFT = new PluginKey<number | null>('elementLift');
const liftPlugin = () => new Plugin<number | null>({
  key: LIFT,
  state: {
    init: () => null,
    apply(tr, was) {
      const set = tr.getMeta(LIFT) as number | null | undefined;
      if (set !== undefined) return set;
      if (was === null || !tr.docChanged) return was;
      const r = tr.mapping.mapResult(was, 1);
      return r.deleted ? null : r.pos;
    },
  },
  props: {
    decorations(state) {
      const at = LIFT.getState(state);
      const node = at === null || at === undefined ? null : nodeAtSafe(state.doc, at);
      return node && node.isBlock ? DecorationSet.create(state.doc, [Decoration.node(at!, at! + node.nodeSize, { class: node.isTextblock ? 'el-lift el-lift-line' : 'el-lift' })]) : null;
    },
  },
});

/** Whether a part has its own bar here (`skip`: kinds this editor gives tools of its own). */
export const hasElementBar = (type: string, skip: readonly string[] = []) => !!elementKind(type) && !skip.includes(type);

export function ElementBar({ editor, host, space, skip = [] }: { editor: Editor; host: HTMLElement | null; space: string; skip?: readonly string[] }) {
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  useLayoutEffect(() => {
    BAR_EDITORS.add(editor);
    const dom = editor.view.dom as HTMLElement;
    dom.classList.add('has-el-bar');
    return () => {
      BAR_EDITORS.delete(editor);
      dom.classList.remove('has-el-bar');
    };
  }, [editor]);
  // The element last clicked or focused in the page (an answer box inside matching, say), which the
  // editor's own selection doesn't follow.
  const focusEl = useRef<Node | null>(null);
  const [away, setAway] = useState(true);
  const [pressing, setPressing] = useState(false);
  const [panel, setPanel] = useState<number | null>(null);
  const [menu, setMenu] = useState<DOMRect | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  const target = (): number | null => {
    if (away || !editor.isEditable) return null;
    // While its Settings are open, the bar stays on that element, wherever the cursor went.
    const open = panel !== null ? nodeAtSafe(editor.state.doc, panel) : null;
    if (open && hasElementBar(open.type.name, skip)) return panel;
    const sel = editor.state.selection;
    if (sel instanceof NodeSelection && hasElementBar(sel.node.type.name, skip)) return sel.from;
    const f = focusEl.current;
    if (f && f.isConnected && editor.view.dom.contains(f)) {
      const at = elementAt(editor, f, skip);
      if (at !== null) return at;
    }
    return fromSelection(editor, skip);
  };
  const pos = target();
  const hover = useHoverStrip(editor, host, skip, pos);
  const node = pos === null ? null : nodeAtSafe(editor.state.doc, pos);
  const kind = node ? elementKind(node.type.name) : undefined;

  // Lift the element the window is for: a block, or one in a line of text (a gap, a drop-down).
  useLayoutEffect(() => {
    if (editor.isDestroyed) return;
    editor.registerPlugin(liftPlugin());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(LIFT); };
  }, [editor]);
  // A block is lifted by a node decoration. An element in a line is lifted on its own box: a decoration
  // would draw it again, and the answer being typed in it would lose the cursor.
  // A multiple choice listed under its sentence is a question of its own to the eye: its sentence (the
  // line it stands in) and its options are lifted together, like a block, with its number inside the ring.
  const listedAt = (): number | null => {
    if (!node || node.isBlock || pos === null || editor.isDestroyed || !listedLine(editor.view.nodeDOM(pos) as HTMLElement | null)) return null;
    const $p = editor.state.doc.resolve(pos);
    return $p.depth > 0 ? $p.before() : null;
  };
  const lineAt = listedAt();
  const lift = node && node.isBlock ? pos : lineAt;
  const inlineLifted = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const own = node && !node.isBlock && lineAt === null && pos !== null && !editor.isDestroyed ? (editor.view.nodeDOM(pos) as HTMLElement | null) : null;
    const el = own instanceof HTMLElement ? own : null;
    const was = inlineLifted.current;
    if (was && was !== el) was.classList.remove('el-lift', 'el-lift-inline');
    if (el) el.classList.add('el-lift', 'el-lift-inline');
    inlineLifted.current = el;
  });
  useEffect(() => () => inlineLifted.current?.classList.remove('el-lift', 'el-lift-inline'), []);
  useEffect(() => {
    if (editor.isDestroyed || LIFT.getState(editor.state) === undefined || LIFT.getState(editor.state) === lift) return;
    editor.view.dispatch(editor.state.tr.setMeta(LIFT, lift).setMeta('addToHistory', false));
  });

  // The panel belongs to one element: it closes when another is chosen.
  const shownPos = useRef<number | null>(null);
  shownPos.current = pos;
  useEffect(() => {
    if (panel !== null && pos !== panel) setPanel(null);
  });

  useEffect(() => {
    const view = editor.view;
    const onTr = ({ transaction }: { transaction: Transaction }) => {
      // An element changed from its bar or panel is replaced in place: keep its panel on it, wherever
      // text was typed around it.
      const follow = (p: number) => {
        const before = transaction.mapping.map(p, -1);
        const after = transaction.mapping.map(p, 1);
        return before !== after && nodeAtSafe(transaction.doc, before) && elementKind(nodeAtSafe(transaction.doc, before)!.type.name) ? before : after;
      };
      if (transaction.docChanged) setPanel((p) => (p === null ? p : follow(p)));
      // An element just added here (from Add to the task, say) is selected: show its bar, even
      // though the last click was in the window that added it.
      const sel = transaction.selection;
      if (transaction.docChanged && transaction.selectionSet && !transaction.getMeta('y-sync$') && sel instanceof NodeSelection && hasElementBar(sel.node.type.name, skip)) setAway(false);
      redraw();
    };
    // A card of an activity has an editor of its own, with its bar over the card: this bar steps aside,
    // so the two never show at once. An element's own field (an option, say) puts its bar in the task's
    // bar row instead (InstrEditor), so this bar stays, with the element's settings.
    const nested = (t: Node) => {
      const el = t instanceof Element ? t : t.parentElement;
      const own = el?.closest('.instr-wrap, .ProseMirror');
      return !!own && own !== view.dom && view.dom.contains(own) && !!own.closest('.ca-editor-node, .pick-node');
    };
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (inside(t, OURS)) return;
      if (nested(t)) {
        setPanel(null);
        setAway(true);
        return;
      }
      if (host?.contains(t)) {
        focusEl.current = view.dom.contains(t) ? t : null;
        // The window waits for the button to come up, so it never lands under a click still going on.
        setPressing(true);
        setAway(false);
        // A click in the element's own text keeps its panel; anywhere else closes it.
        const at = view.dom.contains(t) ? elementAt(editor, t, skip) : null;
        setPanel((p) => (p !== null && at === p ? p : null));
        redraw();
        return;
      }
      setPanel(null);
      setAway(true);
    };
    const focus = (e: FocusEvent) => {
      const t = e.target as Node;
      if (inside(t, OURS)) return;
      if (nested(t)) {
        setAway(true);
        return;
      }
      if (t === view.dom) {
        focusEl.current = null;
        setAway(false);
      } else if (view.dom.contains(t)) {
        focusEl.current = t;
        setAway(false);
      }
      redraw();
    };
    const open = (e: Event) => {
      const p = Number((e as CustomEvent<number>).detail);
      if (!Number.isFinite(p) || !nodeAtSafe(editor.state.doc, p)) return;
      setAway(false);
      setPanel(p);
    };
    const keys = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const t = e.target as Node;
      // A field that finishes with Escape itself (a board square being typed on) has it first.
      if (t instanceof HTMLElement && t.closest('[data-own-escape]')) return;
      const inPanel = panelRef.current?.contains(t);
      const inEditor = view.dom.contains(t) || barRef.current?.contains(t) || railRef.current?.contains(t) || t === document.body;
      if (!inPanel && !inEditor) return;
      // Escape finishes: the window closes, every change is kept and the cursor goes just after the element.
      setPanel(null);
      const p = shownPos.current;
      if (p === null) return;
      const sel = editor.state.selection;
      e.preventDefault();
      e.stopPropagation();
      const n = nodeAtSafe(editor.state.doc, p);
      if (n && sel instanceof NodeSelection) {
        try {
          view.dispatch(editor.state.tr.setSelection(TextSelection.near(editor.state.doc.resolve(p + n.nodeSize))));
        } catch {
          /* keep it */
        }
      }
      focusEl.current = null;
      setAway(true);
      view.focus();
    };
    editor.on('transaction', onTr);
    editor.on('focus', redraw);
    document.addEventListener('mousedown', down, true);
    const up = () => window.setTimeout(() => setPressing(false), 0);
    window.addEventListener('mouseup', up, true);
    window.addEventListener('pointercancel', up, true);
    document.addEventListener('focusin', focus);
    document.addEventListener('keydown', keys, true);
    view.dom.addEventListener(OPEN_SETTINGS, open);
    window.addEventListener(ELEMENT_STATE, redraw);
    return () => {
      window.removeEventListener(ELEMENT_STATE, redraw);
      editor.off('transaction', onTr);
      editor.off('focus', redraw);
      document.removeEventListener('mousedown', down, true);
      window.removeEventListener('mouseup', up, true);
      window.removeEventListener('pointercancel', up, true);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('keydown', keys, true);
      view.dom.removeEventListener(OPEN_SETTINGS, open);
    };
  }, [editor, host, panel, skip]);

  // Follow the element as the page scrolls or the text moves. The window goes beside the element where
  // there is room (for one in a line of text, beside the words around it, so they stay readable), else
  // under it, else over it. It never covers the element, the task's bars or the top of the window.
  type Place = { top: number; left: number; width?: number; hide: boolean; maxHeight: number; side: 'right' | 'left' | 'below' | 'above' | 'over'; arrow: number; rail: { top: number; left: number; height: number } | null };
  const [place, setPlace0] = useState<Place | null>(null);
  // Only a real move sets state: setting the same place from a layout effect would keep re-rendering.
  const placeRef = useRef(place);
  const setPlace = (next: Place | null) => {
    const o = placeRef.current;
    const same = (a: Place, b: Place) => Math.abs(a.top - b.top) < 1.5 && Math.abs(a.left - b.left) < 1.5 && a.hide === b.hide && Math.abs(a.maxHeight - b.maxHeight) < 1.5 && a.side === b.side && Math.abs(a.arrow - b.arrow) < 1.5
      && (a.rail === b.rail || (!!a.rail && !!b.rail && Math.abs(a.rail.top - b.rail.top) < 1.5 && Math.abs(a.rail.left - b.rail.left) < 1.5 && Math.abs(a.rail.height - b.rail.height) < 1.5));
    if (o === next || (o && next && same(o, next))) return;
    placeRef.current = next;
    setPlace0(next);
  };
  const tries = useRef(0);
  const measure = useCallback((): void => {
    const p = shownPos.current;
    const win = barRef.current;
    if (p === null || !win) return setPlace(null);
    const dom = editor.view.nodeDOM(p) as HTMLElement | null;
    // A node view's outer box can be empty (display: contents) or not laid out yet: use what is inside it,
    // and look again on the next frame.
    let r = dom?.getBoundingClientRect?.();
    if (dom && r && !r.width && !r.height) r = (dom.querySelector('[data-node-view-wrapper]') ?? dom.firstElementChild)?.getBoundingClientRect() ?? r;
    // An element in a line (a picture) can be taller than its line box: take all of what it draws.
    if (dom && r && (r.width || r.height)) {
      let { left, top, right, bottom } = r;
      for (const el of [dom.querySelector('[data-node-view-wrapper]'), dom.firstElementChild, dom.querySelector('img, canvas, video, figure')]) {
        const b = el?.getBoundingClientRect();
        if (!b || (!b.width && !b.height)) continue;
        left = Math.min(left, b.left); top = Math.min(top, b.top); right = Math.max(right, b.right); bottom = Math.max(bottom, b.bottom);
      }
      if (top !== r.top || bottom !== r.bottom || left !== r.left || right !== r.right) r = new DOMRect(left, top, right - left, bottom - top);
    }
    if (!r || (!r.width && !r.height)) {
      if (tries.current++ < 30) requestAnimationFrame(() => measure());
      return setPlace(null);
    }
    tries.current = 0;
    const node0 = nodeAtSafe(editor.state.doc, p);
    const line = dom && !node0?.isBlock ? listedLine(dom) : null;
    if (line) r = line.getBoundingClientRect();
    const inline = !node0?.isBlock && !line;
    // A lifted block's ring stands 12 px outside it (element-bar.css); the window and the rail keep clear of it.
    const ring = inline ? 4 : 12;
    const box: Box = { left: r.left - ring, top: r.top - ring, right: r.right + ring, bottom: r.bottom + ring };
    const top0 = roof();
    const wide = document.documentElement.clientWidth; // without the scrollbar
    const w = Math.min(WIN_W, wide - 16);
    // Its full height: the header and the row, and all of the settings under them.
    const body = win.querySelector<HTMLElement>('.el-panel');
    const h = Math.max(48, win.offsetHeight - (body?.clientHeight ?? 0) + (body?.scrollHeight ?? 0));
    const others = barsInView([win, railRef.current]);
    // The page scrolls in a box (the lesson's frame): above its top edge, and below its bottom, nothing shows.
    let clipTop = top0;
    let clipBottom = window.innerHeight - 8;
    for (let a = dom?.parentElement ?? null; a; a = a.parentElement) {
      if (getComputedStyle(a).overflowY === 'visible') continue;
      const ar = a.getBoundingClientRect();
      clipTop = Math.max(clipTop, ar.top);
      if (ar.bottom > clipTop + 160) clipBottom = Math.min(clipBottom, ar.bottom);
    }
    // Room for the window below the scrolling box too: only the window's own edge counts.
    const floor = window.innerHeight - 8;
    let ceiling = clipTop;
    const across = (o: Box) => o.left < box.right && o.right > box.left;
    // Bars over the page (the task's formatting bar) keep the window under them.
    for (const o of others) if (o.bottom <= box.top && o.bottom > ceiling - 1 && o.top < clipTop + 80) ceiling = Math.max(ceiling, o.bottom + 6);
    const hide = r.bottom < clipTop || r.top > clipBottom || others.some((o) => across(o) && o.top <= r.top + 1 && o.bottom >= r.bottom - 1);
    const free = (b: Box) => !others.some((o) => meets(b, o));
    // Beside: right of the words around it (an element in a line) or of the element, from its top.
    // Beside: right of the words around it (an element in a line) or of the element, from its top. Where
    // the words further down are too wide, the window is shorter there and scrolls inside itself.
    let next: Omit<Place, 'hide' | 'rail'> | null = null;
    for (const tall of [h, 480, 400, 320, 240].filter((x, i) => i === 0 || x < h)) {
      const top = Math.max(ceiling, Math.min(box.top - 8, floor - tall));
      const height = Math.min(tall, floor - top);
      if (height < Math.min(h, 240)) continue;
      const sideLeft = Math.max(box.right, inline ? wordsRight(dom, top, top + height) : box.right) + 16;
      if (sideLeft + w > wide - 8 || !free({ left: sideLeft, top, right: sideLeft + w, bottom: top + height })) continue;
      next = { side: 'right', top, left: sideLeft, maxHeight: height, arrow: Math.max(12, Math.min(height - 24, (box.top + box.bottom) / 2 - top - 8)) };
      break;
    }
    // Where a little less than its width is free beside a block (the pane next to a task), the window is
    // that much narrower and stands there, not under the block or on it.
    const beside = Math.floor(wide - 8 - (r.right + 4));
    if (!next && !inline && beside >= WIN_MIN && beside < w + 24) {
      const width = Math.min(w, beside);
      for (const tall of [h, 480, 400, 320, 240].filter((x, i) => i === 0 || x < h)) {
        const top = Math.max(ceiling, Math.min(box.top - 8, floor - tall)), height = Math.min(tall, floor - top);
        if (height < Math.min(h, 240) || !free({ left: wide - 8 - width, top, right: wide - 8, bottom: top + height })) continue;
        next = { side: 'over', top, left: wide - 8 - width, width, maxHeight: height, arrow: 0 };
        break;
      }
    }
    const left = Math.max(8, Math.min(inline ? r.left - 16 : box.left, wide - w - 8));
    const arrow = Math.max(12, Math.min(w - 28, (inline ? (r.left + r.right) / 2 : box.left + 40) - left - 8));
    const under = box.bottom + 10, above = box.top - 10 - h;
    if (!next && under + h <= floor && free({ left, top: under, right: left + w, bottom: under + h })) next = { side: 'below', top: under, left, maxHeight: floor - under, arrow };
    if (!next && above >= ceiling && free({ left, top: above, right: left + w, bottom: above + h })) next = { side: 'above', top: above, left, maxHeight: h, arrow };
    if (!next) {
      // Left of it, past its six dots.
      const top = Math.max(ceiling, Math.min(box.top - 8, floor - h)), height = Math.min(h, floor - top);
      const leftOf = box.left - (inline ? 0 : 8 + RAIL_W) - 16 - w;
      if (!inline && leftOf >= 8 && height >= Math.min(h, 240) && free({ left: leftOf, top, right: leftOf + w, bottom: top + height }))
        next = { side: 'left', top, left: leftOf, maxHeight: height, arrow: Math.max(12, Math.min(height - 24, (box.top + box.bottom) / 2 - top - 8)) };
    }
    if (!next) {
      // Not all of it fits anywhere: the larger side, scrolling inside itself.
      const roomUnder = floor - Math.max(under, ceiling), roomAbove = box.top - 10 - ceiling, least = Math.min(h, 200);
      if (roomUnder >= least) next = { side: 'below', top: Math.max(under, ceiling), left, maxHeight: roomUnder, arrow };
      else if (roomAbove >= least) next = { side: 'above', top: box.top - 10 - Math.min(h, roomAbove), left, maxHeight: roomAbove, arrow };
      else {
        // The element fills the screen: over it, at the right of the window, never past an edge.
        const from = floor - ceiling >= least ? ceiling : top0;
        const height = Math.min(h, floor - from);
        next = { side: 'over', top: Math.max(from, Math.min(box.top - 8, floor - height)), left: wide - w - 8, maxHeight: height, arrow: 0 };
      }
    }
    // Whatever was chosen, all of it is inside the window.
    const drawn = Math.min(h, next.maxHeight, floor - 8);
    next.top = Math.max(8, Math.min(next.top, floor - drawn));
    next.maxHeight = Math.min(next.maxHeight, floor - next.top);
    next.left = Math.max(8, Math.min(next.left, wide - (next.width ?? w) - 8));
    // A block's six dots: a rail outside its ring, in the margin, as tall as the block (at most 28 px).
    const rail = inline ? stripAt(dom!) : { left: Math.round(box.left - 8 - RAIL_W), top: Math.round(Math.max(box.top, Math.min(box.bottom - 28, (box.top + box.bottom) / 2 - 14))), height: 28 };
    setPlace({ ...next, top: Math.round(next.top), left: Math.round(next.left), maxHeight: Math.round(next.maxHeight), arrow: Math.round(next.arrow), hide, rail });
  }, [editor]);
  useLayoutEffect(() => {
    measure();
  });
  useEffect(() => {
    const win = barRef.current;
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measure());
    if (win && ro) {
      ro.observe(win);
      const body = win.querySelector('.el-panel');
      if (body?.firstElementChild) ro.observe(body.firstElementChild);
    }
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  });

  // A new element that is still empty opens its Settings by itself.
  const seen = useRef<PMNode | null>(null);
  useEffect(() => {
    if (!node || pos === null || seen.current === node) return;
    const fresh = seen.current === null || seen.current.type !== node.type;
    seen.current = node;
    if (fresh && kind?.empty?.(node) && kind.Panel) setPanel(pos);
  }, [node, pos, kind]);

  // Pointing at an element in a line shows its strip; pressing the strip chooses it or drags it.
  const pointed = hover && (
    <div className="el-strip" style={{ top: hover.top, left: hover.left, height: hover.height }} data-tip="Drag to move · click to choose" onPointerDown={(e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragInline(editor, hover.pos, e, () => setAway(false));
    }}>
      {DOTS}
    </div>
  );
  if (pos === null || !node || !kind) return pointed ? createPortal(pointed, document.body) : null;
  const update = (attrs: Record<string, unknown>) => {
    const now = nodeAtSafe(editor.state.doc, pos);
    if (!now) return;
    const was = editor.state.selection;
    const tr = editor.state.tr.setNodeMarkup(pos, undefined, { ...now.attrs, ...attrs });
    // An item with no text of its own is replaced when it changes: keep it selected.
    if (was instanceof NodeSelection && was.from === pos) tr.setSelection(NodeSelection.create(tr.doc, pos));
    editor.view.dispatch(tr);
  };
  const props: ElementProps = { editor, node, pos, space, update };
  // A new element that is still as it was made can start another way (Gap: word formation).
  const started = untouchedPreset(node);
  // One control per job: where its own choices cover the ways to start, there is no “Start as”.
  const own = kind.ownStart;
  const into = own && own !== true ? own : null;
  const extra = into && started ? presetsHere(node).filter((p) => !(p.key in into.same)) : [];
  const startIn = (c: Extract<BarChoice, { type: 'select' }>) => {
    if (!into || c.label !== into.choice || !started) return c;
    const way = (v: string) => extra.find((p) => p.key === v)?.key ?? Object.keys(into.same).find((k) => into.same[k] === v && presetsHere(node).some((p) => p.key === k));
    return {
      ...c,
      value: extra.some((p) => p.key === started) ? started : c.value,
      options: [...c.options, ...extra.map((p) => ({ value: p.key, label: presetName(p.key) }))],
      set: (v: string) => { const k = way(v); if (k) { if (k !== started) restart(k); } else c.set(v); },
    };
  };
  const restart = (key: string) => {
    const made = presetsHere(node).find((p) => p.key === key)?.make();
    const now = nodeAtSafe(editor.state.doc, pos);
    if (!made || !now) return;
    const next = editor.schema.nodeFromJSON(made);
    const tr = editor.state.tr.replaceWith(pos, pos + now.nodeSize, next);
    tr.setSelection(NodeSelection.create(tr.doc, pos));
    editor.view.dispatch(tr);
  };
  const name = elementName(node);
  const choices = kind.choices?.(props) ?? [];
  const block = node.isBlock;
  // Listed under its sentence, a multiple choice is a block to the eye: its six dots go in the margin.
  const listed = !block && !!listedLine(editor.view.nodeDOM(pos) as HTMLElement | null);
  const keep = (e: React.MouseEvent) => {
    // Clicks in the bar keep the cursor and the selection where they are.
    // A table in the window (an activity's list) is typed in like a field: its cells take the cursor.
    if (!(e.target as HTMLElement).closest('input, textarea, .ig')) e.preventDefault();
  };
  const Panel = kind.Panel && (kind.hasPanel?.(node) ?? true) ? kind.Panel : undefined;
  const grip = (
    <span
      className="el-grip"
      role="button"
      tabIndex={0}
      aria-label={`Move ${inSentence(name)}: drag, or press Enter for the menu`}
      data-tip="Drag to move · click for the menu"
      onPointerDown={
        block
          ? (e) => { if (e.button === 0) dragBlock(editor, pos, e); }
          : (e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              const anchor = e.currentTarget.getBoundingClientRect();
              dragInline(editor, pos, e, () => setMenu(anchor));
            }
      }
      onClick={block ? (e) => setMenu(e.currentTarget.getBoundingClientRect()) : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setMenu(e.currentTarget.getBoundingClientRect());
        }
      }}
    >
      {DOTS}
    </span>
  );
  const row = [
    started && !own && (
      <span key="start" className="el-start">
        <span className="el-start-l" aria-hidden="true">Start as</span>
        <Select className="el-bsel" label="Start as" value={started} options={presetsHere(node).map((p) => ({ v: p.key, label: presetName(p.key) }))} onChange={restart} />
      </span>
    ),
    ...choices.map((c, i) =>
      c.type === 'seg' ? (
        <span key={i} className="el-bseg" role="radiogroup" aria-label={c.label}>
          {c.options.map((o) => (
            <button key={o.value} type="button" role="radio" aria-checked={c.value === o.value} className={'ne-btn' + (c.value === o.value ? ' on' : '')} data-tip={o.tip} onClick={() => c.set(o.value)}>
              {o.label}
            </button>
          ))}
        </span>
      ) : c.type === 'select' ? (
        ((s) => <Select key={i} className="el-bsel" label={s.label} value={s.value} options={s.options.map((o) => ({ v: o.value, label: o.label }))} onChange={(v) => s.set(v)} />)(startIn(c))
      ) : (
        <button key={i} type="button" className={'ne-btn' + (c.pressed ? ' on' : '')} aria-pressed={c.pressed} disabled={c.disabled} data-tip={c.tip} onClick={c.run}>
          {c.label}
        </button>
      ),
    ),
    kindFlag(kind.example, node) && (
      <button key="example" type="button" className={'ne-btn el-toggle' + (node.attrs.example ? ' on' : '')} aria-pressed={!!node.attrs.example} data-tip="Example: learners see the answer, and it isn’t marked" onClick={() => update({ example: !node.attrs.example })}>
        Example
      </button>
    ),
    kindFlag(kind.noAnswer, node) && (
      <button key="none" type="button" className={'ne-btn el-toggle' + (node.attrs.noCorrectAnswer ? ' on' : '')} aria-pressed={!!node.attrs.noCorrectAnswer} data-tip="Collect answers without marking them right or wrong" onClick={() => update({ noCorrectAnswer: !node.attrs.noCorrectAnswer })}>
        No correct answer
      </button>
    ),
  ].filter(Boolean);
  // One window for every element: its name, its main choices, then the rest of its
  // settings. Nothing to press when you're done: click away, or press Escape.
  const win = (
    <div
      ref={barRef}
      className={'el-win' + (block || listed ? ' is-block' : ' is-inline') + (place ? ' at-' + place.side : '')}
      role="dialog"
      aria-label={`${name} settings window`}
      style={place ? { top: place.top, left: place.left, width: place.width, maxHeight: place.maxHeight, visibility: place.hide || pressing ? 'hidden' : undefined, pointerEvents: pressing ? 'none' : undefined, ['--el-arrow' as string]: `${place.arrow}px` } : { visibility: 'hidden', top: 0, left: 0 }}
      onMouseDown={keep}
      onKeyDown={(e) => e.key !== 'Escape' && (e.target as HTMLElement).closest('.el-panel') && e.stopPropagation()}
    >
      <div className="el-win-head">
        <span className="el-name">{name}</span>
        <button type="button" className="ne-btn el-more" aria-label={`More for ${inSentence(name)}: duplicate, copy, move or delete`} aria-haspopup="menu" aria-expanded={!!menu} data-tip="Duplicate, copy, move or delete" onClick={(e) => setMenu(menu ? null : e.currentTarget.getBoundingClientRect())}>
          ⋯
        </button>
      </div>
      {row.length > 0 && (
        <div className="el-bar" role="toolbar" aria-label={name}>
          {row}
        </div>
      )}
      {Panel && (
        <div ref={panelRef} className="el-panel" role="group" aria-label={`${name} settings`}>
          <div className="el-panel-in">
            <Panel key={pos} {...props} />
          </div>
        </div>
      )}
    </div>
  );
  // Its six dots: drag them to move it, click them for the menu.
  const rail = place?.rail && (
    <div ref={railRef} className={'el-rail' + (block || listed ? '' : ' is-inline')} style={{ top: place.rail.top, left: place.rail.left, height: place.rail.height, visibility: place.hide ? 'hidden' : undefined }} onMouseDown={keep}>
      {grip}
    </div>
  );
  return (
    <>
      {createPortal(win, document.body)}
      {rail && createPortal(rail, document.body)}
      {pointed && createPortal(pointed, document.body)}
      {menu && <BlockMenu editor={editor} pos={pos} anchor={menu} space={space} actionsOnly onClose={() => setMenu(null)} />}
    </>
  );
}

// Where the strip of an element in a line goes: across the left edge of what it draws (not of its question
// number, which stands in the same box).
function stripAt(dom: HTMLElement) {
  const r = (dom.querySelector('.gap-chip, .drop-chip, .choice-chip, .pic, .ipa-chip, .stress-chip, .subs, .im-chip') ?? dom.querySelector('[data-node-view-wrapper]') ?? dom).getBoundingClientRect();
  const height = Math.round(Math.max(16, Math.min(28, r.height - 4)));
  return { left: Math.round(r.left - 2), top: Math.round((r.top + r.bottom - height) / 2), height };
}

// The element in a line of text under the pointer, and where its strip goes. The strip stays while the
// pointer is on it, and goes when the page scrolls, the text changes or a button is held down.
function useHoverStrip(editor: Editor, host: HTMLElement | null, skip: readonly string[], chosen: number | null) {
  const [at, setAt] = useState<{ pos: number; left: number; top: number; height: number } | null>(null);
  useEffect(() => {
    if (!host) return;
    let last: Node | null = null;
    const hide = () => { last = null; setAt((o) => (o ? null : o)); };
    const move = (e: PointerEvent) => {
      const t = e.target as Element;
      if (e.pointerType === 'touch' || t === last || inside(t, '.el-strip')) return;
      last = t;
      if (e.buttons || !editor.isEditable || !editor.view.dom.contains(t)) return hide();
      const pos = elementAt(editor, t, skip);
      const node = pos === null ? null : nodeAtSafe(editor.state.doc, pos);
      const dom = node?.isInline ? editor.view.nodeDOM(pos!) : null;
      if (!(dom instanceof HTMLElement) || listedLine(dom)) return setAt((o) => (o ? null : o));
      setAt({ pos: pos!, ...stripAt(dom) });
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('scroll', hide, true);
    editor.on('update', hide);
    return () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('scroll', hide, true);
      editor.off('update', hide);
    };
  }, [editor, host, skip]);
  return at && at.pos !== chosen ? at : null;
}

const WIN_W = 340;
/** The narrowest the window is drawn, to stand beside an element that fills its frame. */
const WIN_MIN = 300;
/** The line a multiple choice listed under its sentence stands in (it is lifted with it), or null. */
function listedLine(dom: HTMLElement | null): HTMLElement | null {
  if (!(dom instanceof HTMLElement) || !dom.querySelector(':scope .choice-node.d-radio') && !dom.matches('.choice-node.d-radio')) return null;
  return dom.parentElement?.closest<HTMLElement>('p, li') ?? null;
}
const RAIL_W = 16;

// How far right the words of the page go between two heights, from the element's own line: the window goes
// beside them, so the sentence and the lines around it stay readable. Only words count: a block (a list of
// options, a box) is as wide as the page, its words are not.
function wordsRight(dom: HTMLElement | null, top: number, bottom: number): number {
  if (!dom) return 0;
  let right = dom.getBoundingClientRect().right;
  const root = dom.closest('.ProseMirror') ?? dom;
  const range = document.createRange();
  const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let t = words.nextNode(); t; t = words.nextNode()) {
    if (!t.textContent?.trim()) continue;
    const box = t.parentElement?.getBoundingClientRect();
    if (!box || box.bottom < top || box.top > bottom) continue;
    range.selectNodeContents(t);
    for (const b of Array.from(range.getClientRects())) if (b.width && b.bottom >= top && b.top <= bottom) right = Math.max(right, b.right);
  }
  return right;
}
