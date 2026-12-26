import { isLate } from '../../functions/learning/late.js';
import { dayDiff } from './days';
import type { Item, Topic } from './classes';
import { isSelfPractice } from './itemKind';

// What the class page works out from its lessons: the next lesson, topics that are all taught, and
// the dates in words. Only types and small helpers here, so it can be tested in Node.

const HOUR = 3600000;
// A lesson counts as over two hours after it starts.
export const isTaught = (i: Pick<Item, 'type' | 'schedule'>, now = Date.now()) => i.type === 'lesson' && !!i.schedule?.at && i.schedule.at < now - 2 * HOUR;

export const nextLesson = (items: Item[], now = Date.now()): Item | undefined =>
  items.filter((i) => i.type === 'lesson' && i.schedule?.at && !isTaught(i, now)).sort((a, b) => a.schedule!.at - b.schedule!.at)[0];

// What is in a class, on its card when no lesson has a time. Self-practice (and an old exam) is not a lesson, but a class
// with some isn't empty.
export function countWords(items: Pick<Item, 'type'>[]): string {
  const lessons = items.filter((i) => i.type === 'lesson').length, exams = items.filter((i) => i.type === 'exam').length, self = items.length - lessons - exams;
  if (lessons) return `${lessons} ${lessons === 1 ? 'lesson' : 'lessons'}, none planned`;
  return [self && `${self} self-practice`, exams && `${exams} ${exams === 1 ? 'exam' : 'exams'}`].filter(Boolean).join(' · ') || 'No lessons yet';
}

// How many lessons a finished topic had: every lesson in it is taught and nothing in it is still due.
// 0 when the topic isn't finished.
export function allTaught(items: Item[], now = Date.now()): number {
  const lessons = items.filter((i) => i.type === 'lesson');
  if (!lessons.length || !lessons.every((i) => isTaught(i, now))) return 0;
  return items.some((i) => i.type !== 'lesson' && i.due && !isLate(now, i.due)) ? 0 : lessons.length;
}

// The topic a new thing goes in: the latest with nothing in it yet, else the next lesson's, or the open one furthest down the list, or the latest.
// A topic learners can't see or open is taken only when there is no other.
export function topicForNew(topics: Topic[], folded: (t: Topic) => boolean, next?: string | null, empty: (t: Topic) => boolean = () => false): string | null {
  const last = [...topics].reverse(), seen = last.filter((t) => !t.hidden && !t.locked);
  return (seen.find(empty) ?? seen.find((t) => t.id === next) ?? seen.find((t) => !folded(t)) ?? seen[0] ?? last[0])?.id ?? null;
}

const day = (at: number, now: number) => {
  const d = new Date(at);
  const year = Math.abs(at - now) > 250 * 86400000; // the year only when it could be mistaken
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) }).replace(',', '');
};
export const time = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const dayAndTime = (at: number, now = Date.now()) => `${day(at, now)}, ${time(at)}`;

// The date on a row: a lesson's day, or when self-practice (or an old exam) is due.
export function dateOnRow(i: Pick<Item, 'type' | 'schedule' | 'due'>, now = Date.now()): string {
  if (i.type === 'lesson') return i.schedule?.at ? day(i.schedule.at, now) : '';
  if (!i.due) return '';
  const days = dayDiff(now, i.due);
  if (isLate(now, i.due)) return `Was due ${day(i.due, now)}`;
  return 'By ' + (days === 0 ? 'today' : days === 1 ? 'tomorrow' : days < 7 ? new Date(i.due).toLocaleDateString('en-GB', { weekday: 'long' }) : day(i.due, now));
}

// This month in numbers, at the top of Reports.
export function monthNumbers(items: Item[], now = Date.now()) {
  const from = new Date(now); from.setDate(1); from.setHours(0, 0, 0, 0);
  const next = new Date(from); next.setMonth(next.getMonth() + 1);
  return {
    taught: items.filter((i) => i.type === 'lesson' && i.schedule?.at && i.schedule.at >= from.getTime() && i.schedule.at <= now).length,
    set: items.filter((i) => (isSelfPractice(i.type) || i.type === 'exam') && i.due && i.due >= from.getTime() && i.due < next.getTime()).length,
  };
}
