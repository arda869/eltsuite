import { inApp } from './whichApp';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { learnerEmail, learnerPassword } from './learners';
import { isLearningTab } from './learningTab';
import { inCallLesson, SEAT } from './callSeat';

// "View as a learner": the teacher opens a new tab that is signed in as one of their learners.
// The tab keeps its sign-in to itself (session persistence), so the teacher's own tab stays
// signed in as the teacher. Write the one-time details into the new tab before loading the app;
// copying this tab's sessionStorage depends on browser timing and can open the wrong account.

// A lesson shown inside a call has its seat under a key of its own: the tab around it shares this storage.
const KEY = inCallLesson ? SEAT : 'll.proxy';
// It needs a tab of its own, and the app has one window (lib/native.ts).
const NOT_IN_APP = 'This opens in a tab of its own, so it doesn’t work in the app. Open eltsuite.com in a browser to see a learner’s view.';
export type ProxyInfo = { email?: string; password?: string; token?: string; name: string; classId: string; path: string; signedIn?: boolean; guest?: boolean; code?: string };

export const isProxyTab = () => {
  // A teacher in a class where they are a learner is there as themselves, not looking on (lib/learningTab.ts).
  try {
    return !!sessionStorage.getItem(KEY) && !isLearningTab();
  } catch {
    return false;
  }
};
// A super admin looking at ELT Suite as a teacher or a learner (openAsUser): what they do is done as them, but being
// here is not. Their visits, whether they are online, their time zone and their calls stay their own.
export const isSupportTab = () => { const p = readProxy(); return !!p && !p.guest && !p.classId; };
// A learner who joined a live lesson with its code (lib/lessonSession.ts): signed in for this tab only.
export const isGuestTab = () => !!readProxy()?.guest;
export function readProxy(): ProxyInfo | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}
export function writeProxy(p: ProxyInfo | null) {
  try {
    if (p) sessionStorage.setItem(KEY, JSON.stringify(p));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* private window */
  }
}

// Must run inside a click (pop-up blockers), so the PIN has to be known already.
export function openAsLearner(opts: { classId: string; classCode: string; learnerId: string; name: string; pin: string; path?: string }) {
  if (!opts.pin) return false;
  if (inApp()) { void import('./ask').then((m) => m.tell(NOT_IN_APP)); return true; }
  const w = window.open('about:blank', '_blank');
  if (!w) return false;
  try {
    w.sessionStorage.setItem(KEY, JSON.stringify({ email: learnerEmail(opts.learnerId), password: learnerPassword(opts.classCode, opts.pin), name: opts.name, classId: opts.classId, path: opts.path ?? '/' } satisfies ProxyInfo));
    w.location.href = '/?as-learner=1';
    return true;
  } catch {
    w.close();
    return false;
  }
}

export async function loadPins(classId: string, learnerIds: string[]) {
  const out: Record<string, string> = {};
  await Promise.all(
    learnerIds.map(async (id) => {
      const s = await getDoc(doc(db, 'classes', classId, 'secrets', id)).catch(() => null);
      if (s?.exists()) out[id] = (s.data().pin as string) ?? '';
    }),
  );
  return out;
}

// A super admin signs in as a teacher or a learner (functions/index.js makes a one-time pass).
// The tab is opened inside the click, so pop-up blockers allow it, and filled once the pass comes.
export async function openAsUser(opts: { uid: string; name: string; path?: string }): Promise<string> {
  if (inApp()) return NOT_IN_APP;
  const w = window.open('about:blank', '_blank');
  if (!w || w.closed) return 'Your browser blocked the new tab. Allow pop-ups for this site, then try again.';
  try {
    w.document.title = 'One moment…';
    w.document.body.innerHTML = '<p style="font:16px system-ui;margin:40px;color:#555">Opening ' + opts.name.replace(/[<>&]/g, '') + '’s view…</p>';
  } catch {
    /* fine */
  }
  try {
    const [{ getFunctions, httpsCallable }, { app }] = await Promise.all([import('firebase/functions'), import('./firebase')]);
    const r = await httpsCallable<{ uid: string }, { token: string; name: string }>(getFunctions(app, 'us-central1'), 'signInAs', { timeout: 30000 })({ uid: opts.uid });
    if (w.closed) return `The new tab was closed before ${opts.name}’s view was ready. Try again, and leave the tab open.`;
    w.sessionStorage.setItem(KEY, JSON.stringify({ token: r.data.token, name: r.data.name || opts.name, classId: '', path: opts.path ?? '/' } satisfies ProxyInfo));
    w.location.href = '/?as-user=1';
    return '';
  } catch (e) {
    w.close();
    const code = (e as { code?: string }).code ?? '';
    const msg = (e as Error).message || '';
    if (code.includes('permission-denied')) return msg || 'Only super admins can do this.';
    if (code.includes('invalid-argument')) return 'This is your own account. You’re already signed in.';
    if (code.includes('unauthenticated')) return `Your own sign-in has expired. Sign out, sign in again, then open ${opts.name}’s view.`;
    if (code.includes('failed-precondition')) return `We couldn’t sign you in as ${opts.name}. The server doesn’t have permission yet. Send this to support: ${msg}`;
    // Our own function's words, or no function there at all.
    if (code.includes('not-found') && /account/.test(msg)) return `We couldn’t find a sign-in for ${opts.name}. The account may have been deleted. Reload the page to update the list.`;
    if (code.includes('functions/not-found')) return 'The ELT Suite server isn’t set up yet, so you can’t sign in as someone else. (functions/not-found)';
    return `We couldn’t sign you in as ${opts.name}. Check your connection and try again. If it happens again, send this to support: ${code || 'no code'}${msg && msg !== code ? ` · ${msg}` : ''}`;
  }
}
