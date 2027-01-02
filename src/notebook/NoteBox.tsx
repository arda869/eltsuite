import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointer } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import Placeholder from '@tiptap/extension-placeholder';
import { cleanPastedHTML } from '../editor/pasteClean';
import { SlashMenu, useSlash } from '../editor/TaskEditor';
import { ElementBar } from '../editor/ElementBar';
import { TableInsert } from '../editor/TableInsert';
import { TableHandles } from '../editor/TableHandles';
import { useEditorKeys } from '../editor/editorKeys';
import { DOC_GROUPS } from '../collab/docKit';
import { BUILD } from '../collab/guard';
import { CaretKept } from '../collab/caretKept';
import type { NoteItem, PageDoc, Person } from './pageDoc';
import { drawCursor, drawSelection } from './cursors';
import { useWholeRows } from './rows';
import { TEACHER } from './tagBy';
import { NOTE_NODES, NoteTags, noteCommands, noteSync } from './noteText';

export type NoteUser = { name: string; color: string; uid: string };
const OWN_TOOLS = ['table', 'orderedList'] as const;
/** Sound and video are the teacher's to add and change: they are kept with the class. */
const LEARNER_SKIPS = [...OWN_TOOLS, 'media', 'inlineMedia'] as const;

/** One note: a shared text in a box that moves by its top edge and is made wider by its side. */
export const NoteBox = memo(function NoteBox({ page, item, user, writes, mayMove, active, selected, others, dx, dy, w, fresh, space, teacher, lined, hint, onEditor, onHeight, onMove, onWiden, onKey, onLink, onPictures }: {
  page: PageDoc; item: NoteItem; user: NoteUser; writes: boolean; mayMove: boolean; active: boolean; selected: boolean; others: Person[];
  dx: number; dy: number; w: number; fresh: boolean; space: string; teacher: boolean; lined: boolean; hint: string;
  onEditor: (id: string, e: Editor) => void; onHeight: (id: string, h: number) => void; onMove: (e: RPointer, id: string) => void; onWiden: (e: RPointer, id: string) => void;
  onKey: (e: React.KeyboardEvent, id: string) => void; onLink: () => void; onPictures: (files: File[], id: string) => void;
}) {
  const text = page.text(item.id);
  const box = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const cb = useRef({ onEditor, onPictures });
  cb.current = { onEditor, onPictures };
  const editor = useEditor({
    extensions: text ? [
      ...NOTE_NODES, NoteTags.configure({ by: teacher ? TEACHER : user.uid }), noteSync(text, page.undo),
      Placeholder.configure({ placeholder: 'Write, or type / for more', showOnlyWhenEditable: true }),
      CaretKept.configure({ awareness: page.provider.awareness }),
      CollaborationCursor.configure({ provider: page.provider, user: { ...user, build: BUILD }, render: drawCursor, selectionRender: drawSelection }),
    ] : [],
    editable: writes,
    editorProps: {
      attributes: { class: 'cnb-text cd-text', spellcheck: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Note' },
      transformPastedHTML: cleanPastedHTML,
      handlePaste: (_v, e) => {
        const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
        if (!files.length) return false;
        cb.current.onPictures(files, item.id);
        return true;
      },
      handleDrop: (_v, e) => {
        const files = [...((e as DragEvent).dataTransfer?.files ?? [])].filter((f) => f.type.startsWith('image/'));
        return !!files.length; // the page takes it (PageCanvas)
      },
    },
    onFocus: ({ editor: e }) => cb.current.onEditor(item.id, e as Editor),
  }, [page, text]);
  useEffect(() => { editor?.setEditable(writes, false); }, [editor, writes]);
  useLayoutEffect(() => { if (fresh && editor) { editor.view.focus(); cb.current.onEditor(item.id, editor); } }, [fresh, editor, item.id]);
  // Nobody sees the box of a note with nothing in it, but its writer.
  const [empty, setEmpty] = useState(true);
  useEffect(() => {
    if (!editor) return;
    const f = () => setEmpty(editor.isEmpty);
    f(); editor.on('transaction', f);
    return () => void editor.off('transaction', f);
  }, [editor]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const o = new ResizeObserver(() => onHeight(item.id, el.offsetHeight));
    o.observe(el);
    return () => o.disconnect();
  }, [item.id, onHeight]);
  const rows = useWholeRows(lined && editor ? host : null, item.id, lined);
  const who = others[0];
  return (
    <div ref={box} data-note={item.id} className={'cnb-note' + (active ? ' is-active' : '') + (selected ? ' is-selected' : '') + (empty ? ' is-empty' : '') + (who ? ' is-others' : '') + (mayMove ? '' : ' is-fixed')}
      style={{ left: item.x, top: item.y, width: w, transform: dx || dy ? `translate(${dx}px, ${dy}px)` : undefined, ['--who' as string]: who?.color }}>
      {mayMove && <button type="button" className="cnb-grip" aria-label="Move this note" aria-describedby={hint} data-tip="Drag to move. Click to select." onPointerDown={(e) => onMove(e, item.id)} onKeyDown={(e) => onKey(e, item.id)} />}
      {rows && <style>{rows}</style>}
      {who && <span className="cnb-who">{others.map((o) => o.name.split(' ')[0]).join(', ')}</span>}
      <div className="editor-host cnb-host" ref={setHost}>
        <EditorContent editor={editor} className="doc" />
        {editor && active && writes && <NoteTools editor={editor} host={host} space={space} teacher={teacher} onLink={onLink} />}
      </div>
      {mayMove && <span className="cnb-side" onPointerDown={(e) => onWiden(e, item.id)} aria-hidden="true" />}
    </div>
  );
});

function NoteTools({ editor, host, space, teacher, onLink }: { editor: Editor; host: HTMLDivElement | null; space: string; teacher: boolean; onLink: () => void }) {
  const slash = useSlash(editor, useMemo(() => noteCommands(teacher), [teacher]), false, false, () => true, undefined, 'document');
  useEditorKeys(editor, () => {
    if (editor.state.selection.empty && !editor.isActive('link')) return false;
    onLink();
    return true;
  });
  return <>
    <ElementBar editor={editor} host={host} space={space} skip={teacher ? OWN_TOOLS : LEARNER_SKIPS} />
    <TableHandles editor={editor} host={host} />
    <TableInsert editor={editor} host={host} />
    <SlashMenu editor={editor} slash={slash} groups={DOC_GROUPS} />
  </>;
}
