import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, auth } from '../lib/firebase';
import { learnerEmail, learnerPassword } from '../lib/learners';
import { joinLessonSession, noSuchCode } from '../lib/lessonSession';
import { quizApi, saveSeat, type Seat } from '../quiz/live';
import { LEARNER_NAME_MAX } from '../lib/joining';
import { CodeChip, CodeStep, JoinFrame, NameField, NameStep, codeKind, codeWords, readCode } from './JoinParts';
import { buzz } from '../lib/buzz';

function lastCode() {
  try {
    // A link from the teacher (/join?code=ABC-123) fills the code in.
    const q = new URLSearchParams(location.search).get('code');
    return readCode(q ?? localStorage.getItem('lastClassCode') ?? '');
  } catch {
    return '';
  }
}

// The code, the name or the PIN was wrong. The learner sees one message for all of them, so nobody can
// find out from this page which names or codes are real.
const NO_MATCH = new Set(['functions/not-found', 'functions/invalid-argument', 'auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email', 'auth/user-disabled']);

// The learners' home page (learn.eltsuite.com): join your class with its code and your PIN.
export function LearnerJoin(_: { home?: boolean }) {
  const nav = useNavigate();
  const [code, setCode] = useState(lastCode());
  const [open, setOpen] = useState(() => !!codeKind(code));
  const [name, setName] = useState('');
  const [pin, setPin] = useState(['', '', '', '']);
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');
  const secret = usePassword ? password : pin.join('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pinRefs = useRef<(HTMLInputElement | null)[]>([]);
  const passwordRef = useRef<HTMLInputElement>(null);
  // What is still missing, said beside each box once the learner has pressed the button.
  const [tried, setTried] = useState(false);
  const gaps = {
    name: !name.trim() ? 'Type your name.' : '',
    secret: usePassword ? (password.length < 8 ? 'Type your password. It has 8 letters or numbers, or more.' : '') : secret.length < 4 ? 'Type the 4 numbers of your PIN.' : '',
  };
  const missing = tried ? gaps : { name: '', secret: '' };
  const wrong = (k: keyof typeof gaps, hint = '') => ({ 'aria-invalid': !!missing[k] || undefined, 'aria-describedby': [missing[k] && `lj-${k}`, hint].filter(Boolean).join(' ') || undefined });

  function setDigit(i: number, v: string) {
    const d = v.replace(/\D/g, '');
    if (d.length > 1) {
      const all = d.slice(0, 4).split('');
      setPin([0, 1, 2, 3].map((k) => all[k] ?? ''));
      pinRefs.current[Math.min(all.length, 3)]?.focus();
      return;
    }
    const next = [...pin];
    next[i] = d;
    setPin(next);
    if (d && i < 3) pinRefs.current[i + 1]?.focus();
  }

  // Six numbers: the lesson with that code, or the quiz.
  async function byNumber() {
    if (busy) return;
    setTried(true); setError('');
    if (!name.trim()) return;
    setBusy(true);
    try {
      let lesson: unknown;
      try { if (await joinLessonSession(code, name.trim())) return; nav(`/lesson-join/${code}`); return; }
      catch (e) { if (!noSuchCode(e)) throw e; lesson = e; }
      try { const r = await quizApi<Seat>('join', { code, name: name.trim() }); saveSeat({ runId: r.runId, pid: r.pid, token: r.token, name: r.name, member: r.member }); nav(`/game/${code}`); }
      catch (e) { throw noSuchCode(e) && /ended|finished/.test((lesson as Error).message) ? lesson : e; }
    } catch (e) { if (noSuchCode(e)) buzz('no'); setError(noSuchCode(e) && !/ended|finished/.test((e as Error).message) ? 'We couldn’t find that code. Check it with your teacher.' : (e as Error).message || 'We couldn’t reach ELT Suite. Check your connection and try again.'); } finally { setBusy(false); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setTried(true);
    if (gaps.name || gaps.secret) {
      setError('');
      const box = gaps.name ? document.getElementById('jn-name') : usePassword ? passwordRef.current : pinRefs.current[pin.findIndex((d) => !d)];
      box?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const resolved = await httpsCallable<{ code: string; name: string }, { learnerId: string }>(getFunctions(app, 'us-central1'), 'resolveLearnerSignIn')({ code: codeWords(code), name: name.trim() });
      await signInWithEmailAndPassword(auth, learnerEmail(resolved.data.learnerId), learnerPassword(codeWords(code), secret));
      try {
        localStorage.setItem('lastClassCode', codeWords(code));
      } catch {
        /* ignore */
      }
    } catch (err) {
      const c = (err as { code?: string }).code ?? '';
      if (NO_MATCH.has(c)) buzz('no');
      setError(
        c === 'functions/resource-exhausted' || c === 'auth/too-many-requests'
          ? 'Too many tries. Wait a few minutes, then try again. Your teacher can check your PIN.'
          : c === 'auth/network-request-failed' || c === 'functions/unavailable'
            ? 'No connection. Check your internet and try again.'
            : NO_MATCH.has(c)
              ? `We couldn’t sign you in. Your teacher needs to add your name first. If they have, check your class code, your name and your ${usePassword ? 'password' : 'PIN'}.`
              : 'We couldn’t sign you in. Try again.',
      );
      setPin(['', '', '', '']);
      setPassword('');
      setTried(false);
      (usePassword ? passwordRef.current : pinRefs.current[0])?.focus();
      setBusy(false);
    }
  }

  if (!open) return <JoinFrame><CodeStep value={code} onChange={(v) => { setCode(v); setError(''); }} error={error} onNext={(raw) => { if (codeKind(raw)) { setError(''); setTried(false); setOpen(true); } else { if (raw) buzz('no'); setError(raw ? 'A code looks like ABC-123 or 123 456. Check it and try again.' : 'Type the code first.'); } }} /></JoinFrame>;
  const again = () => { setOpen(false); setCode(''); setError(''); };
  if (codeKind(code) === 'number') return <JoinFrame><NameStep raw={code} onChangeCode={again} name={name} onName={setName} busy={busy} error={error} missing={tried && !name.trim() ? 'Type your name.' : ''} onJoin={() => void byNumber()} /></JoinFrame>;
  return (
    <JoinFrame>
      <form className="jn-step" onSubmit={submit} noValidate>
        <CodeChip raw={code} onChange={again} />
        <h1>Hello. Who are you?</h1>
        <NameField max={LEARNER_NAME_MAX} value={name} onChange={setName} hint="Write it the same way as your teacher." error={missing.name} />
        <fieldset className="jn-field">
          <legend>{usePassword ? 'Your password' : 'Your PIN'}</legend>
          <div className="jn-pin-row">
            {usePassword ? <input ref={passwordRef} type="password" aria-label="Your password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} {...wrong('secret')} /> : <div className="jn-pin">
              {pin.map((d, i) => (
                <input key={i} ref={(el) => (pinRefs.current[i] = el)} aria-label={`PIN digit ${i + 1}`} inputMode="numeric" autoComplete="one-time-code" value={d} maxLength={4}
                  onChange={(e) => setDigit(i, e.target.value)} onKeyDown={(e) => e.key === 'Backspace' && !d && i > 0 && pinRefs.current[i - 1]?.focus()} {...wrong('secret')} />
              ))}
            </div>}
            <button type="button" className="jn-link" onClick={() => (setUsePassword((v) => !v), setError(''))}>{usePassword ? 'Use my PIN' : 'I use a password'}</button>
          </div>
          {missing.secret ? <p id="lj-secret" className="jn-error">{missing.secret}</p> : <p>Forgot it? Ask your teacher.</p>}
        </fieldset>
        {error && <p className="jn-error" role="alert">{error}</p>}
        <button className="btn primary jn-go" aria-disabled={busy || undefined}>{busy ? 'Joining…' : 'Join'}</button>
      </form>
    </JoinFrame>
  );
}
