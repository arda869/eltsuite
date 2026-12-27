import type { Editor, JSONContent } from '@tiptap/react';
import { useEffect, useState } from 'react';
import { PictureCredits } from '../components/PictureCredits';

/** The credits of the pictures in a document being written, under its pages. In a download or on paper they end the text. */
export function WritingCredits({ editor }: { editor: Editor }) {
  const [doc, setDoc] = useState<JSONContent | null>(null);
  useEffect(() => {
    let wait = 0;
    // Only a document with a credited picture is read: most have none, and a long one is slow to copy.
    const read = () => {
      let any = false;
      editor.state.doc.descendants((n) => { if (any) return false; any = !!n.attrs.credit || !!n.attrs.more?.credit; return !any; });
      setDoc(any ? editor.getJSON() : null);
    };
    const later = () => { window.clearTimeout(wait); wait = window.setTimeout(read, 600); };
    read();
    editor.on('update', later);
    return () => { window.clearTimeout(wait); editor.off('update', later); };
  }, [editor]);
  return doc && <PictureCredits className="cd-credits" lines={false} contents={[doc]} />;
}
