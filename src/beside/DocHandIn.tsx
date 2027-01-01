import { useContext, useEffect } from 'react';
import type { CollabAttrs } from '../collab/CollabTask';
import { keyFor } from '../collab/keyFor';
import { DocRow, type UploadAnswer } from '../editor/UploadNode';
import { VisitedSpace } from '../lib/followWay';
import './beside.css';
import { roomOf, useGroupSets } from '../lib/groups';

// A document learners write in, on its own in a class, is handed in like a file: what they hand in is the document itself. So
// its row, To mark, marks and reports are the ones a file handed in has (`doc` on the upload in its task, src/beside/give.ts).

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

/** A learner’s work, where the teacher reads it: the shared document they wrote in. One that is handed in is a file in
 *  their answers already, so the task doesn’t show it a second time. */
export function TheirDoc({ doc, classId }: { doc: CollabAttrs; classId: string }) {
  const who = useContext(VisitedSpace), sets = useGroupSets(doc.scope === 'group' ? classId : ''), set = sets.find((s) => s.id === doc.groupSet) ?? sets[0];
  const group = doc.scope === 'group' && who ? (set?.groups.find((g) => g.id === who) ?? roomOf(set, who))?.id : undefined;
  if (doc.scope !== 'class' && !who) return null;
  return <ul className="up-list"><DocRow classId={classId} f={{ name: doc.title || 'Shared document', doc: doc.scope === 'class' ? keyFor(doc) : keyFor(doc, group ? { group } : { learner: who! }) }} /></ul>;
}
