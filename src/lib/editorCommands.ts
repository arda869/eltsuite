import { keyHint } from './keys';
import { keyFor, keyOf } from './shortcuts';
import type { ShortcutId } from './shortcutTable';
import type { DocumentMenuCommand } from '../components/DocumentMenuBar';

// One list of the commands the lesson editor and Collab share: each has one name, one icon
// (CommandIcons) and one shortcut wherever it appears (menus, toolbar tips, Keyboard shortcuts).
// `key` names its shortcut in lib/shortcutTable.ts; the editors' own keymaps run it.
// `menuRuns` marks a key the menu bar itself runs (it has no keymap of its own in the editor).
export type EditorCommandId =
  | 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'pastePlain' | 'selectAll' | 'find' | 'replace' | 'moveUp' | 'moveDown' | 'copyAsText'
  | 'bold' | 'italic' | 'underline' | 'strike' | 'superscript' | 'subscript' | 'highlight' | 'textColour' | 'clearFormat' | 'copyFormat' | 'applyFormat'
  | 'normalText' | 'heading1' | 'heading2' | 'heading3' | 'bulletList' | 'numberedList' | 'checklist'
  | 'elements' | 'link' | 'pageBreak' | 'picture' | 'table' | 'special' | 'footnote'
  | 'fullscreen' | 'searchMenus' | 'keyboardShortcuts' | 'help';
type Def = { label: string; icon: string; key?: ShortcutId | (() => string); keys?: string[] };
export const EDITOR_COMMANDS: Record<EditorCommandId, Def> = {
  undo: { label: 'Undo', icon: 'undo', key: 'undo' },
  redo: { label: 'Redo', icon: 'redo', key: 'redo' },
  cut: { label: 'Cut', icon: 'cut', key: 'cut' },
  copy: { label: 'Copy', icon: 'copy', key: 'copyClip' },
  paste: { label: 'Paste', icon: 'paste', key: 'paste' },
  pastePlain: { label: 'Paste without formatting', icon: 'pastePlain', key: 'pastePlain' },
  selectAll: { label: 'Select all', icon: 'selectAll', key: 'all' },
  find: { label: 'Find and replace…', icon: 'find', key: 'find', keys: ['search', 'whole words', 'wildcards', 'match case'] },
  replace: { label: 'Replace…', icon: 'replace', keys: ['replace all', 'change every'] },
  moveUp: { label: 'Move up', icon: 'moveUp', key: 'moveUp', keys: ['move the paragraph', 'move the box'] },
  moveDown: { label: 'Move down', icon: 'moveDown', key: 'moveDown', keys: ['move the paragraph', 'move the box'] },
  copyAsText: { label: 'Copy as text', icon: 'copy', key: () => keyFor('copy-suite-script') },
  bold: { label: 'Bold', icon: 'bold', key: 'bold' },
  italic: { label: 'Italic', icon: 'italic', key: 'italic' },
  underline: { label: 'Underline', icon: 'underline', key: 'underline' },
  strike: { label: 'Strikethrough', icon: 'strike' },
  superscript: { label: 'Superscript', icon: 'superscript' },
  subscript: { label: 'Subscript', icon: 'subscript' },
  highlight: { label: 'Highlight', icon: 'highlight', keys: ['marker'] },
  textColour: { label: 'Text colour', icon: 'textColour', keys: ['font colour', 'color'] },
  clearFormat: { label: 'Clear text formatting', icon: 'clearFormat', keys: ['remove formatting', 'plain'] },
  copyFormat: { label: 'Copy text formatting', icon: 'paintCopy', keys: ['format painter'] },
  applyFormat: { label: 'Apply text formatting', icon: 'paintApply', keys: ['format painter'] },
  normalText: { label: 'Normal text', icon: 'normalText' },
  heading1: { label: 'Heading 1', icon: 'heading' },
  heading2: { label: 'Heading 2', icon: 'heading' },
  heading3: { label: 'Heading 3', icon: 'heading' },
  bulletList: { label: 'Bulleted list', icon: 'bulletList', key: 'bulleted' },
  numberedList: { label: 'Numbered list', icon: 'numberedList', key: 'numbered' },
  checklist: { label: 'Checklist', icon: 'checklist', key: 'checklist' },
  elements: { label: 'Everything you can add…', icon: 'elements', key: 'add', keys: ['add', 'insert', 'browse all elements'] },
  link: { label: 'Link…', icon: 'link', key: 'link' },
  pageBreak: { label: 'Page break', icon: 'pageBreak', key: 'pageBreak' },
  picture: { label: 'Picture…', icon: 'picture' },
  table: { label: 'Table', icon: 'table' },
  special: { label: 'Special characters…', icon: 'special' },
  footnote: { label: 'Footnote', icon: 'footnote' },
  fullscreen: { label: 'Full screen', icon: 'fullscreen' },
  searchMenus: { label: 'Search the menus', icon: 'search', keys: ['find a command', 'command search'] },
  keyboardShortcuts: { label: 'Keyboard shortcuts', icon: 'keyboard', key: 'shortcuts', keys: ['keys'] },
  help: { label: 'Help', icon: 'help', keys: ['guide', 'how do i', 'support'] },
};
export const commandKeyOf = (id: EditorCommandId) => { const k = EDITOR_COMMANDS[id].key; return typeof k === 'function' ? k() : k ? keyOf(k) : undefined; };
// The shortcut as people read it on this computer ("Ctrl+Shift+H", "⌘⇧H").
export const commandHint = (id: EditorCommandId) => { const k = commandKeyOf(id); return k ? keyHint(k) : undefined; };
// Its plain name on a toolbar, without the “…” of a menu row.
export const commandName = (id: EditorCommandId) => EDITOR_COMMANDS[id].label.replace(/…$/, '');
// A toolbar tip: the name and, if it has one, the key ("Bold (Ctrl+B)").
export const commandTip = (id: EditorCommandId, label = commandName(id)) => { const h = commandHint(id); return h ? `${label} (${h})` : label; };
// The tip of the + Add button, the same in every bar.
export const ADD_TIP = 'Everything you can add (/). You can also type / in the text.';
// A menu row for a shared command: its name, icon and shortcut, with what it does here.
export function command(id: EditorCommandId, run: () => void, more: Partial<DocumentMenuCommand> = {}): DocumentMenuCommand {
  const d = EDITOR_COMMANDS[id];
  return { label: d.label, icon: d.icon, hint: commandHint(id), keys: d.keys, run, ...more };
}
