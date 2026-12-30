import { useEffect } from 'react';
import type { Editor } from '@tiptap/react';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { useAuth } from '../lib/auth';
import { calmAround } from './calm';
import { smoothCaret } from './caret';
import { smoothLines } from './lines';
import { smallTouches } from './marks';
import './typing.css';

/** How writing feels, for teachers: a cursor that glides, lines that ease into place and a page that calms. Learners’ answers and exams stay as they are. */
export function useSmoothTyping(editor: Editor | null) {
  const teacher = useAuth().profile?.role === 'teacher';
  useEffect(() => {
    if (!editor || editor.isDestroyed || !teacher) return;
    const caret = smoothCaret(editor), lines = smoothLines(editor, (there) => { caret.hold(!there); if (there) caret.soon(false); });
    const touches = smallTouches(editor), stir = calmAround(editor), before = ({ transaction, nextState }: { transaction: Transaction; nextState: EditorState }) => { lines.before(transaction, nextState); touches.before(transaction, nextState); };
    // The cursor is looked for first: once the lines are on their way, they aren’t where they will be.
    const moved = () => { if (lines.ready()) { caret.place(true); lines.after(); } else caret.soon(true); touches.after(); };
    editor.on('beforeTransaction', before); editor.on('transaction', moved);
    return () => { stir(); editor.off('beforeTransaction', before); editor.off('transaction', moved); touches.stop(); lines.stop(); caret.stop(); };
  }, [editor, teacher]);
}
