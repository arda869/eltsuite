import { useEffect, useReducer } from 'react';
import type { Editor } from '@tiptap/react';
import { Glyph } from '../components/CommandIcons';
import { ToolButton } from '../components/ToolButton';
import { commandTip } from '../lib/editorCommands';
import { useRowField } from './toolRow';

// Undo and Redo, first in the lesson's row of tools. They act on the text the row is acting on: an
// element's own text or the instruction while it has the cursor, else the task.
export function RowUndo({ editor: task }: { editor: Editor | null }) {
  const field = useRowField();
  const ed = field?.editor ?? (task && !task.isDestroyed ? task : null);
  const [, tick] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    if (!ed) return;
    ed.on('transaction', tick);
    return () => void ed.off('transaction', tick);
  }, [ed]);
  const can = (what: 'undo' | 'redo') => { try { return !!ed?.isEditable && ed.can()[what](); } catch { return false; } };
  const run = (what: 'undo' | 'redo') => { if (!ed) return; const c = ed.chain().focus(); void (what === 'undo' ? c.undo() : c.redo()).run(); };
  return <span className="row-undo" role="group" aria-label="Undo and redo">
    <ToolButton label="Undo" tip={commandTip('undo')} disabled={!can('undo')} onClick={() => run('undo')}><Glyph icon="undo" /></ToolButton>
    <ToolButton label="Redo" tip={commandTip('redo')} disabled={!can('redo')} onClick={() => run('redo')}><Glyph icon="redo" /></ToolButton>
    <span className="tool-sep" aria-hidden="true" />
  </span>;
}
