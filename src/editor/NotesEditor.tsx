import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
import { useQuickUnmount } from './quickUnmount';
import { useSmoothTyping } from '../typing/smooth';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { Highlight, HighlightTool } from './Highlight';
import { Glyph } from '../components/CommandIcons';
import { EmojiText } from '../emoji/EmojiText';
import { ToolButton } from '../components/ToolButton';
import { commandTip } from '../lib/editorCommands';
import { dropRowField, rowOwner, setRowField, useRowVersion, useToolRow } from './toolRow';
import { HeadingSigns } from './formatKeys';
import { TextColor, TextColorTool } from './TextColor';
import { LinkPop } from './LessonLink';
import { useEditorKeys } from './editorKeys';

// Rich text for teacher notes: bold, italic, underline, colour, highlight, headings, lists, links.
// Older notes saved as plain text open as paragraphs.
export const textToDoc = (text: string): JSONContent => ({ type: 'doc', content: (text || '').split('\n').map((l) => (l ? { type: 'paragraph', content: [{ type: 'text', text: l }] } : { type: 'paragraph' })) });

export function NotesEditor({ doc, text, onChange, placeholder, className = '', label = 'Notes', writeNow }: { doc?: JSONContent | null; text: string; onChange: (doc: JSONContent, text: string) => void; placeholder: string; className?: string; label?: string; /** It opens because they pressed on the notes to write: the cursor is in it at once. */ writeNow?: boolean }) {
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [3, 4] }, codeBlock: false, code: false }), Underline, Highlight, TextColor, HeadingSigns, EmojiText, Link.configure({ openOnClick: true, autolink: true }), Placeholder.configure({ placeholder })],
    content: doc ?? textToDoc(text),
    autofocus: writeNow ? 'end' : false,
    editorProps: { attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label } },
    onUpdate: ({ editor }) => onChange(editor.getJSON(), editor.getText({ blockSeparator: '\n' })),
  });
  // The cursor takes a moment to get here. Letters typed meanwhile wait, and go in together in the order they were typed.
  const now = useRef(editor);
  now.current = editor;
  useLayoutEffect(() => {
    if (!writeNow) return;
    let typed = '', tries = 0, t = 0;
    const here = () => !!now.current && !now.current.isDestroyed && now.current.view.hasFocus();
    const keep = (e: KeyboardEvent) => {
      if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || (here() && !typed)) return;
      e.preventDefault(); e.stopImmediatePropagation(); typed += e.key;
    };
    const stop = () => { window.clearTimeout(t); window.removeEventListener('keydown', keep, true); };
    const look = () => {
      const at = document.activeElement, away = !!at && at !== document.body && !here();
      if (!here() && !away && ++tries < 100) { t = window.setTimeout(look, 20); return; }
      stop();
      const e = now.current;
      if (typed && e && !e.isDestroyed) e.view.dispatch(e.state.tr.insertText(typed));
    };
    window.addEventListener('keydown', keep, true);
    look();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useQuickUnmount(editor);
  useSmoothTyping(editor);
  // A different task: load its notes.
  useEffect(() => {
    if (!editor) return;
    const next = doc ?? textToDoc(text);
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(next)) editor.commands.setContent(next, false);
  }, [editor, doc, text]);
  // In a lesson the row of tools at the top acts on the notes while the cursor is here (src/editor/toolRow.ts).
  // Where there is no such row (teaching live), the notes keep a small bar of their own.
  const rowHost = useToolRow();
  useRowVersion();
  const inRow = !!rowHost && !!rowOwner();
  // The lesson's own Link window, from the button and from Ctrl+K with words selected, as in the task.
  const [linkOpen, setLinkOpen] = useState(false);
  useEditorKeys(editor, () => {
    if (!editor || (editor.state.selection.empty && !editor.isActive('link'))) return false;
    setLinkOpen(true);
    return true;
  }, false);
  useEffect(() => {
    if (!editor || !inRow) return;
    const on = () => setRowField({ editor, tools: 'notes', link: () => setLinkOpen(true) });
    // Away from the notes (not to the row's own tools): the row acts on the task again.
    const off = () => void window.setTimeout(() => {
      if (editor.isDestroyed || editor.isFocused || document.activeElement?.closest('.lesson-tools-row, .tool-sheet')) return;
      dropRowField(editor);
    }, 0);
    editor.on('focus', on);
    editor.on('blur', off);
    if (editor.isFocused) on();
    return () => {
      editor.off('focus', on);
      editor.off('blur', off);
      dropRowField(editor);
    };
  }, [editor, inRow]);
  if (!editor) return null;
  return (
    <div className={'notes-rich ' + className}>
      {!inRow && <div className="notes-tools" role="toolbar" aria-label="Notes formatting">
        <ToolButton label="Bold" tip={commandTip('bold')} on={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><Glyph icon="bold" /></ToolButton>
        <ToolButton label="Italic" tip={commandTip('italic')} on={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><Glyph icon="italic" /></ToolButton>
        <ToolButton label="Underline" tip={commandTip('underline')} on={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}><Glyph icon="underline" /></ToolButton>
        <TextColorTool editor={editor} />
        <HighlightTool editor={editor} />
        <ToolButton label="Heading" tip={commandTip('heading3', 'Heading')} on={editor.isActive('heading')} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><Glyph icon="heading" /></ToolButton>
        <ToolButton label="Bulleted list" tip={commandTip('bulletList')} on={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}><Glyph icon="bulletList" /></ToolButton>
        <ToolButton label="Numbered list" tip={commandTip('numberedList')} on={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}><Glyph icon="numberedList" /></ToolButton>
        <ToolButton label="Link" on={editor.isActive('link')} onClick={() => setLinkOpen(true)}><Glyph icon="link" /></ToolButton>
      </div>}
      <EditorContent editor={editor} className="notes-body" />
      <LinkPop editor={editor} open={linkOpen} onClose={() => setLinkOpen(false)} places={[]} />
    </div>
  );
}

// Read-only notes, formatted, for the teaching screen.
export function NotesView({ doc, text }: { doc?: JSONContent | null; text: string }) {
  const editor = useEditor({
    editable: false,
    editorProps: { attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-readonly': 'true', 'aria-label': 'Notes' } },
    extensions: [StarterKit.configure({ heading: { levels: [3, 4] }, codeBlock: false, code: false }), Underline, Highlight, TextColor, EmojiText, Link.configure({ openOnClick: true })],
    content: doc ?? textToDoc(text),
  });
  useEffect(() => {
    if (editor) editor.commands.setContent(doc ?? textToDoc(text), false);
  }, [editor, doc, text]);
  return <EditorContent editor={editor} className="notes-body notes-view" />;
}
