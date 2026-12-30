import type { JSONContent } from '@tiptap/react';
import { useEffect } from 'react';
import { keyFor, type CollabAttrs } from '../collab/CollabTask';
import type { UploadAnswer } from '../editor/UploadNode';
import { roomOf, useGroupSets } from '../lib/groups';

// A document learners write in, on its own in a class, is handed in like a file: what they hand in is the document itself. So
// its row, To mark, marks and reports are the ones a file handed in has (`doc` on the upload in its task, src/beside/give.ts).

/** The document in a task: the one its Hand in is about. */
export function docIn(content?: JSONContent | null): CollabAttrs | null {
  if (content?.type === 'collab') return content.attrs?.docKey ? (content.attrs as CollabAttrs) : null;
  for (const n of content?.content ?? []) { const d = docIn(n); if (d) return d; }
  return null;
}
export function DocHandIn({ doc, classId, selfId, value, onChange, done }: { doc: CollabAttrs | null; classId: string; selfId?: string; value?: UploadAnswer; onChange?: (v: UploadAnswer) => void; done?: boolean }) {
  const sets = useGroupSets(doc?.scope === 'group' && selfId ? classId : ''), set = sets.find((s) => s.id === doc?.groupSet) ?? sets[0];
  const group = doc?.scope === 'group' && selfId ? roomOf(set, selfId)?.id : undefined;
  const key = doc && selfId ? (doc.scope === 'class' ? keyFor(doc) : keyFor(doc, group ? { group } : { learner: selfId })) : '';
  const kept = value?.files?.[0]?.doc, title = doc?.title || 'Document';
  // Opened: they have started it, and can hand it in when they are ready.
  useEffect(() => { if (key && onChange && !done && kept !== key) onChange({ files: [{ id: 'doc', name: title, type: 'doc', size: 0, parts: 0, doc: key }] }); }, [key, kept, !!onChange, done]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!selfId || done || !onChange) return null;
  return <p className="bs-hand hint">Your work is saved as you write. When you finish, press “Hand in”.</p>;
}
