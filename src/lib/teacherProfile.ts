import type { User } from 'firebase/auth';
import { doc, getDoc, getDocFromServer, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { isLearnerEmail } from './learners';
import { AFTER_SIGN_IN } from './afterSignIn';
import { cleanCode, codeProblem, forgetCode, keptCode, keptName, spendCode, type InviteCode } from './codes';
import { forgetNews, newsFor } from './newsAtSignUp';
import { TEACHER_PATHS } from './teacherPaths';

export type TextSize = 'S' | 'M' | 'L' | 'XL';
export type Reading = { font?: 'default' | 'clear'; focus?: boolean; letter?: 0 | 1 | 2; line?: 0 | 1 | 2; contrast?: boolean };
export type Profile = (
  | { role: 'teacher'; displayName?: string }
  | { role: 'learner'; classId: string; learnerId: string; displayName: string }
) & { /** The organisation's invitation their account was made on. */ invite?: string; onboarding?: 'new' | 'done'; teacherGoal?: string; textSize?: TextSize; avatar?: string; reading?: Reading; showRecent?: boolean; clipUses?: number };
// say: the message is for the teacher, on the sign-in page.
export class NotInvited extends Error {
  say: boolean;
  constructor(message: string, say = false) { super(message); this.say = say; }
}
export function inviteFields(): { invite?: string } {
  try { const m = /^\/invite\/([^/?#]+)/.exec(sessionStorage.getItem(AFTER_SIGN_IN) || ''); return m ? { invite: m[1] } : {}; }
  catch { return {}; }
}
const loads = new Map<string, Promise<Profile | null>>();
function profileOf(data: unknown): Profile {
  const p = data as Profile;
  if (p?.role !== 'teacher' && p?.role !== 'learner') throw new Error('Some of your account details are missing. Contact support and we’ll help.');
  return p;
}
async function provision(user: User): Promise<Profile | null> {
  const ref = doc(db, 'users', user.uid);
  const existing = await getDoc(ref);
  if (existing.exists()) return profileOf(existing.data());
  if (isLearnerEmail(user.email)) return null;
  const displayName = user.displayName || keptName();
  const typed = cleanCode(keptCode()), news = await newsFor(user.uid);
  let joining = '';
  try {
    const result = await runTransaction(db, async (tx) => {
      // Recheck inside the transaction: another tab may already have completed setup.
      const current = await tx.get(ref);
      if (current.exists()) return profileOf(current.data());
      const p = { role: 'teacher' as const, displayName, email: user.email || '', onboarding: 'new' as const, createdAt: serverTimestamp(), msgPrefs: { email: true, after: 15 }, ...(news ? { news } : {}), ...inviteFields() };
      if (typed) {
        const code = await tx.get(doc(db, 'inviteCodes', typed));
        if (!code.exists()) throw new NotInvited('We couldn’t find this invitation code.', true);
        const c = { ...code.data(), code: code.id } as InviteCode;
        const problem = codeProblem(c, user.email || '');
        if (problem) throw new NotInvited(problem, true);
        joining = c.org ? c.orgName || 'its organisation' : '';
        tx.set(ref, { ...p, code: c.code });
        spendCode(tx, c, { uid: user.uid, name: displayName, email: user.email || '' });
      } else tx.set(ref, p);
      return { role: 'teacher' as const, displayName, onboarding: 'new' as const, ...inviteFields() };
    });
    forgetCode();
    forgetNews();
    return result;
  } catch (e) {
    // A concurrent setup may have succeeded while this request was refused. Keep that account.
    // 'not-found': the organisation the code is for has been removed.
    const refused = (e as { code?: string }).code;
    if (refused === 'permission-denied' || (refused === 'not-found' && joining)) {
      const current = await getDoc(ref);
      if (current.exists()) return profileOf(current.data());
      if (joining) throw new NotInvited(`This invitation code couldn’t add you to ${joining}. The code may have no places left, or the organisation may have left ELT Suite.`, true);
      throw new NotInvited('This email address needs an invitation before you can set up your account.');
    }
    throw e;
  }
}
// Strict Mode, repeated auth events and retries share one setup operation per account.
export function ensureProfile(user: User): Promise<Profile | null> {
  const pending = loads.get(user.uid);
  if (pending) return pending;
  const promise = provision(user);
  loads.set(user.uid, promise);
  void promise.finally(() => { if (loads.get(user.uid) === promise) loads.delete(user.uid); }).catch(() => {});
  return promise;
}
// A timed-out Firestore read may stay pending indefinitely. An explicit retry must
// make a new read; the old request can still finish, but must not evict the new one.
export function retryProfile(user: User): Promise<Profile | null> {
  loads.delete(user.uid);
  return ensureProfile(user);
}
export function withSetupTimeout<T>(promise: Promise<T>, ms = 15000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error('Account setup timed out'), { code: 'deadline-exceeded' })), ms);
    promise.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });
}
export async function saveTeacherGoal(user: User, goal: string, retry = false) {
  if (goal && !TEACHER_PATHS.some((p) => p.id === goal)) throw new Error('Choose one of the options.');
  // A timed-out profile read may still be in the shared loads map. A teacher's
  // next click must make a new request, including when they skip the goal.
  const p = await withSetupTimeout(retry ? retryProfile(user) : ensureProfile(user));
  if (p?.role !== 'teacher' || auth.currentUser?.uid !== user.uid) throw new Error('Sign in again to finish setting up your teacher account.');
  const ref = doc(db, 'users', user.uid);
  if (retry) {
    // A timed-out write may have reached Firestore after the error appeared.
    // Confirm its committed value before sending the same write again.
    const saved = await withSetupTimeout(getDocFromServer(ref));
    if (!saved.exists() || saved.data().role !== 'teacher') throw new Error('We couldn’t confirm your account. Sign in again.');
    if (!saved.metadata.hasPendingWrites && saved.data().onboarding === 'done' && saved.data().teacherGoal === goal) return;
  }
  await withSetupTimeout(updateDoc(ref, { onboarding: 'done', teacherGoal: goal }));
}
export function setupErrorMessage(e: unknown) {
  switch ((e as { code?: string })?.code) {
    case 'deadline-exceeded': case 'unavailable': case 'network-request-failed':
      return 'We couldn’t finish setting up your account, but your choice is saved. Check your connection and try again.';
    case 'permission-denied': case 'unauthenticated':
      return 'We couldn’t confirm your account. Sign in again, then try again.';
    default: return 'Your account isn’t ready yet, but your choice is saved. Try again in a moment.';
  }
}

export function profileLoadErrorMessage(e: unknown) {
  switch ((e as { code?: string })?.code) {
    case 'deadline-exceeded': case 'unavailable': case 'network-request-failed':
      return 'Your work is safe. Check your connection and try again.';
    case 'permission-denied': case 'unauthenticated':
      return 'We couldn’t check that this is your account. Sign out, then sign in again.';
    default: return 'Your work is safe. Try again in a moment.';
  }
}
