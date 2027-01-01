import { useEffect, useRef, type FormEvent, type MutableRefObject, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Wordmark } from '../components/Wordmark';
import { inApp } from '../lib/native';
import { live, mainOrigin } from '../lib/site';
import './join.css';

// One way in for learners, whatever their teacher gave them: the code of a class (ABC-123), a lesson or
// a quiz (123 456). They type the code first, then only what that code needs.

/** Letters and numbers only, six at most, with the dash a class code has. */
export const readCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
export const codeKind = (raw: string) => (/^[A-Z]{3}\d{3}$/.test(raw) ? 'class' : /^\d{6}$/.test(raw) ? 'number' : null);
export const codeWords = (raw: string) => (codeKind(raw) === 'class' ? `${raw.slice(0, 3)}-${raw.slice(3)}` : `${raw.slice(0, 3)} ${raw.slice(3)}`);

export function JoinFrame({ children, teacher = true }: { children: ReactNode; teacher?: boolean }) {
  return (
    <div className="jn">
      <header>
        <Wordmark />
        {teacher && (live() ? <a href={mainOrigin()}>I’m a teacher</a> : <Link to={inApp() ? '/signin' : '/?site=main'}>I’m a teacher</Link>)}
      </header>
      <main>{children}</main>
    </div>
  );
}

/** Six large boxes with one real field over them. It goes on by itself once six are typed. */
export function CodeBoxes({ value, onChange, onNext, wrong, about, label = 'Your code' }: { value: string; onChange: (raw: string) => void; onNext: (raw: string) => void; wrong?: boolean; /** The id of what explains it, or of the error. */ about: string; label?: string }) {
  return (
    <div className={'jn-code' + (wrong ? ' is-wrong' : '')}>
      <input autoFocus data-autofocus="" aria-label={label} aria-describedby={about} aria-invalid={wrong || undefined} value={value} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={8}
        onChange={(e) => { const raw = readCode(e.target.value); onChange(raw); if (codeKind(raw) && raw !== value) onNext(raw); }} />
      <span aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={i === Math.min(value.length, 5) ? 'on' : ''}>{value[i] ?? ''}</i>)}</span>
    </div>
  );
}

export const NO_PIN = ['', '', '', ''];
/** Four boxes, one number in each. A PIN pasted or filled in by the phone fills them all. */
export function PinBoxes({ value, onChange, boxes, wrong }: { value: string[]; onChange: (v: string[]) => void; boxes: MutableRefObject<(HTMLInputElement | null)[]>; wrong?: object }) {
  const set = (i: number, v: string) => {
    // One more number in a box that has one takes its place.
    const now = v.replace(/\D/g, ''), d = now.length === 2 && value[i] ? now.replace(value[i], '') : now;
    if (d.length > 1) {
      const all = d.slice(0, 4).split('');
      onChange(NO_PIN.map((_, k) => all[k] ?? ''));
      boxes.current[Math.min(all.length, 3)]?.focus();
      return;
    }
    onChange(value.map((x, k) => (k === i ? d : x)));
    if (d && i < 3) boxes.current[i + 1]?.focus();
  };
  return (
    <div className="jn-pin">
      {value.map((d, i) => (
        <input key={i} ref={(el) => (boxes.current[i] = el)} aria-label={`PIN digit ${i + 1}`} inputMode="numeric" autoComplete="one-time-code" value={d} maxLength={4}
          onFocus={(e) => e.target.select()} onChange={(e) => set(i, e.target.value)} onKeyDown={(e) => e.key === 'Backspace' && !d && i > 0 && boxes.current[i - 1]?.focus()} {...wrong} />
      ))}
    </div>
  );
}

// The code, the name or the PIN was wrong. The learner sees one message for all of them, so nobody can
// find out from this page which names or codes are real. It always asks for the full name, never because a first name fitted.
const NO_MATCH = new Set(['functions/not-found', 'functions/invalid-argument', 'auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email', 'auth/user-disabled']);
export const noMatch = (code: string) => NO_MATCH.has(code);
/** Why joining didn't work, wherever someone joins with a class code, a name and a PIN. */
export const joinProblem = (code: string, usePassword: boolean) =>
  code === 'functions/resource-exhausted' || code === 'auth/too-many-requests' ? 'Too many tries. Wait a few minutes, then try again. Your teacher can check your PIN.'
    : code === 'auth/network-request-failed' || code === 'functions/unavailable' ? 'No connection. Check your internet and try again.'
      : NO_MATCH.has(code) ? `We couldn’t sign you in. Check your code, your name and your ${usePassword ? 'password' : 'PIN'}, or ask your teacher. Type your full name: your first name and your family name.`
        : 'We couldn’t sign you in. Try again.';
/** What is still missing, in the words beside each box. */
export const nameGap = (name: string) => (!name.trim() ? 'Type your name.' : '');
export const secretGap = (secret: string, usePassword: boolean) => (usePassword ? (secret.length < 8 ? 'Type your password. It has 8 letters or numbers, or more.' : '') : secret.length < 4 ? 'Type the 4 numbers of your PIN.' : '');
export const BAD_CODE = 'A code looks like ABC-123 or 123 456. Check it and try again.';

export function CodeStep({ value, onChange, onNext, error }: { value: string; onChange: (raw: string) => void; onNext: (raw: string) => void; error?: string }) {
  const submit = (e: FormEvent) => { e.preventDefault(); onNext(value); };
  return (
    <form className="jn-step" onSubmit={submit} noValidate>
      <h1>What’s your code?</h1>
      <p id="jn-code-help">Your teacher gives you this code.</p>
      <CodeBoxes value={value} onChange={onChange} onNext={onNext} wrong={!!error} about={error ? 'jn-error' : 'jn-code-help'} />
      {error && <p id="jn-error" className="jn-error" role="alert">{error}</p>}
      <button className="btn primary jn-go">Next</button>
    </form>
  );
}

/** The code that was typed, with a way back to it. */
export const CodeChip = ({ raw, onChange }: { raw: string; onChange: () => void }) => (
  <p className="jn-chip"><b>{codeWords(raw)}</b><button type="button" onClick={onChange}>Change</button></p>
);

export function NameField({ value, onChange, hint, error, max = 30, asked }: { /** The page’s title already asks for it. */ asked?: boolean; value: string; onChange: (v: string) => void; hint?: string; error?: string; max?: number }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="jn-field">
      <label htmlFor="jn-name" className={asked ? 'sr-only' : undefined}>Your name</label>
      <input id="jn-name" ref={ref} value={value} maxLength={max} autoComplete="nickname" onChange={(e) => onChange(e.target.value)} aria-invalid={!!error || undefined} aria-describedby={error ? 'jn-name-error' : hint ? 'jn-name-hint' : undefined} />
      {error ? <p id="jn-name-error" className="jn-error">{error}</p> : hint && <p id="jn-name-hint">{hint}</p>}
    </div>
  );
}

/** A lesson or a quiz: the name is all it needs. */
export function NameStep({ raw, onChangeCode, name, onName, onJoin, busy, error, missing }: { raw: string; onChangeCode?: () => void; name: string; onName: (v: string) => void; onJoin: () => void; busy: boolean; error?: string; missing?: string }) {
  return (
    <form className="jn-step" onSubmit={(e) => { e.preventDefault(); onJoin(); }} noValidate>
      {raw && onChangeCode && <CodeChip raw={raw} onChange={onChangeCode} />}
      <h1>What’s your name?</h1>
      <NameField asked value={name} onChange={onName} hint="Your teacher sees this name." error={missing} />
      {error && <p className="jn-error" role="alert">{error}</p>}
      <button className="btn primary jn-go" aria-disabled={busy || undefined}>{busy ? 'Joining…' : 'Join'}</button>
    </form>
  );
}
