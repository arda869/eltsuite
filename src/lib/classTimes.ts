import { timeAt, type Repeat } from './repeat';
import type { Session } from './sessions';
import { fromFields, toFields } from './tz';

// The days and times a class meets, as the window that makes a class and its settings ask for them: one start and length
// for every day, or one for each. In the calendar they are ordinary repeating sessions, one series for each time of day.

export type Slot = { time: string; mins: number };
export type ClassTimes = Slot & {
  days: number[]; // 0 Sunday … 6 Saturday; none: no times
  each: Record<number, Slot> | null; // a time of its own for each day
  online: boolean;
  place: string;
};
export type Series = { start: number; mins: number; tz: string; repeat: Repeat };

const order = (d: number) => (d + 6) % 7; // a week begins on its Monday
export const inWeek = (days: number[]) => [...days].sort((a, b) => order(a) - order(b));
export const slotOf = (t: ClassTimes, day: number): Slot => t.each?.[day] ?? { time: t.time, mins: t.mins };
/** Every chosen day has a time. */
export const hasTimes = (t: ClassTimes) => t.days.every((d) => !!slotOf(t, d).time);
/** A day goes in or out. A new one starts with the time the others have. */
export function pickDay(t: ClassTimes, day: number): ClassTimes {
  if (t.days.includes(day)) {
    const days = t.days.filter((d) => d !== day);
    return { ...t, days, ...(days.length < 2 && t.each ? { ...slotOf(t, days[0]), each: null } : {}) };
  }
  const like = t.each ? slotOf(t, inWeek(t.days)[0]) : null;
  return { ...t, days: inWeek([...t.days, day]), each: like ? { ...t.each, [day]: like } : null };
}
/** One time for every day, or one for each. */
export const split = (t: ClassTimes): ClassTimes => (t.each ? { ...t, ...slotOf(t, inWeek(t.days)[0]), each: null } : { ...t, each: Object.fromEntries(t.days.map((d) => [d, slotOf(t, d)])) });

/** The series to put in the calendar, soonest first. `from`: the first day, or none for now on; `until`: the last day, or
 *  none. A series whose days all come after the last day isn't there. */
export function seriesOf(t: ClassTimes, { from = '', until = '', tz, now = Date.now() }: { from?: string; until?: string; tz: string; now?: number }): Series[] {
  const slots = new Map<string, { slot: Slot; days: number[] }>();
  for (const day of inWeek(t.days)) {
    const slot = slotOf(t, day), key = `${slot.time} ${slot.mins}`, had = slots.get(key);
    if (!slot.time) continue;
    if (had) had.days.push(day); else slots.set(key, { slot, days: [day] });
  }
  const out: Series[] = [];
  for (const { slot, days } of slots.values()) {
    const repeat: Repeat = { freq: 'week', every: 1, days: [...days].sort((a, b) => a - b), ...(until ? { end: 'until', until } : { end: 'never' }) };
    const first = (day: string, i = 0) => timeAt({ start: fromFields(day, slot.time, tz), repeat }, tz, i);
    // eachTime counts from the day it starts on, so the start is the first of the chosen days.
    const today = toFields(now, tz).date;
    let start = first(from || today);
    if (!from && start !== null && start < now) start = first(today, 1);
    if (start !== null) out.push({ start, mins: slot.mins, tz, repeat });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** What is saved for them: what the calendar's own form saves for a class. */
export const sessionsFor = (series: Series[], c: { id: string; name: string }, by: { uid: string; name: string }, t: Pick<ClassTimes, 'online' | 'place'>, videos: Session['video'][] = []): Omit<Session, 'id'>[] =>
  series.map((s, i) => ({ ...s, owner: by.uid, ownerName: by.name, kind: 'class', title: c.name, classId: c.id, itemId: null, weeks: 1, skip: [], online: t.online, video: (t.online && videos[i]) || null, ...(!t.online && t.place.trim() ? { place: t.place.trim() } : {}), attendees: [], names: {}, live: null, at: Date.now() }));

/** What a new class starts with: the length, and online or in person, of the last one made on this device. Never its days,
 *  its time or its room: those are this class's own. */
const KEY = 'll.ttb.times';
export function startTimes(): ClassTimes {
  let had: Partial<ClassTimes> = {};
  try { had = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ClassTimes>; } catch { /* private window */ }
  return { days: [], time: '', mins: typeof had.mins === 'number' && had.mins > 0 ? had.mins : 60, each: null, online: had.online !== false, place: '' };
}
export function keepTimes(t: ClassTimes) {
  const { mins } = slotOf(t, inWeek(t.days)[0]);
  try { localStorage.setItem(KEY, JSON.stringify({ mins, online: t.online })); } catch { /* private window */ }
}
