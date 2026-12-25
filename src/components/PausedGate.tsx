import type { ReactNode } from 'react';
import { useAuth } from '../lib/auth';
import { useAccount, useSuper } from '../lib/admin';
import { Wordmark } from './Wordmark';

// A paused account opens nothing until a super admin of ELT Suite turns it back on. Nothing is deleted. It covers
// the chats, calls and search too: the rules refuse a paused teacher's changes, so nothing may look saved. An account
// being deleted is paused while it goes (functions/accounts/service.js), and says that instead.
export function PausedGate({ children }: { children: ReactNode }) {
  const { user, signOutNow } = useAuth();
  const acc = useAccount(user?.uid);
  const isSuper = useSuper();
  if (!user || !acc?.suspended || isSuper) return <>{children}</>;
  const going = acc.deletionRequested || acc.deleted;
  return (
    <div className="inv">
      <div className="inv-card">
        <span className="inv-brand">
          <Wordmark />
        </span>
        <h1>{going ? 'Your account is being deleted' : 'Your account is paused'}</h1>
        {going ? <p className="hint">Your classes and your files are going too. It can take a few minutes. You can close this page.</p> : <>
          <p className="hint">Your classes, lessons and files are kept. To use ELT Suite again, write to the person who runs your account or your organisation.</p>
          <p className="hint">If you were changing something when it was paused, the last change may not be saved.</p>
        </>}
        <button type="button" className="btn" onClick={() => void signOutNow()}>
          Sign out
        </button>
      </div>
    </div>
  );
}
