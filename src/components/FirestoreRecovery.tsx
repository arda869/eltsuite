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
        <WinHead id="firestore-recovery-title" title="We couldn’t open your work" />
        <div className="wn-body">
        <p id="firestore-recovery-description">Something went wrong in this browser. Your work is safe.</p>
        <p>Try again first. If you still see this message, continue online. You’ll see everything saved in ELT Suite. Anything you wrote offline is still in this browser and will be added later. Until then, stay online while you work.</p>
        {storageError && <p role="alert">This browser can’t continue online. Keep this tab open so you don’t lose your work, and use another browser for now.</p>}
        </div>
        <WinFoot>
          <button type="button" className="btn" onClick={() => setStorageError(!openTemporaryFirestore())}>Continue online</button>
          <button ref={first} type="button" className="btn primary" onClick={() => window.location.reload()}>Try again</button>
        </WinFoot>
      </section>
    </div>
  );
  if (!temporary) return null;
  return <aside className="firestore-temporary" role="status"><strong>You’re working online only</strong><span>Stay online while you work. Anything you wrote offline is still in this browser.</span><button type="button" className="btn" onClick={() => setStorageError(!retryPersistentFirestore())}>Go back to normal</button>{storageError && <span>This browser won’t let us. It goes back to normal when you close the tab.</span>}</aside>;
}
