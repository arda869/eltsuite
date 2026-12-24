import { askText } from '../lib/ask';
import { useEffect, useRef } from 'react';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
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
import { FormatKeys } from './formatKeys';
import { TextColor, TextColorTool } from './TextColor';

// Rich text for teacher notes: bold, italic, underline, colour, highlight, headings, lists, links.
// Older notes saved as plain text open as paragraphs.
export const textToDoc = (text: string): JSONContent => ({ type: 'doc', content: (text || '').split('\n').map((l) => (l ? { type: 'paragraph', content: [{ type: 'text', text: l }] } : { type: 'paragraph' })) });

export function NotesEditor({ doc, text, onChange, placeholder, className = '', label = 'Notes' }: { doc?: JSONContent | null; text: string; onChange: (doc: JSONContent, text: string) => void; placeholder: string; className?: string; label?: string }) {
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [3, 4] }, codeBlock: false, code: false }), Underline, Highlight, TextColor, FormatKeys, EmojiText, Link.configure({ openOnClick: true, autolink: true }), Placeholder.configure({ placeholder })],
    content: doc ?? textToDoc(text),
    editorProps: { attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label } },
    onUpdate: ({ editor }) => onChange(editor.getJSON(), editor.getText({ blockSeparator: '\n' })),
  });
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
  const link = async () => {
    if (!editor) return;
    if (editor.isActive('link')) return void editor.chain().focus().unsetLink().run();
    const href = await askText('Link address (https://…)', 'https://', { ok: 'Add link' });
    if (href && /^https?:\/\//.test(href)) editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
  };
  const linkRef = useRef(link);
  linkRef.current = link;
  useEffect(() => {
    if (!editor || !inRow) return;
    const on = () => setRowField({ editor, tools: 'notes', link: () => void linkRef.current() });
    // Away from the notes (not to the row's own tools): the row acts on the task again.
    const off = () => void window.setTimeout(() => {
      if (editor.isDestroyed || editor.isFocused || document.activeElement?.closest('.lesson-tools-row')) return;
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
        <ToolButton label="Link" on={editor.isActive('link')} onClick={() => void link()}><Glyph icon="link" /></ToolButton>
      </div>}
      <EditorContent editor={editor} className="notes-body" />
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
