// Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z pressed away from the text: after a button on an item or in the settings at the
// right. Whatever takes words keeps its own undo.

const TICKS = new Set(['checkbox', 'radio', 'range', 'color', 'button', 'submit', 'reset', 'file', 'image']);
type Target = { tagName: string; type?: string; closest?: (sel: string) => unknown } | null;

/** Whether what has the focus undoes its own typing: a text field, or text being written. */
export function undoesItself(t: Target): boolean {
  if (!t) return false;
  const tag = t.tagName.toLowerCase();
  if (tag === 'textarea' || (tag === 'input' && !TICKS.has(String(t.type ?? 'text').toLowerCase()))) return true;
  return !!t.closest?.('.ProseMirror, [contenteditable="true"], [contenteditable=""]');
}

/** The task (or the document) a field stands in, when it is part of an item there, such as an option: its words are part
 *  of that text, so Undo and Redo are that text's, one list for everything typed in it. */
export function textAround<E extends { isDestroyed: boolean; isEditable: boolean; commands: object }>(dom: HTMLElement | null | undefined): E | null {
  const ed = (dom?.parentElement?.closest('.ProseMirror') as (HTMLElement & { editor?: E }) | null)?.editor;
  return ed && !ed.isDestroyed && ed.isEditable && 'undo' in ed.commands ? ed : null;
}

type Key = { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean };
/** What the keys ask for, if anything. */
export function undoKeyOf(e: Key): 'undo' | 'redo' | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const k = e.key.toLowerCase();
  return k === 'z' ? (e.shiftKey ? 'redo' : 'undo') : k === 'y' && !e.shiftKey ? 'redo' : null;
}
