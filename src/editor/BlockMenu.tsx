import { zoomOf } from '../lib/zoom';
import { keyLabel } from '../lib/keys';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor, JSONContent } from '@tiptap/react';
import { NodeSelection, TextSelection, type SelectionBookmark, type Transaction } from '@tiptap/pm/state';
import { HOVER_HIDE_MS } from './hoverTiming';
import type { Node as PMNode } from '@tiptap/pm/model';
import { freshIds, writeClip } from '../lib/clip';
import { UiIcon } from '../components/UiIcon';
import { deleteWithUndo } from './deleteWithUndo';

// What you can do with one part of a task, from its six-dot handle: turn a paragraph into a
// heading or a list, duplicate, copy, cut, move up or down, delete. Like Notion.

const TEXTY = new Set(['paragraph', 'heading', 'blockquote']);

// Puts back a selection saved before the menu or a drag selected the whole part. If what it pointed
// at has gone, the caret goes to the nearest place instead.
export function restoreSelection(editor: Editor, saved: SelectionBookmark) {
  try {
    const sel = saved.resolve(editor.state.doc);
    if (!sel.eq(editor.state.selection)) editor.view.dispatch(editor.state.tr.setSelection(sel));
  } catch { /* the document changed too much: leave the selection as it is */ }
}

// actionsOnly: the ⋯ menu of an element's bar (src/editor/ElementBar.tsx): only Duplicate, Copy, Cut
// and Delete (the bar's grip moves it), and Delete says so with Undo.
export function BlockMenu({ editor, pos: start, anchor, space, onClose, actionsOnly = false }: { editor: Editor; pos: number; anchor: DOMRect; space: string; onClose: () => void; actionsOnly?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: anchor.left, top: anchor.bottom + 6 });
  const [note, setNote] = useState('');
  // The part's place follows changes to the document while the menu is open (someone else typing
  // above it); if the part goes, the menu closes.
  const [pos, setPos] = useState(start);
  useEffect(() => setPos(start), [start]);
  // Where the caret was before the menu selected the whole part: closing the menu without doing
  // anything puts it back, so the next key you press types instead of replacing the part.
  const saved = useRef<SelectionBookmark | null>(null);
  if (!saved.current) saved.current = editor.state.selection.getBookmark();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const follow = ({ transaction }: { transaction: Transaction }) => {
      if (saved.current) saved.current = saved.current.map(transaction.mapping);
      if (!transaction.docChanged) return;
      setPos((p) => {
        const r = transaction.mapping.mapResult(p, 1);
        if (r.deleted) window.setTimeout(() => close.current(), 0);
        return r.pos;
      });
    };
    editor.on('transaction', follow);
    return () => { editor.off('transaction', follow); };
  }, [editor]);
  const dismiss = (focus: boolean) => {
    if (saved.current) restoreSelection(editor, saved.current);
    onClose();
    if (focus) editor.view.focus();
  };
  const node: PMNode | null = editor.state.doc.nodeAt(pos);
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const top = anchor.bottom + 6 + r.height > window.innerHeight - 8 ? Math.max(8, anchor.top - 6 - r.height) : anchor.bottom + 6;
    setAt({ left: Math.max(8, Math.min(anchor.left, window.innerWidth - r.width - 8)), top });
  }, [anchor]);
  // Opening the menu selects the part, so it shows what Delete, Ctrl+C and Ctrl+X act on.
  useEffect(() => {
    const n = editor.state.doc.nodeAt(pos);
    if (n && !(editor.state.selection instanceof NodeSelection && editor.state.selection.from === pos)) {
      try {
        editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
      } catch {
        /* not selectable */
      }
    }
  }, [editor, pos]);
  useEffect(() => {
    // A click away closes the menu. A click in the text puts the caret there itself; anywhere else,
    // the caret goes back to where it was.
    const down = (e: MouseEvent) => {
      if (!ref.current || ref.current.contains(e.target as Node)) return;
      if (editor.view.dom.contains(e.target as Node)) return onClose();
      dismiss(false);
    };
    // Small scrolls (a trackpad nudge) keep the menu open; scrolling the part away closes it.
    const topOf = () => (editor.view.nodeDOM(pos) as HTMLElement | null)?.getBoundingClientRect?.().top ?? null;
    const first = topOf();
    const scroll = (e: Event) => {
      if (e.target instanceof Node && ref.current?.contains(e.target)) return;
      const now = topOf();
      if (first === null || now === null || Math.abs(now - first) > SCROLL_SLACK) dismiss(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return e.preventDefault(), e.stopPropagation(), dismiss(true);
      const n = editor.state.doc.nodeAt(pos);
      if (!n || !editor.isEditable) return;
      const mod = e.ctrlKey || e.metaKey;
      const gone = () => editor.view.dispatch(editor.state.tr.delete(pos, pos + n.nodeSize).scrollIntoView());
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        gone();
        onClose();
        editor.view.focus();
      } else if (mod && (e.key === 'c' || e.key === 'x')) {
        e.preventDefault();
        void writeClip({ v: 1, space, content: [n.toJSON() as JSONContent] }, n.textContent).then(() => {
          if (e.key === 'x') gone();
          onClose();
          editor.view.focus();
        });
      }
    };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key, true);
    window.addEventListener('scroll', scroll, true);
    return () => (document.removeEventListener('mousedown', down), document.removeEventListener('keydown', key, true), window.removeEventListener('scroll', scroll, true));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, editor, pos, space]);
  if (!node) return null;

  const $p = editor.state.doc.resolve(pos);
  const index = $p.index();
  const parent = $p.parent;
  const prev = index > 0 ? parent.child(index - 1) : null;
  const next = index < parent.childCount - 1 ? parent.child(index + 1) : null;
  const run = (f: () => void) => () => (f(), onClose());
  const select = () => editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
  const copy = async () => {
    const ok = await writeClip({ v: 1, space, content: [node.toJSON() as JSONContent] }, node.textContent);
    return ok;
  };
  const del = () => {
    const gone = () => editor.view.dispatch(editor.state.tr.delete(pos, pos + node.nodeSize).scrollIntoView());
    if (actionsOnly) deleteWithUndo(gone, editor);
    else gone();
  };
  // An item inside a line (a gap, a picture) moves to the line above or below, at the same place in
  // it, never past the words next to it.
  const lineMove = (dir: -1 | 1) => {
    const $p = editor.state.doc.resolve(pos);
    const offset = $p.parentOffset;
    let target: number | null = null;
    const blockStart = $p.before();
    const blockEnd = $p.after();
    editor.state.doc.descendants((n, p) => {
      if (!n.isTextblock || !n.type.spec.content?.includes('inline')) return true;
      if (dir < 0 && p < blockStart) target = p + 1 + Math.min(offset, n.content.size);
      if (dir > 0 && p >= blockEnd && target === null) target = p + 1 + Math.min(offset, n.content.size);
      return true;
    });
    return target;
  };
  const moveInline = (dir: -1 | 1) => {
    const to = lineMove(dir);
    if (to === null) return;
    const tr = editor.state.tr.delete(pos, pos + node.nodeSize);
    const at = tr.mapping.map(to);
    tr.insert(at, node);
    tr.setSelection(NodeSelection.create(tr.doc, at));
    editor.view.dispatch(tr.scrollIntoView());
  };
  const dup = () => {
    const copyNode = editor.schema.nodeFromJSON(freshIds(node.toJSON() as JSONContent));
    editor.view.dispatch(editor.state.tr.insert(pos + node.nodeSize, copyNode).scrollIntoView());
  };
  const up = () => {
    if (node.isInline) return moveInline(-1);
    if (!prev) return;
    const tr = editor.state.tr.delete(pos, pos + node.nodeSize).insert(pos - prev.nodeSize, node);
    tr.setSelection(NodeSelection.create(tr.doc, pos - prev.nodeSize));
    editor.view.dispatch(tr.scrollIntoView());
  };
  const down = () => {
    if (node.isInline) return moveInline(1);
    if (!next) return;
    const after = pos + node.nodeSize;
    const tr = editor.state.tr.delete(after, after + next.nodeSize).insert(pos, next);
    tr.setSelection(NodeSelection.create(tr.doc, pos + next.nodeSize));
    editor.view.dispatch(tr.scrollIntoView());
  };
  const turn = (to: 'p' | 'h' | 'ul' | 'ol' | 'q') => {
    const c = editor.chain().focus().setTextSelection(pos + 1);
    if (node.type.name === 'blockquote' && to !== 'q') c.lift('blockquote');
    if (to === 'p') c.setParagraph();
    else if (to === 'h') c.setHeading({ level: 3 });
    else if (to === 'ul') c.setParagraph().toggleBulletList();
    else if (to === 'ol') c.setParagraph().toggleOrderedList();
    else if (to === 'q') c.setParagraph().toggleBlockquote();
    c.run();
  };
  const cur = node.type.name === 'heading' ? 'h' : node.type.name === 'blockquote' ? 'q' : 'p';
  const Item = ({ icon, label, onClick, disabled, keys }: { icon?: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; keys?: string }) => (
    <button type="button" role="menuitem" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>
      <span className="bm-ic" aria-hidden="true">{icon}</span>
      {label}
      {keys && <span className="bm-keys" aria-hidden="true">{keys}</span>}
    </button>
  );
  return createPortal(
    <div ref={ref} className="menu block-menu" role="menu" style={{ left: at.left, top: at.top }} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      {!actionsOnly && TEXTY.has(node.type.name) && (
        <>
          <span className="bm-h">Turn into</span>
          <span className="bm-turn">
            {(
              [
                ['p', 'Text'],
                ['h', 'Heading'],
                ['ul', 'List'],
                ['ol', 'Numbered'],
                ['q', 'Quote'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" className={cur === k ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={run(() => turn(k))}>
                {l}
              </button>
            ))}
          </span>
          <span className="bm-sep" />
        </>
      )}
      <Item icon={<UiIcon name="copyall" size={15} />} label="Duplicate" onClick={run(dup)} />
      <Item
        icon={<UiIcon name="import" size={15} />}
        label={note || 'Copy'}
        keys={keyLabel('Mod+C')}
        onClick={() =>
          void copy().then((ok) => {
            setNote(ok ? 'Copied' : 'We couldn’t copy that');
            window.setTimeout(onClose, 600);
          })
        }
      />
      <Item icon={<span className="bm-cut">✂</span>} label="Cut" keys={keyLabel('Mod+X')} onClick={() => void copy().then(() => (del(), onClose()))} />
      {/* An element's ⋯ menu has no Move up or Move down: its six-dot grip moves it (and Alt+↑ ↓). */}
      {!actionsOnly && (
        <>
          <span className="bm-sep" />
          <Item icon={<span className="bm-arrow">↑</span>} label="Move up" disabled={node.isInline ? lineMove(-1) === null : !prev} onClick={run(up)} />
          <Item icon={<span className="bm-arrow">↓</span>} label="Move down" disabled={node.isInline ? lineMove(1) === null : !next} onClick={run(down)} />
          <Item icon={<span className="bm-sel" />} label="Select" onClick={run(() => (select(), editor.view.focus()))} />
        </>
      )}
      <span className="bm-sep" />
      <Item icon={<UiIcon name="trash" size={15} />} label={node.type.name==='table' && !actionsOnly?'Delete table':'Delete'} keys="Del" onClick={run(del)} />
    </div>,
    document.body,
  );
}

// The Notion-style handle that appears beside every top-level part (paragraphs, headings, lists,
// tables, activities, boxes): drag it to move the part, click it for the menu. On the same line, just
// before it, a + adds an empty line below the part. Both are placed from one position, so they never
// overlap. Activities keep their own grips inside as well.
export function BlockHandles({ editor, host, space, elements }: { editor: Editor; host: HTMLElement | null; space: string; /** Parts that have their own grip in an element bar (ElementBar). */ elements?: (type: string) => boolean }) {
  const [hover, setHover] = useState<{ pos: number; top: number; left: number; below: number; own: boolean } | null>(null);
  const [shown, setShown] = useState(false);
  const [menu, setMenu] = useState<{ pos: number; anchor: DOMRect } | null>(null);
  const hide = useRef(0);
  const later = () => { window.clearTimeout(hide.current); hide.current = window.setTimeout(() => setShown(false), HOVER_HIDE_MS); };
  const keep = () => window.clearTimeout(hide.current);
  // Where the caret was before a drag from the handle, so a drag that ends without a drop puts it back.
  const beforeDrag = useRef<{ sel: SelectionBookmark; doc: PMNode } | null>(null);
  const dropped = useRef(false);
  // Moving a whole block (by this handle or a question's own grip): it lands between blocks,
  // in the space nearest the pointer, with a line showing where. Never inside another line.
  useEffect(() => {
    const el = host;
    if (!el) return;
    const view = editor.view;
    const line = document.createElement('div');
    line.className = 'block-drop-line';
    // What is being moved: a block anywhere, top-level or inside a sub-task.
    const moving = () => {
      const sel = view.state.selection;
      return (view as unknown as { dragging: unknown }).dragging && sel instanceof NodeSelection && sel.node.isBlock ? sel : null;
    };
    // The gaps between blocks, at the top level or inside the sub-task under the pointer (not for
    // a sub-task itself: sub-tasks don't go inside each other).
    const targetOf = (x: number, y: number, sel: NodeSelection) => {
      let base = 0;
      let parent = view.state.doc;
      let box = view.dom.getBoundingClientRect();
      const hit = document.elementFromPoint(x, y)?.closest('.subtask-node .st-ed-body');
      if (hit && sel.node.type.name !== 'subTask') {
        const pos = view.posAtDOM(hit, 0);
        const $p = view.state.doc.resolve(pos);
        for (let d = $p.depth; d > 0; d--)
          if ($p.node(d).type.name === 'subTask') {
            const start = $p.before(d);
            // Not into the block being moved
            if (start >= sel.from && start < sel.to) break;
            base = start + 1;
            parent = $p.node(d);
            box = hit.getBoundingClientRect();
            break;
          }
      }
      let at = { pos: base + parent.content.size, y: 0 };
      let last: DOMRect | null = null;
      let found = false;
      parent.forEach((_n, off) => {
        if (found) return;
        const d = view.nodeDOM(base + off) as HTMLElement | null;
        if (!d?.getBoundingClientRect) return;
        const r = d.getBoundingClientRect();
        if (y < r.top + r.height / 2) {
          // halfway into the space above this block
          at = { pos: base + off, y: last ? (last.bottom + r.top) / 2 : r.top - 3 };
          found = true;
        }
        last = r;
      });
      if (!found && last) at = { pos: base + parent.content.size, y: (last as DOMRect).bottom + 3 };
      return { ...at, left: box.left, width: box.width };
    };
    const clear = () => line.remove();
    const over = (e: DragEvent) => {
      const sel = moving();
      if (!sel) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      const t = targetOf(e.clientX, e.clientY, sel);
      const same = t.pos === sel.from || t.pos === sel.to;
      line.style.cssText = `left:${t.left}px;width:${t.width}px;top:${t.y}px;opacity:${same ? 0.35 : 1}`;
      if (!line.isConnected) document.body.append(line);
    };
    const drop = (e: DragEvent) => {
      const sel = moving();
      if (!sel) return;
      e.preventDefault();
      e.stopPropagation();
      clear();
      const t = targetOf(e.clientX, e.clientY, sel).pos;
      (view as unknown as { dragging: unknown }).dragging = null;
      if (t === sel.from || t === sel.to) return;
      dropped.current = true;
      const node = sel.node;
      const tr = view.state.tr;
      // A sub-task always keeps a line: moving out its only block leaves an empty one.
      const $f = view.state.doc.resolve(sel.from);
      if ($f.parent.type.name === 'subTask' && $f.parent.childCount === 1) tr.replaceWith(sel.from, sel.to, view.state.schema.nodes.paragraph.create());
      else tr.delete(sel.from, sel.to);
      const at = tr.mapping.map(t, -1);
      try {
        tr.insert(at, node);
        tr.setSelection(NodeSelection.create(tr.doc, at));
      } catch {
        return; // it doesn't fit there
      }
      view.dispatch(tr.scrollIntoView());
      view.focus();
    };
    const leave = (e: DragEvent) => !el.contains(e.relatedTarget as Node) && clear();
    el.addEventListener('dragover', over, true);
    el.addEventListener('drop', drop, true);
    el.addEventListener('dragleave', leave);
    window.addEventListener('dragend', clear);
    return () => {
      el.removeEventListener('dragover', over, true);
      el.removeEventListener('drop', drop, true);
      el.removeEventListener('dragleave', leave);
      window.removeEventListener('dragend', clear);
      clear();
    };
  }, [editor, host]);
  useEffect(() => {
    const el = host;
    if (!el) return;
    const pm = editor.view.dom;
    const move = (e: MouseEvent) => {
      if (document.body.classList.contains('is-dragging-inline')) return;
      let t = e.target as HTMLElement | null;
      if (!editor.isEditable) return setShown(false);
      if (t?.closest('.block-handle, .block-menu, .line-add')) return keep();
      // A gap or choice shows its own drag handle at the start of the line; keep out of its way.
      if (t?.closest('.grip')) return;
      while (t && t.parentElement !== pm) t = t.parentElement;
      // In the margin beside the text: the block level with the pointer.
      if (!t) t = (Array.from(pm.children) as HTMLElement[]).find((k) => { const r = k.getBoundingClientRect(); return r.height && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2; }) ?? null;
      if (!t) return;
      let pos = -1;
      editor.state.doc.forEach((_n, off) => {
        if (pos < 0 && editor.view.nodeDOM(off) === t) pos = off;
      });
      if (pos < 0) return;
      const isTable = editor.state.doc.nodeAt(pos)?.type.name === 'table';
      // Elements (questions, boxes, tables…) have one grip, in their own bar (ElementBar).
      const own = !!elements?.(editor.state.doc.nodeAt(pos)?.type.name ?? '');
      keep();
      const r = t.getBoundingClientRect();
      const w = el.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(t).lineHeight) || 24;
      // Screen distances, scaled back to the editor's own size when the task text is enlarged.
      const z = zoomOf(el);
      // The + for a new line shows where that line goes: in the space under this block.
      const next = t.nextElementSibling as HTMLElement | null;
      const gap = next ? Math.max(0, next.getBoundingClientRect().top - r.bottom) / 2 : 4;
      // A table's handles sit above its top-left corner, clear of the row and column handles.
      const top = isTable ? (r.top - w.top) / z - 14 : (r.top - w.top) / z + Math.min(lh, 24, r.height / z) / 2;
      const left = (r.left - w.left) / z - HANDLE_GAP;
      const below = (r.bottom + gap - w.top) / z;
      setHover((old) => (old && old.pos === pos && old.own === own && Math.abs(old.top - top) < 0.5 && Math.abs(old.left - left) < 0.5 && Math.abs(old.below - below) < 0.5 ? old : { pos, top, left, below, own }));
      setShown(true);
    };
    const leave = () => later();
    // Typing or any change to the document puts the handles away until the pointer moves again.
    const away = () => { keep(); setShown(false); };
    el.addEventListener('mousemove', move);
    el.addEventListener('mouseleave', leave);
    pm.addEventListener('keydown', away);
    editor.on('update', away);
    return () => {
      el.removeEventListener('mousemove', move);
      el.removeEventListener('mouseleave', leave);
      pm.removeEventListener('keydown', away);
      editor.off('update', away);
      keep();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, host]);
  if (!hover && !menu) return null;
  const node = hover ? editor.state.doc.nodeAt(hover.pos) : null;
  const visible = shown || !!menu;
  const startDrag = (e: React.DragEvent) => {
    if (!hover) return;
    const view = editor.view;
    beforeDrag.current = { sel: view.state.selection.getBookmark(), doc: view.state.doc };
    dropped.current = false;
    const sel = NodeSelection.create(view.state.doc, hover.pos);
    view.dispatch(view.state.tr.setSelection(sel));
    const slice = sel.content();
    const { dom, text } = view.serializeForClipboard(slice);
    e.dataTransfer.clearData();
    e.dataTransfer.setData('text/html', dom.innerHTML);
    e.dataTransfer.setData('text/plain', text);
    e.dataTransfer.effectAllowed = 'copyMove';
    const blockDom = view.nodeDOM(hover.pos) as HTMLElement | null;
    if (blockDom) e.dataTransfer.setDragImage(blockDom, 0, 0);
    (view as unknown as { dragging: unknown }).dragging = { slice, move: true };
  };
  // A drag that ends without a drop leaves the caret where it was, not the whole part selected.
  const endDrag = () => {
    setShown(false);
    const saved = beforeDrag.current;
    beforeDrag.current = null;
    if (dropped.current || !saved || saved.doc !== editor.state.doc) return;
    (editor.view as unknown as { dragging: unknown }).dragging = null;
    restoreSelection(editor, saved.sel);
  };
  // + adds an empty line under the part and puts the caret in it.
  const addLine = () => {
    if (!hover || !node) return;
    const after = hover.pos + node.nodeSize;
    if (after > editor.state.doc.content.size) return;
    const tr = editor.state.tr.insert(after, editor.schema.nodes.paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
    editor.view.dispatch(tr.scrollIntoView());
    editor.commands.focus();
    setShown(false);
  };
  const cls = visible ? '' : ' is-away';
  return (
    <>
      {hover && (
        <>
          <button type="button" className={'line-add' + cls} style={{ top: hover.top, left: hover.left - PLUS_GAP }} aria-label="Add a line below" data-tip="Add a line below. Type / in it to add anything." tabIndex={visible ? 0 : -1} onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); addLine(); }} onClick={(e) => { if (e.detail === 0) addLine(); }} onMouseEnter={keep} onMouseLeave={later}>
            <UiIcon name="plus" />
          </button>
          <span className={'line-add-guide' + cls} style={{ top: hover.below }} aria-hidden="true" />
          {!hover.own && <span
            className={'block-handle' + cls}
            style={{ top: hover.top, left: hover.left }}
            draggable
            role="button"
            tabIndex={visible ? 0 : -1}
            aria-label={node?.type.name==='table'?'Table: drag to move, click for options':'Drag to move, click for options'}
            data-tip={node?.type.name==='table'?'Move table · click to move or delete the whole table':'Drag to move · click for options'}
            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setMenu({pos:hover.pos,anchor:e.currentTarget.getBoundingClientRect()});}}}
            onMouseEnter={keep}
            onMouseLeave={() => !menu && later()}
            onDragStart={startDrag}
            onDragEnd={endDrag}
            onClick={(e) => setMenu({ pos: hover.pos, anchor: e.currentTarget.getBoundingClientRect() })}
          >
            <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true">
              {[3, 8, 13].map((y) => [2.5, 7.5].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4" fill="currentColor" />))}
            </svg>
          </span>}
        </>
      )}
      {menu && <BlockMenu editor={editor} pos={menu.pos} anchor={menu.anchor} space={space} onClose={() => (setMenu(null), setShown(false))} />}
    </>
  );
}

// The handle sits just before the text, and the + just before the handle (screen px at 100%).
const HANDLE_GAP = 22;
// How far the page can scroll before an open block menu closes (px).
const SCROLL_SLACK = 40;
const PLUS_GAP = 24;
