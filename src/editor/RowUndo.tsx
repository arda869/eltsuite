import { useEffect, useReducer, useRef } from 'react';
import type { Transaction } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import { Glyph } from '../components/CommandIcons';
import { ToolButton } from '../components/ToolButton';
import { commandTip } from '../lib/editorCommands';
import { useRowField } from './toolRow';

// Undo and Redo, first in the lesson's row of tools. They act on the text the row is acting on: an
// element's own text or the instruction while it has the cursor, else the task. When a whole
// task was deleted or moved after the last change to the text, Undo (and Ctrl+Z) takes that back first.
export function RowUndo({ editor: task, task: whole }: { editor: Editor | null; task?: { label: string; at: number; back: () => Promise<void> } | null }) {
  const field = useRowField();
  const ed = field?.editor ?? (task && !task.isDestroyed ? task : null);
  const [, tick] = useReducer((x: number) => x + 1, 0);
  const typedAt = useRef(0);
  useEffect(() => {
    if (!ed) return;
    const seen = ({ transaction }: { transaction: Transaction }) => { if (transaction.docChanged) typedAt.current = Date.now(); tick(); };
    ed.on('transaction', seen);
    return () => void ed.off('transaction', seen);
  }, [ed]);
  const can = (what: 'undo' | 'redo') => { try { return !!ed?.isEditable && ed.can()[what](); } catch { return false; } };
  const run = (what: 'undo' | 'redo') => { if (!ed) return; const c = ed.chain().focus(); void (what === 'undo' ? c.undo() : c.redo()).run(); };
  const back = whole && (!can('undo') || whole.at > typedAt.current) ? whole : null;
  useEffect(() => {
    if (!back) return;
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z' || e.defaultPrevented) return;
      // A plain box, such as a task's name, undoes its own typing.
      if ((e.target as HTMLElement | null)?.closest('input, textarea, [role="dialog"]')) return;
      e.preventDefault(); e.stopPropagation(); void back.back();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [back]);
  return <span className="row-undo" role="group" aria-label="Undo and redo">
    <ToolButton label={back ? back.label : 'Undo'} tip={back ? back.label : commandTip('undo')} disabled={!back && !can('undo')} onClick={() => (back ? void back.back() : run('undo'))}><Glyph icon="undo" /></ToolButton>
    <ToolButton label="Redo" tip={commandTip('redo')} disabled={!can('redo')} onClick={() => run('redo')}><Glyph icon="redo" /></ToolButton>
    <span className="tool-sep" aria-hidden="true" />
  </span>;
}
