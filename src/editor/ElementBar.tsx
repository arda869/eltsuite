import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';
import { NodeSelection, Plugin, PluginKey, TextSelection, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Chevron } from '../components/Chevron';
import { Select } from '../components/Select';
import { BlockMenu, restoreSelection } from './BlockMenu';
import { DOTS, dragInline } from './nodes';
import { BAR_EDITORS, ELEMENT_STATE, elementKind, elementName, kindFlag, OPEN_SETTINGS, type BarChoice, type ElementProps } from './elementKinds';
export { openElementSettings } from './elementKinds';
import { presetName, presetsHere, untouchedPreset } from './startAs';
import './element-bar.css';

// The name inside a sentence: “Move gap”, but “Move IPA”.
const inSentence = (name: string) => name.split(' ').map((w) => (w.length > 1 && w === w.toUpperCase() ? w : w.toLowerCase())).join(' ');

// One bar for every element in a task. Click an element (a gap, a picture, a table, a text box,
// matching…) and this bar shows above it, built like the instruction's bar: the grip (drag it, or
// click it for the menu), the element's name, its main choices, Example and No correct answer where
// they apply, Settings (one panel, src/editor/ElementPanel.tsx) and ⋯ (Duplicate, Copy, Cut, Delete;
// the grip moves it). Changes are kept as they are made: a click away or Escape closes Settings,
// a second Escape puts the element down. The element itself is lifted, like a card picked up: a soft
// shadow, a thin warm ring and six dots on its left edge (the `el-lift` decoration below).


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
// What the Settings panel keeps clear of: the element, and for one in a line of text the sentence it
// is in (its paragraph), so the words around a gap stay readable.
function clearOf(dom: HTMLElement | null, r: Box, inline: boolean): Box {
  // A picture in a line is a block of its own to the eye: keep clear of it, not of the whole line.
  if (!inline || !dom || r.bottom - r.top > 64) return r;
  const line = dom.parentElement?.closest('p, li, td, th, h1, h2, h3, h4, .ProseMirror > *');
  const lr = line?.getBoundingClientRect();
  if (!lr || lr.height > window.innerHeight / 3) return { left: r.left, top: r.top - 4, right: r.right, bottom: r.bottom + 4 };
  return { left: Math.min(lr.left, r.left), top: Math.min(lr.top, r.top), right: Math.max(lr.right, r.right), bottom: Math.max(lr.bottom, r.bottom) };
}

// The text just after an element: for one in a line, the rest of its sentence under it, else the
// next block. The element bar never goes over it, so the teacher can still read on.
function textAfter(dom: HTMLElement | null, r: Box, inline: boolean): Box | null {
  if (!dom) return null;
  let at: Element | null = dom;
  if (inline) {
    const line = dom.parentElement?.closest('p, li, td, th, h1, h2, h3, h4, .ProseMirror > *');
    if (line) {
      // The lines of its sentence that start below the element.
      const range = document.createRange();
      range.selectNodeContents(line);
      const below = Array.from(range.getClientRects()).filter((b) => b.height && b.top >= r.bottom - 1);
      if (below.length) return { left: Math.min(...below.map((b) => b.left)), top: Math.min(...below.map((b) => b.top)), right: Math.max(...below.map((b) => b.right)), bottom: Math.max(...below.map((b) => b.bottom)) };
    }
    at = line ?? dom;
  }
  // The next thing in the page, from the element or the nearest block around it that has one.
  for (let el: Element | null = at; el && !el.classList.contains('ProseMirror'); el = el.parentElement) {
    for (let next = el.nextElementSibling; next; next = next.nextElementSibling) {
      const nr = next.getBoundingClientRect();
      if (nr.width && nr.height) return nr;
    }
  }
  return null;
}

type Desc = { node?: PMNode; posBefore?: number; dom?: Node };
// The innermost element (one with a bar) around a place in the page.
function elementAt(editor: Editor, el: Node | null, skip: readonly string[]): number | null {
  const root = editor.view.dom;
  for (let n: Node | null = el; n && n !== root; n = n.parentNode) {
    const desc = (n as unknown as { pmViewDesc?: Desc }).pmViewDesc;
    if (desc?.node && desc.dom === n && hasElementBar(desc.node.type.name, skip)) {
      try {
        const pos = desc.posBefore;
        if (typeof pos === 'number' && editor.state.doc.nodeAt(pos) === desc.node) return pos;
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
const OURS = '.el-bar, .el-panel, .block-menu, .menu, .sel-list, .nsel-pop, [role="listbox"], .modal, .win, .ask, [role="dialog"], .lesson-tools-row';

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
      const node = at === null || at === undefined ? null : state.doc.nodeAt(at);
      return node && node.isBlock ? DecorationSet.create(state.doc, [Decoration.node(at!, at! + node.nodeSize, { class: 'el-lift' })]) : null;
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
  const [panel, setPanel] = useState<number | null>(null);
  const [menu, setMenu] = useState<DOMRect | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const clearRef = useRef<Box | null>(null);

  const target = (): number | null => {
    if (away || !editor.isEditable) return null;
    // While its Settings are open, the bar stays on that element, wherever the cursor went.
    const open = panel !== null ? editor.state.doc.nodeAt(panel) : null;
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
  const node = pos === null ? null : editor.state.doc.nodeAt(pos);
  const kind = node ? elementKind(node.type.name) : undefined;

  // Lift the element the bar is for (a block: a line's own gap or IPA stays as it is).
  useLayoutEffect(() => {
    if (editor.isDestroyed) return;
    editor.registerPlugin(liftPlugin());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(LIFT); };
  }, [editor]);
  const lift = node && node.isBlock ? pos : null;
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
        return before !== after && transaction.doc.nodeAt(before) && elementKind(transaction.doc.nodeAt(before)!.type.name) ? before : after;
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
      if (!Number.isFinite(p) || !editor.state.doc.nodeAt(p)) return;
      setAway(false);
      setPanel(p);
    };
    const keys = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const t = e.target as Node;
      const inPanel = panelRef.current?.contains(t);
      const inEditor = view.dom.contains(t) || barRef.current?.contains(t);
      if (!inPanel && !inEditor) return;
      if (panel !== null) {
        // Escape closes Settings and keeps every change.
        e.preventDefault();
        e.stopPropagation();
        setPanel(null);
        view.focus();
        return;
      }
      const p = shownPos.current;
      if (p === null) return;
      const sel = editor.state.selection;
      // A second Escape puts the element down: the cursor goes just after it.
      e.preventDefault();
      e.stopPropagation();
      const n = editor.state.doc.nodeAt(p);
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
    document.addEventListener('focusin', focus);
    document.addEventListener('keydown', keys, true);
    view.dom.addEventListener(OPEN_SETTINGS, open);
    window.addEventListener(ELEMENT_STATE, redraw);
    return () => {
      window.removeEventListener(ELEMENT_STATE, redraw);
      editor.off('transaction', onTr);
      editor.off('focus', redraw);
      document.removeEventListener('mousedown', down, true);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('keydown', keys, true);
      view.dom.removeEventListener(OPEN_SETTINGS, open);
    };
  }, [editor, host, panel, skip]);

  // Follow the element as the page scrolls or the text moves.
  const [place, setPlace0] = useState<{ top: number; left: number; hide: boolean } | null>(null);
  // Only a real move sets state: setting the same place from a layout effect would keep re-rendering.
  const placeRef = useRef(place);
  const setPlace = (next: { top: number; left: number; hide: boolean } | null) => {
    const o = placeRef.current;
    if (o === next || (o && next && Math.abs(o.top - next.top) < 1.5 && Math.abs(o.left - next.left) < 1.5 && o.hide === next.hide)) return;
    placeRef.current = next;
    setPlace0(next);
  };
  const tries = useRef(0);
  const measure = useCallback((): void => {
    const p = shownPos.current;
    const bar = barRef.current;
    if (p === null || !bar) return setPlace(null);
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
    const top0 = roof();
    const h = bar.offsetHeight || 36;
    const w = bar.offsetWidth || 200;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    // The bar goes above the element. When that would cover the task's bar, the instruction's bar or
    // the top of the window, it goes under the element only where nothing is written there; otherwise
    // (the element's top scrolled under the task's bar, or text right under it) it stays pinned just
    // under the bars at the top. It never covers the line after the element.
    const inline = !editor.state.doc.nodeAt(p)?.isBlock;
    const others = barsInView([bar, panelRef.current]);
    // The page scrolls in a box (the lesson's frame): above the top edge of the boxes around it nothing shows.
    let clipTop = top0;
    let a = dom?.parentElement ?? null;
    while (a) {
      if (getComputedStyle(a).overflowY !== 'visible') clipTop = Math.max(clipTop, a.getBoundingClientRect().top);
      a = a.parentElement;
    }
    // A place is free inside the scrolling box (not over the task's heading above it), clear of other bars.
    const free = (t: number) => t >= clipTop && t + h <= window.innerHeight - 8 && !others.some((o) => meets({ left, top: t, right: left + w, bottom: t + h }, o));
    const above = r.top - h - 6, under = r.bottom + 6;
    const after = textAfter(dom, r, inline);
    const coversAfter = (t: number) => !!after && meets({ left, top: t, right: left + w, bottom: t + h }, after);
    // Its top scrolled under the task's bar (or the app's): the bar is pinned, not left floating above.
    const across = (o: Box) => o.left < r.right && o.right > r.left;
    const topHidden = r.top < clipTop || others.some((o) => across(o) && r.top >= o.top - 1 && r.top < o.bottom);
    let top: number;
    if (!topHidden && free(above)) top = above;
    else if (!topHidden && free(under) && !coversAfter(under)) top = under;
    else {
      // Pinned: the bar keeps to the element's top edge, just under any bar there.
      // Start at the top and step under every bar in the way.
      top = Math.max(top0, clipTop, r.top - h - 6);
      for (let n = 0; n < 8; n++) {
        const hit = others.find((o) => meets({ left, top, right: left + w, bottom: top + h }, o));
        if (!hit) break;
        top = hit.bottom + 6;
      }
    }
    // Out of sight, or all of it under the task's bar: no bar. Nor where the only place left would cover
    // the line after it (a line of text scrolled under the task's bar).
    const hide = r.bottom < clipTop || r.top > window.innerHeight || others.some((o) => across(o) && o.top <= r.top + 1 && o.bottom >= r.bottom - 1) || coversAfter(top);
    clearRef.current = clearOf(dom, r, inline);
    setPlace({ top: Math.round(top), left: Math.round(left), hide });
  }, [editor]);
  useLayoutEffect(() => {
    measure();
  });
  useEffect(() => {
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  // A new element that is still empty opens its Settings by itself.
  const seen = useRef<PMNode | null>(null);
  useEffect(() => {
    if (!node || pos === null || seen.current === node) return;
    const fresh = seen.current === null || seen.current.type !== node.type;
    seen.current = node;
    if (fresh && kind?.empty?.(node) && kind.Panel) setPanel(pos);
  }, [node, pos, kind]);

  if (pos === null || !node || !kind) return null;
  const update = (attrs: Record<string, unknown>) => {
    const now = editor.state.doc.nodeAt(pos);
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
    const now = editor.state.doc.nodeAt(pos);
    if (!made || !now) return;
    const next = editor.schema.nodeFromJSON(made);
    const tr = editor.state.tr.replaceWith(pos, pos + now.nodeSize, next);
    tr.setSelection(NodeSelection.create(tr.doc, pos));
    editor.view.dispatch(tr);
  };
  const name = elementName(node);
  const choices = kind.choices?.(props) ?? [];
  const block = node.isBlock;
  const keep = (e: React.MouseEvent) => {
    // Clicks in the bar keep the cursor and the selection where they are. Not on a block's grip:
    // a mousedown with its default prevented never starts the browser's drag, so the grip wouldn't move it.
    if (!(e.target as HTMLElement).closest('input, textarea, .el-grip[draggable="true"]')) e.preventDefault();
  };
  const startDrag = (e: React.DragEvent) => {
    const view = editor.view;
    const saved = view.state.selection.getBookmark();
    const sel = NodeSelection.create(view.state.doc, pos);
    view.dispatch(view.state.tr.setSelection(sel));
    const slice = sel.content();
    const { dom, text } = view.serializeForClipboard(slice);
    e.dataTransfer.clearData();
    e.dataTransfer.setData('text/html', dom.innerHTML);
    e.dataTransfer.setData('text/plain', text);
    e.dataTransfer.effectAllowed = 'copyMove';
    const blockDom = view.nodeDOM(pos) as HTMLElement | null;
    if (blockDom) e.dataTransfer.setDragImage(blockDom, 0, 0);
    (view as unknown as { dragging: unknown }).dragging = { slice, move: true };
    const end = () => {
      window.removeEventListener('dragend', end);
      if ((view as unknown as { dragging: unknown }).dragging) {
        (view as unknown as { dragging: unknown }).dragging = null;
        restoreSelection(editor, saved);
      }
    };
    window.addEventListener('dragend', end);
  };
  const Panel = kind.Panel && (kind.hasPanel?.(node) ?? true) ? kind.Panel : undefined;
  const settingsOpen = panel === pos && !!Panel;
  const bar = (
    <div
      ref={barRef}
      className="el-bar"
      role="toolbar"
      aria-label={name}
      style={place ? { top: place.top, left: place.left, visibility: place.hide ? 'hidden' : undefined } : { visibility: 'hidden', top: 0, left: 0 }}
      onMouseDown={keep}
    >
      <span
        className="el-grip"
        role="button"
        tabIndex={0}
        draggable={block}
        aria-label={`Move ${inSentence(name)}: drag, or press Enter for the menu`}
        data-tip="Drag to move · click for the menu"
        onDragStart={block ? startDrag : undefined}
        onPointerDown={
          block
            ? undefined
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
      <span className="el-name">{name}</span>
      {started && !own && (
        <span className="el-start">
          <span className="el-start-l" aria-hidden="true">Start as</span>
          <Select className="el-bsel" label="Start as" value={started} options={presetsHere(node).map((p) => ({ v: p.key, label: presetName(p.key) }))} onChange={restart} />
        </span>
      )}
      {choices.map((c, i) =>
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
      )}
      {kindFlag(kind.example, node) && (
        <button type="button" className={'ne-btn el-toggle' + (node.attrs.example ? ' on' : '')} aria-pressed={!!node.attrs.example} data-tip="Example: learners see the answer, and it isn’t marked" onClick={() => update({ example: !node.attrs.example })}>
          Example
        </button>
      )}
      {kindFlag(kind.noAnswer, node) && (
        <button type="button" className={'ne-btn el-toggle' + (node.attrs.noCorrectAnswer ? ' on' : '')} aria-pressed={!!node.attrs.noCorrectAnswer} data-tip="Collect answers without marking them right or wrong" onClick={() => update({ noCorrectAnswer: !node.attrs.noCorrectAnswer })}>
          No correct answer
        </button>
      )}
      {Panel && (
        <button type="button" className={'ne-btn el-settings' + (settingsOpen ? ' on' : '')} aria-expanded={settingsOpen} aria-haspopup="dialog" onClick={() => setPanel(settingsOpen ? null : pos)}>
          Settings <Chevron open={settingsOpen} />
        </button>
      )}
      <button type="button" className="ne-btn el-more" aria-label={`More for ${inSentence(name)}: duplicate, copy, move or delete`} aria-haspopup="menu" aria-expanded={!!menu} data-tip="Duplicate, copy, move or delete" onClick={(e) => setMenu(menu ? null : e.currentTarget.getBoundingClientRect())}>
        ⋯
      </button>
    </div>
  );
  return (
    <>
      {createPortal(bar, document.body)}
      {settingsOpen && Panel && createPortal(<PanelBox key={pos} refBox={panelRef} bar={barRef} clear={clearRef} name={name}><Panel {...props} /></PanelBox>, document.body)}
      {menu && <BlockMenu editor={editor} pos={pos} anchor={menu} space={space} actionsOnly onClose={() => setMenu(null)} />}
    </>
  );
}

// The Settings panel's box: 360 px wide, under the bar (or over it), always inside the window and
// scrolling inside itself when it is taller.
function PanelBox({ bar, refBox, clear, name, children }: { bar: React.RefObject<HTMLDivElement>; refBox: React.MutableRefObject<HTMLDivElement | null>; clear: React.MutableRefObject<Box | null>; name: string; children: React.ReactNode }) {
  const [at, setAt0] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const atRef = useRef(at);
  const setAt = (next: { top: number; left: number; maxHeight: number }) => {
    const o = atRef.current;
    if (o && Math.abs(o.top - next.top) < 1.5 && Math.abs(o.left - next.left) < 1.5 && Math.abs(o.maxHeight - next.maxHeight) < 1.5) return;
    atRef.current = next;
    setAt0(next);
  };
  const place = useCallback(() => {
    const b = bar.current?.getBoundingClientRect();
    const box = refBox.current;
    if (!b || !box) return;
    const top0 = roof();
    const floor = window.innerHeight - 8;
    const w = Math.min(360, window.innerWidth - 16);
    const left = Math.max(8, Math.min(b.left, window.innerWidth - w - 8));
    const tall = box.scrollHeight;
    // The panel keeps clear of the bar, the element (and the sentence it is in) and the bars of the page.
    const c = clear.current;
    const low = Math.max(b.bottom, c?.bottom ?? b.bottom) + 6;
    const high = Math.min(b.top, c?.top ?? b.top) - 6;
    const below = floor - low;
    let ceiling = top0;
    for (const o of barsInView([bar.current, box])) if (o.bottom <= high && o.left < left + w && o.right > left) ceiling = Math.max(ceiling, o.bottom + 6);
    const above = high - ceiling;
    // Beside the element, when neither under nor over it has room for the whole panel.
    const side = c ? Math.max(c.right, b.right) + 8 : 0;
    let next: { top: number; left: number; maxHeight: number };
    // In full if it can be: under, over, then beside. Otherwise the larger side, with a scroll.
    if (tall <= below) next = { top: low, left, maxHeight: below };
    else if (tall <= above) next = { top: high - tall, left, maxHeight: above };
    else if (c && side + w <= window.innerWidth - 8) { const t = Math.max(top0, Math.min(b.top, floor - tall)); next = { top: t, left: side, maxHeight: floor - t }; }
    else next = below >= above ? { top: low, left, maxHeight: Math.max(120, below) } : { top: Math.max(ceiling, high - Math.min(tall, above)), left, maxHeight: above };
    setAt(next);
  }, [bar, refBox]);
  useLayoutEffect(() => {
    place();
  });
  useEffect(() => {
    const ro = new ResizeObserver(place);
    if (refBox.current) ro.observe(refBox.current);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      ro.disconnect();
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [place, refBox]);
  return (
    <div
      ref={refBox}
      className="el-panel"
      role="dialog"
      aria-label={`${name} settings`}
      style={at ? { top: at.top, left: at.left, maxHeight: at.maxHeight } : { visibility: 'hidden', top: 0, left: 0 }}
      onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}
    >
      {children}
    </div>
  );
}
