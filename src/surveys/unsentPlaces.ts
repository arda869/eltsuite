import type { SurveyAnswers } from '../../functions/surveys/model.js';
import { isLearningTab } from '../lib/learningTab';
import { isGuestTab, isProxyTab } from '../lib/proxy';
import type { Door } from './store';

// Answers nobody has sent yet, on this device only: whoever leaves a survey half way finds them again. They go when they are
// sent, when “Start again” is pressed, when the survey closes or is asked again, when the person signs out or somebody else
// signs in here, and after a while by themselves. A link has a shorter time: many people can share that device, and nobody
// signs out of it. The cookie policy says all this (src/public/Trust.tsx).

export const LINK_DAYS = 7, OWN_DAYS = 30;
const KEY = 'll.unsent:', mineAt = (uid: string) => `${KEY}of:${uid}:`;
export const LINK = `${KEY}link:`;
export type Unsent = { answers: SurveyAnswers; name: string; /** The page they were on. */ at: string; /** The language they were answering in. */ lang?: string };
export type Held = Unsent & { round: number; form: number; anonymous: boolean; till: number };

// A tab that is somebody else's for a moment writes nothing on the device, and neither does a browser that lets us keep nothing.
export const here = new Map<string, Held>();
export const borrowed = () => isProxyTab() || isGuestTab() || isLearningTab();
export const placeOf = (door: Door, uid?: string | null) => ('token' in door ? LINK + door.token : uid ? mineAt(uid) + door.id : '');
export function read(place: string): Held | null {
  try { const h = borrowed() ? null : JSON.parse(localStorage.getItem(place) ?? 'null') as Held | null; if (h && typeof h === 'object') return h; } catch { /* only this page has them */ }
  return here.get(place) ?? null;
}
/** Somebody signed in has begun this round of a survey here, and hasn't sent it. */
export const begunHere = (id: string, uid: string | undefined, round: number, now = Date.now()) => { const h = uid ? read(mineAt(uid) + id) : null; return !!h && h.round === round && h.till > now && Object.keys(h.answers ?? {}).length > 0; };
export function dropUnsent(place: string) { here.delete(place); try { localStorage.removeItem(place); } catch { /* nothing kept */ } }
/** Who is signed in here now (lib/auth.tsx): what somebody else wrote goes, and so does what is too old. `left`: they have
 *  just signed out, so nothing stays, whichever way they came to it. */
export function unsentOnlyOf(uid: string | null, left = false, now = Date.now()) {
  if (borrowed()) return;
  if (left) here.clear();
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) {
      const link = k.startsWith(LINK), old = () => { try { return !(JSON.parse(localStorage.getItem(k)!) as Held)?.till || (JSON.parse(localStorage.getItem(k)!) as Held).till < now; } catch { return true; } };
      if (left || old() || (!link && !(uid && k.startsWith(mineAt(uid))))) localStorage.removeItem(k);
    }
  } catch { /* nothing kept */ }
}
