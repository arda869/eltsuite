import { useEffect, useRef } from 'react';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import { EmojiText } from '../emoji/EmojiText';

// A small rich-text box for long answers: bold, italics, underline and lists.
export function RichAnswer({ value, onChange, disabled, spellcheck, label }: { value: JSONContent | null; onChange: (v: JSONContent) => void; disabled?: boolean; spellcheck?: boolean; label: string }) {
  const said = useRef(JSON.stringify(value ?? null)); // what this box last held
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: false, codeBlock: false, code: false, blockquote: false, horizontalRule: false }), Underline, EmojiText],
    content: value ?? '',
    editable: !disabled,
    editorProps: { attributes: { ...(spellcheck === undefined ? {} : { spellcheck: String(spellcheck), autocapitalize: spellcheck ? 'sentences' : 'none' }), autocorrect: 'off', 'aria-label': label, class: 'rich-answer-doc' } },
    onUpdate: ({ editor }) => { const next = editor.getJSON(); said.current = JSON.stringify(next); onChange(next); },
  });
  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);
  // Someone else's words, in a shared copy: they come in, and this person's cursor stays where it was.
  useEffect(() => {
    const now = JSON.stringify(value ?? null);
    if (!editor || now === said.current) return;
    said.current = now;
    const { from, to } = editor.state.selection, before = editor.state.doc.content.size;
    const head = editor.state.doc.textBetween(0, Math.min(from, before), '\n');
    editor.commands.setContent(value ?? '', false);
    const size = editor.state.doc.content.size;
    const moved = editor.state.doc.textBetween(0, Math.min(from, size), '\n') === head ? 0 : size - before;
    const at = (n: number) => Math.max(0, Math.min(size, n + moved));
    editor.commands.setTextSelection({ from: at(from), to: at(to) });
  }, [editor, value]);
  if (!editor) return null;
  const b = (lbl: string, on: boolean, run: () => void, text: string) => (
    <button type="button" className={'tool' + (on ? ' on' : '')} aria-label={lbl} title={lbl} onMouseDown={(e) => e.preventDefault()} onClick={run} disabled={disabled}>
      {text}
    </button>
  );
  return (
    <div className={'rich-answer' + (disabled ? ' is-disabled' : '')}>
      {!disabled && (
        <div className="toolbar small">
          {b('Bold', editor.isActive('bold'), () => editor.chain().focus().toggleBold().run(), 'B')}
          {b('Italic', editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run(), 'I')}
          {b('Underline', editor.isActive('underline'), () => editor.chain().focus().toggleUnderline().run(), 'U')}
          {b('Bulleted list', editor.isActive('bulletList'), () => editor.chain().focus().toggleBulletList().run(), '•')}
          {b('Numbered list', editor.isActive('orderedList'), () => editor.chain().focus().toggleOrderedList().run(), '1.')}
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
