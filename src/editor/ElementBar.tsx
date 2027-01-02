import { HeardFold } from './HeardFold';
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';
import { NodeSelection, Plugin, PluginKey, TextSelection, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Select } from '../components/Select';
import { SidePanel } from '../components/SidePanel';
import { QUESTION_TYPES } from '../lib/questions';
import { BlockMenu } from './BlockMenu';
import { PCheck } from './ElementPanel';
import { DOTS, dragInline } from './nodes';
import { dragBlock, nodeAtSafe } from './liftDrag';
import { onPhone, usePhone } from '../lib/useMedia';
import { openTableRows } from './tableMenu';
import { BAR_EDITORS, ELEMENT_STATE, ELEMENT_PARTS, ElementChoices, elementKind, elementName, kindFlag, OPEN_SETTINGS, placeKit, quickChoices, type BarChoice, type ElementProps } from './elementKinds';
import { chooseElement, elementTab, frontElementTab, setElementForm, useElementTab } from './elementTabCore';
export { openElementSettings } from './elementKinds';
import { presetName, presetsHere, readyChoice, untouchedPreset } from './startAs';
import './element-bar.css';
import { pagesKey } from '../lib/shortcuts';
import { drawOnLook } from '../typing/later';

// The name inside a sentence: “Move gap”, but “Move IPA”.
const inSentence = (name: string) => name.split(' ').map((w) => (w.length > 1 && w === w.toUpperCase() ? w : w.toLowerCase())).join(' ');

// One way to edit every element in a task. Click an element (a gap, a picture, a table, a text box,
// matching…) and it stays as learners see it, lifted like a card picked up from the desk. A small bar
// stands by it with the one or two choices used most and ⋯ (Duplicate, Copy, Cut, Delete). Everything
// it can be set to, the small bar's choices and the ⋯ actions included, is in its tab in the right-hand
// pane (src/editor/ElementTab.tsx), built from src/editor/ElementPanel.tsx. Where there is no pane to
// hold the tab (the teacher closed it, or the screen is narrow), the small bar has “Settings”, which
// opens the pane, or the same settings as a sheet. Changes are kept as they are made: click away, or
// press Escape, to finish. Its six dots stand at its left edge: a block's in the margin outside its ring
// (the `el-lift` decoration below), and one in a line has a small strip on the edge itself, grey while
// you point at it and in the class colour when it is chosen.

// The room above the page that bars and panels keep clear of: under the app's top bar.
function roof(): number {
  let top = 8;
  for (const bar of Array.from(document.querySelectorAll<HTMLElement>('.topbar, .lesson-topbar, .rhl-head, .suite-topbar'))) {
    const r = bar.getBoundingClientRect();
    if (r.height && r.top <= 8 && r.bottom > top && r.bottom < window.innerHeight / 3) top = r.bottom + 8;
  }
  return top;
}

/** Where something is written or drawn near an element: each line of words, each picture, field and board square,
 * and the element itself when it stands in a line. The small bar is placed clear of these. */
function contentRects(root: HTMLElement, own: HTMLElement | null, band: { top: number; bottom: number }, withOwn: boolean, self = false): Box[] {
  const out: Box[] = [];
  const add = (b: DOMRect | Box) => { if (b.right - b.left > 1 && b.bottom - b.top > 1 && b.bottom > band.top && b.top < band.bottom) out.push({ left: b.left, top: b.top, right: b.right, bottom: b.bottom }); };
  const range = document.createRange();
  const walk = (el: Element) => {
    const b = el.getBoundingClientRect();
    if ((!b.width && !b.height) || b.bottom < band.top || b.top > band.bottom) return;
    if (el === own && withOwn) return add(b);
    if (el.matches('img, svg, canvas, video, iframe, input, select, textarea, button, [data-sq], .gap-chip, .choice-chip, .drop-chip')) return add(b);
    // A question drawn as it prints keeps its words in a closed-off part of the page: the whole of it counts.
    if (el.shadowRoot) return add(b);
    for (const c of el.childNodes) {
      if (c.nodeType === 1) walk(c as Element);
      else if (c.nodeType === 3 && c.textContent && c.textContent.trim()) {
        range.selectNodeContents(c);
        for (const line of range.getClientRects()) add(line);
      }
    }
  };
  if (self) walk(root);
  else for (const c of root.children) walk(c);
  return out;
}
type Box = { left: number; top: number; right: number; bottom: number };
// Bars that the element bar and its Settings must never cover: the task's formatting bar, the
// instruction's bar, a card field's bar and a document header's name and buttons (they show while you write; hidden ones take no room).
const KEEP_CLEAR = '.task-editor > .toolbar, .instr-bar, .cf-pic-bar, .pg-run-tag, .pg-run-acts, .ipa-keys';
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

const isQuestionType = (type: string) => (QUESTION_TYPES as readonly string[]).includes(type);
/** The first question in the text, or null. */
function questionAt(editor: Editor): number | null {
  let at: number | null = null;
  editor.state.doc.descendants((n, pos) => { if (at === null && isQuestionType(n.type.name) && hasElementBar(n.type.name)) at = pos; return at === null; });
  return at;
}
const inside = (el: EventTarget | null, sel: string) => el instanceof Element && !!el.closest(sel);
const OURS = ELEMENT_PARTS + ', .pg-run-quick, .el-tabs, .el-tab-host, .modal, .win, .ask, [role="dialog"], .lesson-tools-row, .task-line';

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
    // An element at the very start is what an editor that nobody has touched has chosen. A click on it then changes
    // nothing for the editor, but the browser has put its cursor in the text after it, and the element would lose the
    // choice to that. The editor's own choice is written back to the page.
    handleClickOn(view, _pos, node, nodePos, event) {
      const sel = view.state.selection;
      if (event.button === 0 && node.isAtom && sel instanceof NodeSelection && sel.from === nodePos) view.focus();
      return false;
    },
    decorations(state) {
      const at = LIFT.getState(state);
      const node = at === null || at === undefined ? null : nodeAtSafe(state.doc, at);
      return node && node.isBlock ? DecorationSet.create(state.doc, [Decoration.node(at!, at! + node.nodeSize, { class: node.isTextblock ? 'el-lift el-lift-line' : 'el-lift' })]) : null;
    },
  },
});

/** Whether a part has its own bar here (`skip`: kinds this editor gives tools of its own). */
export const hasElementBar = (type: string, skip: readonly string[] = []) => !!elementKind(type) && !skip.includes(type);

export function ElementBar({ editor, host, space, skip = [], still = false, hold = false }: { editor: Editor; host: HTMLElement | null; space: string; skip?: readonly string[]; /** Items stay where they are: a box on a PDF is moved, not what is in it. */ still?: boolean; /** The question window of Messages: the settings stay on its question, with no small bar or ring. */ hold?: boolean }) {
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
  const phone = usePhone(), [away, setAway] = useState(true);
  const [pressing, setPressing] = useState(false);
  const [panel, setPanel] = useState<number | null>(null);
  const [menu, setMenu] = useState<DOMRect | null>(null);
  // The small bar steps aside while the teacher types in the element, and comes back when the pointer moves.
  const [typing, setTyping] = useState(false);
  // The settings that stand by themselves were closed for this element.
  const [shut, setShut] = useState<number | null>(null);
  const owner = useRef({}).current;
  const tab = useElementTab();
  const barRef = useRef<HTMLDivElement>(null);
  // Settings that are showing stay until something else is chosen, also when the element grows wider under them.
  const kept = useRef<number | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  // On a phone the settings come up where the keyboard is, so the keyboard goes down. What was chosen stays chosen.
  useEffect(() => { const on = document.activeElement; if (panel !== null && onPhone() && on instanceof HTMLElement && editor.view.dom.contains(on)) on.blur(); }, [panel, editor]);

  const target = (): number | null => chosenAt() ?? (hold ? questionAt(editor) : null);
  const chosenAt = (): number | null => {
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
  const hover = useHoverStrip(editor, hold ? null : host, skip, pos);
  const node = pos === null ? null : nodeAtSafe(editor.state.doc, pos);
  const kind = node ? elementKind(node.type.name) : undefined;
  // The right-hand pane shows this element's tab while it is chosen.
  const tabName = node && kind ? elementName(node) : null;
  useEffect(() => { chooseElement(owner, tabName); }, [owner, tabName]);
  useEffect(() => () => chooseElement(owner, null), [owner]);

  // Lift the element the window is for: a block, or one in a line of text (a gap, a drop-down).
  useLayoutEffect(() => {
    if (editor.isDestroyed) return;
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
  const lift = hold ? null : node && node.isBlock ? pos : lineAt;
  const inlineLifted = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const own = !hold && node && !node.isBlock && lineAt === null && pos !== null && !editor.isDestroyed ? (editor.view.nodeDOM(pos) as HTMLElement | null) : null;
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
      if ((transaction.docChanged || onPhone()) && transaction.selectionSet && !transaction.getMeta('y-sync$') && sel instanceof NodeSelection && hasElementBar(sel.node.type.name, skip)) setAway(false);
    };
    // A card of an activity has an editor of its own, with its bar over the card: this bar steps aside,
    // so the two never show at once. An element's own field (an option, say) puts its bar in the task's
    // bar row instead (InstrEditor), so this bar stays, with the element's settings.
    const nested = (t: Node) => {
      const el = t instanceof Element ? t : t.parentElement;
      const own = el?.closest('.instr-wrap, .ProseMirror');
      return !!own && own !== view.dom && view.dom.contains(own) && !!own.closest('.ca-editor-node, .pick-node');
    };
    // The window this editor is in is not a window over it.
    const ours = (t: Node) => { const el = t instanceof Element ? t.closest(OURS) : null; return !!el && !(hold && el.contains(view.dom)); };
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (ours(t)) return;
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
      if (ours(t)) return;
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
      frontElementTab(true);
    };
    const keys = (e: KeyboardEvent) => {
      const t = e.target as Node;
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && view.dom.contains(t)) setTyping(true);
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      // An open ⋯ menu closes first, and the element stays chosen.
      if (document.querySelector('.block-menu:not(.is-inline)')) return;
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
    const stop = drawOnLook(editor, redraw);
    editor.on('focus', redraw);
    document.addEventListener('mousedown', down, true);
    const up = () => window.setTimeout(() => setPressing(false), 0);
    const moved = () => setTyping(false);
    window.addEventListener('pointermove', moved);
    window.addEventListener('pointerdown', moved, true); // a finger that taps never moves
    window.addEventListener('mouseup', up, true);
    window.addEventListener('pointercancel', up, true);
    document.addEventListener('focusin', focus);
    document.addEventListener('keydown', keys, true);
    view.dom.addEventListener(OPEN_SETTINGS, open);
    window.addEventListener(ELEMENT_STATE, redraw);
    return () => {
      window.removeEventListener(ELEMENT_STATE, redraw);
      window.removeEventListener('pointermove', moved);
      window.removeEventListener('pointerdown', moved, true);
      editor.off('transaction', onTr);
      stop();
      editor.off('focus', redraw);
      document.removeEventListener('mousedown', down, true);
      window.removeEventListener('mouseup', up, true);
      window.removeEventListener('pointercancel', up, true);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('keydown', keys, true);
      view.dom.removeEventListener(OPEN_SETTINGS, open);
    };
  }, [editor, host, panel, skip]);

  // Follow the element as the page scrolls or the text moves. The small bar stands just above the element,
  // at its right end (a block) or its left (one in a line); where there is no room above, inside its top
  // right corner (a block) or under it. It never goes past an edge of the window, under the top bar, over
  // the task's own bars or onto the right-hand pane.
  type Place = { top: number; left: number; hide: boolean; rail: { top: number; left: number; height: number } | null };
  const [place, setPlace0] = useState<Place | null>(null);
  // Only a real move sets state: setting the same place from a layout effect would keep re-rendering.
  const placeRef = useRef(place);
  const setPlace = (next: Place | null) => {
    const o = placeRef.current;
    const same = (a: Place, b: Place) => Math.abs(a.top - b.top) < 1.5 && Math.abs(a.left - b.left) < 1.5 && a.hide === b.hide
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
    // A picture is its frame, not the line it stands in.
    const frame = dom?.classList.contains('node-picture') ? dom.querySelector('.pic')?.getBoundingClientRect() : null;
    if (frame && frame.width && frame.height) r = frame;
    if (!r || (!r.width && !r.height)) {
      if (tries.current++ < 30) requestAnimationFrame(() => measure());
      return setPlace(null);
    }
    tries.current = 0;
    const node0 = nodeAtSafe(editor.state.doc, p);
    const line = dom && !node0?.isBlock ? listedLine(dom) : null;
    if (line) r = line.getBoundingClientRect();
    const inline = !node0?.isBlock && !line;
    // A lifted block's ring stands 12 px outside it (element-bar.css); the bar and the rail keep clear of it.
    const ring = inline ? 4 : 12;
    const box: Box = { left: r.left - ring, top: r.top - ring, right: r.right + ring, bottom: r.bottom + ring };
    const top0 = roof();
    let wide = document.documentElement.clientWidth - 8; // without the scrollbar
    // The right-hand pane holds the element's tab: the bar stays off it.
    const pane = elementTab().host?.closest('.task-side, .el-tabbed')?.getBoundingClientRect();
    if (pane && pane.width && pane.left > 200) wide = Math.min(wide, pane.left - 8);
    // The same when the settings stand by themselves at the right: the bar stays beside them, not under them.
    const sheet = document.querySelector('.el-win.el-sheet')?.getBoundingClientRect();
    if (sheet && sheet.width && sheet.left > 200 && sheet.height > window.innerHeight / 2) wide = Math.min(wide, sheet.left - 8);
    const w = win.offsetWidth || 120, h = win.offsetHeight || 36;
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
    // In a document the page goes under the toolbar and the ruler, which stand over the top of that box.
    for (const bar of document.querySelectorAll('.cd-pagebar, .cd-top-back, .pg-ruler')) {
      const b = bar.getBoundingClientRect();
      if (b.height && dom && bar.closest('.dp')?.contains(dom) && b.bottom > clipTop && b.top < clipTop + 160) clipTop = b.bottom;
    }
    let ceiling = clipTop;
    // A window over most of the element hides its bar. One that stands over a part of it (the element's own settings,
    // standing by themselves at the right) does not: the bar keeps clear of it instead.
    const covers = (o: Box) => Math.min(o.right, box.right) - Math.max(o.left, box.left) > (box.right - box.left) / 2;
    // Bars over the page (the task's formatting bar) keep the small bar under them.
    for (const o of others) if (o.bottom <= box.top && o.bottom > ceiling - 1 && o.top < clipTop + 80) ceiling = Math.max(ceiling, o.bottom + 6);
    const hide = r.bottom < clipTop || r.top > clipBottom || others.some((o) => covers(o) && o.top <= r.top + 1 && o.bottom >= r.bottom - 1);
    const floor = Math.min(window.innerHeight - 8, clipBottom);
    const side = (left: number) => Math.round(Math.max(8, Math.min(left, wide - w)));
    const fits = (top: number, left: number) => top >= ceiling && top + h <= floor && !others.some((o) => meets({ left, top, right: left + w, bottom: top + h }, o));
    // Where the bar goes: on a place where nothing is written. Under the element, then (one in a line) above it, then
    // beside it, each tried along the line; the nearest free place wins. With none free, the place that covers the least.
    const band = { top: box.top - h - 24, bottom: box.bottom + h + 24 };
    const written = contentRects(editor.view.dom, dom, band, inline);
    const cover = (top: number, left: number) => {
      let sum = 0;
      for (const c of written) {
        // 4 px of air round everything written, so the bar never touches it.
        const x = Math.min(left + w, c.right + 4) - Math.max(left, c.left - 4), y = Math.min(top + h, c.bottom + 4) - Math.max(top, c.top - 4);
        if (x > 0 && y > 0) sum += x * y;
      }
      return sum;
    };
    const under = box.bottom + 6, above = box.top - h - 6, beside = r.height >= 80 ? Math.round(Math.max(box.top + ring, ceiling + 2)) : Math.round(r.top + r.height / 2 - h / 2);
    const home = inline ? side(r.left - 8) : side(Math.max(box.left, box.right - w));
    const page = editor.view.dom.getBoundingClientRect();
    const lo = Math.max(8, Math.round(page.left)), hi = Math.max(lo, Math.min(wide - w, Math.round(page.right - w)));
    // Always on the page itself, never over the panes beside it.
    const on = (x: number) => Math.max(lo, Math.min(hi, side(x)));
    const xs = new Set<number>([home, box.left, box.right - w, box.right + 6, box.left - 6 - w].map(on));
    for (let x = lo; x <= hi; x += 24) xs.add(x);
    xs.add(hi);
    type Try = { top: number; left: number; cost: number; far: number };
    let best: Try | null = null;
    // Over the element is a place for one in a line of words only: nothing stands above a block.
    // A tall block has it under it, or (below) at the bottom of the part of the page that shows: one place to look.
    const rows: [number, number][] = inline ? [[under, 0], [above, 1], [beside, 2]] : r.height >= 80 ? [[under, 0]] : [[under, 0], [beside, 2]];
    for (const [y, order] of rows) {
      for (const x of xs) {
        // Beside means beside: not over the element itself.
        if (order === 2 && x < box.right && x + w > box.left) continue;
        if (order !== 2 && inline && (x + w < box.left - 240 || x > box.right + 240)) continue;
        // Under or over a big thing means under or over it, not off its corner.
        if (order !== 2 && r.height >= 80 && (x + w <= box.left + 24 || x >= box.right - 24)) continue;
        if (!fits(y, x)) continue;
        const cost = cover(y, x);
        // How far from the element: the nearest free place wins, under it before above it before beside it.
        const far = Math.max(0, x - box.right, box.left - x - w) + order * 12 + Math.abs(x - home) / 50;
        if (!best || cost < best.cost - 0.5 || (Math.abs(cost - best.cost) <= 0.5 && far < best.far)) best = { top: y, left: x, cost, far };
      }
    }
    // Nothing stands above a block. One too tall to leave room under it (a board game, a long table) has the bar
    // at the bottom of the part of the page that shows, at its right, inside the window.
    if (!best && !inline) best = { top: Math.round(Math.min(floor, innerHeight - 8) - h - 8), left: hi, cost: 0, far: 0 };
    let top = above, left = home;
    // Its line is going under the top edge: the bar waits (its settings are still in the tab) till it is back.
    const cut = inline && !best && r.top < ceiling + 8;
    if (best) { top = best.top; left = best.left; }
    else top = Math.max(ceiling, Math.min(above, floor - h));
    // A block's six dots: a rail outside its ring, in the margin, as tall as the block (at most 28 px).
    // Beside a tall block they sit near its top (where the eye starts), not level with its middle.
    const rail = inline ? stripAt(dom!) : { left: Math.round(box.left - 8 - RAIL_W), top: Math.round(Math.max(box.top, Math.min(box.bottom - 28, box.bottom - box.top > 200 ? Math.max(box.top + 12, Math.min(clipTop + 8, box.bottom - 40)) : (box.top + box.bottom) / 2 - 14))), height: 28 };
    // The six dots keep clear of the handles that fold the panes away.
    if (rail && !inline) {
      for (const t of document.querySelectorAll('.panel-toggle')) {
        const b = t.getBoundingClientRect();
        if (!b.width || b.left >= rail.left + RAIL_W || b.right <= rail.left || b.top >= rail.top + rail.height || b.bottom <= rail.top) continue;
        const up = b.top - 4 - rail.height, down = b.bottom + 4;
        rail.top = Math.round(up >= box.top ? up : down + rail.height <= box.bottom ? down : up >= clipTop ? up : down);
      }
    }
    setPlace({ top: Math.round(top), left, hide: hide || cut, rail });
  }, [editor]);
  useLayoutEffect(() => {
    measure();
  });
  useEffect(() => {
    const win = barRef.current;
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measure());
    if (win && ro) {
      ro.observe(win);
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
    if (fresh && kind?.empty?.(node) && kind.Panel) { setPanel(pos); frontElementTab(true); }
  }, [node, pos, kind]);

  // Pointing at an element in a line shows its strip; pressing the strip chooses it or drags it.
  const pointed = hover && !still && (
    <div className="el-strip" style={{ top: hover.top, left: hover.left, height: hover.height }} data-tip="Drag to move · click to choose" onPointerDown={(e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      if (placeKit()?.stands(editor, hover.pos)) placeKit()!.drag(editor, hover.pos, e, () => setAway(false));
      else dragInline(editor, hover.pos, e, () => setAway(false));
    }}>
      {DOTS}
    </div>
  );
  // The slot for the element's own form, while its settings show.
  const [formEl, setFormEl] = useState<HTMLDivElement | null>(null);
  const formRef = useCallback((el: HTMLDivElement | null) => setFormEl(el), []);
  useEffect(() => {
    if (!formEl || pos === null) return;
    setElementForm({ el: formEl, editor, pos });
    return () => setElementForm(null);
  }, [formEl, editor, pos]);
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
    const ready = into && c.label === into.choice && !started ? readyChoice(node) : null;
    // Its answer is marked, say: it is still that question, and another kind keeps what was added.
    if (ready) {
      const kinds = presetsHere(node).filter((p) => !(p.key in into!.same)), words = (v: string) => kinds.find((p) => p.key === v)?.make().attrs?.options as string[] | undefined;
      return { ...c, value: ready, options: [...c.options.filter((o) => o.value !== c.value), ...kinds.map((p) => ({ value: p.key, label: presetName(p.key) }))],
        set: (v: string) => { const options = words(v); if (options) update({ options, correct: Number(node.attrs.correct) < options.length ? node.attrs.correct : -1 }); else c.set(v); } };
    }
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
  const choices = (kind.choices?.(props) ?? []).filter((c) => !hold || !c.onPage);
  const block = node.isBlock;
  // Listed under its sentence, a multiple choice is a block to the eye: its six dots go in the margin.
  const listed = !block && !!listedLine(editor.view.nodeDOM(pos) as HTMLElement | null);
  const keep = (e: React.MouseEvent) => {
    // Clicks in the bar keep the cursor and the selection where they are.
    // A table in the window (an activity's list) is typed in like a field: its cells take the cursor.
    // So is any field of the element's own form (its sides, options and cards are typed there).
    if (!(e.target as HTMLElement).closest('input, textarea, select, .ig, [contenteditable="true"]')) e.preventDefault();
  };
  const Panel = kind.Panel && (kind.hasPanel?.(node) ?? true) ? kind.Panel : undefined;
  // In a document it may stand free on the page: then its dots move it there (src/collab/objects/PlacePanel.tsx).
  const free = placeKit()?.stands(editor, pos) ? placeKit() : null;
  const Place = placeKit()?.takes(props) ? placeKit()!.Panel : null;
  const grip = (
    <span
      className="el-grip"
      role="button"
      tabIndex={0}
      aria-label={`Move ${inSentence(name)}: drag, or press Enter for the menu`}
      data-tip="Drag to move · click for the menu"
      onPointerDown={
        block
          ? (e) => { if (e.button === 0) (free ? free.drag(editor, pos, e, () => undefined) : dragBlock(editor, pos, e)); }
          : (e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              const anchor = e.currentTarget.getBoundingClientRect();
              if (free) free.drag(editor, pos, e, () => setMenu(anchor)); else dragInline(editor, pos, e, () => setMenu(anchor));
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
  const choiceEl = (c: BarChoice, i: number, small: boolean) =>
    c.type === 'seg' && small ? (
      // On the small bar a row of choices is one short menu, under its name.
      <Select key={i} className="el-bsel" label={c.label} caption={c.label} value={c.value} options={c.options.map((o) => ({ v: o.value, label: o.label }))} onChange={(v) => c.set(v)} />
    ) : c.type === 'seg' ? (
      <span key={i} className="el-bseg" role="radiogroup" aria-label={c.label}>
        {c.options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={c.value === o.value} className={'ne-btn' + (c.value === o.value ? ' on' : '')} data-tip={o.tip} onClick={() => c.set(o.value)}>
            {o.label}
          </button>
        ))}
      </span>
    ) : c.type === 'select' ? (
      ((sel) => <Select key={i} className="el-bsel" label={sel.label} caption={small ? sel.label : undefined} value={sel.value} options={sel.options.map((o) => ({ v: o.value, label: o.label }))} onChange={(v) => sel.set(v)} />)(startIn(c))
    ) : (
      <button key={i} type="button" className={'ne-btn' + (c.pressed ? ' on' : '')} aria-pressed={c.pressed} disabled={c.disabled} data-tip={c.tip} onClick={c.run}>
        {c.label}
      </button>
    );
  // Every choice, for the tab: those with a value under their label, the buttons together, then what
  // this one element is (an example, with no correct answer).
  const valued = choices.map((c, i) => [c, i] as const).filter(([c]) => c.type !== 'button');
  const buttons = choices.map((c, i) => [c, i] as const).filter(([c]) => c.type === 'button');
  const flags = [
    !(hold && (block || listed)) && kindFlag(kind.example, node) && <PCheck key="example" on={!!node.attrs.example} tip="Learners see the answer, and it isn’t marked" set={(v) => update({ example: v })}>Example</PCheck>,
    kindFlag(kind.noAnswer, node) && <PCheck key="none" on={!!node.attrs.noCorrectAnswer} tip="Collect answers without marking them" set={(v) => update({ noCorrectAnswer: v })}>No correct answer</PCheck>,
  ].filter(Boolean);
  const lead = buttons.filter(([c]) => c.first && !c.inPanel);
  const row = [
    lead.length > 0 && <span key="first" className="el-btns">{lead.map(([c, i]) => choiceEl(c, i, false))}</span>,
    started && !own && (
      <span key="start" className="el-choice">
        <span className="el-label" aria-hidden="true">Start as</span>
        <Select className="el-bsel" label="Start as" value={started} options={presetsHere(node).map((p) => ({ v: p.key, label: presetName(p.key) }))} onChange={restart} />
      </span>
    ),
    ...(kind.placesChoices ? [] : valued.filter(([c]) => !c.inPanel)).map(([c, i]) => <span key={i} className="el-choice"><span className="el-label" aria-hidden="true">{c.label}</span>{choiceEl(c, i, false)}</span>),
    !kind.placesChoices && buttons.some(([c]) => !c.inPanel && !c.first) && <span key="buttons" className="el-btns">{buttons.filter(([c]) => !c.inPanel && !c.first).map(([c, i]) => choiceEl(c, i, false))}</span>,
    !kind.placesFlags && flags.length > 0 && <span key="flags" className="el-choice"><span className="el-label" aria-hidden="true">This item</span>{flags}</span>,
  ].filter(Boolean);
  // A panel that places the choices itself asks for each by its label.
  const placed = (label: string) => { const i = choices.findIndex((c) => c.label === label); return i < 0 ? null : choiceEl(choices[i], i, false); };
  // Where the settings are: the element's tab in the right-hand pane, or, with no pane to hold it, a sheet.
  const mine = tab.owner === owner;
  const inTab = mine && !!tab.host && tab.front;
  // With no pane on the page, the settings stand at the right by themselves, where the pane would be, when the
  // chosen element is clear of that place (so it is never covered and nothing moves); else “Settings” on the
  // small bar opens them.
  const margin = () => { const el = pos === null ? null : editor.view.nodeDOM(pos); return el instanceof HTMLElement && el.getBoundingClientRect().right <= window.innerWidth - (300 + 16); };
  const sheet = !tab.host && (panel !== null || (tab.floats && shut !== pos && pos !== null && (kept.current === pos || margin())));
  kept.current = sheet ? pos : null;
  const openSettings = () => {
    if (!mine) chooseElement(owner, tabName);
    frontElementTab(true);
    if (tab.host) return;
    if (tab.open) tab.open();
    else { setPanel(pos); setShut(null); }
  };
  // A row taken out of a list in the settings offers Undo in the lesson's own editor (src/editor/rowKeys.tsx).
  if (panelRef.current) (panelRef.current as HTMLDivElement & { editor?: Editor }).editor = editor;
  const holds = { ref: panelRef, onMouseDown: keep, onKeyDown: (e: React.KeyboardEvent) => { if (e.key !== 'Escape' && !pagesKey(e) && (e.target as HTMLElement).closest('.el-panel')) e.stopPropagation(); } };
  const settings = (inTab || sheet) && (
      <div className="el-win-body">
        {/* A question's own form (its pairs, options, columns) is drawn here by the question itself (AtRest.tsx). */}
        <div className="el-form" ref={formRef} />
        {row.length > 0 && (
          <div className="el-bar" role="toolbar" aria-label={name}>
            {row}
          </div>
        )}
        {Panel && (
          <div className="el-panel" role="group" aria-label={`${name}: all settings`}>
            <div className="el-panel-in">
              <ElementChoices.Provider value={placed}><Panel key={pos} {...props} /></ElementChoices.Provider>
              <HeardFold key={`${pos}-heard`} {...props} />
            </div>
          </div>
        )}
        {Place && (
          <div className="el-panel" role="group" aria-label="Place on the page">
            <div className="el-panel-in"><Place key={pos} {...props} /></div>
          </div>
        )}
        {!(hold && (block || listed) && isQuestionType(node.type.name)) && <BlockMenu editor={editor} pos={pos} anchor={NO_ANCHOR} space={space} actionsOnly inline onClose={() => undefined} />}
      </div>
  );
  const win = settings && (inTab
    ? <div {...holds} className="el-win in-tab" role="group" aria-label={`${name} settings`}>{settings}</div>
    : <SidePanel {...holds} title={name} label={`${name} settings`} asked={panel !== null} onClose={() => { setPanel(null); setShut(pos); }}>{settings}</SidePanel>);
  // The small bar by the element: its one or two most used choices, Settings where the pane doesn't show
  // them, and ⋯. Everything here is in the tab too.
  const quick = quickChoices(choices);
  const bar = (
    <div
      ref={barRef}
      className={'el-quick' + (block || listed ? ' is-block' : ' is-inline')}
      role="toolbar"
      aria-label={`${name}: quick choices`}
      style={place ? { top: place.top, left: place.left, visibility: place.hide || pressing || typing ? 'hidden' : undefined, pointerEvents: pressing ? 'none' : undefined } : { visibility: 'hidden', top: 0, left: 0 }}
      onMouseDown={keep}
    >
      {quick.map((c, i) => choiceEl(c, i, true))}
      {phone && node.type.name === 'table' && <button type="button" className="ne-btn" data-called="Rows and columns" aria-haspopup="menu" onClick={(e) => openTableRows(editor, e.currentTarget)}>Rows and columns</button>}
      {!inTab && !sheet && (Panel || row.length > 0 || kind.ownForm) && (
        <button type="button" className="ne-btn el-settings" onClick={openSettings}>
          Settings
        </button>
      )}
      <button type="button" className="ne-btn el-more" aria-label={`More for ${inSentence(name)}: duplicate, copy, cut or delete`} aria-haspopup="menu" aria-expanded={!!menu} data-tip="Duplicate, copy, cut or delete" onClick={(e) => setMenu(menu ? null : e.currentTarget.getBoundingClientRect())}>
        ⋯
      </button>
    </div>
  );
  // Its six dots: drag them to move it, click them for the menu.
  const rail = !still && place?.rail && (
    <div ref={railRef} className={'el-rail' + (block || listed ? '' : ' is-inline')} style={{ top: place.rail.top, left: place.rail.left, height: place.rail.height, visibility: place.hide ? 'hidden' : undefined }} onMouseDown={keep}>
      {grip}
    </div>
  );
  return (
    <>
      {!hold && createPortal(bar, document.body)}
      {win && createPortal(win, inTab && tab.host ? tab.host : document.body)}
      {!hold && rail && createPortal(rail, document.body)}
      {pointed && createPortal(pointed, document.body)}
      {menu && <BlockMenu editor={editor} pos={pos} anchor={menu} space={space} actionsOnly onClose={() => setMenu(null)} />}
    </>
  );
}

// Where the strip of an element in a line goes: across the left edge of what it draws (not of its question
// number, which stands in the same box).
function stripAt(dom: HTMLElement) {
  const r = (dom.querySelector('.gap-chip, .drop-chip, .choice-chip, .pic, .shp, .ipa-chip, .stress-chip, .subs, .im-chip') ?? dom.querySelector('[data-node-view-wrapper]') ?? dom).getBoundingClientRect();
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

const NO_ANCHOR = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 } as DOMRect;
/** The line a multiple choice listed under its sentence stands in (it is lifted with it), or null. */
function listedLine(dom: HTMLElement | null): HTMLElement | null {
  if (!(dom instanceof HTMLElement) || !dom.querySelector(':scope .choice-node.d-radio') && !dom.matches('.choice-node.d-radio')) return null;
  return dom.parentElement?.closest<HTMLElement>('p, li') ?? null;
}
const RAIL_W = 16;
