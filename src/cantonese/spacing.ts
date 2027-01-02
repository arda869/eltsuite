import { SAID_DAYS } from '../../functions/cantonese/levels.js';
import { applyAttempt, blank, DAY, GAP_DAYS, type Attempt, type CardProgress, type Progress } from '../flash/evidence';
import { localDay } from '../lib/days';

// How a phrase comes back: the Flashcards app's own spacing (evidence.ts), kept apart for saying it, hearing it and reading
// its characters. Saying has one rule more: it goes no further than three days until the phrase was said well, into the
// microphone, on two different days. Free of browser code (test/cantonese/plan.test.mjs).

export type SayProgress = CardProgress & { /** The last days on which a recording of it came through. */ said?: string[] };
export type Known = { say: Progress; hear: Progress; read: Progress };
export type Side = keyof Known;
const MOST = 2;

/** A recording that came through: its day is kept. */
export const saidWell = (p: SayProgress | undefined, now = Date.now()): SayProgress => { const day = localDay(now), was = p?.said ?? []; return { ...blank(), ...p, said: was.includes(day) ? was : [...was, day].slice(-3) }; };
/** One answer. missed: it was known, but something in the recording wasn't right, so it comes back tomorrow. */
export function after(side: Side, was: SayProgress | undefined, a: Attempt, { missed = false, now = Date.now() } = {}): SayProgress {
  const next: SayProgress = applyAttempt(was, missed && a.out === 'good' ? { ...a, out: 'hard' } : a, now);
  if (side !== 'say' || (next.said?.length ?? 0) >= SAID_DAYS || next.box <= MOST) return next;
  return { ...next, box: MOST, due: Math.min(next.due, now + GAP_DAYS[MOST] * DAY) };
}
