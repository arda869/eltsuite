import {documentClipboard} from '../collab/documentClipboard';
import { tell } from '../lib/ask';
import { keyLabel } from '../lib/keys';
import type { Editor } from '@tiptap/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMenuKeys } from '../components/menuKeys';
import { Swatches } from './Highlight';
import { ColorSwatches } from './TextColor';
import { UiIcon } from '../components/UiIcon';

// Right-click menu in the task editor. Right-clicking a word selects it first.

type Item = { label: string; icon?: string; hint?: string; run: () => void; show?: boolean; danger?: boolean } | 'sep';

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
  linkLabel = 'Link to another task',
}: {
  extra?: { label: string; icon?: string; hint?: string; run: () => void; show?: boolean; danger?: boolean }[];
  linkLabel?: string;
  editor: Editor;
  host: HTMLElement | null;
  onDefinition: () => void;
  onLink: () => void;
  actions: { gap?: (t: string) => void; drop?: (t: string) => void; choice?: (t: string) => void; stress: (t: string) => void; ipa: () => void; notebook?: (t: string, sentence: string) => void; bank?: () => void };
}) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host) return;
    const open = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const pm = target.closest('.ProseMirror');
      if (!pm || target.closest('input, textarea, select, .gap-pop, .def-pop, .pick-settings, .r-item, .r-add')) return;
      e.preventDefault();
      // Right-click on a question or other object: select the whole object.
      const obj = target.closest('[data-node-view-wrapper]') as HTMLElement | null;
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
      const hit = editor.view.posAtCoords({ left: e.clientX, top: e.clientY });
      const { from, to, empty } = editor.state.selection;
      const x = e.clientX;
      const y = e.clientY;
      // Wait for the browser to finish its own click handling, which can move the cursor.
      window.setTimeout(() => {
        if (hit && (empty || hit.pos < from || hit.pos > to)) {
          if (!selectWordAt(editor, hit.pos)) editor.chain().setTextSelection(hit.pos).run();
        } else if (!empty) editor.chain().setTextSelection({ from, to }).run();
        editor.view.focus();
        setAt({ x, y });
      }, 0);
    };
    host.addEventListener('contextmenu', open);
    return () => host.removeEventListener('contextmenu', open);
  }, [host, editor]);

  // Measured on screen: it opens at the pointer and moves in from an edge only as far as it must.
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!at || !ref.current) return setPos(null);
    const r = ref.current.getBoundingClientRect();
    setPos({ left: Math.max(8, Math.min(at.x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(at.y, window.innerHeight - r.height - 8)) });
  }, [at]);
  useMenuKeys(ref, at, () => setAt(null));
  useEffect(() => {
    if (!at) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setAt(null);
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
      const items = await navigator.clipboard.read();
      for (const it of items) {
        if (it.types.includes('text/html')) {
          const html = await (await it.getType('text/html')).text();
          (editor.view as unknown as { pasteHTML: (h: string) => void }).pasteHTML(html);
          return;
        }
      }
      const text = await navigator.clipboard.readText();
      (editor.view as unknown as { pasteText: (t: string) => void }).pasteText(text);
    } catch {
      void tell(`Your browser blocked pasting from this menu. Press ${keyLabel('Mod+V')} to paste.`);
    }
  };
  const text = editor.state.doc.textBetween(from, to, ' ').trim();
  const has = !empty && !!text && !isObject;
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
    if (node) editor.chain().focus().insertContentAt(objectPos + node.nodeSize, node.toJSON()).run();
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
  const pastePlain = async () => {
    editor.view.focus();
    try {
      const t = await navigator.clipboard.readText();
      editor.chain().focus().insertContent(t.split(/\r?\n/).flatMap((line, n): { type: string; text?: string }[] => [...(n ? [{ type: 'hardBreak' }] : []), ...(line ? [{ type: 'text', text: line }] : [])])).run();
    } catch {
      void tell(`Your browser blocked pasting from this menu. Press ${keyLabel('Mod+Shift+V')} to paste without formatting.`);
    }
  };
  const items: Item[] = [
    { label: 'Cut', icon: 'cut', hint: keyLabel('Mod+X'), run: run(cut), show: anything },
    { label: 'Copy', icon: 'copyall', hint: keyLabel('Mod+C'), run: run(copy), show: anything },
    { label: 'Paste', icon: 'paste', hint: keyLabel('Mod+V'), run: run(paste) },
    { label: 'Paste without formatting', icon: 'plainPaste', hint: keyLabel('Mod+Shift+V'), run: run(pastePlain), show: !isObject },
    { label: 'Duplicate', icon: 'duplicate', run: run(duplicate), show: isObject },
    { label: 'Move up', icon: 'prev', run: run(() => move(-1)), show: isObject && canUp },
    { label: 'Move down', icon: 'next', run: run(() => move(1)), show: isObject && canDown },
    { label: 'Delete', icon: 'trash', run: run(() => editor.chain().focus().deleteSelection().run()), show: anything, danger: isObject },
    { label: 'Select all', icon: 'selectAll', hint: keyLabel('Mod+A'), run: run(() => editor.chain().focus().selectAll().run()) },
    'sep',
    { label: 'Bold', icon: 'bold', hint: keyLabel('Mod+B'), run: run(() => editor.chain().focus().toggleBold().run()), show: has },
    { label: 'Italic', icon: 'italic', hint: keyLabel('Mod+I'), run: run(() => editor.chain().focus().toggleItalic().run()), show: has },
    { label: 'Underline', icon: 'underline', hint: keyLabel('Mod+U'), run: run(() => editor.chain().focus().toggleUnderline().run()), show: has },
    { label: 'Strikethrough', icon: 'strike', run: run(() => editor.chain().focus().toggleStrike().run()), show: has },
    'sep',
    { label: editor.isActive('definition') ? 'Edit definition' : 'Add a definition', icon: 'definition', hint: short, run: run(onDefinition), show: has || editor.isActive('definition') },
    { label: editor.isActive('lessonLink') || editor.isActive('link') ? 'Change link' : linkLabel, icon: 'link', run: run(onLink), show: has || editor.isActive('lessonLink') || editor.isActive('link') },
    { label: 'Add to the class notebook', icon: 'notebook', hint: short, run: run(() => actions.notebook?.(text, editor.state.doc.textBetween(editor.state.selection.$from.start(), editor.state.selection.$from.end(), ' '))), show: has && !!actions.notebook },
    { label: 'Save to my question bank', icon: 'bank', hint: 'with its answers', run: run(() => actions.bank?.()), show: anything && !!actions.bank },
    { label: 'Add IPA after this', icon: 'ipa', run: run(() => (editor.chain().focus().setTextSelection(to).run(), actions.ipa())), show: has },
    { label: 'Mark word stress', icon: 'stress', run: run(() => actions.stress(text)), show: has && !/\s/.test(text) },
    'sep',
    { label: 'Make it a gap', icon: 'gap', hint: 'answer: ' + short, run: run(() => actions.gap?.(text)), show: has && !!actions.gap },
    { label: 'Make it a drag-and-drop gap', icon: 'dragGap', run: run(() => actions.drop?.(text)), show: has && !!actions.drop },
    { label: 'Make it multiple choice', icon: 'choice', run: run(() => actions.choice?.(text)), show: has && !!actions.choice },
    'sep',
    ...extra.map((x) => ({ ...x, run: run(x.run) })),
    'sep',
    { label: 'Remove definition', icon: 'trash', run: run(() => editor.chain().focus().extendMarkRange('definition').unsetMark('definition').run()), show: editor.isActive('definition'), danger: true },
    { label: 'Remove link', icon: 'unlink', run: run(() => { const c = editor.chain().focus(); (editor.isActive('lessonLink') ? c.extendMarkRange('lessonLink').unsetMark('lessonLink') : c.extendMarkRange('link').unsetMark('link')).run(); }), show: editor.isActive('lessonLink') || editor.isActive('link'), danger: true },
  ];
  // Drop separators that end up at the start, the end, or next to each other.
  const visible = items.filter((i) => i === 'sep' || i.show !== false);
  const clean = visible.filter((i, k) => i !== 'sep' || (k > 0 && k < visible.length - 1 && visible[k - 1] !== 'sep'));
  if (!clean.some((i) => i !== 'sep')) {
    return (
      <div ref={ref} className="ctx-menu" style={{ position: 'fixed', ...(pos ?? { left: at.x, top: at.y, visibility: 'hidden' }), maxHeight: 'calc(100vh - 16px)', overflow: 'auto' }} role="menu">
        <span className="ctx-empty">Select a word or phrase to see options. Type / to add more.</span>
      </div>
    );
  }
  return (
    <div ref={ref} className="ctx-menu" style={{ position: 'fixed', ...(pos ?? { left: at.x, top: at.y, visibility: 'hidden' }), maxHeight: 'calc(100vh - 16px)', overflow: 'auto' }} role="menu" onMouseDown={(e) => e.preventDefault()}>
      {has && (
        <span className="ctx-hl">
          <span className="ctx-hl-label">Highlight</span>
          <Swatches editor={editor} onDone={() => setAt(null)} />
        </span>
      )}
      {has && (
        <span className="ctx-hl">
          <span className="ctx-hl-label">Colour</span>
          <ColorSwatches editor={editor} onDone={() => setAt(null)} />
        </span>
      )}
      {clean.map((i, k) =>
        i === 'sep' ? (
          <span key={k} className="ctx-sep" role="separator" />
        ) : (
          <button key={k} type="button" role="menuitem" className={'ctx-item' + (i.danger ? ' danger' : '')} onClick={i.run}>
            <span className="ctx-ic">{i.icon ? <UiIcon name={i.icon} size={15} /> : null}</span>
            <span className="ctx-l">{i.label}</span>
            {i.hint && <span className="ctx-hint">{i.hint}</span>}
          </button>
        ),
      )}
    </div>
  );
}
