import { selectedWords } from './fromWords';
import {documentClipboard} from '../collab/documentClipboard';
import { pasteFromClipboard, renewed } from './clipboard';
import { tell } from '../lib/ask';
import { keyLabel, keyHint } from '../lib/keys';
import type { Editor } from '@tiptap/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMenuKeys } from '../components/menuKeys';
import { HIGHLIGHTS, Swatches } from './Highlight';
import { ColorSwatches, TEXT_COLORS } from './TextColor';
import { MenuRows, Flyout, type DocumentMenuItem, type DocumentSubmenu, type SubAt } from '../components/DocumentMenuBar';
import { changeCase } from '../collab/wordFeatures';
import { Glyph } from '../components/CommandIcons';
import { commandHint } from '../lib/editorCommands';
import { BAR_EDITORS, elementKind } from './elementKinds';
import { holdSelection } from './holdSelection';
import { CellSelection } from '@tiptap/pm/tables';
import { tableItems } from './tableMenu';
import { tableHere } from './tableOps';
import { menuSize, placeAtPointer } from '../components/placeMenu';
import { SpellingRows, spellingAt, type SpellingOffer } from '../spelling/offer';

// The colour each button shows under its icon: what the selection has now, or the usual one.
const HL_SHOWN = (e: Editor) => { const c = e.isActive('highlight') ? String(e.getAttributes('highlight').color ?? '') : ''; return HIGHLIGHTS.find((h) => h.key === c)?.bg ?? (/^#/.test(c) ? c : '#fbefa0'); };
const TC_SHOWN = (e: Editor) => { const c = e.isActive('textColor') ? String(e.getAttributes('textColor').color ?? '') : ''; return TEXT_COLORS.find((t) => t.key === c)?.c ?? (/^#/.test(c) ? c : 'var(--ink)'); };

// Right-click menu in the task editor. Right-clicking a word selects it first.

const CELL_ROWS = /^(Merge cells|Insert row below|Insert column right|Delete rows?|Delete columns?)$/;

type Command = { label: string; icon?: string; hint?: string; run: () => void; show?: boolean; danger?: boolean; disabled?: boolean; checked?: boolean; /** In the last row, “More”. */ more?: boolean };
type Group = { label: string; icon?: string; items: Item[]; show?: boolean; disabled?: boolean; panel?: DocumentSubmenu['panel'] };
export type ContextItem = Command | Group | 'sep';
type Item = ContextItem;
// Hidden rows and stray separators go; a group with nothing left in it goes too.
function tidy(items: Item[]): DocumentMenuItem[] {
  const out: DocumentMenuItem[] = [];
  for (const i of items) {
    if (i === 'sep') { if (out.length && out[out.length - 1] !== 'sep') out.push('sep'); continue; }
    if (i.show === false) continue;
    if ('items' in i) { const inner = tidy(i.items); if (inner.some((x) => x !== 'sep')) out.push({ label: i.label, icon: i.icon, items: inner, disabled: i.disabled, panel: i.panel }); }
    else out.push({ label: i.label, icon: i.icon, hint: i.hint, run: i.run, danger: i.danger, disabled: i.disabled, checked: i.checked });
  }
  while (out[out.length - 1] === 'sep') out.pop();
  return out;
}

function selectWordAt(editor: Editor, pos: number) {
  const $p = editor.state.doc.resolve(pos);
  const parent = $p.parent;
  if (!parent.isTextblock) return false;
  const text = parent.textBetween(0, parent.content.size, '\u0000', '\u0000');
  const off = $p.parentOffset;
  const isW = (c: string) => /[\p{L}\p{N}'’-]/u.test(c);
  let a = off;
  // Clicked just after a word (e.g. on its full stop): use that word.
  while (a > 0 && !isW(text[a] ?? '') && isW(text[a - 1]) === false && off - a < 2) a--;
  let b = a;
  a = b;
  while (a > 0 && isW(text[a - 1])) a--;
  while (b < text.length && isW(text[b])) b++;
  if (a === b) return false;
  const start = $p.start();
  editor.chain().setTextSelection({ from: start + a, to: start + b }).run();
  return true;
}

export function EditorContextMenu({
  editor,
  host,
  onDefinition,
  onLink,
  actions,
  extra = [],
  menus = false,
}: {
  extra?: ContextItem[];
  /** The page has menus of its own with how text looks (Collab), so this one leaves that out. */
  menus?: boolean;
  editor: Editor;
  host: HTMLElement | null;
  /** Without these (a document's header), the words have no definition or pronunciation. */
  onDefinition?: () => void;
  onLink: () => void;
  actions: { gap?: (t: string) => void; drop?: (t: string) => void; choice?: (t: string) => void; stress?: (t: string) => void; ipa?: () => void; notebook?: (t: string, sentence: string) => void; flashcards?: (t: string) => void };
}) {
  const [at, setAt] = useState<{ x: number; y: number; spelling?: SpellingOffer | null; word?: { from: number; to: number } | null } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [sub, setSub] = useState<SubAt | null>(null);
  useEffect(() => setSub(null), [at]);

  useEffect(() => {
    if (!host) return;
    const open = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // A table's handle: its row, column or table is already chosen (TableHandles.tsx).
      if (target.closest('.tbl-handle, .tbl-corner')) { e.preventDefault(); editor.view.focus(); return setAt({ x: e.clientX, y: e.clientY }); }
      const pm = target.closest('.ProseMirror');
      if (!pm || target.closest('input, textarea, select, .gap-pop, .def-pop, .pick-settings, .r-item, .r-add')) return;
      e.preventDefault();
      // Right-click on a question or other object: select the whole object. Not on one inside chosen cells, whose menu is
      // for all of them.
      const chosen = editor.state.selection instanceof CellSelection && !!target.closest('.selectedCell');
      const obj = chosen ? null : (target.closest('[data-node-view-wrapper]') as HTMLElement | null);
      const inText = target.closest('[data-node-view-content]');
      if (obj && pm.contains(obj) && !(inText && obj.contains(inText))) {
        const x0 = e.clientX;
        const y0 = e.clientY;
        window.setTimeout(() => {
          try {
            const pos = editor.view.posAtDOM(obj, 0);
            const $pos = editor.state.doc.resolve(pos);
            const nodePos = editor.state.doc.nodeAt(pos) ? pos : $pos.before();
            editor.chain().setNodeSelection(nodePos).run();
          } catch {
            /* fall back to the cursor */
          }
          editor.view.focus();
          setAt({ x: x0, y: y0 });
        }, 0);
        return;
      }
      const spelling = spellingAt(e);
      const r = spelling?.range;
      const word = r && editor.view.dom.contains(r.startContainer) ? { from: editor.view.posAtDOM(r.startContainer, r.startOffset), to: editor.view.posAtDOM(r.endContainer, r.endOffset) } : null;
      const hit = editor.view.posAtCoords({ left: e.clientX, top: e.clientY });
      const { from, to, empty } = editor.state.selection;
      const x = e.clientX;
      const y = e.clientY;
      // Wait for the browser to finish its own click handling, which can move the cursor.
      window.setTimeout(() => {
        // Chosen cells stay chosen when the menu opens on one of them: it is for all of them.
        const cells = editor.state.selection instanceof CellSelection;
        if (cells && target.closest('.selectedCell')) { editor.view.focus(); setAt({ x, y }); return; }
        if (hit && (empty || cells || hit.pos < from || hit.pos > to)) {
          if (!selectWordAt(editor, hit.pos)) editor.chain().setTextSelection(hit.pos).run();
        } else if (!empty) editor.chain().setTextSelection({ from, to }).run();
        editor.view.focus();
        setAt({ x, y, spelling, word });
      }, 0);
    };
    // Pressing the right button would put the cursor in one cell and let the chosen ones go.
    const hold = (e: MouseEvent) => { if ((e.button === 2 || e.ctrlKey) && editor.state.selection instanceof CellSelection && (e.target as HTMLElement).closest?.('.selectedCell')) { e.preventDefault(); e.stopPropagation(); } };
    host.addEventListener('mousedown', hold, true);
    host.addEventListener('contextmenu', open);
    return () => { host.removeEventListener('mousedown', hold, true); host.removeEventListener('contextmenu', open); };
  }, [host, editor]);

  // Measured on screen: it opens at the pointer and moves in from an edge only as far as it must.
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!at || !ref.current) return setPos(null);
    setPos(placeAtPointer(at, menuSize(ref.current)));
  }, [at]);
  // The text the menu acts on keeps its highlight while the menu has the focus.
  useEffect(() => (at ? holdSelection(editor) : undefined), [at, editor]);
  useMenuKeys(ref, at, () => setAt(null));
  useEffect(() => {
    if (!at) return;
    const close = (e: MouseEvent) => wrap.current && !wrap.current.contains(e.target as Node) && setAt(null);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && (e.preventDefault(), setAt(null));
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', key);
    window.addEventListener('blur', () => setAt(null), { once: true });
    return () => {
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('keydown', key);
    };
  }, [at]);

  if (!at) return null;
  const sel = editor.state.selection as typeof editor.state.selection & { node?: { type: { name: string } } };
  const isObject = !!sel.node;
  // In a table, its own rows: opened out when whole cells are chosen, folded into “Table” when writing in one.
  const cells = editor.state.selection instanceof CellSelection;
  const table = !isObject && tableHere(editor.state) ? (tableItems(editor) as Item[]) : [];
  const { from, to, empty } = editor.state.selection;
  const copy = () => {
    editor.view.focus();
    document.execCommand('copy');
  };
  const cut = () => {
    editor.view.focus();
    if(!document.execCommand('cut'))void documentClipboard(editor,'cut');
  };
  const paste = async () => {
    editor.view.focus();
    try {
      await pasteFromClipboard(editor.view.dom);
    } catch {
      void tell(`Your browser blocked pasting from this menu. Press ${keyLabel('Mod+V')} to paste.`);
    }
  };
  const text = editor.state.doc.textBetween(from, to, ' ').trim();
  const has = !empty && !!text && !isObject && !cells;
  const anything = !empty;
  const short = text.length > 22 ? text.slice(0, 20) + '…' : text;
  const run = (f: () => void) => () => {
    setAt(null);
    f();
  };
  // A whole object (a question, a picture, a table) can be copied in place or moved past its neighbours.
  const objectPos = isObject ? from : -1;
  const duplicate = () => {
    const node = editor.state.doc.nodeAt(objectPos);
    if (node) editor.chain().focus().insertContentAt(objectPos + node.nodeSize, renewed(node).toJSON()).run();
  };
  const move = (dir: -1 | 1) => {
    const { state, view } = editor;
    const node = state.doc.nodeAt(objectPos);
    if (!node) return;
    const $p = state.doc.resolve(objectPos);
    const index = $p.index();
    const parent = $p.parent;
    if (dir < 0 && index === 0) return;
    if (dir > 0 && index >= parent.childCount - 1) return;
    const other = parent.child(index + dir);
    const tr = state.tr.delete(objectPos, objectPos + node.nodeSize);
    const at = dir < 0 ? objectPos - other.nodeSize : objectPos + other.nodeSize;
    tr.insert(at, node);
    view.dispatch(tr.scrollIntoView());
    try { editor.commands.setNodeSelection(at); } catch { /* the cursor stays where it is */ }
  };
  const $obj = isObject ? editor.state.doc.resolve(objectPos) : null;
  const canUp = !!$obj && $obj.index() > 0;
  const canDown = !!$obj && $obj.index() < $obj.parent.childCount - 1;
  // An element with its own bar is moved by its six dots (Alt+↑ and Alt+↓ work too), so it has no Move up or Move down.
  const movable = isObject && !(BAR_EDITORS.has(editor) && elementKind(sel.node!.type.name));
  const choice = isObject ? elementKind(sel.node!.type.name)?.choices?.({ editor, node: editor.state.doc.nodeAt(objectPos)!, pos: objectPos, space: '', update: () => {} }).find((c) => c.type === 'button' && c.label === 'Replace') : undefined;
  const replaceIt = choice?.type === 'button' ? choice.run : null;
  const href = editor.isActive('link') ? String(editor.getAttributes('link').href ?? '') : '';
  const pastePlain = async () => {
    editor.view.focus();
    try {
      const t = await navigator.clipboard.readText();
      editor.chain().focus().insertContent(t.split(/\r?\n/).flatMap((line, n): { type: string; text?: string }[] => [...(n ? [{ type: 'hardBreak' }] : []), ...(line ? [{ type: 'text', text: line }] : [])])).run();
    } catch {
      void tell(`Your browser blocked pasting from this menu. Press ${keyLabel('Mod+Shift+V')} to paste without formatting.`);
    }
  };
  const marks = editor.schema.marks;
  const items: Item[] = [
    { label: 'Cut', icon: 'cut', hint: keyHint('Mod+X'), run: run(cut), show: anything },
    { label: 'Copy', icon: 'copy', hint: keyHint('Mod+C'), run: run(copy), show: anything },
    { label: isObject ? 'Paste after' : 'Paste', icon: 'paste', hint: keyHint('Mod+V'), run: run(paste) },
    { label: 'Paste without formatting', icon: 'pastePlain', hint: keyHint('Mod+Shift+V'), run: run(pastePlain), show: !isObject, more: true },
    'sep',
    // The element's own “Replace” (a picture, a recording), the same button as on its small bar.
    { label: 'Replace…', icon: 'picture', run: run(() => replaceIt?.()), show: !!replaceIt },
    { label: 'Duplicate', icon: 'duplicate', run: run(duplicate), show: isObject },
    { label: 'Move up', icon: 'moveUp', hint: commandHint('moveUp'), run: run(() => move(-1)), show: movable && canUp },
    { label: 'Move down', icon: 'moveDown', hint: commandHint('moveDown'), run: run(() => move(1)), show: movable && canDown },
    'sep',
    { label: 'Open the link', icon: 'link', run: run(() => void window.open(href, '_blank', 'noopener')), show: /^(https?:|mailto:|\/)/i.test(href) },
    { label: editor.isActive('lessonLink') || editor.isActive('link') ? 'Change link' : 'Link…', icon: 'link', hint: commandHint('link'), run: run(onLink), show: has || editor.isActive('lessonLink') || editor.isActive('link') },
    { label: editor.isActive('definition') ? 'Edit definition' : 'Add a definition', icon: 'definition', hint: short, run: run(() => onDefinition?.()), show: !!onDefinition && (has || editor.isActive('definition')), more: menus && !editor.isActive('definition') },
    { label: 'Add to the class notebook', icon: 'notebook', hint: short, run: run(() => actions.notebook?.(text, editor.state.doc.textBetween(editor.state.selection.$from.start(), editor.state.selection.$from.end(), ' '))), show: has && !!actions.notebook },
    { label: 'Make cards from selection', icon: 'cards', run: run(() => actions.flashcards?.(text)), show: has && !!actions.flashcards, more: !/\s/.test(text) },
    'sep',
    { label: 'Text', icon: 'text', show: has && !menus, items: [
      { label: 'Bold', icon: 'bold', hint: keyHint('Mod+B'), run: run(() => editor.chain().focus().toggleBold().run()) },
      { label: 'Italic', icon: 'italic', hint: keyHint('Mod+I'), run: run(() => editor.chain().focus().toggleItalic().run()) },
      { label: 'Underline', icon: 'underline', hint: keyHint('Mod+U'), run: run(() => editor.chain().focus().toggleUnderline().run()) },
      { label: 'Strikethrough', icon: 'strike', hint: keyHint('Mod+Shift+S'), run: run(() => editor.chain().focus().toggleStrike().run()) },
      { label: 'Superscript', icon: 'superscript', hint: keyHint('Mod+.'), run: run(() => editor.chain().focus().toggleMark('superscript').run()), show: !!marks.superscript },
      { label: 'Subscript', icon: 'subscript', hint: keyHint('Mod+,'), run: run(() => editor.chain().focus().toggleMark('subscript').run()), show: !!marks.subscript },
      { label: 'Change case', icon: 'changeCase', items: ([['sentence', 'Sentence case.'], ['lower', 'lowercase'], ['upper', 'UPPERCASE'], ['title', 'Capitalise Each Word']] as const).map(([k, l]) => ({ label: l, icon: 'changeCase', run: run(() => { changeCase(editor, k); }) })) },
    ] },
    { label: 'Pronunciation', icon: 'ipa', show: has && !!actions.ipa, items: [
      { label: 'Add IPA after this', icon: 'ipa', run: run(() => (editor.chain().focus().setTextSelection(to).run(), actions.ipa?.())) },
      { label: 'Mark word stress', icon: 'stress', run: run(() => actions.stress?.(text)), show: !/\s/.test(text) },
    ] },
    { label: 'Make it a question', icon: 'gap', show: has && !!(actions.gap || actions.drop || actions.choice) && !!selectedWords(editor), items: [
      { label: 'Gap', icon: 'gap', hint: 'answer: ' + short, run: run(() => actions.gap?.(text)), show: !!actions.gap },
      { label: 'Gap with a word bank', icon: 'dragGap', run: run(() => actions.drop?.(text)), show: !!actions.drop },
      { label: 'Multiple choice', icon: 'choice', run: run(() => actions.choice?.(text)), show: !!actions.choice },
    ] },
    'sep',
    // Whole cells chosen: what is done most to cells, then the rest in “Table”, the same list as anywhere else in a table.
    ...(cells ? table.filter((x) => x !== 'sep' && CELL_ROWS.test(x.label)).sort((a, b) => (a as Command).label.startsWith('Merge') ? -1 : (b as Command).label.startsWith('Merge') ? 1 : 0) : []),
    { label: 'Table', icon: 'table', items: table },
    'sep',
    ...extra.filter((x) => !cells || (x !== 'sep' && !('items' in x))).map((x) => (cells ? { ...(x as Command), more: true } : x)).map((x) => (x === 'sep' ? x : 'items' in x ? { ...x, items: x.items.map((y) => (y === 'sep' || 'items' in y ? y : { ...y, run: run(y.run) })) } : { ...x, run: run(x.run) })),
    'sep',
    { label: 'Select all', icon: 'selectAll', hint: keyHint('Mod+A'), run: run(() => editor.chain().focus().selectAll().run()), more: true },
    { label: 'Remove definition', icon: 'trash', run: run(() => editor.chain().focus().extendMarkRange('definition').unsetMark('definition').run()), show: editor.isActive('definition'), danger: true },
    { label: 'Remove link', icon: 'unlink', run: run(() => { const c = editor.chain().focus(); (editor.isActive('lessonLink') ? c.extendMarkRange('lessonLink').unsetMark('lessonLink') : c.extendMarkRange('link').unsetMark('link')).run(); }), show: editor.isActive('lessonLink') || editor.isActive('link'), danger: true },
    { label: 'Delete', icon: 'trash', run: run(() => editor.chain().focus().deleteSelection().run()), show: isObject || cells, danger: isObject, more: cells },
  ];
  // What you reach for with the right button is in the menu; the rest is one row further, and in the menus and the side pane.
  const later = items.filter((x): x is Command => x !== 'sep' && !('items' in x) && !!x.more && x.show !== false);
  const kept = items.filter((x) => (x === 'sep' ? !menus || isObject || cells : 'items' in x || !x.more));
  if (menus && !isObject && !cells) kept.splice(kept.findIndex((x) => x !== 'sep' && x.label === 'Paste') + 1, 0, 'sep');
  const clean = tidy([...kept, 'sep', ...(later.length > 2 ? [{ label: 'More', icon: 'more', items: later }] : later)]);
  // The new word goes in as the editor's own change, so it keeps the word's formatting and can be undone.
  const respell = (word: string) => {
    const w = at.word;
    if (!w || w.to > editor.state.doc.content.size || editor.state.doc.textBetween(w.from, w.to) !== at.spelling?.word) return;
    editor.chain().focus().command(({ tr }) => { tr.insertText(word, w.from, w.to); return true; }).setTextSelection(w.from + word.length).run();
  };
  if (!clean.length) {
    return (
      <div ref={ref} className="ctx-menu" style={{ position: 'fixed', ...(pos ?? { left: at.x, top: at.y, visibility: 'hidden' }), maxHeight: 'calc(100vh - 16px)', overflow: 'auto' }} role="menu">
        <span className="ctx-empty">Select a word or phrase to see options. Type / to add more.</span>
      </div>
    );
  }
  return (
    <div ref={wrap} style={{ display: 'contents' }}>
      <div ref={ref} className="ctx-menu document-menu-popup editor-ctx" style={{ position: 'fixed', ...(pos ?? { left: at.x, top: at.y, visibility: 'hidden' }), maxHeight: 'calc(100vh - 16px)', overflow: 'auto' }} role="menu" onMouseDown={(e) => e.preventDefault()}
        onPointerMove={(e) => { const item = (e.target as Element).closest<HTMLButtonElement>('.ctx-item'); if (item && !item.disabled) item.focus({ preventScroll: true }); if (item && sub && item !== sub.from && !item.dataset.sub) setSub(null); }}>
        {at.spelling && <SpellingRows offer={at.spelling} close={() => setAt(null)} replace={respell} />}
        {has && (
          <div className="ctx-fmt">
            <div className="ctx-line" role="group" aria-label="Highlight">
              <span className="ctx-fmt-ic hl" style={{ ['--sw' as string]: HL_SHOWN(editor) }} title="Highlight" aria-hidden="true"><Glyph icon="highlight" size={16} /></span>
              <Swatches compact editor={editor} onDone={() => setAt(null)} />
            </div>
            <div className="ctx-line" role="group" aria-label="Colour">
              <span className="ctx-fmt-ic tc" style={{ ['--sw' as string]: TC_SHOWN(editor) }} title="Colour" aria-hidden="true"><Glyph icon="textColour" size={16} /></span>
              <ColorSwatches compact editor={editor} onDone={() => setAt(null)} />
            </div>
          </div>
        )}
        <MenuRows items={clean} close={() => setAt(null)} sub={sub} setSub={setSub} />
      </div>
      {sub && <Flyout key={sub.key} at={sub} close={() => setAt(null)} back={() => { sub.from.focus({ preventScroll: true }); setSub(null); }} />}
    </div>
  );
}
