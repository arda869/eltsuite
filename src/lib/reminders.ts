import { dayName, startOfDay, time } from './days';

// Reminding the learners who haven't started: who has been reminded about one thing, and when. Plain, so it is tested in Node.

/** An announcement that is a reminder. `deck`: what it is about (see announce.ts). */
export type SentReminder = { deck?: string; to: 'all' | string[]; sendAt: number };
/** What a reminder about a class's lesson, self-practice or flashcard set is about. */
export const aboutItem = (itemId: string) => `i_${itemId}`;

export function remindedOf(sent: SentReminder[], about: string, people: { id: string }[], now: number) {
  const mine = sent.filter((a) => a.deck === about && a.to.length > 0);
  const at = (id: string) => Math.max(0, ...mine.filter((a) => a.to === 'all' || a.to.includes(id)).map((a) => a.sendAt));
  // One that waits for the class's times counts as today's: it is on its way.
  const today = new Set(people.filter((p) => at(p.id) >= startOfDay(now)).map((p) => p.id));
  return { last: Math.max(0, ...mine.map((a) => a.sendAt)), today, ready: people.filter((p) => !today.has(p.id)) };
}

const mid = (t: number, now: number) => `${dayName(t, now).replace(/^(To|Yes)/, (x) => x.toLowerCase())}, ${time(t)}`;
/** “Last reminder: today, 10:42”. */
export const lastSays = (last: number, now: number) => (last > now ? `Reminder goes ${mid(last, now)}` : `Last reminder: ${mid(last, now)}`);
export const remindSays = (n: number) => (n === 1 ? 'Remind the one who hasn’t started' : `Remind the ${n} who haven’t started`);
export const whenReaches = (at: number, now: number) => mid(at, now);

/** The words learners get. The day is written out: a reminder may be read a day later. */
export function reminderText(title: string, due: number | null | undefined, now: number) {
  const day = due ? new Date(due).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  return `“${title}” is waiting for you.${due ? ` It ${due < now ? 'was' : 'is'} due on ${day}.` : ''} Open it from your class page.`;
}
