import { zoomOf } from '../lib/zoom';
import { keyLabel } from '../lib/keys';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor, JSONContent } from '@tiptap/react';
import { NodeSelection, TextSelection, type SelectionBookmark, type Transaction } from '@tiptap/pm/state';
import { HOVER_HIDE_MS } from './hoverTiming';
import { writeClip } from '../lib/clip';
import { renewed } from './clipboard';
import { UiIcon } from '../components/UiIcon';
// Not from the phone parts' index: a worksheet is laid out with this file too, where there is no database (its places count chats).
import { PhoneSheet } from '../components/phone/PhoneSheet';
import { usePhone } from '../lib/useMedia';
import { CommandIcon } from '../components/CommandIcons';
import { deleteWithUndo } from './deleteWithUndo';
import { dragBlock, nodeAtSafe } from './liftDrag';
import { dragInline } from './nodes';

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

// Outside the menu, so a redraw keeps each button: one made again between the press and the release loses the click.
function Item({ icon, label, onClick, disabled, keys, inline, phone }: { icon?: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; keys?: string; inline: boolean; phone: boolean }) {
  return (
    <button type="button" role={inline ? undefined : 'menuitem'} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>
      <span className="bm-ic" aria-hidden="true">{icon}</span>
      {label}
      {keys && !phone && <span className="bm-keys" aria-hidden="true">{keys}</span>}
    </button>
  );
}

// actionsOnly: the ⋯ menu of an element's bar (src/editor/ElementBar.tsx): only Duplicate, Copy, Cut
// and Delete (the bar's grip moves it), and Delete says so with Undo.
// inline: the same actions as a list in the element's tab (src/editor/ElementTab.tsx), not a menu that opens.
export function BlockMenu({ editor, pos: start, anchor, space, onClose, actionsOnly = false, inline = false }: { editor: Editor; pos: number; anchor: DOMRect; space: string; onClose: () => void; actionsOnly?: boolean; inline?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: anchor.left, top: anchor.bottom + 6 });
  const [note, setNote] = useState(''), phone = usePhone();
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
  const node = nodeAtSafe(editor.state.doc, pos);
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const top = anchor.bottom + 6 + r.height > window.innerHeight - 8 ? Math.max(8, anchor.top - 6 - r.height) : anchor.bottom + 6;
    setAt({ left: Math.max(8, Math.min(anchor.left, window.innerWidth - r.width - 8)), top });
  }, [anchor]);
  // Opening the menu selects the part, so it shows what Delete, Ctrl+C and Ctrl+X act on.
  useEffect(() => {
    if (inline) return;
    const n = nodeAtSafe(editor.state.doc, pos);
    if (n && !(editor.state.selection instanceof NodeSelection && editor.state.selection.from === pos)) {
      try {
        editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
      } catch {
        /* not selectable */
      }
    }
  }, [editor, pos, inline]);
  useEffect(() => {
    if (inline) return;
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
      const n = nodeAtSafe(editor.state.doc, pos);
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
    const copyNode = renewed(node);
    editor.view.dispatch(editor.state.tr.insert(pos + node.nodeSize, copyNode).scrollIntoView());
    // Pressed in the settings: back to the task, so Ctrl+Z takes the copy away again.
    editor.view.focus();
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
  const list = (
    <div ref={ref} className={inline ? 'block-menu is-inline' : phone ? 'block-menu is-sheet' : 'menu block-menu'} role={inline ? 'group' : 'menu'} aria-label={inline ? 'Duplicate, copy, cut or delete' : undefined} style={inline || phone ? undefined : { left: at.left, top: at.top }} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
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
      <Item inline={inline} phone={phone} icon={<UiIcon name="copyall" size={15} />} label="Duplicate" onClick={run(dup)} />
      <Item
        inline={inline}
        phone={phone}
        icon={<CommandIcon label="Copy" icon="copy" />}
        label={note || 'Copy'}
        keys={keyLabel('Mod+C')}
        onClick={() =>
          void copy().then((ok) => {
            setNote(ok ? 'Copied' : 'We couldn’t copy that');
            window.setTimeout(onClose, 600);
          })
        }
      />
      <Item inline={inline} phone={phone} icon={<CommandIcon label="Cut" icon="cut" />} label="Cut" keys={keyLabel('Mod+X')} onClick={() => void copy().then(() => (del(), onClose()))} />
      {/* An element's ⋯ menu has no Move up or Move down: its six-dot grip moves it (and Alt+↑ ↓). */}
      {!actionsOnly && (
        <>
          <span className="bm-sep" />
          <Item inline={inline} phone={phone} icon={<span className="bm-arrow">↑</span>} label="Move up" disabled={node.isInline ? lineMove(-1) === null : !prev} onClick={run(up)} />
          <Item inline={inline} phone={phone} icon={<span className="bm-arrow">↓</span>} label="Move down" disabled={node.isInline ? lineMove(1) === null : !next} onClick={run(down)} />
          <Item inline={inline} phone={phone} icon={<span className="bm-sel" />} label="Select" onClick={run(() => (select(), editor.view.focus()))} />
        </>
      )}
      <span className="bm-sep" />
      <Item inline={inline} phone={phone} icon={<UiIcon name="trash" size={15} />} label={node.type.name==='table' && !actionsOnly?'Delete table':'Delete'} keys="Del" onClick={run(del)} />
    </div>
  );
  if (inline) return list;
  return phone ? <PhoneSheet title={actionsOnly ? 'More' : 'This part'} clear onClose={() => dismiss(false)}>{list}</PhoneSheet> : createPortal(list, document.body);
}

// The Notion-style handle that appears beside every top-level part (paragraphs, headings, lists,
// tables, activities, boxes): drag it to move the part, click it for the menu. Under it, on
// the line it draws, a + adds an empty line below the part. Both stand in the edge of the page. Inside a sub-task, its parts have them too.
export function BlockHandles({ editor, host, space, elements }: { editor: Editor; host: HTMLElement | null; space: string; /** Parts that have their own grip in an element bar (ElementBar). */ elements?: (type: string) => boolean }) {
  const [hover, setHover] = useState<{ pos: number; top: number; left: number; below: number; own: boolean; lifted: boolean } | null>(null);
  // Whether the block here leaves its six dots to a chosen element: it is that element, or it is a line inside it
  // level with the element's own dots (the two would stand side by side).
  const liftedAt = (pos: number, own: boolean) => {
    let d: Node | null = null;
    try { d = editor.view.nodeDOM(pos); } catch { return false; }
    if (!(d instanceof HTMLElement)) return false;
    if (own && d.matches('.el-lift')) return true;
    const lift = d.closest('.el-lift'), rail = document.querySelector('.el-rail');
    if (!lift || lift === d || !rail) return false;
    const a = d.getBoundingClientRect(), b = rail.getBoundingClientRect();
    return b.height > 0 && a.top < b.bottom + 4 && Math.min(a.bottom, a.top + 28) > b.top - 4;
  };
  // One set of six dots for a chosen element: once the block under the pointer is chosen (it was not when the
  // pointer last moved), its dots are the element's own, and this handle goes.
  useEffect(() => {
    const look = () => setHover((old) => {
      if (!old || editor.isDestroyed) return old;
      const lifted = liftedAt(old.pos, old.own);
      return lifted === old.lifted ? old : { ...old, lifted };
    });
    // The mark of a chosen element is drawn a moment after the selection moves: look then, and once more.
    let t = 0;
    const again = () => { requestAnimationFrame(look); window.clearTimeout(t); t = window.setTimeout(look, 160); };
    editor.on('selectionUpdate', again);
    editor.on('transaction', again);
    return () => { window.clearTimeout(t); editor.off('selectionUpdate', again); editor.off('transaction', again); };
  }, [editor]);
  const [shown, setShown] = useState(false);
  const [menu, setMenu] = useState<{ pos: number; anchor: DOMRect } | null>(null);
  const hide = useRef(0);
  const later = () => { window.clearTimeout(hide.current); hide.current = window.setTimeout(() => setShown(false), HOVER_HIDE_MS); };
  const keep = () => window.clearTimeout(hide.current);
  // A part can also be picked up by itself, before it is clicked: the browser's own drag gives way to ours.
  useEffect(() => {
    const pm = editor.view.dom as HTMLElement;
    const grab = (e: DragEvent) => {
      const t = e.target;
      if (!editor.isEditable || !(t instanceof HTMLElement)) return;
      // Only the part itself: rows and cards inside an activity have drags of their own.
      const el = t.matches('.react-renderer, [data-node-view-wrapper]') ? t : null;
      if (!el || !pm.contains(el)) return;
      let pos = -1;
      try { pos = editor.view.posAtDOM(el, 0, -1); } catch { return; }
      const holds = (p: number) => { const d = nodeAtSafe(editor.state.doc, p) && editor.view.nodeDOM(p); return d instanceof HTMLElement && (d === el || d.contains(el) || el.contains(d)); };
      const at = [pos, pos - 1].find((p) => p >= 0 && holds(p));
      const n = at === undefined ? null : nodeAtSafe(editor.state.doc, at);
      if (at === undefined || !n || n.isText) return;
      e.preventDefault();
      e.stopPropagation();
      if (n.isInline) dragInline(editor, at, { clientX: e.clientX, clientY: e.clientY, now: true }, () => undefined);
      else dragBlock(editor, at, e, { now: true, onStart: () => setShown(false) });
    };
    pm.addEventListener('dragstart', grab, true);
    return () => pm.removeEventListener('dragstart', grab, true);
  }, [editor]);
  useEffect(() => {
    const el = host;
    if (!el) return;
    const pm = editor.view.dom;
    const move = (e: MouseEvent) => {
      if (document.body.matches('.is-dragging-inline, .is-dragging-block')) return;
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
      // Inside a sub-task, each of its parts has its own handles; its letter and margin are the sub-task's.
      const inner = editor.state.doc.nodeAt(pos);
      const body = inner?.type.name === 'subTask' ? t.querySelector<HTMLElement>('.st-ed-body') : null;
      if (body && e.clientX >= body.getBoundingClientRect().left && e.clientY >= body.getBoundingClientRect().top) {
        const start = pos + 1;
        inner!.forEach((_n, off) => {
          const d = editor.view.nodeDOM(start + off);
          if (d instanceof HTMLElement && e.clientY >= d.getBoundingClientRect().top - 2 && e.clientY <= d.getBoundingClientRect().bottom + 2) { pos = start + off; t = d; }
        });
      }
      // Once an element (a question, a box, a table…) is being edited, its dots are in its rail (ElementBar).
      const own = !!elements?.(editor.state.doc.nodeAt(pos)?.type.name ?? '');
      const lifted = (own && t.matches('.el-lift')) || liftedAt(pos, own);
      keep();
      const r = t.getBoundingClientRect();
      const w = el.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(t).lineHeight) || 24;
      // Screen distances, scaled back to the editor's own size when the task text is enlarged.
      const z = zoomOf(el);
      // The + for a new line shows where that line goes: in the space under this block.
      const next = t.nextElementSibling as HTMLElement | null;
      const gap = next ? Math.max(0, next.getBoundingClientRect().top - r.bottom) / 2 : 4;
      const top = (r.top - w.top) / z + Math.min(lh, 24, r.height / z) / 2;
      const left = (r.left - w.left) / z - HANDLE_GAP;
      const below = (r.bottom + gap - w.top) / z;
      setHover((old) => (old && old.pos === pos && old.own === own && old.lifted === lifted && Math.abs(old.top - top) < 0.5 && Math.abs(old.left - left) < 0.5 && Math.abs(old.below - below) < 0.5 ? old : { pos, top, left, below, own, lifted }));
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
  // Deleting can leave the document shorter than the place last pointed at, so it is looked up with care.
  const node = hover ? nodeAtSafe(editor.state.doc, hover.pos) : null;
  const visible = shown || !!menu;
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
      {hover && node && (
        <>
          <button type="button" className={'line-add' + cls} style={{ top: hover.below, left: hover.left }} aria-label="Add a line below" data-tip="Add a line below. Type / to add anything." tabIndex={visible ? 0 : -1} onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); addLine(); }} onClick={(e) => { if (e.detail === 0) addLine(); }} onMouseEnter={keep} onMouseLeave={later}>
            <UiIcon name="plus" />
          </button>
          <span className={'line-add-guide' + cls} style={{ top: hover.below }} aria-hidden="true" />
          {/* A table's own corner moves it (TableHandles). */}
          {!hover.lifted && node.type.name !== 'table' && <span
            className={'block-handle' + cls}
            style={{ top: hover.top, left: hover.left }}
            role="button"
            tabIndex={visible ? 0 : -1}
            aria-label="Drag to move, click for options"
            data-tip="Drag to move · click for options"
            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setMenu({pos:hover.pos,anchor:e.currentTarget.getBoundingClientRect()});}}}
            onMouseEnter={keep}
            onMouseLeave={() => !menu && later()}
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={(e) => { if (e.button === 0) dragBlock(editor, hover.pos, e, { onStart: () => (setMenu(null), setShown(false)) }); }}
            onClick={(e) => setMenu({ pos: hover.pos, anchor: e.currentTarget.getBoundingClientRect() })}
          >
            <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true">
              {[3, 8, 13].map((y) => [2.5, 7.5].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4" fill="currentColor" />))}
            </svg>
          </span>}
        </>
      )}
      {menu && <BlockMenu editor={editor} pos={menu.pos} anchor={menu.anchor} space={space} actionsOnly={!!hover?.own && hover.pos === menu.pos} onClose={() => (setMenu(null), setShown(false))} />}
    </>
  );
}

// The handle and the + sit just before the text (screen px at 100%).
const HANDLE_GAP = 22;
// How far the page can scroll before an open block menu closes (px).
const SCROLL_SLACK = 40;
