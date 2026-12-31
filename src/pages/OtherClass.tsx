import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { isProxyTab, writeProxy } from '../lib/proxy';
import { maySignOut } from '../lib/unsentAnswers';
import { JoinFrame, codeKind, codeWords, readCode } from './JoinParts';

// A learner who is signed in opens a class's join link. Their own class opens. Another class says where they are
// now and how to join; after signing out, this address is the join page with the code filled in (Join in main.tsx).
export function OtherClass({ classId, code: typed }: { classId: string; code: string }) {
  const code = readCode(typed);
  const { user, signOutNow } = useAuth();
  const [mine, setMine] = useState<{ name?: string; classCode?: string } | null>();
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { let on = true; getDoc(doc(db, 'classes', classId)).then((s) => { if (on) setMine(s.data() ?? null); }, () => { if (on) setMine(null); }); return () => { on = false; }; }, [classId]);
  if (codeKind(code) !== 'class') return <Navigate to="/" replace />;
  if (mine === undefined) return null;
  if (readCode(mine?.classCode ?? '') === code) return <Navigate to="/" replace />;
  const here = mine?.name;
  return (
    <JoinFrame teacher={false}>
      <div className="jn-step">
        <h1>You’re in {here ? `“${here}”` : 'another class'}</h1>
        <p>This link is for a different class. Its code is {codeWords(code)}.</p>
        <p>To join it, sign out first. You need your PIN for that class.</p>
        {error && <p className="jn-error" role="alert">{error}</p>}
        <button type="button" className="btn primary jn-go" aria-disabled={busy || undefined} onClick={() => {
          if (busy) return;
          setBusy(true); setError('');
          maySignOut(user?.uid).then(async (ok) => {
            if (!ok) return setBusy(false);
            await signOutNow();
            if (isProxyTab()) { writeProxy(null); window.location.reload(); }
          }).catch((e) => { console.error(e); setBusy(false); setError('We couldn’t sign you out. Check your connection and try again.'); });
        }}>{busy ? 'One moment…' : `Sign out and join ${codeWords(code)}`}</button>
        <Link className="jn-link jn-stay" to="/">{here ? `Stay in “${here}”` : 'Stay in my class'}</Link>
      </div>
    </JoinFrame>
  );
}
