import { said } from './said';
import { isLate } from '../../functions/learning/late.js';
import { dayDiff } from './days';
import type { Item, Topic } from './classes';
import { forOthers } from './lessonWork';

// What learners may see and open: a lesson is hidden, and locked, with its topic. Every place a learner meets a lesson
// asks here (Home, the lesson by its address, the class notebook); firestore.rules keeps the tasks back the same way.

/** `topics` are the ones shown to the learner: the database doesn't give them the others. */
export const inShownTopic = (topics: Topic[], i: Pick<Item, 'topicId'>) => !i.topicId || topics.some((t) => t.id === i.topicId);
/** `learnerId`: a lesson set for other learners only isn't theirs, unless they have worked in it (`begun`). */
export const shownItems = (items: Item[], topics: Topic[], learnerId?: string, begun: { itemId: string }[] = []) => items.filter((i) => !i.hidden && inShownTopic(topics, i) && (!forOthers(i, learnerId) || begun.some((a) => a.itemId === i.id)));

/** What a learner's Home offers next: what is due soonest (late work is first), then what they were doing last, then the
 *  newest they haven't started. Never work that is handed in or finished. `at`: when they last worked on it. `made`: when
 *  it was given to them. The page leaves out what is closed to them, and says first when a lesson is being taught. */
export function whatNext<T extends { due?: number | null; status: string; at: number; made: number }>(work: T[]): T | undefined {
  const open = work.filter((w) => w.status !== 'submitted' && w.status !== 'marked');
  return open.filter((w) => w.due).sort((a, b) => a.due! - b.due!)[0]
    ?? open.filter((w) => w.status === 'in-progress').sort((a, b) => b.at - a.at)[0]
    ?? open.sort((a, b) => b.made - a.made)[0];
}

/** What is said wherever a lesson is added to a class. */
export const STAYS_HIDDEN = 'The lesson stays hidden from learners until you show it or teach it live.';
export const SELF_STAYS_HIDDEN = 'The self-practice stays hidden from learners until you show it.';

export type Shut = '' | 'hidden' | 'locked';
/** What a lesson's topic, as the database gave it (null when it wouldn't), does to the lesson. */
export const shutBy = (topic: Pick<Topic, 'hidden' | 'locked'> | null | undefined): Shut => (!topic || topic.hidden ? 'hidden' : topic.locked ? 'locked' : '');

/** Why learners can't open this now, for their teacher, or nothing when they can. */
export function whyShut(i: Pick<Item, 'hidden' | 'locked' | 'topicId'>, topics: Pick<Topic, 'id' | 'hidden' | 'locked'>[]): string | undefined {
  const t = topics.find((x) => x.id === i.topicId);
  return i.hidden || t?.hidden ? 'Learners can’t see this. Show it first, then send a reminder.' : i.locked || t?.locked ? 'This is locked. Unlock it first, then send a reminder.' : undefined;
}

// The time is always said: 23:59 for the teacher can be the middle of the next morning for a learner.
export function dueText(ms: number, now = Date.now()) {
  const time = said(ms, { hour: '2-digit', minute: '2-digit' }), days = dayDiff(now, ms);
  if (days === 0) return `${isLate(now, ms) ? 'Was due' : 'Due'} today ${time}`;
  if (days === 1) return `Due tomorrow ${time}`;
  if (days < 0) return `Was due ${said(ms, { day: 'numeric', month: 'short' })}`;
  return `Due ${said(ms, { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
}
