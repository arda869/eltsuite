import { teachNeedsRoom } from './lessonRoom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { signOut } from 'firebase/auth';
import { app, auth } from './firebase';
import { isGuestTab, writeProxy } from './proxy';

// A lesson file taught live. The server keeps one copy of the lesson in a hidden class (status
// `session`, functions/resource-hub/session.js), so teaching and joining use the class screens.
export type LessonSession = {
  fileId: string;
  itemId: string;
  title: string;
  code: string | null; // null once the lesson has ended
  codeExpiresAt: number;
  startedAt: number;
  endedAt: number | null;
  expiresAt: number;
  deleteAt: number;
  call?: string[]; // taught in a call (lib/callLesson.ts): where that is written down
  thing?: string; // in a call: what was chosen, a lesson or a minigame and so on
};
export type PastLesson = { classId: string; itemId: string; title: string; startedAt: number; endedAt: number | null; deleteAt: number; learners: number; open: boolean };

export async function lessonSessionApi<T>(action: 'start' | 'join' | 'end' | 'keep' | 'history' | 'teacher', params: Record<string, unknown> = {}): Promise<T> {
  try {
    return (await httpsCallable<Record<string, unknown>, T>(getFunctions(app, 'us-central1'), 'lessonSession', { timeout: 180000 })({ action, ...params })).data;
  } catch (cause) {
    const code = String((cause as { code?: string }).code ?? ''), message = (cause as Error).message || '';
    // The service’s own words say what to do. Anything else is a lost connection.
    const ours = /(invalid-argument|failed-precondition|not-found|permission-denied|resource-exhausted|unauthenticated)$/.test(code) && /[a-z] [a-z]/i.test(message);
    if (!ours) console.error('Live lesson', action, cause);
    throw new Error(ours ? message.replace(/^FirebaseError:\s*/, '') : 'We couldn’t reach ELT Suite. Check your connection and try again.', { cause });
  }
}
/** The code opens nothing of this kind, as opposed to any other reason somebody can't join. */
export const noSuchCode = (error: unknown) => /not-found$/.test(String(((error as Error)?.cause as { code?: string } | undefined)?.code ?? ''));

export const sessionLessonPath = (s: { classId: string; itemId: string }) => `/class/${encodeURIComponent(s.classId)}/lesson/${encodeURIComponent(s.itemId)}`;

/** Makes the live lesson and gives the address that opens it, teaching, in the class lesson screen; nothing on a phone. */
export async function startLessonSession(fileId: string): Promise<string> {
  if (teachNeedsRoom()) return '';
  return `${sessionLessonPath(await lessonSessionApi<{ classId: string; itemId: string; code: string }>('start', { fileId }))}?teach=1`;
}

/** Joins with a code and a name. The account lives in this tab only, so nobody else is signed out.
 * False: the code opens a lesson started before this version, which has a screen of its own. */
export async function joinLessonSession(code: string, name: string): Promise<boolean> {
  const seat = await lessonSessionApi<{ legacy?: true; email: string; password: string; classId: string; itemId: string; name: string }>('join', { code, name });
  if (seat.legacy) return false;
  const path = `/learn/${encodeURIComponent(seat.itemId)}`;
  if (isGuestTab()) await signOut(auth).catch(() => {});
  writeProxy({ email: seat.email, password: seat.password, name: seat.name, classId: seat.classId, path, guest: true, code });
  // A fresh page: Firebase chooses where a tab keeps its sign-in as it starts (lib/firebase.ts).
  window.location.replace(path);
  return true;
}

export async function leaveLessonSession() {
  await signOut(auth).catch(() => {});
  writeProxy(null);
  window.location.replace('/lesson-join');
}
