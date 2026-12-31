import { known, rightTwice, statusOf, strengthOf, type CardProgress, type Progress } from './evidence';

// What a class's flashcard records say, for the teacher: who is done (by the rule the teacher
// chose), how long each learner practised, how well the class knows each word, and which phrases
// are hardest. Free of browser code, so test/flash-class.test.mjs can check it.

// What counts as done for a set given to a class. The teacher chooses: opening it, every card right
// twice in a row (saved as `known`; it can be done in one sitting, and is not what makes a card known),
// or a score in Test.
export type DoneRule = { k: 'opened' } | { k: 'known' } | { k: 'test'; pct: number };
export const DEFAULT_DONE: DoneRule = { k: 'known' };
export const TEST_PCTS = [60, 70, 80, 90, 100];
export const GOAL_MAX = 140;
// A saved rule as it can be used: an unknown rule, or a Test score where Test isn't offered, is
// “every card right twice”, as sets were before the teacher could choose.
export function cleanDone(d: unknown, testOffered = true): DoneRule {
  const r = d as Partial<DoneRule & { pct: number }> | null | undefined;
  if (r?.k === 'opened') return { k: 'opened' };
  if (r?.k === 'test' && testOffered) return { k: 'test', pct: Math.max(1, Math.min(100, Math.round(Number(r.pct) || 80))) };
  return { k: 'known' };
}
// A Test score counts when the test asked about enough of the set: every card, or ten of them.
export const testNeeds = (cards: number) => Math.min(cards, 10);

// A learner's Test scores on a set: the best one that counted, the latest, how many cards the latest
// asked about, and when.
export type TestScore = { best: number; last: number; n: number; at: number };
// One learner's record on a deck, as it is saved (classes/{class}/deckProgress).
// A set that was only opened has no `cards` yet.
export type LearnerRecord = { cards?: Progress; firstAt?: number; lastAt?: number; time?: number; test?: TestScore | null };

// A finished test, added to the scores kept: its score as a percentage, and how many of the set's
// cards it asked about. A test on too few of the cards is kept as the latest score but can't be the
// best: three easy questions don't finish a set of twenty.
export function withTest(was: TestScore | null | undefined, pct: number, asked: number, cards: number, now = Date.now()): TestScore {
  const score = Math.max(0, Math.min(100, Math.round(pct) || 0));
  const counts = asked > 0 && asked >= testNeeds(cards);
  return { best: Math.max(was?.best ?? 0, counts ? score : 0), last: score, n: asked, at: now };
}
// Two copies of the scores (this device and the saved record): the best of both, and the later test.
export function mergeTest(a: TestScore | null | undefined, b: TestScore | null | undefined): TestScore | null {
  if (!a || !b) return a ?? b ?? null;
  const later = (a.at ?? 0) >= (b.at ?? 0) ? a : b;
  return { ...later, best: Math.max(a.best ?? 0, b.best ?? 0) };
}

// Practice time is the time a way of studying is in use: the gaps between one tap or key and the
// next. A gap of more than two minutes isn't counted, so a phone left open adds nothing.
export const IDLE_MS = 120_000;
export const practised = (last: number, now: number) => (now > last && now - last <= IDLE_MS ? now - last : 0);

export const doneLabel = (r: DoneRule): string => (r.k === 'opened' ? 'opened it' : r.k === 'test' ? `${r.pct}% or more in Test` : 'every card right twice');
export const doneChoice = (r: DoneRule): string => (r.k === 'opened' ? 'Opened it' : r.k === 'test' ? `A Test score of ${r.pct}%` : 'Every card right twice');

export function isDone(rule: DoneRule, rec: LearnerRecord | null | undefined, ids: string[]): boolean {
  if (!rec) return false;
  if (rule.k === 'opened') return true;
  if (rule.k === 'test') return (rec.test?.best ?? -1) >= rule.pct;
  return ids.length > 0 && ids.every((id) => rightTwice(rec.cards?.[id]));
}
export type LearnerStatus = 'not started' | 'started' | 'done';
export const learnerStatus = (rule: DoneRule, rec: LearnerRecord | null | undefined, ids: string[]): LearnerStatus => (!rec ? 'not started' : isDone(rule, rec, ids) ? 'done' : 'started');
export const STATUS_LABEL: Record<LearnerStatus, string> = { 'not started': 'Not started', started: 'Started', done: 'Done' };

// What is left, in words a B1 learner can read.
export function leftToDo(rule: DoneRule, rec: LearnerRecord | null | undefined, ids: string[]): string {
  if (isDone(rule, rec, ids)) return 'You’ve finished this set.';
  if (rule.k === 'test') {
    const best = rec?.test?.best;
    return `To finish, get ${rule.pct}% or more in Test.${typeof best === 'number' ? ` Your best is ${best}%.` : ''}`;
  }
  const left = ids.filter((id) => !rightTwice(rec?.cards?.[id])).length;
  return `To finish, answer each card right twice. ${left === 1 ? '1 card' : `${left} cards`} to go.`;
}

// Practice time in words: “18 min”, “1 h 5 min”, “Under a minute”.
export function timeLabel(ms: number | undefined): string {
  if (!ms || ms < 0) return 'None yet';
  const m = Math.round(ms / 60000);
  if (m < 1) return 'Under a minute';
  return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}
// The class's average practice time, over the learners who have started.
export const averageTime = (records: Pick<LearnerRecord, 'time'>[]) => (records.length ? records.reduce((n, r) => n + Math.max(0, r.time ?? 0), 0) / records.length : 0);

// ------------------------------------------------------------------ each word in the class

// Did this learner answer the card, and did they miss it? One learner counts once however many
// times they answered: by their first answer, so later practice doesn't change who missed it.
// A race or a game is play, and a learner's own “I know it” is not an answer: neither counts.
export function firstAnswer(p: CardProgress | undefined): 'missed' | 'right' | null {
  if (!p) return null;
  if (p.ev?.first) return p.ev.first === 'right' ? 'right' : 'missed';
  // Earlier progress: how each answer was given isn't known, only that some were wrong.
  const was = p.was ?? (!p.ev ? p : null);
  if (was && was.right + was.wrong > 0) return was.wrong > 0 ? 'missed' : 'right';
  return null;
}

export type WordStat = { id: string; tried: number; missed: number; known: number; started: number; average: number };
// For each card: how many learners tried it and how many of them missed it, how many know it, and
// the class average (how well the learners who have started know it, from 0 to 1).
export function wordStats(records: LearnerRecord[], ids: string[]): WordStat[] {
  return ids.map((id) => {
    let tried = 0, missed = 0, k = 0, sum = 0;
    for (const r of records) {
      const p = r.cards?.[id];
      const first = firstAnswer(p);
      if (first) tried++;
      if (first === 'missed') missed++;
      if (known(p)) k++;
      sum += strengthOf(p);
    }
    return { id, tried, missed, known: k, started: records.length, average: records.length ? sum / records.length : 0 };
  });
}
// The hardest phrases: the ones most learners missed, then the larger share of those who tried.
// Learners count, not answers: one learner who missed a phrase six times is one learner.
export function hardestWords(stats: WordStat[], n = 5): WordStat[] {
  return stats.filter((s) => s.missed > 0).sort((a, b) => b.missed - a.missed || b.missed / b.tried - a.missed / a.tried).slice(0, n);
}
// “learners who missed / learners who tried”, in words and as the short form beside a phrase.
export const missedLabel = (s: Pick<WordStat, 'missed' | 'tried'>) => `${s.missed} of ${s.tried} ${s.tried === 1 ? 'learner' : 'learners'} missed it`;
export const missedShort = (s: Pick<WordStat, 'missed' | 'tried'>) => `${s.missed} of ${s.tried} missed`;

// The cards behind a count on a learner's own page.
export type Bucket = 'known' | 'learning' | 'new';
export const BUCKET_LABEL: Record<Bucket, string> = { known: 'Known', learning: 'Still learning', new: 'Not started' };
export const inBucket = <C extends { id: string }>(cards: C[], progress: Progress, b: Bucket): C[] => cards.filter((c) => statusOf(progress[c.id]) === b);
