// Find a time together: a Calendar question in slots mode where two learners each have
// their own week and agree one free time. Pure logic, shared by the editor, the learner view,
// print, pasted text, import and the server (bundled into the communicative engine).
// A slot is "day@HH:MM": Monday (or the first column) is day 0, with no time zone conversion.
// The two weeks stay with the teacher's content; each learner only ever receives their own.
import { calDays, calTimes, pad, timeLabel, type CalAttrs } from './calendar';

export type PairRole = 'A' | 'B';
export type PairFree = { A: string[]; B: string[] };
export type PairOffer = { by: PairRole; slot: string };
export type PairState = { revision: number; offer: PairOffer | null; confirmed: PairRole[]; done: boolean; agreed: string };
export type PairAction = { action: 'offer' | 'confirm'; revision: number; slot: string };
/** What one learner's device receives: their own week, never their partner's. */
export type PairView = {
  role: PairRole; partner: string; free: string[]; offer: PairOffer | null; revision: number;
  confirmed: PairRole[]; done: boolean; agreed: string;
  grid: { view: CalAttrs['view']; start: string; days: number; weekday: number; from: number; to: number; step: number };
};

export const PAIR_STALE = 'The suggested time has changed. Check the new time.';
export const ROLES: PairRole[] = ['A', 'B'];

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
/** True for a Calendar question set up as Find a time together. */
export const isPair = (a: Record<string, unknown> | CalAttrs | undefined): boolean => !!a && a.mode === 'slots' && !!a.pair && typeof a.pair === 'object' && (a.pair as { off?: boolean }).off !== true;
/** The two weeks, as the teacher set them (empty in learners' copies). */
export function pairFree(a: Record<string, unknown> | CalAttrs | undefined): PairFree {
  const p = (a?.pair ?? {}) as { free?: Partial<PairFree> };
  return { A: strings(p.free?.A), B: strings(p.free?.B) };
}
export const slotId = (day: number, time: string) => `${day}@${time}`;
export function parseSlot(id: string): { day: number; time: string } | null {
  const m = /^(\d{1,2})@(\d{2}:\d{2})$/.exec(id);
  return m ? { day: Number(m[1]), time: m[2] } : null;
}
/** Every time on the grid, in order. */
export const pairSlots = (a: CalAttrs): string[] => a.view === 'month' ? [] : calDays(a).flatMap((_, d) => calTimes(a).map(t => slotId(d, t)));
export const pairShared = (free: PairFree): string[] => free.A.filter(x => free.B.includes(x));
export const pairGrid = (a: CalAttrs): PairView['grid'] => ({ view: a.view, start: a.start, days: a.days, weekday: a.weekday, from: a.from, to: a.to, step: a.step === 30 ? 30 : 60 });

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** What stops the pair from working. The teacher sees these before saving and before learners start. */
export function pairIssues(a: CalAttrs, free: PairFree = pairFree(a)): string[] {
  if (a.view === 'month') return ['Use a day or week view for Find a time together.'];
  const slots = new Set(pairSlots(a));
  const out: string[] = [];
  for (const role of ROLES) {
    const list = free[role];
    if (list.some(x => !slots.has(x))) out.push(`Learner ${role}’s week has a free time outside the calendar. Choose the free times again.`);
    else if (new Set(list).size !== list.length) out.push(`Learner ${role}’s week lists a free time twice. Choose the free times again.`);
  }
  if (out.length) return out;
  const shared = pairShared(free).length;
  if (shared === 0) return ['There is no time when both learners are free. Change one of the weeks.'];
  if (shared > 1) return [`There are ${NUMBERS[shared] ?? shared} possible times. Leave one time free for both learners.`];
  return [];
}

/** "Wednesday, 4 pm to 5 pm": the day and the start and end of one step. */
export function pairSlotLabel(a: Pick<CalAttrs, 'view' | 'start' | 'days' | 'weekday' | 'from' | 'to' | 'step'> & Partial<CalAttrs>, id: string): string {
  const s = parseSlot(id);
  if (!s) return '';
  const [h, m] = s.time.split(':').map(Number);
  const end = h * 60 + m + (a.step === 30 ? 30 : 60);
  const day = calDays(a as CalAttrs)[s.day]?.label ?? `Day ${s.day + 1}`;
  return `${day}, ${timeLabel(s.time)} to ${end >= 1440 ? 'midnight' : timeLabel(`${pad(Math.floor(end / 60))}:${pad(end % 60)}`)}`;
}
export const pairLength = (step: number) => (step === 30 ? 'half an hour' : 'an hour');

export const newPairState = (): PairState => ({ revision: 0, offer: null, confirmed: [], done: false, agreed: '' });
export function pairState(v: unknown): PairState {
  const s = (v && typeof v === 'object' ? v : {}) as Partial<PairState>;
  const offer = s.offer && (s.offer.by === 'A' || s.offer.by === 'B') && typeof s.offer.slot === 'string' ? { by: s.offer.by, slot: s.offer.slot } : null;
  return { revision: Number.isInteger(s.revision) ? Number(s.revision) : 0, offer, confirmed: strings(s.confirmed).filter((r): r is PairRole => r === 'A' || r === 'B'), done: s.done === true, agreed: typeof s.agreed === 'string' ? s.agreed : '' };
}

/**
 * One learner's step: suggest a time (only one of their own free times) or confirm the time
 * suggested. A new suggestion clears earlier confirmations. Both must confirm the same time.
 * Throws with a message for the learner when the step can't be taken.
 */
export function pairStep(state: PairState, free: PairFree, role: PairRole, step: PairAction): PairState {
  if (role !== 'A' && role !== 'B') throw new Error('This task isn’t available to you.');
  const s = pairState(state);
  if (step.action === 'confirm' && s.offer?.slot === step.slot && s.confirmed.includes(role) && step.revision === s.revision) return s;
  if (s.done) throw new Error('You’ve already agreed a time.');
  if (step.revision !== s.revision) throw new Error(PAIR_STALE);
  if (step.action === 'offer') {
    if (!free[role].includes(step.slot)) throw new Error('Choose a time when you’re free.');
    return { ...s, offer: { by: role, slot: step.slot }, confirmed: [], revision: s.revision + 1 };
  }
  if (step.action === 'confirm') {
    if (!s.offer || s.offer.slot !== step.slot) throw new Error(PAIR_STALE);
    if (!free[role].includes(step.slot)) throw new Error('You’re busy then. Suggest another time.');
    const confirmed = [...s.confirmed, role];
    const done = ROLES.every(r => confirmed.includes(r));
    return { ...s, confirmed, done, agreed: done ? step.slot : '' };
  }
  throw new Error('Choose a time, then try again.');
}

export function pairView(a: CalAttrs, free: PairFree, state: PairState, role: PairRole, partner: string): PairView {
  const s = pairState(state);
  return { role, partner, free: [...free[role]], offer: s.offer, revision: s.revision, confirmed: [...s.confirmed], done: s.done, agreed: s.agreed, grid: pairGrid(a) };
}

/** A short fingerprint of the grid and both weeks: a change starts a new agreement. */
export function pairSignature(a: CalAttrs, free: PairFree): string {
  const text = JSON.stringify([pairGrid(a), free.A, free.B]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
