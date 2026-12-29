import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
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
export function CodeStep({ value, onChange, onNext, error }: { value: string; onChange: (raw: string) => void; onNext: (raw: string) => void; error?: string }) {
  const box = useRef<HTMLInputElement>(null);
  const submit = (e: FormEvent) => { e.preventDefault(); onNext(value); };
  return (
    <form className="jn-step" onSubmit={submit} noValidate>
      <h1>What’s your code?</h1>
      <p id="jn-code-help">Your teacher gives you this code.</p>
      <div className={'jn-code' + (error ? ' is-wrong' : '')}>
        <input ref={box} autoFocus aria-label="Your code" aria-describedby={error ? 'jn-error' : 'jn-code-help'} aria-invalid={!!error || undefined} value={value} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={8}
          onChange={(e) => { const raw = readCode(e.target.value); onChange(raw); if (codeKind(raw) && raw !== value) onNext(raw); }} />
        <span aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={i === Math.min(value.length, 5) ? 'on' : ''}>{value[i] ?? ''}</i>)}</span>
      </div>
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
