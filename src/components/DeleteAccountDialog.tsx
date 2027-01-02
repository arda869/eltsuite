import { inApp, nativeSignIn } from '../lib/native';
import { WinActions, Window } from './Window';
import { useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { tell } from '../lib/ask';
import { useOrgs, useSuper } from '../lib/admin';
import { usePaid } from '../lib/payments';
import { saidOr } from '../lib/saidOr';

export function DeleteAccountDialog({ onClose, target }: { onClose: () => void; target?: { uid: string; email: string } }) {
  const { user, signOutNow } = useAuth();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [err, setErr] = useState('');
  const self = !target || target.uid === user?.uid;
  // Admins hear first what has to change before their account can go.
  const isSuper = useSuper(), plan = usePaid(target?.uid ?? user?.uid);
  const runs = useOrgs(false, target?.email ?? user?.email) ?? [];
  const alone = runs.filter((o) => (o.adminEmails ?? []).length <= 1).map((o) => o.name);
  async function go() {
    if (!user || busy || typed !== 'DELETE') return;
    setErr(''); setBusy(true);
    try {
      if (self && inApp() && user.providerData.some((p) => p.providerId === 'apple.com')) {
        try { await (await nativeSignIn()).takeBackApple(user); }
        catch (e) { if ((e as { code?: string }).code === 'auth/popup-closed-by-user') return; /* Anything else never keeps an account from going. */ }
      }
      await httpsCallable(getFunctions(app, 'us-central1'), 'deleteAccount')({ uid: target?.uid || user.uid, confirmation: typed });
      setAccepted(true);
      if (self) {
        await signOutNow();
        void tell('Your account, your classes and your files are being deleted. It can take a few minutes. You can close this page.');
      }
    } catch (e) {
      setErr(saidOr(e, 'We couldn’t delete the account. Check your connection and try again.'));
    } finally { setBusy(false); }
  }
  return <Window title={accepted ? 'Deleting the account' : self ? 'Delete your account?' : 'Delete this account?'} label="Delete account" size="sm" onClose={onClose} closeDisabled={busy} contained>
      {accepted ? <><p role="status">{self ? 'Your account, your classes and your files are being deleted.' : 'The account, its classes and its files are being deleted.'} It can take a few minutes. You can close this window.</p><WinActions><button type="button" className="btn" onClick={onClose}>Done</button></WinActions></> : <>
        <p><strong>{target?.email || user?.email}</strong></p>
        <p>{self ? 'Your classes, your learners’ accounts and work, and your files will be deleted for good. If you share a class with other teachers, they’ll lose it too. Classes other teachers share with you stay with them. People keep the messages and copies you’ve sent them. You can’t undo this.' : 'This teacher’s classes, their learners’ accounts and work, and their files will be deleted for good. If they share a class with other teachers, those teachers will lose it too. Classes other teachers share with them stay as they are. People keep the messages and copies they’ve already received. You can’t undo this.'}</p>
        {self && user && <><p>You can keep your files, your lessons and your learners’ marks, from archived classes too. Wait until they have downloaded before you delete your account.</p>
          <p><button type="button" className="btn small-btn" onClick={() => void import('../lib/downloadMyWork').then((m) => m.downloadMyWork(user.uid))}>Download my work</button></p></>}
        {runs.length > 0 && <p>Library folders {self ? 'you' : 'they'} made in {runs.map((o) => o.name).join(' and ')} will be deleted too, with their files.</p>}
        {self && isSuper && <p>You’re a super admin. Ask another super admin to take away that role first.</p>}
        {alone.length > 0 && <p>{self ? 'You’re' : 'They’re'} the only admin of {alone.join(' and ')}. Make another teacher an admin first.</p>}
        {plan?.running && <p>{self ? 'You pay' : 'They pay'} for a plan. Deleting the account stops it today, and nothing more is charged.</p>}
        <label className="field">Type DELETE to confirm<input value={typed} onChange={e => setTyped(e.target.value)} disabled={busy} autoFocus /></label>
        {typed !== 'DELETE' && <p className="hint">Use capital letters.</p>}
        {busy && <p role="status">One moment…</p>}
        {err && <p role="alert" className="error">{err}</p>}
        <WinActions><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="btn primary danger-btn" disabled={typed !== 'DELETE' || busy} onClick={() => void go()}>{self ? 'Delete my account' : 'Delete the account'}</button></WinActions>
      </>}
    </Window>;
}
