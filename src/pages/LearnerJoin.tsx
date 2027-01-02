import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, auth } from '../lib/firebase';
import { learnerEmail, learnerPassword } from '../lib/learners';
import { joinLessonSession, noSuchCode } from '../lib/lessonSession';
import { quizApi, saveSeat, type Seat } from '../quiz/live';
import { LEARNER_NAME_MAX } from '../lib/joining';
import { BAD_CODE, CodeChip, CodeStep, JoinFrame, NO_PIN, NameField, NameStep, PinBoxes, codeKind, codeWords, joinProblem, nameGap, noMatch, readCode, secretGap } from './JoinParts';
import { buzz } from '../lib/buzz';
import { PasswordBox } from '../components/PasswordBox';
import { saidOr } from '../lib/saidOr';

function lastCode() {
  try {
    // A link from the teacher (/join?code=ABC-123) fills the code in.
    const q = new URLSearchParams(location.search).get('code');
    return readCode(q ?? localStorage.getItem('lastClassCode') ?? '');
  } catch {
    return '';
  }
}

// The learners' home page (learn.eltsuite.com): join your class with its code and your PIN.
export function LearnerJoin(_: { home?: boolean }) {
  const nav = useNavigate();
  const [code, setCode] = useState(lastCode());
  const [open, setOpen] = useState(() => !!codeKind(code));
  const [name, setName] = useState('');
  const [pin, setPin] = useState(NO_PIN);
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
    name: nameGap(name),
    secret: secretGap(secret, usePassword),
  };
  const missing = tried ? gaps : { name: '', secret: '' };
  const wrong = (k: keyof typeof gaps, hint = '') => ({ 'aria-invalid': !!missing[k] || undefined, 'aria-describedby': [missing[k] && `lj-${k}`, hint].filter(Boolean).join(' ') || undefined });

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
    } catch (e) { if (noSuchCode(e)) buzz('no'); setError(noSuchCode(e) && !/ended|finished/.test((e as Error).message) ? 'We couldn’t find that code. Check it with your teacher.' : saidOr(e, 'We couldn’t reach ELT Suite. Check your connection and try again.')); } finally { setBusy(false); }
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
      if (noMatch(c)) buzz('no');
      setError(joinProblem(c, usePassword));
      // The PIN stays: the name is wrong as often, and only what is wrong is typed again.
      setTried(false);
      if (noMatch(c)) { const box = document.getElementById('jn-name') as HTMLInputElement | null; box?.focus(); box?.select(); }
      setBusy(false);
    }
  }

  if (!open) return <JoinFrame><CodeStep value={code} onChange={(v) => { setCode(v); setError(''); }} error={error} onNext={(raw) => { if (codeKind(raw)) { setError(''); setTried(false); setOpen(true); } else { if (raw) buzz('no'); setError(raw ? BAD_CODE : 'Type the code first.'); } }} /></JoinFrame>;
  const again = () => { setOpen(false); setCode(''); setError(''); };
  if (codeKind(code) === 'number') return <JoinFrame><NameStep raw={code} onChangeCode={again} name={name} onName={setName} busy={busy} error={error} missing={tried && !name.trim() ? 'Type your name.' : ''} onJoin={() => void byNumber()} /></JoinFrame>;
  return (
    <JoinFrame>
      <form className="jn-step" onSubmit={submit} noValidate>
        <CodeChip raw={code} onChange={again} />
        <h1>Hello. Who are you?</h1>
        <NameField max={LEARNER_NAME_MAX} value={name} onChange={setName} hint="Type your name as your teacher writes it. For example: Mia Chan" error={missing.name} />
        <fieldset className="jn-field">
          <legend>{usePassword ? 'Your password' : 'Your PIN'}</legend>
          <div className="jn-pin-row">
            {usePassword ? <PasswordBox ref={passwordRef} label="Your password" wrong={error} value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} {...wrong('secret')} /> : <PinBoxes value={pin} onChange={setPin} boxes={pinRefs} wrong={wrong('secret')} />}
            <button type="button" className="jn-link" onClick={() => (setUsePassword((v) => !v), setError(''))}>{usePassword ? 'Use my PIN' : 'I use a password'}</button>
          </div>
          {missing.secret ? <p id="lj-secret" className="jn-error">{missing.secret}</p> : <p>Forgot your {usePassword ? 'password' : 'PIN'}? Your teacher can give you a new PIN.</p>}
        </fieldset>
        {error && <p className="jn-error" role="alert">{error}</p>}
        <button className="btn primary jn-go" aria-disabled={busy || undefined}>{busy ? 'Joining…' : 'Join'}</button>
      </form>
    </JoinFrame>
  );
}
