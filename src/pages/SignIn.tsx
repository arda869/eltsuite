import type React from 'react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { learnReady, live, learnOrigin } from '../lib/site';
import { Link } from 'react-router-dom';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, auth } from '../lib/firebase';
import { appleHere, googleHere, inApp } from '../lib/native';
import { PasswordBox } from '../components/PasswordBox';
import { signInWithApple, signInWithGoogle } from '../lib/providerSignIn';
import { friendlyAuthError } from '../lib/authErrors';
import { useAuth } from '../lib/auth';
import { cleanCode, codeProblem, codeState, keepCode, keepName, readCode, type InviteCode } from '../lib/codes';
import { forgetNews, withNews } from '../lib/newsAtSignUp';
import { AskForInvitation, PublicLayout } from '../public/PublicSite';
import { useSignUp } from '../lib/signup';
import './welcome.css';
import { InvitationIntro, InvitationOver } from '../components/InvitationIntro';
import { Loader } from '../components/Loader';
import { buzz } from '../lib/buzz';
import { onPhone, usePhone } from '../lib/useMedia';
import { useBackCloses } from '../lib/touch';

type Mode = 'signin' | 'create' | 'reset' | 'link' | 'code';

const accountEmail = (kind: 'reset' | 'link', email: string) =>
  httpsCallable<{ kind: 'reset' | 'link'; email: string }, { accepted: boolean }>(
    getFunctions(app, 'us-central1'), 'requestAccountEmail',
  )({ kind, email });

const GOOGLE = (
  <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.8 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.1z" />
    <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.8l7.8-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.8 6.1C6.6 42.6 14.6 48 24 48z" />
  </svg>
);

const APPLE = (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M16.4 12.7c0-2.5 2-3.7 2.1-3.8-1.2-1.7-3-1.9-3.6-1.9-1.5-.2-3 .9-3.7.9-.8 0-2-.9-3.2-.9-1.7 0-3.2 1-4.1 2.4-1.700 3-.4 7.500 1.300 10 .8 1.200 1.800 2.600 3.100 2.500 1.200 0 1.700-.8 3.200-.8s1.900.8 3.200.8c1.300 0 2.200-1.200 3-2.400.900-1.400 1.300-2.700 1.300-2.800 0 0-2.600-1-2.600-4zM14 5.300c.7-.800 1.100-2 1-3.100-1 0-2.200.7-2.900 1.500-.6.7-1.200 1.900-1 3 1.100.1 2.200-.6 2.900-1.400z" />
  </svg>
);

const TITLES: Record<Mode, string> = {
  signin: 'Welcome back',
  create: 'Make your teacher account',
  reset: 'Reset your password',
  link: 'Sign in with an email link',
  code: 'I have an invitation',
};

// Beside the form on the public page: what this form is for.
const BESIDE: Record<Mode, [string, string]> = {
  signin: ['Welcome back.', 'Sign in to continue with your teaching.'],
  create: ['Make your account.', 'It’s free to start, and you don’t need a card.'],
  reset: ['Reset your password.', 'We’ll email you a link. Open it to choose a new password.'],
  link: ['Sign in without a password.', 'We’ll email you a link that signs you in.'],
  code: ['Use your invitation.', 'Type the code from your invitation, then make your account.'],
};

// The link in an invitation email: /?code=<the code> opens the form with the code filled in.
function codeInLink() {
  try {
    return new URLSearchParams(window.location.search).get('code')?.trim() ?? '';
  } catch {
    return '';
  }
}
// /signin?invite opens the form for typing in a code (from the public homepage).
function codeWanted() {
  try {
    return new URLSearchParams(window.location.search).has('invite');
  } catch {
    return false;
  }
}

// /signin?new (“Sign up free”) opens the form to make an account, while anyone can sign up.
function newWanted() {
  try {
    return new URLSearchParams(window.location.search).has('new');
  } catch {
    return false;
  }
}

// intro: what shows beside the form, for example an organisation's invitation; start: the form filled in.
export function SignIn({ intro, start }: { intro?: React.ReactNode; start?: { mode?: Mode; name?: string; email?: string } } = {}) {
  const { notInvited, notInvitedWhy } = useAuth();
  // Open sign-up (Super Admin → Invitation codes): anyone can make a teacher account without a code.
  const signUp = useSignUp(), open = signUp?.open === true;
  const linked = start ? '' : codeInLink();
  const [mode, setMode] = useState<Mode>(start?.mode ?? (linked || (!start && codeWanted()) ? 'code' : 'signin'));
  const [name, setName] = useState(start?.name ?? ''), nameIn = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState(start?.email ?? '');
  const [typed, setTyped] = useState(linked);
  const [code, setCode] = useState<InviteCode | null>(null);
  const [password, setPassword] = useState(''), [wrongOnce, setWrongOnce] = useState(0); // goes up at each password that wasn't right
  const phone = usePhone(), form1 = useRef<HTMLFormElement>(null);
  const [news, setNews] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The address a link was just sent to: the form then says to look there.
  const [sent, setSent] = useState('');
  // The code in the link, while it is looked up, and why it can’t be used.
  const [opening, setOpening] = useState(!!linked);
  const [over, setOver] = useState<{ title: string; body: string } | null>(null);

  // “Sign up free” leads straight to a new account. With sign-up closed the page is the usual one.
  const [toNew, setToNew] = useState(!start && !linked && !codeWanted() && newWanted());
  useEffect(() => {
    if (!toNew || !signUp) return;
    setToNew(false);
    if (signUp.open) { base.current = 'create'; setMode('create'); }
  }, [toNew, signUp]);

  // A new step starts from its top. With one field to fill in, that field is ready on a phone.
  const go = (m: Mode) => {
    setMode(m);
    setNews(false);
    setError('');
    setSent('');
    if (!onPhone()) return;
    window.scrollTo(0, 0);
    if (m === 'reset' || m === 'link') requestAnimationFrame(() => form1.current?.querySelector<HTMLInputElement>('input[type=email]')?.focus({ preventScroll: true }));
  };
  // The phone's Back is one step back here: from the new account to its code, and from any other step to signing in.
  const base = useRef(mode);
  useBackCloses(mode !== 'signin' && base.current === 'signin', () => { setCode(null); go('signin'); });
  useBackCloses(mode === 'create' && !!code && !linked, () => { setCode(null); go('code'); });

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError(friendlyAuthError(e));
      if (/wrong-password|invalid-credential|invalid-login/.test(String((e as { code?: string } | null)?.code ?? ''))) setWrongOnce((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  // Only the form for a new account asks about news and tips. Signing in anywhere else brings no choice with it.
  const enter = <T extends { user: { uid: string } }>(signIn: () => Promise<T>) => { if (mode === 'create' && name.trim()) keepName(name); if (mode === 'create') return withNews(news, signIn); forgetNews(); return signIn(); };
  const google = () => run(async () => void (await enter(signInWithGoogle)));
  const apple = () => run(async () => void (await enter(signInWithApple)));

  // An invitation code: looked up, then the form to make the account, with what the code says.
  async function openInvitation(text: string, fromLink = false) {
    await run(async () => {
      const c = await readCode(text);
      if (!c) {
        if (fromLink) return setOver({ title: 'We couldn’t find this invitation', body: 'Check the code and try again. Codes look like ABCD-EF23. If the code still doesn’t work, ask the person who sent it for a new one.' });
        buzz('no');
        return setError('We couldn’t find that code. Check it and try again. Codes look like ABCD-EF23.');
      }
      const problem = codeProblem(c);
      if (problem && fromLink) {
        // Most often the teacher made their account with it and opened the email again.
        setMode('signin');
        return setOver({ title: codeState(c) === 'used' ? 'This invitation has already been used' : codeState(c) === 'expired' ? 'This invitation has expired' : 'This invitation has been turned off', body: 'If you already have an account, sign in. If not, ask the person who sent it for a new one.' });
      }
      if (problem) buzz('no');
      if (problem) return setError(problem + ' Ask whoever invited you for a new one.');
      keepCode(c.code);
      setOver(null);
      setCode(c);
      if (c.email) setEmail(c.email);
      if (c.name && !name) setName(c.name);
      setMode('create');
      window.scrollTo(0, 0);
    });
  }
  useEffect(() => {
    if (linked) void openInvitation(linked, true).finally(() => setOpening(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function submit(e: FormEvent) {
    e.preventDefault();
    const address = email.trim();
    if (mode === 'code') {
      if(cleanCode(typed).length < 8) return setError('Enter the eight-character code from your invitation.');
      void openInvitation(typed);
    } else if (mode === 'signin') {
      run(async () => void (await enter(() => signInWithEmailAndPassword(auth, address, password))));
    } else if (mode === 'create') {
      if (!name.trim()) { nameIn.current?.focus(); return setError('Type your name. Your learners will see it.'); }
      if (password.length < 8) return setError('Your password needs at least 8 characters.');
      if (code) {
        const problem = codeProblem(code, address);
        if (problem) return setError(problem);
      }
      run(async () => {
        const cred = await enter(() => createUserWithEmailAndPassword(auth, address, password));
        // Profile creation is owned by AuthProvider. Never reset its onboarding progress here.
        await updateProfile(cred.user, { displayName: name.trim() }).catch(() => { /* The typed name is already saved with the teacher profile. */ });
      });
    } else if (mode === 'reset') {
      run(async () => {
        await accountEmail('reset', address);
        setSent(address);
      });
    } else {
      run(async () => {
        await accountEmail('link', address);
        try {
          localStorage.setItem('emailForSignIn', address);
        } catch {
          /* private mode: the finish page will ask for the address again */
        }
        setSent(address);
      });
    }
  }

  const needsPassword = mode === 'signin' || mode === 'create';

  // On the public sign-in page the heading beside the form already welcomes the teacher back.
  const onPublicPage = !intro && !linked && !code && !start;
  const form = (
      <form ref={form1} id="teacher-sign-in" className="card" onSubmit={submit}>
        {onPublicPage && !phone && mode === 'signin' ? <h2 className="sr-only">Sign in</h2> : onPublicPage && !phone ? <h2>{sent ? 'Check your email' : TITLES[mode]}</h2> : <h1>{sent ? 'Check your email' : TITLES[mode]}</h1>}
        {sent && <p className="hint" role="status">If there’s an account for {sent}, we’ve sent it a {mode === 'reset' ? 'reset link' : 'sign-in link'}. It can take a few minutes. Look in your spam folder too.</p>}
        {mode === 'signin' && !onPublicPage && <p className="hint">Your lessons and materials are ready when you are.</p>}

        {notInvited && !error && (
          <span className="error" role="alert">
            {notInvitedWhy
              ? `${notInvited} couldn’t finish setting up your account. ${notInvitedWhy} Ask the person who invited you for a new one.`
              : open
              ? `${notInvited} couldn’t finish setting up your account. Try again in a moment.`
              : `${notInvited} couldn’t set up your account without a valid invitation. Teachers join by invitation for now. If you have a code, choose “I have an invitation”.`}
          </span>
        )}
        {mode === 'create' && code && (
          <span className="code-ok" role="status">
            <b>{code.orgName ? `You’re invited to ${code.orgName}` : 'You’re invited'}</b>
            <span>
              Your invitation code {code.code} is ready
              {code.email ? `, for ${code.email}` : ''}. Make your account {appleHere() ? 'with Google, Apple or a password' : googleHere() ? 'with Google or a password' : 'with a password'}.
            </span>
          </span>
        )}
        {mode === 'create' && !code && !open && <span className="hint">Teachers join by invitation for now. Use the email address on your invitation.</span>}
        {mode === 'code' && (
          <label className="field">
            Invitation code
            <input className="code-in" value={typed} onChange={(e) => setTyped(e.target.value)} onBlur={() => setTyped((t) => cleanCode(t) || t)} placeholder="ABCD-EF23" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={24} autoFocus enterKeyHint="go" />
            <span className="hint">The code is in your invitation email. If you can’t find it, ask the person who invited you.</span>
          </label>
        )}

        {/* Above both ways to make the account, so it is seen before either is pressed. Never ticked for them. */}
        {mode === 'create' && (
          <label className="check-row news-ask">
            <input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} aria-label="Send me ELT Suite news and tips" aria-describedby="news-ask-more" />
            <span><b>Send me ELT Suite news and tips</b><span id="news-ask-more">By email. You can change this in Settings.</span></span>
          </label>
        )}

        {(mode === 'signin' || mode === 'create') && (
          <>
            {googleHere() && <button type="button" className="btn tall block" onClick={google} disabled={busy} style={{ fontWeight: 600 }}>
              {GOOGLE}
              Continue with Google
            </button>}
            {appleHere() && <button type="button" className="btn tall block" onClick={apple} disabled={busy} style={{ fontWeight: 600 }}>
              {APPLE}
              Continue with Apple
            </button>}
            {(googleHere() || appleHere()) && <div className="divider">or</div>}
          </>
        )}

        {mode === 'create' && (
          <label className="field">
            Your name
            <input ref={nameIn} value={name} onChange={(e) => setName(e.target.value)} aria-required="true" autoComplete="name" autoCapitalize="words" enterKeyHint="next" placeholder="The name your learners will see" />
          </label>
        )}

        {mode !== 'code' && !sent && (
          <label className="field">
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" enterKeyHint={mode === 'reset' || mode === 'link' ? 'send' : 'next'} required readOnly={mode === 'create' && !!code?.email} />
          </label>
        )}

        {needsPassword && (
          <div className="field">
            <span className="row-between">
              <label htmlFor="teacher-password">Password</label>
              {mode === 'signin' && (
                <button type="button" className="btn link small" onClick={() => go('reset')}>
                  Forgot password?
                </button>
              )}
            </span>
            <PasswordBox
              id="teacher-password"
              label="Password"
              wrong={wrongOnce}
              take
              enterKeyHint="go"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
              required
            />
            {mode === 'create' && <span className="hint">At least 8 characters.</span>}
          </div>
        )}

        {mode === 'link' && !sent && <span className="hint">We’ll email you a link that signs you in. No password needed.</span>}

        {error && <span className="error" role="alert">{error}</span>}

        <button type="submit" className={'btn tall block' + (sent ? '' : ' primary')} disabled={busy}>
          {busy ? 'One moment…' : sent ? 'Send it again' : mode === 'signin' ? 'Sign in' : mode === 'create' ? 'Create my account' : mode === 'reset' ? 'Send reset link' : mode === 'code' ? 'Continue' : 'Email me a link'}
        </button>

        {mode === 'signin' && (
          <button type="button" className="btn tall block" onClick={() => go('link')}>
            Email me a sign-in link
          </button>
        )}

        {mode === 'signin' && !start && (
          <div className="invite-cta">
            <span>New to ELT Suite?</span>
            {open && (
              <button type="button" className="btn block tall invite-btn" onClick={() => go('create')}>
                Make an account
              </button>
            )}
            <button type="button" className={open ? 'btn link small' : 'btn block tall invite-btn'} onClick={() => go('code')}>
              I have an invitation
            </button>
          </div>
        )}

        {onPublicPage && phone && mode === 'signin' && !open && <span className="hint pub-note">Teachers join by invitation for now. No invitation yet? <AskForInvitation>Ask for one</AskForInvitation>.</span>}
        <div className="row-between small">
          {mode === 'signin' ? (
            !phone && <span />
          ) : (
            <button type="button" className="btn link small" onClick={() => go('signin')}>
              Back to sign in
            </button>
          )}
          {live() && learnReady() ? (
            <a href={learnOrigin()} className="small">
              I’m a learner
            </a>
          ) : (
            <Link to={live() || inApp() ? '/join' : '/?site=learn'} className="small">
              I’m a learner
            </Link>
          )}
        </div>
        <span className="hint legal-links">
          <Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link>
        </span>
      </form>
  );
  if (toNew) return <Loader full label="One moment" />;
  if (onPublicPage) return <PublicLayout><main id="public-main" className="pub-auth pub-section">{!phone && <div className="pub-auth-intro"><span className="pub-kicker">YOUR TEACHING SPACE</span><h1>{BESIDE[mode][0]}</h1><p>{BESIDE[mode][1]}</p>{!open && <p className="pub-note">Teachers join by invitation for now. No invitation yet? <AskForInvitation>Ask for one</AskForInvitation>.</p>}<figure className="pub-auth-preview"><img src="/landing/editor-focus.webp" alt="A lesson in the ELT Suite editor" loading="lazy" /></figure>{inApp() ? <Link className="btn" to="/join">Learner? Join a class</Link> : <Link className="pub-text-link" to="/">Back to the homepage</Link>}</div>}{form}</main></PublicLayout>;
  if (opening) return <Loader full label="Opening the invitation" />;
  return <main className="signin">{intro ?? (over ? <InvitationOver {...over} /> : <InvitationIntro invitation={code ?? undefined}/>)} {form}</main>;
}
