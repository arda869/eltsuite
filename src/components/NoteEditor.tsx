import { tell } from '../lib/ask';
import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import { EmojiText } from '../emoji/EmojiText';
import { Highlight, HighlightTool } from '../editor/Highlight';
import { TextColor, TextColorTool } from '../editor/TextColor';
import { Glyph } from './CommandIcons';
import { ToolButton } from './ToolButton';
import { commandTip } from '../lib/editorCommands';
import { Definition, DefinitionPop } from '../editor/Definition';
import { Ipa, newIpa, type Accent } from '../editor/Ipa';
import { Stress, newStress } from '../editor/Stress';

// A small rich-text box for notebook notes. Learners and teachers get the same language tools as
// the task editor: a definition on a word, IPA with the phonemic chart, word stress, colour.
export function NoteEditor({ value, onChange, placeholder = 'Write the note', autoFocus }: { value: JSONContent | null | undefined; onChange: (v: JSONContent) => void; placeholder?: string; autoFocus?: boolean }) {
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const [defOpen, setDefOpen] = useState(false);
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: false, codeBlock: false, blockquote: false }), Underline, Highlight, TextColor, Definition, Ipa, Stress, EmojiText],
    content: value ?? { type: 'doc', content: [{ type: 'paragraph' }] },
    autofocus: autoFocus ? 'end' : false,
    editorProps: { attributes: { class: 'note-editor', 'data-placeholder': placeholder } },
    onUpdate: ({ editor: e }) => changeRef.current(e.getJSON()),
  });
  useEffect(() => () => editor?.destroy(), [editor]);
  if (!editor) return null;
  const lastAccent = () => {
    let a: Accent | undefined;
    editor.state.doc.descendants((n) => {
      if (n.type.name === 'ipa') a = n.attrs.accent;
    });
    return a ?? 'RP';
  };
  return (
    <div className="ne">
      <div className="ne-bar" role="toolbar" aria-label="Formatting">
        <ToolButton label="Bold" tip={commandTip('bold')} on={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><Glyph icon="bold" /></ToolButton>
        <ToolButton label="Italic" tip={commandTip('italic')} on={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><Glyph icon="italic" /></ToolButton>
        <ToolButton label="Underline" tip={commandTip('underline')} on={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}><Glyph icon="underline" /></ToolButton>
        <TextColorTool editor={editor} />
        <HighlightTool editor={editor} />
        <ToolButton label="Bulleted list" tip={commandTip('bulletList')} on={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}><Glyph icon="bulletList" /></ToolButton>
        <ToolButton label="Numbered list" tip={commandTip('numberedList')} on={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}><Glyph icon="numberedList" /></ToolButton>
        <span className="tool-sep" aria-hidden="true" />
        <ToolButton
          label={editor.isActive('definition') ? 'Edit the definition' : 'Definition'}
          tip={editor.isActive('definition') ? 'Edit the definition' : 'Definition: select a word, then add its meaning'}
          on={editor.isActive('definition')}
          onClick={() => {
            if (editor.state.selection.empty && !editor.isActive('definition')) return void tell('Select a word or phrase first, then add its definition.');
            setDefOpen(true);
          }}
        ><Glyph icon="definition" /></ToolButton>
        <ToolButton label="Phonemic symbols (IPA)" tip="Phonemic symbols (IPA), British or American" onClick={() => editor.chain().focus().insertContent(newIpa(lastAccent())).run()}><Glyph icon="ipa" /></ToolButton>
        <ToolButton label="Word stress" tip="Word stress: mark the stressed syllable" onClick={() => editor.chain().focus().insertContent(newStress('box')).run()}><Glyph icon="stress" /></ToolButton>
      </div>
      <EditorContent editor={editor} />
      <DefinitionPop editor={editor} open={defOpen} onClose={() => setDefOpen(false)} />
    </div>
  );
}
