import { useEffect } from 'react';
import type { Editor } from '@tiptap/react';
import { useAuth } from '../lib/auth';
import { smoothCaret } from './caret';
import './typing.css';

/** How writing feels, for teachers: a cursor that glides. Learners' answers and exams stay as they are. */
export function useSmoothTyping(editor: Editor | null) {
  const teacher = useAuth().profile?.role === 'teacher';
  useEffect(() => {
    if (!editor || editor.isDestroyed || !teacher) return;
    const caret = smoothCaret(editor), moved = () => caret.soon(true);
    editor.on('transaction', moved);
    return () => { editor.off('transaction', moved); caret.stop(); };
  }, [editor, teacher]);
}
