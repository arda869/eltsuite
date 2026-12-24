import { useEffect, useRef, useState } from 'react';
import { WinFoot, WinHead } from './Window';
import { firestoreCacheFailed, onFirestoreCacheFailure, openTemporaryFirestore, retryPersistentFirestore, usingTemporaryFirestore } from '../lib/firestoreRecovery';

export function FirestoreRecovery() {
  const [failed, setFailed] = useState(firestoreCacheFailed);
  const [temporary] = useState(usingTemporaryFirestore);
  const [storageError, setStorageError] = useState(false);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => onFirestoreCacheFailure(() => setFailed(true)), []);
  useEffect(() => {
    if (!failed) return;
    const backdrop = first.current?.closest('.firestore-recovery-backdrop');
    const siblings = [...(backdrop?.parentElement?.children ?? [])].filter((node): node is HTMLElement => node instanceof HTMLElement && node !== backdrop);
    const previous = siblings.map((node) => [node, node.inert] as const);
    siblings.forEach((node) => { node.inert = true; });
    return () => { previous.forEach(([node, inert]) => { node.inert = inert; }); };
  }, [failed]);
  useEffect(() => { if (failed) first.current?.focus(); }, [failed]);

  if (failed) return (
    <div className="wn-back firestore-recovery-backdrop">
      <section className="wn wn-sm firestore-recovery" role="alertdialog" aria-modal="true" aria-labelledby="firestore-recovery-title" aria-describedby="firestore-recovery-description">
        <WinHead id="firestore-recovery-title" title="We couldn’t open your work on this device" />
        <div className="wn-body">
        <p id="firestore-recovery-description">Your work is safe. Nothing has been deleted. Try again first.</p>
        <p>If that doesn’t help, open ELT Suite without the copy on this device. Stay online until you’re done: work you do offline this way can be lost. Work you did offline before stays here, and you’ll see it when you open ELT Suite the usual way.</p>
        {storageError && <p role="alert">Your browser didn’t let us do that. Keep this tab open and open ELT Suite in another browser. Your work stays here.</p>}
        </div>
        <WinFoot>
          <button type="button" className="btn" onClick={() => setStorageError(!openTemporaryFirestore())}>Open without the copy on this device</button>
          <button ref={first} type="button" className="btn primary" onClick={() => window.location.reload()}>Try again</button>
        </WinFoot>
      </section>
    </div>
  );
  if (!temporary) return null;
  return <aside className="firestore-temporary" role="status"><strong>You’re not using the copy on this device</strong><span>Stay online until you’re done: work you do offline this way can be lost.</span><button type="button" className="btn" onClick={() => setStorageError(!retryPersistentFirestore())}>Open the usual way</button>{storageError && <span>Your browser didn’t let us do that. Close this tab, then open ELT Suite again.</span>}</aside>;
}
