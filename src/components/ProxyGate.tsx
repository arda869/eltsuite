import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { signInWithCustomToken, signInWithEmailAndPassword } from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { LessonOver } from '../lessons/LessonOver';
import { readProxy, writeProxy } from '../lib/proxy';
import { useAuth } from '../lib/auth';

// In a "view as a learner" tab: sign in as the learner, then show a bar saying so.
export function ProxyGate({ children }: { children: ReactNode }) {
  const [info, setInfo] = useState(readProxy);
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
        const next = { name: info.name, classId: info.classId, path: info.path, signedIn: true, ...(info.guest ? { guest: true, code: info.code } : {}) };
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
  const left = !!info?.signedIn && !info.guest && ready && !user && !auth.currentUser;
  useEffect(() => { if (left) void close(); }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!info) return <>{children}</>;
  // Their own name, once their profile is here: a learner's sign-in address is a code nobody would know.
  const name = profile && 'displayName' in profile && profile.displayName ? profile.displayName : info.name.includes('@') ? '' : info.name;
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
