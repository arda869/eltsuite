import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { Loader } from '../components/Loader';
import { useAuth } from '../lib/auth';
import { db } from '../lib/firebase';
import { openClass, openWithPin, reasonOf, takeOffMyPage, type LearningClass } from '../lib/learning';
import { NO_PIN, PinBoxes, joinProblem, secretGap } from './JoinParts';
import './join.css';
import './learning-page.css';
import { PasswordBox } from '../components/PasswordBox';

type At = 'opening' | Awaited<ReturnType<typeof openClass>>;

/** The way into a class where this teacher is a learner. It opens by itself; when it can't, this page says what is
 *  needed: the PIN, a new PIN from the class's teacher, or to try again. */
export function LearningPage() {
  const { classId = '' } = useParams();
  const [params] = useSearchParams();
  const to = params.get('to');
  const { user } = useAuth();
  const navigate = useNavigate();
  const [c, setC] = useState<LearningClass | null>(null);
  const [at, setAt] = useState<At>('opening');
  const [pin, setPin] = useState(NO_PIN), [password, setPassword] = useState(''), [usePassword, setUsePassword] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const started = useRef('');
  const start = async () => {
    setAt('opening');
    try {
      const s = await getDoc(doc(db, 'users', user!.uid, 'learning', classId));
      if (!s.exists()) return setAt('none');
      const mine = { ...(s.data() as Omit<LearningClass, 'id'>), id: classId };
      setC(mine);
      setAt(await openClass(mine, to));
    } catch (e) { console.error(e); setAt('retry'); }
  };
  useEffect(() => { if (user && started.current !== classId) { started.current = classId; void start(); } }, [user, classId]); // eslint-disable-line react-hooks/exhaustive-deps
  const asks = at === 'pin' || at === 'newPin';
  useEffect(() => { if (asks) boxes.current[0]?.focus(); }, [asks]);
  const secret = usePassword ? password : pin.join('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    const gap = secretGap(secret, usePassword);
    if (busy || !c) return;
    if (gap) return setError(gap);
    setBusy(true); setError('');
    try { setAt(await openWithPin(c, to, secret)); }
    catch (err) {
      const code = (err as { code?: string }).code ?? '';
      setError(/invalid-credential|wrong-password|user-not-found|invalid-login/.test(code) ? `That ${usePassword ? 'password' : 'PIN'} isn’t right. Check it with your teacher.` : reasonOf(err) ? (err as Error).message : joinProblem(code, usePassword));
      setPin(NO_PIN); setPassword('');
      window.setTimeout(() => boxes.current[0]?.focus(), 0);
    }
    setBusy(false);
  }
  if (at === 'opening') return <Loader full label={c ? `Opening ${c.name}` : 'Opening your class'} />;
  const teacher = c?.teacherName || 'your teacher', back = <Link className="btn tall block" to="/classes">Back to my classes</Link>;
  return (
    <main className="signin lp">
      {asks && c ? (
        <form className="card" onSubmit={submit} noValidate>
          <h1>{c.name}</h1>
          <p>{at === 'newPin' ? `Your PIN has changed. Ask ${teacher} for your new PIN, then type it here.` : 'Type your PIN to open the class.'}</p>
          <fieldset className="jn-field">
            <legend>{usePassword ? 'Your password' : 'Your PIN'}</legend>
            {usePassword ? <PasswordBox label="Your password" value={password} autoFocus autoComplete="off" aria-describedby={error ? 'lp-error' : undefined} onChange={(e) => { setPassword(e.target.value); setError(''); }} />
              : <PinBoxes value={pin} onChange={(v) => { setPin(v); if (v.some(Boolean)) setError(''); }} boxes={boxes} wrong={error ? { 'aria-invalid': true, 'aria-describedby': 'lp-error' } : {}} />}
            <button type="button" className="jn-link" onClick={() => { setUsePassword((v) => !v); setError(''); }}>{usePassword ? 'Use my PIN' : 'I use a password'}</button>
          </fieldset>
          {error && <p id="lp-error" className="error" role="alert">{error}</p>}
          <button className="btn primary tall block" aria-disabled={busy || undefined}>{busy ? 'Opening…' : 'Open the class'}</button>
          {back}
        </form>
      ) : (
        <div className="card">
          <h1>{at === 'retry' ? 'We couldn’t open your class' : at === 'gone' ? `You’re not in ${c?.name ?? 'this class'} any more` : 'This class isn’t on your page'}</h1>
          <p>{at === 'retry' ? 'Check your connection and try again. Your work in the class is safe.' : at === 'gone' ? `The class has closed, or you were taken out of the class. Ask ${teacher}. If you get a new class code and PIN, join again from Classes.` : 'To join a class as a learner, open Classes and choose “Join a class”.'}</p>
          {at === 'retry' && <button type="button" className="btn primary tall block" onClick={() => void start()}>Try again</button>}
          {at === 'gone' && c && <button type="button" className="btn tall block" onClick={() => void takeOffMyPage(c).then((off) => off && navigate('/classes'))}>Take off my page</button>}
          {back}
        </div>
      )}
    </main>
  );
}
