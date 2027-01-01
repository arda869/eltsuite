import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Loader } from './Loader';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { signInWithCustomToken, signInWithEmailAndPassword } from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { LessonOver } from '../lessons/LessonOver';
import { readProxy, writeProxy } from '../lib/proxy';
import { inCallLesson } from '../lib/callSeat';
import { useAuth } from '../lib/auth';
import { forTheTeacher, learningNow, type LearningTab } from '../lib/learningTab';
import { backToMyClasses, openAgain } from '../lib/learning';
import './learning.css';

// In a "view as a learner" tab: sign in as the learner, then show a bar saying so.
export function ProxyGate({ children }: { children: ReactNode }) {
  const [info, setInfo] = useState(() => { const p = readProxy(); return p && inCallLesson ? { ...p, signedIn: false } : p; });
  const [error, setError] = useState('');
  const { user, ready, profile, signOutNow } = useAuth();
  const navigate = useNavigate();
  // The bar takes room at the top, so lesson screens shrink by its height and still fit the window.
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () => root.style.setProperty('--proxy-h', el.offsetHeight + 'px');
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--proxy-h');
    };
  });
  useEffect(() => {
    if (!info || info.signedIn || !ready) return;
    if (!info.token && (!info.email || !info.password)) return setError('The sign-in details are missing. Close this tab and try again.');
    (info.token ? signInWithCustomToken(auth, info.token) : signInWithEmailAndPassword(auth, info.email!, info.password!))
      .then(() => {
        const learning = learningNow();
        const next = { name: info.name, classId: info.classId, path: info.path, signedIn: true, /* Opened again, the lesson inside a call signs in again: its sign-in is in memory only. */ ...(inCallLesson ? { email: info.email, password: info.password } : {}), ...(info.guest ? { guest: true, code: info.code } : {}), ...(learning ? { learning: true, className: learning.className, teacherName: learning.teacherName } : {}) };
        writeProxy(next); // the password or pass is not kept
        setInfo(next);
        navigate(info.path || '/', { replace: true });
      })
      .catch(() => setError(info.token ? 'We couldn’t sign in as this person. The link only works for an hour, so it may have expired. Close this tab and try again.' : 'We couldn’t open this learner’s view. Their PIN may have changed. Refresh the Learners list and try again.'));
  }, [info, ready, navigate]);
  // Closing the view, or Sign out inside it: the tab closes, or starts again as whoever is signed in here.
  const close = async () => {
    await signOutNow().catch(() => {});
    writeProxy(null);
    window.close();
    window.location.replace('/');
  };
  const learning = learningNow();
  const left = !!info?.signedIn && !info.guest && !learning && ready && !user && !auth.currentUser;
  useEffect(() => { if (left) void close(); }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!info) return <>{children}</>;
  // Their own name, once their profile is here: a learner's sign-in address is a code nobody would know.
  const name = profile && 'displayName' in profile && profile.displayName ? profile.displayName : info.name.includes('@') ? '' : info.name;
  if (learning) return <LearningGate at={learning} error={!!error} bar={bar}>{children}</LearningGate>;
  if (info.guest) return <GuestGate info={info} error={!!error}>{children}</GuestGate>;
  if (!info.signedIn || !user)
    return (
      <main className="signin">
        <div className="card">
          <h1>Opening {info.name.split(' ')[0]}’s view…</h1>
          {error && <span className="error">{error}</span>}
          {error && (
            <button className="btn" onClick={close}>
              Close
            </button>
          )}
        </div>
      </main>
    );
  return (
    <>
      <div className="proxy-bar" role="status" ref={bar}>
        <span>
          Viewing as <strong>{name || 'this person'}</strong>. Anything you do here is saved as {name ? name.split(' ')[0] : 'them'}{info.classId ? ', including answers, posts and attendance' : ''}.{!info.classId && profile?.role === 'learner' && ' You can’t play activities or check answers in this view.'}
        </span>
        <button type="button" className="btn small-btn" onClick={close}>
          Close this view
        </button>
      </div>
      {children}
    </>
  );
}

// A tab that joined a live lesson with its code: one lesson, and an end. The account lives in this tab and
// goes a little after the lesson, so when it is gone the tab says that the lesson has ended.
function GuestGate({ info, error, children }: { info: NonNullable<ReturnType<typeof readProxy>>; error: boolean; children: ReactNode }) {
  const { user, profile, ready } = useAuth();
  const { pathname } = useLocation();
  const [gone, setGone] = useState(false);
  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    setGone(false);
    return onSnapshot(doc(db, 'users', uid), (s) => { if (!s.metadata.fromCache) setGone(!s.exists()); }, (e) => { if (e.code === 'permission-denied') setGone(true); });
  }, [uid]);
  const joining = /^\/lesson-join(\/|$)/.test(pathname);
  const over = error || gone || (!!info.signedIn && ready && (!user || !profile));
  // The code page: back to the lesson with the same code; another code joins that lesson instead.
  if (joining) return !over && info.signedIn && pathname.split('/')[2] === info.code ? <Navigate to={info.path} replace /> : <>{children}</>;
  if (over) return <div className="shell"><main className="guest-over"><LessonOver /></main></div>;
  if (!info.signedIn || !user || !ready) return <main className="signin"><div className="card"><h1>Opening your lesson…</h1></div></main>;
  if (!pathname.startsWith('/learn/')) return <Navigate to={info.path} replace />;
  return <>{children}</>;
}

// A teacher in a class where they are a learner (lib/learningTab.ts). They see what every learner in it sees, under a
// strip that says so and leads back to their own classes. It is on every page of the class.
function LearningGate({ at, error, bar, children }: { at: LearningTab; error: boolean; bar: RefObject<HTMLDivElement>; children: ReactNode }) {
  const { user, ready } = useAuth();
  const { pathname } = useLocation();
  const [leaving, setLeaving] = useState(false);
  const back = async (to?: string) => { setLeaving(true); await backToMyClasses(to).catch(console.error); setLeaving(false); };
  // Their PIN has changed, or they were taken out of the class: that page says which.
  const lost = error || (!!at.signedIn && ready && !user);
  const teachers = forTheTeacher(pathname);
  useEffect(() => { if (lost && !leaving) openAgain(); }, [lost]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (teachers) void back(pathname); }, [teachers]); // eslint-disable-line react-hooks/exhaustive-deps
  const here = !!at.signedIn && !!user && !teachers;
  return (
    <>
      <div className="proxy-bar learning-bar" role="region" aria-label="You’re a learner here" ref={bar}>
        <p><b>You’re a learner here.</b>{at.teacherName && <span> {at.teacherName} teaches this class.</span>}</p>
        <button type="button" className="btn small-btn" disabled={leaving} onClick={() => void back()}>{leaving ? 'One moment…' : 'Back to my classes'}</button>
      </div>
      {here ? children : <Loader full label={at.className ? `Opening ${at.className}` : 'Opening your class'} />}
    </>
  );
}
