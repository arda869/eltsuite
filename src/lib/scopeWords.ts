import { dayAndTime, time } from './days';
import { repeatOf } from './repeat';
import { occurrences, partsOf, timesOver, zoneOf, type Occurrence, type Session, type Undo } from './sessions';
import { wallOf } from './tz';

// What each choice covers when a repeating session is moved, changed, cancelled or removed: which days and how many.
// Plain words, apart from the window (Pop.tsx), so they can be tested.

export type Verb = 'Remove' | 'Move' | 'Change' | 'Cancel';
const FAR = 9e15, WEEK = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const and = (w: string[]) => (w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`);
const dayIn = (o: Pick<Occurrence, 's' | 'start'>) => { const w = wallOf(o.start, zoneOf(o.s)); return new Date(Date.UTC(w.y, w.mo - 1, w.d)).getUTCDay(); };
const daysOf = (l: Occurrence[]) => [...new Set(l.map(dayIn))].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
const endless = (list: Session[]) => list.some((s) => repeatOf(s)?.end === 'never');

/** What to say under “This one and the ones after” and “Every time”. `to`: where it was dragged, and its new length. */
export function scopeWords(verb: Verb, o: Occurrence, day: string, list: Session[], to?: { start: number; mins: number }, now = Date.now()): { later: string; all: string } {
  const { s } = o, thing = s.kind === 'meeting' ? 'meeting' : 'lesson', done = s.kind === 'meeting' ? 'held' : 'taught';
  const many = (n: number) => `${n} ${thing}${n === 1 ? '' : 's'}`, every = occurrences([s], 0, FAR), rest = every.filter((x) => x.week >= o.week), one = dayIn(o);
  const weekly = repeatOf(s)?.freq === 'week', days = (l: Occurrence[]) => { const d = daysOf(l); return weekly && d.length > 1 ? `, on ${and(d.map((x) => WEEK[x]))}` : ''; };
  const count = (l: Occurrence[], parts = [s]) => (endless(parts) ? `every ${thing}` : many(l.length));
  const also = (n: number) => (n ? ` This also ${verb.toLowerCase()}s the ${n === 1 ? thing : many(n)} already ${done}.` : '');
  const others = daysOf(every).filter((d) => d !== one);
  // Dragged, in a week of several days: only that day goes.
  if (to && weekly && others.length) {
    const next = dayIn({ s, start: to.start }), stay = ` ${and(others.map((d) => WEEK[d]))} stay as they are.`, mine = (l: Occurrence[]) => l.filter((x) => dayIn(x) === one);
    const how = next !== one ? `become ${WEEK[next]}${time(to.start) === time(o.start) ? '' : ` at ${time(to.start)}`}` : to.start !== o.start ? `start at ${time(to.start)}` : `are ${to.mins} minutes`;
    return { later: `From ${day} on, ${WEEK[one]} ${how}: ${count(mine(rest))}.${stay}`, all: `All ${WEEK[one]} ${how}: ${count(mine(every))}.${stay}${also(mine(every).filter((x) => x.end <= now).length)}` };
  }
  const later = `From ${day} on: ${count(rest)}${days(rest)}. The ones before stay.${also(rest.filter((x) => x.end <= now).length)}`;
  if (verb !== 'Remove') return { later, all: `${endless([s]) ? `Every ${thing}` : `All ${many(every.length)}`}${days(every)}.${also(timesOver(s, 0, now))}` };
  const parts = partsOf(s, list), coming = occurrences(parts, now, FAR).filter((x) => x.start > now), over = occurrences(parts, 0, now).length > 0;
  if (!coming.length) return { later, all: `The ${many(every.length)} already ${done}.` };
  const on = daysOf(coming);
  return { later, all: `${endless(parts) ? `Every ${thing} still to come` : coming.length === 1 ? `The one ${thing} still to come` : `All ${many(coming.length)} still to come`}${weekly ? `, on ${and(on.map((d) => WEEK[d]))}` : ''}.${over ? ` The ones you’ve ${done} stay.` : ''}` };
}

/** The planned lessons that lost their date or have another one now, for the message after a change; nothing when there are none. */
export function datedText(undo: Undo | undefined): string {
  const list = undo?.dated ?? [], gone = list.filter((d) => d.at === null), moved = list.filter((d) => d.at !== null), names = (l: typeof list) => and(l.map((d) => `“${d.title}”`));
  if (!list.length) return '';
  const none = !gone.length ? '' : gone.length > 3 ? `${gone.length} planned lessons have no date now.` : `${names(gone)} ${gone.length === 1 ? 'has' : 'have'} no date now.`;
  const other = !moved.length ? '' : moved.length > 2 ? `${moved.length} planned lessons have new dates.` : `${moved.map((d, i) => `“${d.title}” ${i ? 'on' : 'is now on'} ${dayAndTime(d.at!)}`).join(', ')}.`;
  return ` ${[none, other].filter(Boolean).join(' ')}`;
}
