import { useEffect, useReducer, useRef } from 'react';
import type { Transaction } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import { Glyph } from '../components/CommandIcons';
import { ToolButton } from '../components/ToolButton';
import { commandTip } from '../lib/editorCommands';
import { useRowField } from './toolRow';
import { nothingToRedo, type TaskRedo } from '../lib/lessonUndo';
import { drawOnLook } from '../typing/later';
import { textAround, undoesItself, undoKeyOf } from './undoKey';

// Undo and Redo, first in the lesson's row of tools. They act on the text the row is acting on: an
// element's own text or the instruction while it has the cursor, else the task. When a whole
// task was deleted or moved after the last change to the text, Undo (and Ctrl+Z) takes that back first, and Redo does it
// again until something is written. The keys
// work after a button on an item or in the settings too, where the text has lost the cursor.
export function RowUndo({ editor: task, task: whole, again = null }: { editor: Editor | null; again?: TaskRedo | null; task?: { label: string; at: number; back: () => Promise<void> } | null }) {
  const field = useRowField();
  // A field of an item in the task, such as an option, is part of the task's own list.
  const around = field && !field.editor.isDestroyed ? textAround<Editor>(field.editor.view.dom) : null;
  const ed = around ?? field?.editor ?? (task && !task.isDestroyed ? task : null);
  const [, tick] = useReducer((x: number) => x + 1, 0);
  const typedAt = useRef(0), toRedo = useRef(again);
  toRedo.current = again;
  useEffect(() => {
    if (!ed) return;
    const seen = ({ transaction }: { transaction: Transaction }) => { if (!transaction.docChanged) return;
      typedAt.current = Date.now();
      // Undo and Redo in the text are steps of the same list; anything else written ends it.
      if (toRedo.current && !transaction.getMeta('history$') && transaction.getMeta('addToHistory') !== false && (ed.isFocused || around)) nothingToRedo(toRedo.current.lesson);
    };
    ed.on('transaction', seen);
    const stop = drawOnLook(ed, tick);
    return () => { ed.off('transaction', seen); stop(); };
  }, [ed, !around]);
  const can = (what: 'undo' | 'redo') => { try { return !!ed?.isEditable && ed.can()[what](); } catch { return false; } };
  const run = (what: 'undo' | 'redo') => { if (!ed) return; const c = around ? ed.chain() : ed.chain().focus(); void (what === 'undo' ? c.undo() : c.redo()).run(); };
  const back = whole && (!can('undo') || whole.at > typedAt.current) ? whole : null;
  const forth = again && (!can('redo') || again.at > typedAt.current) ? again : null;
  useEffect(() => {
    if (!back && !forth) return;
    const key = (e: KeyboardEvent) => {
      const what = undoKeyOf(e), go = what === 'undo' ? back?.back : what === 'redo' ? forth?.again : undefined;
      if (!go || e.defaultPrevented) return;
      // A plain box, such as a task's name, undoes its own typing.
      if ((e.target as HTMLElement | null)?.closest('input, textarea, [role="dialog"]')) return;
      e.preventDefault(); e.stopPropagation(); void go().catch(() => {}); // its notice says it couldn't
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [back, forth]);
  const keys = useRef({ can, ed, task });
  keys.current = { can, ed, task };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const what = undoKeyOf(e), at = e.target as HTMLElement | null, { task } = keys.current;
      if (!what || e.defaultPrevented || undoesItself(at) || at?.closest?.('[role="dialog"]') || document.querySelector('[aria-modal="true"], .undo-toast-btn[aria-keyshortcuts]')) return;
      const ed = keys.current.can(what) ? keys.current.ed : task && !task.isDestroyed && task.isEditable && task.can()[what]() ? task : null;
      if (!ed) return;
      e.preventDefault();
      // The button keeps its place, so the keys can be pressed again.
      ed.commands[what]();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return <span className="row-undo" role="group" aria-label="Undo and redo">
    <ToolButton label={back ? back.label : 'Undo'} tip={back ? back.label : commandTip('undo')} disabled={!back && !can('undo')} onClick={() => (back ? void back.back().catch(() => {}) : run('undo'))}><Glyph icon="undo" /></ToolButton>
    <ToolButton label="Redo" tip={commandTip('redo')} disabled={!forth && !can('redo')} onClick={() => (forth ? void forth.again().catch(() => {}) : run('redo'))}><Glyph icon="redo" /></ToolButton>
    <span className="tool-sep" aria-hidden="true" />
  </span>;
}
