import { useEffect, useState } from 'react';
import { get, limitToLast, query } from 'firebase/database';
import { collabRef } from './place';
import type { CollabMode } from './suggest';

// Who reads a document’s comments (database.rules.json, collab/$doc): everybody who can comment in it, and whoever a class
// document’s own copy belongs to, a learner (~l) or a group (~g), whatever they can do in it. Somebody who can only view gets none.

export const seesComments = (docKey: string, modes: CollabMode[], teacher?: boolean) => !!teacher || modes.some((m) => m && m !== 'view') || /~[lg]/.test(docKey);

/** Whether a document has comments, open or done. Nothing is said when it can’t be known. */
export function useHasComments(docKey: string | undefined): boolean {
  const [has, setHas] = useState(false);
  useEffect(() => {
    setHas(false);
    if (!docKey) return;
    let on = true;
    void get(query(collabRef(docKey, 'c'), limitToLast(1))).then((s) => { if (on) setHas(s.val() != null); }, () => {});
    return () => { on = false; };
  }, [docKey]);
  return has;
}
