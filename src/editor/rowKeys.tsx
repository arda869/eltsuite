import { closeHistory } from '@tiptap/pm/history';
import type { Editor } from '@tiptap/core';
import type { ReactNode } from 'react';
import { showUndo } from '../components/UndoToast';
import { composing, keyLabel } from '../lib/keys';

// Rows a teacher types one after another (pairs, words, options, cards), one set of keys for all of them:
// Tab goes from field to field, never onto a button that takes the row away or changes it, and from the
// last field to a new row where the list can grow (an empty last row lets Tab go on out of the list).
// The row's buttons are reached with the right arrow at the end of its last field, and
// Ctrl+Shift+Backspace removes the row from any of its fields. Removing offers Undo.
//
// How a list says what it is: data-rows on the list, data-row on each row, data-row-add on its Add
// button, RowRemove for ×, and tabIndex={-1} on any other button in a row. An activity's table and cards
// (src/communicative/ItemGrid.tsx, ItemCards.tsx) are found by their own classes.

const ROW = '[data-row], .ig-row, .cv-card';
const REMOVE = '[data-row-remove], .ig-x, .cv-x';
const FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), textarea:not([disabled]), [contenteditable="true"]';
export const REMOVE_ROW_KEYS = 'Mod+Shift+Backspace';

const mine = (row: Element, sel: string) => [...row.querySelectorAll<HTMLElement>(sel)].filter((el) => el.closest(ROW) === row);
const fields = (row: Element) => mine(row, FIELD).filter((el) => el.offsetParent !== null);
const wordsIn = (el: HTMLElement) => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : el.textContent ?? '').trim();
const siblings = (row: Element) => [...(row.parentElement?.children ?? [])].filter((el) => el.matches(ROW));

/** Waits for the row to be drawn, then puts the cursor in it. */
function focusSoon(find: () => HTMLElement | undefined, tries = 30) {
  const el = find();
  if (el) el.focus();
  else if (tries) requestAnimationFrame(() => focusSoon(find, tries - 1));
}

function atEnd(el: HTMLElement) {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    try { return el.selectionStart === el.selectionEnd && el.selectionEnd === el.value.length; } catch { return false; }
  }
  const s = window.getSelection();
  if (!s?.isCollapsed || !s.focusNode || !el.contains(s.focusNode)) return false;
  const rest = document.createRange();
  rest.selectNodeContents(el);
  rest.setStart(s.focusNode, s.focusOffset);
  return !rest.toString();
}

let on = false;
function install() {
  if (on || typeof document === 'undefined') return;
  on = true;
  document.addEventListener('keydown', (e) => {
    const at = e.target as HTMLElement | null;
    const row = at?.closest?.(ROW);
    if (!at || !row || composing(e)) return;
    const used = () => { e.preventDefault(); e.stopPropagation(); };
    const near = at.closest<HTMLElement>(FIELD);
    const field = near && row.contains(near) ? near : null; // not the lesson's own editor, around the row
    const buttons = () => mine(row, 'button[tabindex="-1"]:not([disabled])').filter((b) => b.offsetParent !== null);

    if (e.key === 'Backspace' && e.shiftKey && !e.altKey && (e.ctrlKey || e.metaKey)) {
      const x = mine(row, REMOVE)[0] as HTMLButtonElement | undefined;
      if (!x) return;
      used();
      if (x.disabled) return;
      const list = row.parentElement, i = siblings(row).indexOf(row), before = siblings(row).length;
      x.click();
      focusSoon(() => {
        const rows = [...(list?.children ?? [])].filter((el) => el.matches(ROW));
        return rows.length < before ? fields(rows[Math.min(i, rows.length - 1)] ?? list!)[0] : undefined;
      });
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    // On one of the row's buttons: the arrows go along them, and back to the words.
    if (!field) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Escape') return;
      const all = buttons(), i = all.indexOf(at as HTMLButtonElement);
      if (i < 0) return;
      used();
      if (e.key === 'ArrowRight') all[Math.min(i + 1, all.length - 1)].focus();
      else (e.key === 'ArrowLeft' && all[i - 1] ? all[i - 1] : fields(row).at(-1))?.focus();
      return;
    }
    if (field !== fields(row).at(-1) || row.matches('.ig-row')) return;
    if (e.key === 'ArrowRight' && atEnd(field)) {
      const first = buttons()[0];
      if (first) { used(); first.focus(); }
      return;
    }
    if (e.key === 'Tab') {
      const list = row.closest('[data-rows]'), rows = siblings(row);
      const add = [...(list?.querySelectorAll<HTMLButtonElement>('[data-row-add]:not([disabled])') ?? [])].find((b) => b.closest('[data-rows]') === list);
      if (!add || rows.at(-1) !== row || !fields(row).some(wordsIn)) return;
      used();
      const parent = row.parentElement!;
      add.click();
      focusSoon(() => { const now = [...parent.children].filter((el) => el.matches(ROW)); return now.length > rows.length ? fields(now.at(-1)!)[0] : undefined; });
    }
  }, true);
}
install();

type WithEditor = HTMLElement & { editor?: Editor };

/** Does something to the lesson's editor that Undo, on the message shown, takes back in one step. */
export function changeWithUndo(editor: Editor | undefined, message: string, change: () => void) {
  if (!editor || editor.isDestroyed) return change();
  // What was typed just before is a step of its own, so Undo brings back the row and its words.
  try { editor.view.dispatch(closeHistory(editor.state.tr)); } catch { /* no history here */ }
  const before = editor.state.doc;
  change();
  if (editor.state.doc.eq(before)) return; // it could not go: a list has a fewest
  showUndo(message, () => { editor.chain().focus().undo().run(); }, true);
}

/** The × that takes a row away, in every list of rows. name: “pair”, “option”. */
export function RowRemove({ name, label, tip, onRemove, onUndo, disabled, className = 'icon-btn', children }: { name: string; label?: string; tip?: string; onRemove: () => void; /** Outside a lesson's editor: how to put it back. */ onUndo?: () => void; disabled?: boolean; className?: string; children?: ReactNode }) {
  return (
    <button type="button" className={className} data-row-remove tabIndex={-1} disabled={disabled} aria-label={label ?? `Remove ${name}`} aria-keyshortcuts="Control+Shift+Backspace Meta+Shift+Backspace"
      data-tip={tip ?? `Remove ${name} (${keyLabel(REMOVE_ROW_KEYS)})`}
      onClick={(e) => {
        const message = `${name[0].toUpperCase()}${name.slice(1)} removed.`;
        if (onUndo) { onRemove(); showUndo(message, onUndo); }
        else changeWithUndo(e.currentTarget.closest<WithEditor>('.tiptap.ProseMirror, .el-win')?.editor, message, onRemove);
      }}>
      {children ?? '×'}
    </button>
  );
}
