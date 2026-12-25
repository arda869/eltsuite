import { WinActions, Window } from './Window';
import { useState } from 'react';
import { changeMySecret } from '../lib/learners';

// A learner changes their PIN or sets a longer password. The teacher will not see the new one.
export function MySecretDialog({ classId, classCode, learnerId, onClose }: { classId: string; classCode: string; learnerId: string; onClose: () => void }) {
  const [kind, setKind] = useState<'pin' | 'password'>('pin');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState(false);
  const ok = (kind === 'pin' ? /^\d{4}$/.test(next) : next.length >= 8) && next === again && current;
  const save = async () => {
    setBusy(true);
    setMsg('');
    try {
      await changeMySecret({ classId, classCode, learnerId, current, next, kind });
      setDone(true);
    } catch (e) {
      // Our own sentences have no code; anything else is not for a learner to read.
      setMsg((e as { code?: string }).code ? 'We couldn’t save that just now. Check your internet and try again. Your PIN or password hasn’t changed.' : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Window title="Change how I sign in" label="Change how I sign in" size="sm" onClose={onClose} contained>
      {done ? (
          <>
            <p className="notice">Done. Next time, sign in with your new {kind === 'pin' ? 'PIN' : 'password'}{kind === 'password' ? ' (choose “I use a password”)' : ''}.</p>
            <WinActions><button type="button" className="btn primary" onClick={onClose}>Done</button></WinActions>
          </>
        ) : (
          <>
            <span className="seg small-seg" role="radiogroup" aria-label="PIN or password">
              <button type="button" role="radio" aria-checked={kind === 'pin'} className={kind === 'pin' ? 'on' : ''} onClick={() => (setKind('pin'), setNext(''), setAgain(''))}>
                New PIN
              </button>
              <button type="button" role="radio" aria-checked={kind === 'password'} className={kind === 'password' ? 'on' : ''} onClick={() => (setKind('password'), setNext(''), setAgain(''))}>
                Long password
              </button>
            </span>
            <label className="field">
              Your current PIN or password
              <input type="password" value={current} autoComplete="current-password" onChange={(e) => setCurrent(e.target.value)} />
            </label>
            <label className="field">
              {kind === 'pin' ? 'New PIN (4 numbers)' : 'New password (at least 8 characters)'}
              <input type="password" inputMode={kind === 'pin' ? 'numeric' : undefined} maxLength={kind === 'pin' ? 4 : 100} value={next} autoComplete="new-password" onChange={(e) => setNext(kind === 'pin' ? e.target.value.replace(/\D/g, '') : e.target.value)} />
            </label>
            <label className="field">
              Type it again
              <input type="password" inputMode={kind === 'pin' ? 'numeric' : undefined} maxLength={kind === 'pin' ? 4 : 100} value={again} autoComplete="new-password" onChange={(e) => setAgain(kind === 'pin' ? e.target.value.replace(/\D/g, '') : e.target.value)} />
              {again && next !== again && <span className="error">They don’t match.</span>}
            </label>
            <span className="hint">Your teacher can’t see it or reset it for you, so choose something you’ll remember.</span>
            {msg && <span className="error" role="alert">{msg}</span>}
            <WinActions>
              <button type="button" className="btn" onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="btn primary" disabled={!ok || busy} onClick={save}>
                {busy ? 'Saving…' : 'Save'}
              </button>
            </WinActions>
          </>
        )}
    </Window>
  );
}
