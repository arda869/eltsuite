// The clock: an analogue clock in a task. It shows a time, or learners set the hands.
// Pure logic, shared by the editor, the learner view, print, pasted text and the answer key.
// No React or Firebase here: the server bundles the question code (functions/learning/question-core.js).

export type ClockMode = 'show' | 'set';
export type ClockAttrs = {
  id: string;
  mode: ClockMode;
  time: string; // the time the clock shows ("7:30"); in "set" mode, where the hands start
  prompt: string; // what learners do, for example "Show half past three."
  answer: string; // teacher only: the time learners should set
  step: number; // the minute hand moves in steps of 1 or 5 minutes
  numbers: boolean; // 1 to 12 on the face
  digital: boolean; // the digital time under the clock, for learners
  feedback?: string; hint?: string; noCorrectAnswer?: boolean;
};
export type ClockKey = { kind: 'clock'; answer: string };
/** A time on a 12-hour clock: hours 0–11 (0 is twelve o'clock), minutes 0–59. */
export type ClockTime = { h: number; m: number };

const DAY = 720; // minutes on a 12-hour clock face

export const newClockAttrs = (mode: ClockMode = 'set'): ClockAttrs => ({ id: '', mode, time: mode === 'show' ? '7:30' : '12:00', prompt: '', answer: '', step: 5, numbers: true, digital: false });

/** Read "3:30", "03:30", "15:30" or "12:05". Anything else is null. Hours are taken on a 12-hour face. */
export function parseTime(value: unknown): ClockTime | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(value ?? ''));
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  if (h > 24 || min > 59) return null;
  return { h: h % 12, m: min };
}
export const toMinutes = (t: ClockTime) => (((t.h % 12) * 60 + t.m) % DAY + DAY) % DAY;
export const fromMinutes = (n: number): ClockTime => { const v = ((Math.round(n) % DAY) + DAY) % DAY; return { h: Math.floor(v / 60), m: v % 60 }; };
/** "3:30", "12:05": twelve o'clock is 12, never 0. */
export const formatTime = (t: ClockTime) => `${t.h === 0 ? 12 : t.h}:${String(t.m).padStart(2, '0')}`;
export const normaliseTime = (value: unknown) => { const t = parseTime(value); return t ? formatTime(t) : ''; };

export function clockAttrs(raw: Record<string, unknown> | null | undefined): ClockAttrs {
  const a = raw ?? {};
  const mode: ClockMode = a.mode === 'show' ? 'show' : 'set';
  return {
    id: String(a.id ?? ''),
    mode,
    time: normaliseTime(a.time) || (mode === 'show' ? '7:30' : '12:00'),
    prompt: String(a.prompt ?? ''),
    answer: normaliseTime(a.answer),
    step: Number(a.step) === 1 ? 1 : 5,
    numbers: a.numbers !== false,
    digital: !!a.digital,
    ...(typeof a.feedback === 'string' ? { feedback: a.feedback } : {}),
    ...(typeof a.hint === 'string' ? { hint: a.hint } : {}),
    ...(a.noCorrectAnswer === true ? { noCorrectAnswer: true } : {}),
  };
}

/**
 * Where the hands point, in degrees clockwise from 12. The hour hand moves with the minutes:
 * at half past three it is halfway between 3 and 4.
 */
export function handAngles(t: ClockTime): { hour: number; minute: number } {
  return { hour: ((t.h % 12) * 30 + t.m * 0.5) % 360, minute: (t.m * 6) % 360 };
}

/** The angle, in degrees clockwise from 12, of a point (dx, dy) from the centre (y grows down). */
export const angleOf = (dx: number, dy: number) => ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;

/**
 * Turn the minute hand to an angle. Passing 12 moves the hour on (or back), as on a real clock.
 */
export function moveMinuteHand(t: ClockTime, angle: number, step = 1): ClockTime {
  const s = step === 5 ? 5 : 1;
  const m = (Math.round(angle / 6 / s) * s) % 60;
  let h = t.h;
  if (t.m >= 45 && m < 15) h += 1; // forwards past 12
  else if (t.m < 15 && m >= 45) h -= 1; // backwards past 12
  return { h: ((h % 12) + 12) % 12, m };
}
/** Turn the hour hand to an angle. The minutes stay; the hour is the one the hand has passed. */
export function moveHourHand(t: ClockTime, angle: number): ClockTime {
  const h = Math.floor((((angle - t.m * 0.5) % 360) + 360 + 15) / 30) % 12;
  return { h, m: t.m };
}
/** Keyboard: move by a number of minutes (the hour follows). */
export const stepTime = (t: ClockTime, minutes: number) => fromMinutes(toMinutes(t) + minutes);

const ONES = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
const MINUTE_WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'quarter', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five', 'twenty-six', 'twenty-seven', 'twenty-eight', 'twenty-nine', 'half'];
/** The time in words, the British way: "half past three", "twenty to four", "seven minutes past nine". */
export function timeWords(t: ClockTime): string {
  const hour = (h: number) => ONES[((h % 12) + 12) % 12];
  if (t.m === 0) return `${hour(t.h)} o’clock`;
  const past = t.m <= 30;
  const n = past ? t.m : 60 - t.m;
  const word = MINUTE_WORDS[n];
  const minutes = n % 5 === 0 || n === 15 || n === 30 ? word : `${word} ${n === 1 ? 'minute' : 'minutes'}`;
  return past ? `${minutes} past ${hour(t.h)}` : `${minutes} to ${hour(t.h + 1)}`;
}

/** Scoring: the learner's time against the key, on a 12-hour face. No key, no mark. */
export function scoreClock(k: ClockKey, r: unknown): { got: number; max: number } {
  const want = parseTime(k.answer);
  if (!want) return { got: 0, max: 0 };
  const given = parseTime(r);
  return { got: given && toMinutes(given) === toMinutes(want) ? 1 : 0, max: 1 };
}
/** For the answer key: "3:30 (half past three)". */
export function clockKeyText(k: ClockKey): string {
  const t = parseTime(k.answer);
  return t ? `${formatTime(t)} (${timeWords(t)})` : '';
}
/** For the live panel: what the learner set. */
export const clockResponseText = (r: unknown) => { const t = parseTime(r); return t ? `${formatTime(t)} (${timeWords(t)})` : ''; };
