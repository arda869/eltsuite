import { useEffect, useRef, useState } from 'react';
import type { Editor, JSONContent } from '@tiptap/react';
import { wordCount } from './documentStats';

/** The number of words, kept up as they are written, by itself: the page around it isn't drawn again for it. */
export function WordsNow({ editor, count }: { editor: Editor; count?: () => number }) {
  const read = useRef<() => number>(() => 0);
  read.current = count ?? (() => wordCount(editor.getJSON() as JSONContent));
  const [n, setN] = useState(() => read.current());
  useEffect(() => {
    let t = 0;
    const look = () => { t = 0; if (!editor.isDestroyed) setN(read.current()); };
    const soon = () => { t ||= window.setTimeout(look, 300); };
    look();
    editor.on('update', soon);
    return () => { window.clearTimeout(t); editor.off('update', soon); };
  }, [editor]);
  return <>{n}</>;
}
