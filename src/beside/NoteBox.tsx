import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
import Link from '@tiptap/extension-link';
import StarterKit from '@tiptap/starter-kit';
import { useEffect, useRef, useState } from 'react';
import { Glyph } from '../components/CommandIcons';
import { ToolButton } from '../components/ToolButton';
import { UiIcon } from '../components/UiIcon';
import { askText, tell } from '../lib/ask';
import { commandTip } from '../lib/editorCommands';
import { linkUrl } from './link';
import { cleanNote, NOTE_MOST, noteWords } from './noteText';
import './beside.css';

// A note between the lessons, written where it will stand: bold, italic and links, nothing else.
export default function NoteBox({ value, onSave, onClose }: { value?: JSONContent | null; onSave: (n: JSONContent) => Promise<unknown>; onClose: () => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [words, setWords] = useState(noteWords(value)), box = useRef<HTMLDivElement>(null), save = useRef(() => {}), close = useRef(onClose);
  close.current = onClose;
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: false, codeBlock: false, code: false, blockquote: false, bulletList: false, orderedList: false, listItem: false, horizontalRule: false, strike: false }), Link.configure({ openOnClick: false, autolink: true, protocols: ['https'], HTMLAttributes: { rel: 'noopener noreferrer' } })],
    content: cleanNote(value), autofocus: 'end',
    editorProps: { attributes: { class: 'note-editor', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Note' }, handleKeyDown: (_v, e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); return true; }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { save.current(); return true; }
      return false;
    } },
    onUpdate: ({ editor: e }) => setWords(noteWords(e.getJSON())),
  });
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }); }, [editor]);
  if (!editor) return null;
  const over = words.length > NOTE_MOST;
  const link = async () => {
    if (editor.state.selection.empty && !editor.isActive('link')) return void tell('Select the words for the link first.');
    const was = String(editor.getAttributes('link').href ?? ''), typed = await askText('Where the link goes', was || 'https://', { ok: 'Save' });
    if (typed === null) return;
    const url = linkUrl(typed), at = editor.chain().focus().extendMarkRange('link');
    if (!typed.trim() || typed.trim() === 'https://') at.unsetLink().run();
    else if (!url) void tell('This link doesn’t work. Copy it again from the page. It starts with https://');
    else at.setLink({ href: url }).run();
  };
  save.current = () => {
    if (busy || !words || over) return;
    setBusy(true); setError('');
    onSave(cleanNote(editor.getJSON())).then(onClose, (e) => { console.error(e); setError('We couldn’t save the note. Check your connection and try again. Your words are still here.'); setBusy(false); });
  };
  const tool = (name: string, icon: 'bold' | 'italic', run: () => void) => <ToolButton label={name} tip={commandTip(icon)} on={editor.isActive(icon)} onClick={run}><Glyph icon={icon} /></ToolButton>;
  return (
    <div ref={box} className="bs-notebox" data-menu-own>
      <EditorContent editor={editor} />
      <div className="bs-notebar">
        <span role="toolbar" aria-label="Formatting">
          {tool('Bold', 'bold', () => editor.chain().focus().toggleBold().run())}{tool('Italic', 'italic', () => editor.chain().focus().toggleItalic().run())}
          <ToolButton label="Link" tip="Link" on={editor.isActive('link')} onClick={() => void link()}><UiIcon name="link" size={16} /></ToolButton>
        </span>
        {error ? <span className="error" role="alert">{error}</span> : over ? <span className="hint" role="status">{`This note is too long. Take out ${words.length - NOTE_MOST} letters.`}</span> : null}
        <button type="button" className="btn small-btn" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary small-btn" disabled={busy || !words || over} onClick={() => save.current()}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </div>
  );
}
