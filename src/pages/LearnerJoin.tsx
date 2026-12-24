import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, auth } from '../lib/firebase';
import { learnerEmail, learnerPassword } from '../lib/learners';
import { Wordmark } from '../components/Wordmark';
import { UiIcon } from '../components/UiIcon';
import { live, mainOrigin } from '../lib/site';

const normalise = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^([A-Z]{3})(\d)/, '$1-$2').slice(0, 7);

function lastCode() {
  try {
    // A link from the teacher (/join?code=ABC-123) fills the code in.
    const q = new URLSearchParams(location.search).get('code');
    if (q) return normalise(q);
    return localStorage.getItem('lastClassCode') ?? '';
  } catch {
    return '';
  }
}

// The code, the name or the PIN was wrong. The learner sees one message for all of them, so nobody can
// find out from this page which names or codes are real.
const NO_MATCH = new Set(['functions/not-found', 'functions/invalid-argument', 'auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email', 'auth/user-disabled']);

// The learners' home page (learn.eltsuite.com): join your class with its code and your PIN.
export function LearnerJoin({ home = false }: { home?: boolean }) {
  const [code, setCode] = useState(lastCode());
  const [name, setName] = useState('');
  const [pin, setPin] = useState(['', '', '', '']);
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');
  const secret = usePassword ? password : pin.join('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pinRefs = useRef<(HTMLInputElement | null)[]>([]);
  const codeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  // What is still missing, said beside each box once the learner has pressed the button.
  const [tried, setTried] = useState(false);
  // Six numbers are the code of a live lesson or of a quiz. Each has a page of its own.
  const sixNumbers = /^\d{6}$/.test(code);
  const gaps: Record<'code' | 'name' | 'secret', ReactNode> = {
    code: sixNumbers ? <>Six numbers are for a live lesson or a quiz. <Link to={`/lesson-join/${code}`}>Join the lesson</Link> or <Link to={`/game/${code}`}>join the quiz</Link></> : !code ? 'Type your class code.' : !/^[A-Z]{3}-\d{3}$/.test(code) ? 'A class code has 3 letters and 3 numbers, like ABC-123.' : '',
    name: name.trim().length < 2 ? 'Type your name.' : '',
    secret: usePassword ? (password.length < 8 ? 'Type your password. It has 8 letters or numbers, or more.' : '') : secret.length < 4 ? 'Type the 4 numbers of your PIN.' : '',
  };
  const missing = tried ? gaps : { code: '', name: '', secret: '' };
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

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setTried(true);
    if (gaps.code || gaps.name || gaps.secret) {
      setError('');
      const box = gaps.code ? codeRef.current : gaps.name ? nameRef.current : usePassword ? passwordRef.current : pinRefs.current[pin.findIndex((d) => !d)];
      box?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const resolved = await httpsCallable<{ code: string; name: string }, { learnerId: string }>(getFunctions(app, 'us-central1'), 'resolveLearnerSignIn')({ code, name: name.trim() });
      await signInWithEmailAndPassword(auth, learnerEmail(resolved.data.learnerId), learnerPassword(code, secret));
      try {
        localStorage.setItem('lastClassCode', code);
      } catch {
        /* ignore */
      }
    } catch (err) {
      const c = (err as { code?: string }).code ?? '';
      setError(
        c === 'functions/resource-exhausted' || c === 'auth/too-many-requests'
          ? 'Too many tries. Wait a few minutes, then try again. Your teacher can check your PIN.'
          : c === 'auth/network-request-failed' || c === 'functions/unavailable'
            ? 'No connection. Check your internet and try again.'
            : NO_MATCH.has(c)
              ? `We couldn’t sign you in. Your teacher needs to add your name first. If they have, check your class code, your name and your ${usePassword ? 'password' : 'PIN'}.`
              : 'We couldn’t sign you in just now. Try again.',
      );
      setPin(['', '', '', '']);
      setPassword('');
      setTried(false);
      (usePassword ? passwordRef.current : pinRefs.current[0])?.focus();
      setBusy(false);
    }
  }

  return (
    <main className="signin learner-entry">
      <div className="intro lj-intro">
        <Wordmark big />
        {home && <span className="lj-kicker">For learners</span>}
        <p>Type your class code, your name and your PIN. Your teacher gives you the code and the PIN.</p>
        {home && (
          <ul className="lj-points">
            <li>
              <span className="lj-ico"><UiIcon name="sync" size={18} /></span>
              <span><b>Live lessons.</b> Your screen follows your teacher.</span>
            </li>
            <li>
              <span className="lj-ico"><UiIcon name="task" size={18} /></span>
              <span><b>Self-practice.</b> Do it here and see your answers.</span>
            </li>
            <li>
              <span className="lj-ico"><UiIcon name="message" size={18} /></span>
              <span><b>Messages and notes.</b> Everything from your class.</span>
            </li>
          </ul>
        )}
        <div className="rule" />
        <span className="eyebrow">No email needed</span>
      </div>

      <form className="card" onSubmit={submit} noValidate>
        <h1>Join your class</h1>
        <div className="lj-field">
          <label className="field">
            Class code
            <input
              ref={codeRef}
              value={code}
              onChange={(e) => setCode(normalise(e.target.value))}
              placeholder="ABC-123"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              style={{ letterSpacing: '0.08em' }}
              {...wrong('code')}
            />
          </label>
          {missing.code && <span id="lj-code" className="error">{missing.code}</span>}
        </div>

        <div className="lj-field">
          <label className="field">
            Your name
            <input ref={nameRef} value={name} autoComplete="name" onChange={(e) => setName(e.target.value)} {...wrong('name', 'lj-name-hint')} />
          </label>
          <span id="lj-name-hint" className="hint">Write it the same way as your teacher.</span>
          {missing.name && <span id="lj-name" className="error">{missing.name}</span>}
        </div>

        <div className="lj-field">
          {usePassword ? (
            <label className="field">
              Your password
              <input ref={passwordRef} type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} {...wrong('secret')} />
            </label>
          ) : (
            <fieldset className="pin-field">
              <legend>PIN</legend>
              <div className="pin-boxes">
                {pin.map((d, i) => (
                  <input
                    key={i}
                    ref={(el) => (pinRefs.current[i] = el)}
                    aria-label={`PIN digit ${i + 1}`}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={d}
                    onChange={(e) => setDigit(i, e.target.value)}
                    onKeyDown={(e) => e.key === 'Backspace' && !d && i > 0 && pinRefs.current[i - 1]?.focus()}
                    maxLength={4}
                    {...wrong('secret')}
                  />
                ))}
              </div>
            </fieldset>
          )}
          {missing.secret && <span id="lj-secret" className="error">{missing.secret}</span>}
          <button type="button" className="btn link small lj-swap" onClick={() => (setUsePassword((v) => !v), setError(''))}>
            {usePassword ? 'Use my PIN instead' : 'I use a password'}
          </button>
        </div>

        {error && <span className="error" role="alert">{error}</span>}

        <button className="btn primary tall block" aria-disabled={busy || undefined}>
          {busy ? 'Joining…' : 'Join class'}
        </button>
        <div className="row-between small">
          <span className="hint">Forgot your {usePassword ? 'password' : 'PIN'}? Ask your teacher for help.</span>
          {live() ? <a href={mainOrigin()}>I’m a teacher</a> : <Link to="/?site=main">I’m a teacher</Link>}
        </div>
      </form>
    </main>
  );
}
