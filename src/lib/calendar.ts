// Calendar elements: the data, the dates and times, and how answers are checked.
// Pure logic, shared by the editor, the learner view, print, pasted text and the answer key.
// No React or Firebase here: the communicative engine and the server bundle the question code.
import { normalise } from './questions';

const newId = () => Math.random().toString(36).slice(2, 10);

export type CalView = 'day' | 'week' | 'month';
export type CalMode = 'read' | 'slots' | 'create';
export type CalSlot = {
  id: string; day: number; time: string; end?: string; text: string;
  blank?: boolean; // learners fill it in
  locked?: boolean; // an event learners can't change (events are locked unless the teacher unlocks them)
  options?: string[]; // choose from a list
  answers?: string[]; // teacher only: every answer that counts as right
  example?: boolean; // a blank shown already answered, as a model
};
export type CalExpect = { id: string; at: { day: number; time: string }[]; answers: string[] };
export type CalAttrs = {
  id: string; title: string; view: CalView; start: string; days: number; weekday: number;
  from: number; to: number; step: number; mode: CalMode; shared: boolean; review: boolean;
  slots: CalSlot[]; expect: CalExpect[]; feedback?: string; hint?: string; noCorrectAnswer?: boolean;
  // Find a time together (slots mode): each learner's free times. Learners' copies keep an empty marker.
  pair?: { free?: { A?: string[]; B?: string[] }; off?: boolean } | null; // off: set aside while another mode is chosen
};
export type CalEvent = { id: string; day: number; time: string; text: string };
export type CalResponse = { cal: { s: Record<string, string>; e: CalEvent[]; a?: string } }; // a: the time a pair agreed
export type CalKey = { kind: 'calendar'; slots: Record<string, string[]>; expect: CalExpect[]; review: boolean; examples?: Record<string, { text: string; answers: string[] }>; pair?: boolean;
  off?: string[]; // blanks and agreed times that aren't on the calendar now: kept for the teacher, never marked
};

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const newCalendar = (): { type: string; attrs: CalAttrs } => ({
  type: 'calendar',
  attrs: { id: newId(), title: '', view: 'week', start: '', days: 5, weekday: 0, from: 9, to: 17, step: 60, mode: 'read', shared: false, review: false, slots: [], expect: [] },
});

export const calAttrs = (a: Record<string, unknown> | undefined): CalAttrs => ({
  ...newCalendar().attrs, ...(a ?? {}),
  slots: Array.isArray(a?.slots) ? (a!.slots as CalSlot[]) : [], expect: Array.isArray(a?.expect) ? (a!.expect as CalExpect[]) : [],
} as CalAttrs);

export const pad = (n: number) => String(n).padStart(2, '0');
const parseDate = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; };
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const weekdayOf = (d: Date) => (d.getUTCDay() + 6) % 7; // Monday 0

/** The columns (or month cells) of the calendar, with their labels. */
export function calDays(a: CalAttrs): { label: string; short: string; date?: Date; outside?: boolean }[] {
  const start = parseDate(a.start);
  if (a.view === 'month') {
    if (start) {
      const first = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
      const gridStart = addDays(first, -weekdayOf(first));
      return Array.from({ length: 42 }, (_, i) => { const d = addDays(gridStart, i); return { label: `${WEEKDAYS[weekdayOf(d)]} ${d.getUTCDate()}`, short: String(d.getUTCDate()), date: d, outside: d.getUTCMonth() !== first.getUTCMonth() }; });
    }
    return Array.from({ length: 35 }, (_, i) => ({ label: `Week ${Math.floor(i / 7) + 1}, ${WEEKDAYS[i % 7]}`, short: String(i + 1) }));
  }
  const count = a.view === 'day' ? 1 : Math.max(1, Math.min(7, a.days || 5));
  return Array.from({ length: count }, (_, i) => {
    if (start) { const d = addDays(start, i); return { label: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }), short: d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }), date: d }; }
    const w = a.view === 'day' ? (a.weekday || 0) % 7 : i % 7;
    return { label: WEEKDAYS[w], short: SHORT[w] };
  });
}
export function calTimes(a: CalAttrs): string[] {
  if (a.view === 'month') return [''];
  const step = a.step === 30 ? 30 : 60;
  const out: string[] = [];
  for (let m = Math.max(0, a.from) * 60; m < Math.min(24, Math.max(a.from + 1, a.to)) * 60; m += step) out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  return out;
}
/** "10:00" → "10 am", "14:30" → "2.30 pm": how a British timetable writes it. */
export const timeLabel = (t: string) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); const hh = h % 12 || 12; return `${hh}${m ? '.' + pad(m) : ''} ${h < 12 ? 'am' : 'pm'}`; };
export const slotLabel = (a: CalAttrs, day: number, time: string) => { const d = calDays(a)[day]; return [d?.label ?? `Day ${day + 1}`, timeLabel(time)].filter(Boolean).join(', '); };

/** Whether a time is on the calendar: a change of hours, days or view can leave some off it. A month has no hours, so
 * its days show everything on them (`exact`: the hour counts too, as when learners must add an event there). */
export const onCalendar = (a: CalAttrs, at: { day: number; time: string }, exact = false) =>
  at.day >= 0 && at.day < calDays(a).length && ((a.view === 'month' && !exact) || calTimes(a).includes(at.time));
/** Whether an event or blank is in a cell of the calendar. */
export const inCell = (s: { day: number; time: string }, c: { day: number; time: string }) => s.day === c.day && (!c.time || s.time === c.time);
/** What a calendar to read shows. A blank left from when learners filled it in shows its answer: there is nothing to fill in. */
export const calShown = (a: CalAttrs): CalAttrs => (a.mode !== 'read' ? a : { ...a, slots: a.slots.map((s) => (s.blank ? { ...s, blank: false, example: false, text: (s.answers ?? []).find((x) => x.trim()) ?? s.text } : s)) });
/** The answers of a calendar question, for the key on screen and on paper. */
export function calKeyOf(a: CalAttrs): CalKey {
  const off = [...a.slots.filter((s) => s.blank && !s.example && !onCalendar(a, s)).map((s) => s.id), ...a.expect.filter((x) => x.at.length && !x.at.some((at) => onCalendar(a, at, true))).map((x) => x.id)];
  return { kind: 'calendar', slots: Object.fromEntries(a.slots.filter((x) => x.blank && !x.example).map((x) => [x.id, (x.answers ?? []).filter((v) => v.trim())])), expect: a.expect, review: !!a.review, ...(off.length ? { off } : {}) };
}

export const calResponse = (r: unknown): CalResponse['cal'] => {
  const v = r && typeof r === 'object' && !Array.isArray(r) ? (r as Partial<CalResponse>).cal : undefined;
  return { s: v?.s && typeof v.s === 'object' ? v.s : {}, e: Array.isArray(v?.e) ? v!.e : [], ...(typeof v?.a === 'string' && v.a ? { a: v.a } : {}) };
};
export const calAnswered = (r: unknown) => { const v = calResponse(r); return Object.values(v.s).some(x => String(x ?? '').trim()) || v.e.some(e => e.text.trim()) || !!v.a; };

/** Scoring: one point for each blank with a known answer, and for each agreed event in create mode. */
export function scoreCalendar(k: CalKey, r: unknown): { got: number; max: number } {
  if (k.review) return { got: 0, max: 0 };
  const v = calResponse(r);
  // Find a time together: one point when both learners have confirmed the same free time.
  // The server checks the agreement itself; the answer only carries what it recorded.
  if (k.pair) return { got: v.a ? 1 : 0, max: 1 };
  let got = 0, max = 0;
  const off = new Set(k.off ?? []);
  for (const [id, answers] of Object.entries(k.slots)) {
    if (off.has(id)) continue;
    const valid = answers.filter(x => x.trim());
    if (!valid.length) continue;
    max++;
    const given = normalise(String(v.s[id] ?? ''));
    if (given && valid.some(x => normalise(x) === given)) got++;
  }
  for (const ex of k.expect) {
    if (!ex.at.length || off.has(ex.id)) continue;
    max++;
    const hit = v.e.some(e => ex.at.some(at => at.day === e.day && at.time === e.time) && (!ex.answers.some(x => x.trim()) || ex.answers.some(x => normalise(x) === normalise(e.text))));
    if (hit) got++;
  }
  return { got, max };
}
/** For the answer key and the live panel. */
export function calendarKeyText(a: CalAttrs, k: CalKey): string {
  const off = new Set(k.off ?? []);
  const parts = Object.entries(k.slots).filter(([id, v]) => !off.has(id) && v.some(x => x.trim())).map(([id, v]) => { const s = a.slots.find(x => x.id === id); return `${s ? slotLabel(a, s.day, s.time) : 'Slot'}: ${v.filter(x => x.trim()).join(' / ')}`; });
  for (const ex of k.expect) if (!off.has(ex.id)) parts.push(`${ex.at.filter(at => onCalendar(a, at, true)).map(at => slotLabel(a, at.day, at.time)).join(' or ')}${ex.answers.some(x => x.trim()) ? `: ${ex.answers.filter(x => x.trim()).join(' / ')}` : ''}`);
  if (k.pair) return '';
  return k.review ? 'No fixed answer: read what learners agree.' : parts.join('; ');
}
export function calendarResponseText(a: CalAttrs, r: unknown): string {
  const v = calResponse(r);
  if (v.a) { const [d, t] = v.a.split('@'); return `Agreed: ${slotLabel(a, Number(d), t ?? '')}`; }
  return [...Object.entries(v.s).filter(([, x]) => String(x).trim()).map(([, x]) => String(x)), ...v.e.filter(e => e.text.trim()).map(e => `${slotLabel(a, e.day, e.time)}: ${e.text}`)].join('; ');
}

