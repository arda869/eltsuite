import { startTransition, useEffect, useState } from 'react';
import { afterDrawn } from '../typing/after';
import * as Y from 'yjs';
import { RtdbProvider } from './provider';

export type CollabSession = { doc: Y.Doc; provider: RtdbProvider; pud: Y.PermanentUserData; /** Nothing of this person's own is in `doc` that isn't saved. */ onlySaved: boolean };

export function useCollabSaveStatus(provider: RtdbProvider) {
  const [status, setStatus] = useState(provider.saveStatus);
  // While somebody writes, each few letters are sent and saved: the page says “saved” once they pause, not in between, and no letter waits for it.
  useEffect(() => {
    let soon = 0, call = () => {};
    const stop = provider.watchSave((now) => {
      window.clearTimeout(soon); call();
      const say = () => startTransition(() => setStatus(now));
      if (now === 'saved') soon = window.setTimeout(say, 400); else if (now === 'pending') call = afterDrawn(say); else setStatus(now);
    });
    // Closing asks from the first letter that isn't saved, drawn or not.
    const closing = (e: BeforeUnloadEvent) => { if (provider.saveStatus === 'pending') { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', closing);
    return () => { stop(); window.clearTimeout(soon); call(); window.removeEventListener('beforeunload', closing); };
  }, [provider]);
  return status;
}

// A shared document and its live connection, made in an effect (React may mount twice in
// development) and closed when the component goes or opens another document.
// suggests: can only suggest (provider.ts). again: another number makes the connection anew, from the shared text alone. closed: no connection.
export function useCollabSession(docKey: string, uid: string, writable = true, suggests = false, again = 0, closed = false) {
  const [session, setSession] = useState<CollabSession | null>(null);
  useEffect(() => {
    if (closed) return setSession(null);
    const doc = new Y.Doc();
    const provider = new RtdbProvider(docKey, doc, uid, writable, !suggests, suggests);
    const pud = new Y.PermanentUserData(doc);
    // Once the document is here: written before that, this person’s entry would take the place of their earlier one, and
    // what they wrote another day would be nobody’s in Who wrote what.
    provider.whenSynced(() => pud.setUserMapping(doc, doc.clientID, uid));
    setSession({ doc, provider, pud, onlySaved: !writable });
    return () => {
      provider.destroy();
      doc.destroy();
    };
  }, [docKey, uid, writable, suggests, again, closed]);
  return session;
}
