import { keyLabel } from './keys';
import { keyFor } from './shortcuts';
import type { DocumentMenuCommand } from '../components/DocumentMenuBar';

// One list of the commands the lesson editor and Collab share: each has one name, one icon
// (CommandIcons) and one shortcut wherever it appears (menus, toolbar tips, Keyboard shortcuts).
// `key` is the combo as lib/keys reads it ("Mod+Shift+H"); the editors' own keymaps run it.
// `menuRuns` marks a key the menu bar itself runs (it has no keymap of its own in the editor).
export type EditorCommandId =
  | 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'pastePlain' | 'selectAll' | 'find' | 'replace' | 'moveUp' | 'moveDown' | 'copySuiteScript'
  | 'bold' | 'italic' | 'underline' | 'strike' | 'superscript' | 'subscript' | 'highlight' | 'textColour' | 'clearFormat' | 'copyFormat' | 'applyFormat'
  | 'normalText' | 'heading1' | 'heading2' | 'heading3' | 'bulletList' | 'numberedList' | 'checklist'
  | 'elements' | 'link' | 'pageBreak' | 'picture' | 'table' | 'special' | 'footnote'
  | 'fullscreen' | 'searchMenus' | 'keyboardShortcuts' | 'help';
type Def = { label: string; icon: string; key?: string | (() => string); keys?: string[] };
export const EDITOR_COMMANDS: Record<EditorCommandId, Def> = {
  undo: { label: 'Undo', icon: 'undo', key: 'Mod+Z' },
  redo: { label: 'Redo', icon: 'redo', key: 'Mod+Shift+Z' },
  cut: { label: 'Cut', icon: 'cut', key: 'Mod+X' },
  copy: { label: 'Copy', icon: 'copy', key: 'Mod+C' },
  paste: { label: 'Paste', icon: 'paste', key: 'Mod+V' },
  pastePlain: { label: 'Paste without formatting', icon: 'pastePlain', key: 'Mod+Shift+V' },
  selectAll: { label: 'Select all', icon: 'selectAll', key: 'Mod+A' },
  find: { label: 'Find and replace…', icon: 'find', key: 'Mod+F', keys: ['search', 'whole words', 'wildcards', 'match case'] },
  replace: { label: 'Replace…', icon: 'replace', key: 'Mod+H', keys: ['replace all', 'change every'] },
  moveUp: { label: 'Move up', icon: 'moveUp', key: 'Alt+Up', keys: ['move the paragraph', 'move the box'] },
  moveDown: { label: 'Move down', icon: 'moveDown', key: 'Alt+Down', keys: ['move the paragraph', 'move the box'] },
  copySuiteScript: { label: 'Copy as SuiteScript', icon: 'copy', key: () => keyFor('copy-suite-script') },
  bold: { label: 'Bold', icon: 'bold', key: 'Mod+B' },
  italic: { label: 'Italic', icon: 'italic', key: 'Mod+I' },
  underline: { label: 'Underline', icon: 'underline', key: 'Mod+U' },
  strike: { label: 'Strikethrough', icon: 'strike', key: 'Mod+Shift+S' },
  superscript: { label: 'Superscript', icon: 'superscript', key: 'Mod+.' },
  subscript: { label: 'Subscript', icon: 'subscript', key: 'Mod+,' },
  highlight: { label: 'Highlight', icon: 'highlight', key: 'Mod+Shift+H', keys: ['marker'] },
  textColour: { label: 'Text colour', icon: 'textColour', keys: ['font colour', 'color'] },
  clearFormat: { label: 'Clear text formatting', icon: 'clearFormat', key: 'Mod+\\', keys: ['remove formatting', 'plain'] },
  copyFormat: { label: 'Copy text formatting', icon: 'paintCopy', keys: ['format painter'] },
  applyFormat: { label: 'Apply text formatting', icon: 'paintApply', keys: ['format painter'] },
  normalText: { label: 'Normal text', icon: 'normalText', key: 'Mod+Alt+0' },
  heading1: { label: 'Heading 1', icon: 'heading', key: 'Mod+Alt+1' },
  heading2: { label: 'Heading 2', icon: 'heading', key: 'Mod+Alt+2' },
  heading3: { label: 'Heading 3', icon: 'heading', key: 'Mod+Alt+3' },
  bulletList: { label: 'Bulleted list', icon: 'bulletList', key: 'Mod+Shift+8' },
  numberedList: { label: 'Numbered list', icon: 'numberedList', key: 'Mod+Shift+7' },
  checklist: { label: 'Checklist', icon: 'checklist', key: 'Mod+Shift+9' },
  elements: { label: 'Everything you can add…', icon: 'elements', key: '/', keys: ['add', 'insert', 'browse all elements'] },
  link: { label: 'Link…', icon: 'link', key: 'Mod+K' },
  pageBreak: { label: 'Page break', icon: 'pageBreak', key: 'Mod+Enter' },
  picture: { label: 'Picture…', icon: 'picture' },
  table: { label: 'Table', icon: 'table' },
  special: { label: 'Special characters…', icon: 'special' },
  footnote: { label: 'Footnote', icon: 'footnote', key: 'Mod+Alt+F' },
  fullscreen: { label: 'Full screen', icon: 'fullscreen', key: 'F11' },
  searchMenus: { label: 'Search the menus', icon: 'search', key: 'Alt+/', keys: ['find a command', 'command search'] },
  keyboardShortcuts: { label: 'Keyboard shortcuts', icon: 'keyboard', key: 'Mod+/', keys: ['keys'] },
  help: { label: 'ELT Suite help', icon: 'help', keys: ['guide', 'how do i', 'support'] },
};
export const commandKeyOf = (id: EditorCommandId) => { const k = EDITOR_COMMANDS[id].key; return typeof k === 'function' ? k() : k; };
// The shortcut as people read it on this computer ("Ctrl+Shift+H", "⌘⇧H").
export const commandHint = (id: EditorCommandId) => { const k = commandKeyOf(id); return k ? keyLabel(k) : undefined; };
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
