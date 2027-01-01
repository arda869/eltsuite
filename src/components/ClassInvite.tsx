import { useState } from 'react';
import { teacherSaid } from '../lib/teacherName';
import { useAuth } from '../lib/auth';
import { acceptInvite, declineInvite, emailKey } from '../lib/coteach';
import type { ClassDoc } from '../lib/classes';

// One class a colleague has invited this teacher to, with Decline and Accept. On the Classes page, and on
// the class's own page when its address is opened before the invitation is answered.
export function ClassInvite({ c, onDecline }: { c: ClassDoc; onDecline?: () => void }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!user) return null;
  const email = user.email ?? '', inv = c.invites?.[emailKey(email)];
  const answer = async (yes: boolean) => {
    setBusy(true);
    setError('');
    try {
      if (yes) await acceptInvite(c, { uid: user.uid, email, name: teacherSaid(user) });
      else { await declineInvite(c, email); onDecline?.(); }
    } catch (e) {
      console.error('class invitation', e);
      setError('We couldn’t save your answer. Check your connection and try again.');
    }
    setBusy(false);
  };
  return (
    <div className="row-between" style={{ gap: 12, flexWrap: 'wrap' }}>
      <span>
        <strong>{c.name}</strong> <span className="hint">· {inv?.by ?? 'A teacher'} invited you as {inv?.role === 'viewer' ? 'a viewer' : 'a co-teacher'}</span>
      </span>
      <span style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn small-btn" disabled={busy} onClick={() => void answer(false)}>Decline</button>
        <button type="button" className="btn small-btn primary" disabled={busy} onClick={() => void answer(true)}>Accept</button>
      </span>
      {error && <span className="error" role="alert">{error}</span>}
    </div>
  );
}
