import { DAY, schedule, type CardProgress, type Progress, type SelfOutcome } from './evidence';

// Review: one function says which cards are due, so the count on the set page, the count on the
// Review button, the cards Review opens and the times on its buttons always agree. New cards are a
// separate choice once the due cards are done. Free of browser code (test/flash-review.test.mjs).

// How many new cards one “Start new cards” offers.
export const NEW_PER_SESSION = 10;

export type ReviewPlan<C extends { id: string }> = { due: C[]; fresh: C[]; next: number | null };
// The cards due now, the cards never studied, and when the next card that isn't due yet comes back.
// With starred, only starred cards count.
export function reviewPlan<C extends { id: string }>(cards: C[], progress: Progress, opts: { starred?: boolean; now?: number } = {}): ReviewPlan<C> {
  const now = opts.now ?? Date.now();
  const pool = opts.starred ? cards.filter((c) => progress[c.id]?.star) : cards;
  const due: C[] = [], fresh: C[] = [];
  let next: number | null = null;
  for (const c of pool) {
    const p = progress[c.id];
    if (!p?.seen) fresh.push(c);
    else if (p.due <= now) due.push(c);
    else if (next === null || p.due < next) next = p.due;
  }
  return { due, fresh, next };
}
export const isDue = (p: CardProgress | undefined, now = Date.now()) => !!p?.seen && p.due <= now;

// When a card comes back, in words.
export function whenLabel(due: number, now = Date.now()): string {
  const days = Math.round((due - now) / DAY);
  if (due - now < DAY / 2) return 'today';
  if (days <= 1) return 'tomorrow';
  if (days < 7) return `in ${days} days`;
  if (days === 7) return 'in a week';
  if (days < 28) return `in ${days} days`;
  return `in ${Math.round(days / 7)} weeks`;
}

/** What a set says of the days to come: how many cards are back today, or when the next ones are. */
export const reviewSays = ({ due, next }: { due: number; next: number | null }, now = Date.now()) =>
  due ? `${due === 1 ? '1 card' : `${due} cards`} to review today.` : next ? `Your next review is ${whenLabel(next, now)}.` : '';

// The four Review buttons: what each means, and when the card would come back.
export const RATINGS: { k: Extract<SelfOutcome, 'again' | 'hard' | 'good' | 'easy'>; label: string; means: string }[] = [
  { k: 'again', label: 'Again', means: 'I didn’t know it' },
  { k: 'hard', label: 'Hard', means: 'I got it, but it took time' },
  { k: 'good', label: 'Good', means: 'I got it' },
  { k: 'easy', label: 'Easy', means: 'I knew it at once' },
];
// “Again” brings the card back in this review; the others say the day it comes back.
export function comesBack(p: CardProgress | undefined, rating: SelfOutcome, now = Date.now()): string {
  if (rating === 'again') return 'later in this review';
  const s = schedule(p?.box ?? 0, { out: rating }, now, p?.due ?? 0, p?.up);
  return whenLabel(s.due, now);
}
