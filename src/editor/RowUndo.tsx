import { useEffect, useReducer } from 'react';
import type { Editor } from '@tiptap/react';
import { keyLabel, isMac } from '../lib/keys';
import { Glyph } from '../components/CommandIcons';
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
  const redoKey = keyLabel(isMac ? 'Mod+Shift+Z' : 'Mod+Y');
  return <span className="row-undo" role="group" aria-label="Undo and redo">
    <button type="button" className="tool" aria-label="Undo" data-tip={`Undo (${keyLabel('Mod+Z')})`} disabled={!can('undo')} onMouseDown={(e) => e.preventDefault()} onClick={() => run('undo')}><Glyph icon="undo" size={16} /></button>
    <button type="button" className="tool" aria-label="Redo" data-tip={`Redo (${redoKey})`} disabled={!can('redo')} onMouseDown={(e) => e.preventDefault()} onClick={() => run('redo')}><Glyph icon="redo" size={16} /></button>
    <span className="tool-sep" aria-hidden="true" />
  </span>;
}
