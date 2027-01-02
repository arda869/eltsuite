import { useState } from 'react';
import { updateProfile } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useAuth } from '../lib/auth';

// Change the name colleagues and learners see. It changes the sign-in account and the ELT Suite
// profile; things already sent (messages, comments) keep the name they were sent with. In Settings the box
// stands where the name is. `label` and `about` show above and under the box where nothing else says what it is for.
export function ChangeName({ name, label, about, onClose }: { name: string; label?: string; about?: string; onClose: (said?: string) => void }) {
  const { user, setNameLocal } = useAuth();
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [needsProfileSync, setNeedsProfileSync] = useState(false);
  if (!user) return null;
  const clean = value.replace(/\s+/g, ' ').trim();
  const problem = !clean ? 'Write your name.' : clean.length > 60 ? 'Use 60 characters or fewer.' : '';
  const save = async () => {
    if (busy || problem || (clean === name && !needsProfileSync)) { if (clean === name && !needsProfileSync) onClose(); return; }
    setBusy(true); setMsg('');
    try {
      const account = auth.currentUser ?? user;
      if (account.displayName !== clean) await updateProfile(account, { displayName: clean });
      try {
        await updateDoc(doc(db, 'users', user.uid), { displayName: clean });
      } catch {
        setNeedsProfileSync(true);
        setMsg('Your sign-in name has changed, but colleagues may still see your old name. Try again to finish.');
        return;
      }
      setNeedsProfileSync(false);
      setNameLocal(clean);
      onClose('We’ve changed your name. Colleagues and learners see it in a minute or two. Your old messages still show your old name.');
    } catch {
      setMsg('We couldn’t change your name. Check your connection and try again.');
    } finally { setBusy(false); }
  };
  return (
    <form className="set-name-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label className={label ? 'set-name-ask' : 'sr-only'} htmlFor="set-name-input">{label ?? 'Your name'}</label>
      <input id="set-name-input" autoFocus value={value} maxLength={80} autoComplete="name" onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && onClose()} aria-describedby="set-name-help" />
      <button type="submit" className="btn small-btn primary" disabled={busy || !!problem}>{busy ? 'One moment…' : 'Save'}</button>
      <button type="button" className="btn small-btn" onClick={() => onClose()}>Cancel</button>
      <span id="set-name-help" className="hint">{(value || !about) && problem ? problem : about ?? 'Colleagues and learners will see this name.'}</span>
      {msg && <p role="alert" className="hint">{msg}</p>}
    </form>
  );
}
