import { emojiForTeacher } from '../emoji/book';
import { isGuestTab, isProxyTab } from './proxy';
import { isLearningTab } from './learningTab';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signOut, updateProfile, type User } from 'firebase/auth';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { keptProfile, sameProfile } from './keptProfile';
import { knownFor } from './lastKnown';
import { ensureProfile, retryProfile, NotInvited, profileLoadErrorMessage, withSetupTimeout, type Profile, type TextSize, type Reading } from './teacherProfile';
import { openTemporaryFirestore, usingTemporaryFirestore } from './firestoreRecovery';
import { MySupport, useSupport, withSupport } from './support';
import { draftsOf } from './drafts';
import { unsentOnlyOf } from '../surveys/unsentPlaces';
import { clipPerson } from './clipUses';
import { Wordmark } from '../components/Mark';
export type { Profile, TextSize, Reading } from './teacherProfile';
export { inviteFields } from './teacherProfile';

type AuthState = { user: User | null; profile: Profile | null; ready: boolean; notInvited: string; notInvitedWhy: string; signOutNow: () => Promise<void>; setTextSize: (t: TextSize) => void; setReading: (r: Reading) => void; setOnboardingLocal: (goal: string) => void; setAvatarLocal: (k: string) => void; setNameLocal: (name: string) => void };

const Ctx = createContext<AuthState>({ user: null, profile: null, ready: false, notInvited: '', notInvitedWhy: '', signOutNow: async () => {}, setTextSize: () => {}, setReading: () => {}, setOnboardingLocal: () => {}, setAvatarLocal: () => {}, setNameLocal: () => {} });
export const TEXT_SCALE: Record<TextSize, number> = { S: 0.9, M: 1, L: 1.15, XL: 1.32 };

// The page someone signed out from (or deleted their account from) themselves. It leads to the start page, and never
// says they need to sign in to see it (main.tsx).
let leftFrom = '';
export const leftHere = (pathname: string) => leftFrom !== '' && leftFrom === pathname;
export const leftDone = () => { leftFrom = ''; leftLearner = false; };
let leftLearner = false;
/** A learner signed out here: the next one on a shared device signs in on the learners’ page, not the one for teachers. */
export const learnerLeft = () => leftFrom !== '' && leftLearner;

const OUT = 'll.takenOut';
/** Kept for this tab only; a browser that keeps nothing says nothing. */
const tabSays = (key: string, now?: string) => { try { if (now === undefined) return sessionStorage.getItem(key); if (now) sessionStorage.setItem(key, now); else sessionStorage.removeItem(key); } catch { /* fine */ } return null; };
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [own, setProfile] = useState<Profile | null>(null);
  // What a learner's teacher set for them is where their reading settings start (support.ts).
  const { is: support } = useSupport(own?.role === 'learner' && !isGuestTab() ? own.classId : '', own?.role === 'learner' ? own.learnerId : '');
  const profile = useMemo(() => withSupport(own, support), [own, support]);
  const [ready, setReady] = useState(false);
  useEffect(() => emojiForTeacher(profile?.role === 'teacher'), [profile?.role]);
  useEffect(() => clipPerson(user?.uid, profile), [user?.uid, profile]);
  // The email of someone whose teacher profile could not be created with an invitation.
  const [notInvited, setNotInvited] = useState('');
  const [notInvitedWhy, setNotInvitedWhy] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileConnectionError, setProfileConnectionError] = useState(false);
  const [temporaryConnectionError, setTemporaryConnectionError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retryGeneration = useRef(0);
  // A learner whose teacher takes them out of the class has no profile any more. An open page hears of it at once.
  // Their sign-in is gone too, so this tab remembers why until they go to the sign-in page.
  const [takenOut, setTakenOut] = useState(() => tabSays(OUT) === '1'), learning = own?.role === 'learner' && !isGuestTab() ? user?.uid : undefined;
  useEffect(() => {
    if (learning) return onSnapshot(doc(db, 'users', learning), (s) => { if (!s.metadata.fromCache) { setTakenOut(!s.exists()); tabSays(OUT, s.exists() ? '' : '1'); } }, () => {});
  }, [learning]);
  const signOutNow = async () => {
    const uid = auth.currentUser?.uid;
    await Promise.all([
      import('./status').then((status) => status.clearStatusBeforeSignOut()).catch(() => {}),
      uid && !isProxyTab() && !isLearningTab() ? import('./push').then((push) => push.forgetThisDevice(uid)).catch(() => {}) : null,
    ]);
    leftFrom = window.location.pathname; leftLearner = own?.role === 'learner';
    try { await signOut(auth); } catch (e) { leftDone(); throw e; }
    unsentOnlyOf(null, true);
  };

  // After the pages of the person before have gone: a parent’s effect runs when what was under it has been let go.
  useEffect(() => { knownFor(user?.uid ?? ''); }, [user]);
  useEffect(() => {
    let generation = 0;
    let disposed = false;
    const retry = retryGeneration.current;
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
        if (disposed) return;
        const current = ++generation;
        const active = () => !disposed && retry === retryGeneration.current && current === generation && auth.currentUser?.uid === u?.uid;
        draftsOf(u?.uid ?? null);
        unsentOnlyOf(u?.uid ?? null);
        setUser(u);
        setProfileError('');
        setProfileConnectionError(false);
        setTemporaryConnectionError(false);
        setProfile(null);
        setReady(!u);
        let p: Profile | null = null, kept = false, told = false;
        if (u) {
          // What this device has of it opens the page at once. The profile itself is still read, and has the last word.
          void keptProfile(u.uid).then((had) => { if (!had || told || !active()) return; kept = true; setProfile(had); setReady(true); });
          // Wait for a real profile before opening teacher tools. Slow setup gets a retry screen.
          const load = ensureProfile(u);
          try {
            p = await withSetupTimeout(load);
            told = true;
          } catch (e) {
            told = true;
            if (!active()) return;
            const slow = ['deadline-exceeded', 'unavailable', 'network-request-failed'].includes((e as { code?: string })?.code ?? '');
            // Only the connection is slow, and the page is open with what the device has: it is put right when the answer comes.
            if (kept && slow) { void load.then((late) => { if (active() && late) setProfile((was) => (sameProfile(was, late) ? was : late)); }, () => {}); return; }
            if (e instanceof NotInvited) {
              setNotInvited(u.email ?? '');
              setNotInvitedWhy(e.say ? e.message : '');
              // Keep the sign-in account intact so a corrected invitation can be retried.
              if (active()) await signOut(auth).catch(() => {});
              return;
            }
            p = null;
            setProfileError(profileLoadErrorMessage(e));
            setProfileConnectionError(slow);
            void load
              .then((late) => { if (active() && late) { setProfile(late); setProfileError(''); setReady(true); } })
              .catch((late) => {
                if (!active() || !(late instanceof NotInvited)) return;
                setNotInvited(u.email ?? '');
                setNotInvitedWhy(late.say ? late.message : '');
                void signOut(auth).catch(() => {});
              });
          }
        }
        if (!active()) return;
        if (u) setNotInvited('');
        // The account lost the name its profile has: files, lessons and messages take the name from the account.
        if (u && p?.role === 'teacher' && p.displayName?.trim() && !u.displayName?.trim()) void updateProfile(u, { displayName: p.displayName.trim() }).catch((e) => console.error('name', e));
        setUser(u);
        setProfile((was) => (sameProfile(was, p) ? was : p));
        setReady(true);
      });
    return () => {
      disposed = true;
      ++generation;
      unsubscribe();
    };
  }, [attempt]);

  const setTextSize = (t: TextSize) => {
    setProfile((p) => (p ? { ...p, textSize: t } : p));
    if (user) updateDoc(doc(db, 'users', user.uid), { textSize: t }).catch(() => {});
  };
  const setReading = (r: Reading) => {
    setProfile((p) => (p ? { ...p, reading: { ...(p.reading ?? {}), ...r } } : p));
    if (user) updateDoc(doc(db, 'users', user.uid), { reading: { ...(own?.reading ?? {}), ...r } }).catch(() => {});
  };
  // Reading settings apply to the whole app through classes on <html>.
  useEffect(() => {
    const r = profile?.reading ?? {};
    const h = document.documentElement;
    h.classList.toggle('rd-clear', r.font === 'clear');
    h.classList.toggle('rd-focus', !!r.focus);
    h.classList.toggle('rd-contrast', !!r.contrast);
    h.style.setProperty('--rd-letter', ['0', '0.04em', '0.09em'][r.letter ?? 0]);
    h.style.setProperty('--rd-line', ['1', '1.25', '1.5'][r.line ?? 0]);
    h.classList.toggle('rd-letters', !!r.letter);
    h.classList.toggle('rd-lines', !!r.line);
    // A learner's text size goes with them to Home, the task list and flashcards. A teacher's is for tasks only.
    const size = profile?.role === 'learner' ? TEXT_SCALE[profile.textSize ?? 'M'] : 1;
    h.classList.toggle('rd-sized', size !== 1);
    h.style.setProperty('--rd-size', String(size));
  }, [profile?.reading, profile?.textSize, profile?.role]);
  // Joining a game only needs Firebase sign-in. The game service checks class
  // membership itself, so a slow profile read must not block a live round.
  const gameJoinRoute = /^\/game(?:\/|$)/.test(window.location.pathname);
  // A learner who joined a lesson with its code: with the account gone, their tab says the lesson has ended.
  const lessonOver = isGuestTab() && !profileConnectionError;
  if (user && profileError && !gameJoinRoute && !lessonOver) return <main className="signin"><section className="card" aria-labelledby="profile-setup-title">
    <Wordmark />
    <h1 id="profile-setup-title">We couldn’t open your account</h1>
    <p role="alert">{profileError}</p>
    <button type="button" className="btn primary" onClick={() => { retryGeneration.current += 1; void retryProfile(user).catch(() => {}); setProfileError(''); setReady(false); setAttempt((n) => n + 1); }}>Try again</button>
    {profileConnectionError && !usingTemporaryFirestore() && <>
      <p>If trying again doesn’t help, continue online. Anything you wrote offline is still in this browser and we’ll add it later. Until then, stay online while you work.</p>
      {temporaryConnectionError && <p role="alert">This browser can’t continue online. Your work is still here, but use another browser for now.</p>}
      <button type="button" className="btn" onClick={() => setTemporaryConnectionError(!openTemporaryFirestore())}>Continue online</button>
    </>}
    <button type="button" className="btn" onClick={() => void signOutNow()}>Sign out</button>
  </section></main>;
  if (takenOut && ready && (!user || own?.role === 'learner')) return <main className="signin"><section className="card" aria-labelledby="taken-out-title">
    <Wordmark />
    <h1 id="taken-out-title">You’re no longer in this class</h1>
    <p role="alert">Your teacher took you out of the class. You can’t open its lessons or messages any more. If this is a mistake, talk to your teacher.</p>
    <button type="button" className="btn primary" onClick={() => { tabSays(OUT, ''); void signOutNow().finally(() => window.location.assign('/signin')); }}>Go to the sign-in page</button>
  </section></main>;
  return <MySupport.Provider value={support}><Ctx.Provider value={{ user, profile, ready, notInvited, notInvitedWhy, signOutNow, setTextSize, setReading, setOnboardingLocal: (goal: string) => setProfile(p => p ? { ...p, onboarding: 'done', teacherGoal: goal } : p), setAvatarLocal: (k: string) => setProfile((p) => (p ? { ...p, avatar: k } : p)), setNameLocal: (name: string) => setProfile((p) => (p ? { ...p, displayName: name } : p)) }}>{children}</Ctx.Provider></MySupport.Provider>;
}

export const useAuth = () => useContext(Ctx);
