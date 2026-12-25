import { useEffect, useState } from 'react';
import * as Y from 'yjs';
import { RtdbProvider } from './provider';

export type CollabSession = { doc: Y.Doc; provider: RtdbProvider; pud: Y.PermanentUserData };

export function useCollabSaveStatus(provider: RtdbProvider) {
  const [status, setStatus] = useState(provider.saveStatus);
  useEffect(() => provider.watchSave(setStatus), [provider]);
  return status;
}

// A shared document and its live connection, made in an effect (React may mount twice in
// development) and closed when the component goes or opens another document.
// suggests: can only suggest (provider.ts). again: another number makes the connection anew, from the shared text alone.
export function useCollabSession(docKey: string, uid: string, writable = true, suggests = false, again = 0) {
  const [session, setSession] = useState<CollabSession | null>(null);
  useEffect(() => {
    const doc = new Y.Doc();
    const provider = new RtdbProvider(docKey, doc, uid, writable, !suggests, suggests);
    const pud = new Y.PermanentUserData(doc);
    pud.setUserMapping(doc, doc.clientID, uid);
    setSession({ doc, provider, pud });
    return () => {
      provider.destroy();
      doc.destroy();
    };
  }, [docKey, uid, writable, suggests, again]);
  return session;
}
