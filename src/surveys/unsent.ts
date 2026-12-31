import { cleanAnswer, otherKey, questionsOf } from '../../functions/surveys/model.js';
import type { Look } from './store';
import { borrowed, dropUnsent, here, LINK, LINK_DAYS, OWN_DAYS, read, type Held, type Unsent } from './unsentPlaces';

// Answers nobody has sent yet, found again and kept: unsentPlaces.ts says where, for how long and when they go.

const DAY = 24 * 60 * 60 * 1000;
/** What waits here for a survey as it is now, or null. Answers to another round, or given when names were handled another way,
 *  are not offered; where the questions have changed, those that still fit are. */
export function unsentFor(place: string, look: Look | null, now = Date.now()): Unsent | null {
  if (!place || !look) return null;
  const h = read(place);
  if (!h) return null;
  if (!look.open || h.till < now || h.round !== look.about.round || h.anonymous !== look.about.anonymous) { if (look.open || look.why !== 'paused') dropUnsent(place); return null; }
  const answers = h.form === look.form ? h.answers : Object.fromEntries(questionsOf(look.survey).flatMap((q) => { const v = cleanAnswer(q, h.answers?.[q.id]), o = h.answers?.[otherKey(q.id)]; return v === undefined ? [] : [[q.id, v] as const, ...(q.other && typeof o === 'string' ? [[otherKey(q.id), o] as const] : [])]; }));
  return Object.keys(answers ?? {}).length || h.name ? { answers: answers ?? {}, name: String(h.name ?? ''), at: String(h.at ?? ''), ...(typeof h.lang === 'string' ? { lang: h.lang } : {}) } : null;
}
/** Keeps them. False when only this page has them, so leaving it would lose them. */
export function keepUnsent(place: string, look: Look & { open: true }, u: Unsent, now = Date.now()): boolean {
  if (!place) return false;
  const h: Held = { ...u, round: look.about.round, form: look.form, anonymous: look.about.anonymous, till: now + (place.startsWith(LINK) ? LINK_DAYS : OWN_DAYS) * DAY };
  here.set(place, h);
  if (borrowed()) return false;
  try { localStorage.setItem(place, JSON.stringify(h)); return true; } catch { return false; }
}
