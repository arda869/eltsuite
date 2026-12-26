import { Extension, type Editor } from '@tiptap/core';
import type { DocumentMenuItem } from '../components/DocumentMenuBar';
import { textColorsOf } from './TextColor';

// Keys every rich editor shares that no extension of its own gives (Clear text formatting, Ctrl+\),
// and the commands the menus and these keys run, so both do the same thing.
const TEXT_MARKS = ['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'textColor', 'highlight', 'fontStyle'];
export function clearTextFormatting(editor: Editor) {
  const chain = editor.chain().focus();
  TEXT_MARKS.filter((name) => editor.schema.marks[name]).forEach((name) => chain.unsetMark(name));
  return chain.run();
}
export const FormatKeys = Extension.create({
  name: 'formatKeys',
  addKeyboardShortcuts() {
    return { 'Mod-\\': () => clearTextFormatting(this.editor) };
  },
});

// Format › Text › Text colour: the toolbar's colours, by name, in the lesson editor and Collab.
export function textColourItems(editor: Editor): DocumentMenuItem[] {
  const now = editor.isActive('textColor') ? (editor.getAttributes('textColor').color as string) : '';
  return [
    ...textColorsOf(editor).map((c) => ({ label: c.label, checked: now === c.key, run: () => { editor.chain().focus().setMark('textColor', { color: c.key }).run(); } })),
    'sep',
    { label: 'Normal colour', checked: !now, run: () => { editor.chain().focus().unsetMark('textColor').run(); } },
  ];
}
