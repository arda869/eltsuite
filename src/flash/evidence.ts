// What a learner's answers show, kept apart from the screens and from browser code so it can be
// tested on its own (test/flash-evidence.test.mjs).
//
// Every answer is one attempt with a stable id: the card, where it was asked (the mode), the kind of
// prompt, which side the learner answered with, any help they had, and the outcome. Three kinds of
// evidence are kept apart:
//   confidence  the learner's own judgement: “I know it”, “Still learning” and the Review ratings
//   assisted    answers given with help: choices on screen, or the answer seen earlier in the session
//   unaided     answers written or spelt with no help
// The review box only schedules when a card comes back. It moves up one step a day at most, so a new
// card always comes back the next day. A card is known when it has been answered right on two
// different days with no wrong answer between (not counting the learner's own judgement): two right
// answers in one sitting show that it was just seen, not that it is remembered.
//
// Records made before attempts were kept have box, right, wrong and seen only. They still show, as
// earlier progress whose kind isn't known: known by their box, as they always were. Records from
// before days were counted (no `days`) with two right answers in a row were known, and still are.
//
// Answers given in a Flashcards race (Teach live) or a flashcard game (Match) are play, not study.
// They are saved in the same record with their own label (src) and their own tally, and nothing
// else moves: not the review box, not the answers with help or on their own, not what is known.

import { localDay } from '../lib/days';

export type PromptKind = 'self' | 'choice' | 'truefalse' | 'written' | 'spell' | 'match';
export type Direction = 'back' | 'front';
export type Help = 'none' | 'choices' | 'answer';
export type SelfOutcome = 'know' | 'learning' | 'again' | 'hard' | 'good' | 'easy';
export type AnswerOutcome = 'right' | 'wrong' | 'near' | 'skipped';
export type AttemptOutcome = AnswerOutcome | SelfOutcome;
// Where an answer was given when it wasn't ordinary study: a race in Teach live, or a game.
export type Played = 'race' | 'game';
export type Attempt = { id: string; card: string; mode: string; kind: PromptKind; dir: Direction; help: Help; out: AttemptOutcome; ov?: boolean; src?: Played };
export type LoggedAttempt = Omit<Attempt, 'card' | 'ov'> & { at: number; ov?: true; b0: number; s0: number; /** The right days, the last of them and the day the box went up, before this attempt. */ d0?: number; r0?: string; u0?: string };

export type Tally = { r: number; w: number };
export type Evidence = {
  conf: Tally;      // the learner's own judgement: r “I know it”, Hard, Good, Easy; w “Still learning”, Again
  assisted: Tally;  // with help
  unaided: Tally;   // with no help, as marked (answers the learner overrode are counted apart)
  near: number;     // near misses: shown, never credited
  skipped: number;  // blanks
  override: number; // answers the learner marked right with “I was right”
  streak: number;   // answers right in a row
  days?: number;    // on how many different days they were; two make a card known
  day?: string;     // the last of those days (localDay)
  self?: 0 | 1;     // the learner's latest judgement
  first?: AnswerOutcome; // the first answer to this card (not the learner's judgement), and its attempt
  firstId?: string;
  race?: Tally;     // answers in a Flashcards race: kept apart from all of the above
  game?: Tally;     // pairs in a flashcard game (Match): kept apart too
};
export type Earlier = { box: number; right: number; wrong: number; seen: number };
export type CardProgress = {
  box: number; due: number; right: number; wrong: number; seen: number; star?: boolean; last?: number;
  up?: string; // the day the box last went up (localDay): once a day at most
  ev?: Evidence; log?: LoggedAttempt[]; was?: Earlier;
};
export type Progress = Record<string, CardProgress>;

export const BOXES = 5;
// Days until a card in each box comes back (the Leitner system). Box 0 is “still learning”.
export const GAP_DAYS = [0, 1, 3, 7, 16, 35];
export const DAY = 86_400_000;
// Each card keeps its latest few attempts (enough to change one with “I was right”); the tallies keep
// the rest. Kept short so a large set's progress stays well inside one saved record.
export const LOG_MAX = 3;

export const blank = (): CardProgress => ({ box: 0, due: 0, right: 0, wrong: 0, seen: 0 });
const noEvidence = (): Evidence => ({ conf: { r: 0, w: 0 }, assisted: { r: 0, w: 0 }, unaided: { r: 0, w: 0 }, near: 0, skipped: 0, override: 0, streak: 0 });

export const isSelf = (k: PromptKind) => k === 'self';
const selfYes = (o: AttemptOutcome) => o === 'know' || o === 'hard' || o === 'good' || o === 'easy';
// Which evidence an attempt gives.
export function kindOf(a: Pick<Attempt, 'kind' | 'help' | 'ov'>): 'confidence' | 'assisted' | 'unaided' {
  if (a.kind === 'self') return 'confidence';
  if (a.help === 'none' && (a.kind === 'written' || a.kind === 'spell')) return 'unaided';
  return 'assisted';
}
// Right for the totals and the box: a right answer, an answer the learner overrode, or a positive judgement.
export const countsRight = (a: Pick<Attempt, 'out' | 'ov'>) => a.out === 'right' || !!a.ov || selfYes(a.out);
const countsWrong = (a: Pick<Attempt, 'out' | 'ov'>) => !a.ov && (a.out === 'wrong' || a.out === 'near' || a.out === 'learning' || a.out === 'again');

// When the card comes back after this attempt. A skipped item changes nothing. A card already moved
// up today stays where it is, however often it is right; one that was missed can start again at 1.
export function schedule(box: number, a: Pick<Attempt, 'out' | 'ov'>, now: number, due: number, up?: string): { box: number; due: number; up?: string } {
  const today = localDay(now);
  if (a.out === 'skipped') return { box, due, up };
  if (a.out === 'hard') return { box: Math.max(1, box), due: now + DAY, up: box ? up : today };
  if (countsRight(a)) {
    if (box > 0 && up === today) return { box, due: due > now ? due : now + GAP_DAYS[box] * DAY, up };
    const b = Math.min(BOXES, box + 1);
    // Easy waits for as long as the step after would, but a new card still comes back the next day.
    return { box: b, due: now + GAP_DAYS[a.out === 'easy' && box > 0 ? Math.min(BOXES, b + 1) : b] * DAY, up: today };
  }
  return { box: 0, due: now, up };
}
function nextStreak(s: number, a: Pick<Attempt, 'kind' | 'out' | 'ov'>) {
  if (a.kind === 'self' || a.out === 'skipped') return s;
  return a.out === 'right' || a.ov ? s + 1 : 0;
}
// The different days in the run of right answers. Before days were counted, two in a row made a card known.
const rightDays = (ev: Evidence) => (ev.streak ? ev.days ?? Math.min(2, ev.streak) : 0);
const rightAnswer = (x: Pick<Attempt, 'kind' | 'out' | 'ov' | 'src'>) => !x.src && x.kind !== 'self' && (x.out === 'right' || !!x.ov);
function tally(ev: Evidence, a: Pick<Attempt, 'kind' | 'help' | 'out' | 'ov'>, n: 1 | -1) {
  if (a.out === 'skipped') { ev.skipped += n; return; }
  if (a.kind === 'self') {
    if (selfYes(a.out)) ev.conf.r += n; else ev.conf.w += n;
    return;
  }
  if (a.ov) { ev.override += n; return; }
  if (a.out === 'near') { ev.near += n; return; }
  const t = kindOf(a) === 'unaided' ? ev.unaided : ev.assisted;
  if (a.out === 'right') t.r += n; else t.w += n;
}

// Add one attempt to a card's progress. Recording an attempt again with the same id changes it
// instead of adding another: “I was right” after a wrong answer is one attempt with a flag.
export function applyAttempt(p0: CardProgress | undefined, a: Attempt, now = Date.now()): CardProgress {
  const p: CardProgress = { ...blank(), ...p0 };
  const ev: Evidence = p.ev ? { ...noEvidence(), ...p.ev, conf: { ...p.ev.conf }, assisted: { ...p.ev.assisted }, unaided: { ...p.ev.unaided } } : noEvidence();
  // The first attempt kept this way: what came before is earlier progress.
  const was = p.ev || p.was ? p.was : p.seen || p.right || p.wrong ? { box: p.box, right: p.right, wrong: p.wrong, seen: p.seen } : undefined;
  const log = [...(p.log ?? [])];
  let { box, due, right, wrong, seen } = p;
  let streak = ev.streak, up = p.up;
  // A card known by its box alone was right before today, so one right answer keeps it known.
  let days = !answered(ev) && (was?.box ?? 0) >= 2 ? 1 : rightDays(ev);
  const lastRight = ev.day ? undefined : [...log].reverse().find(rightAnswer);
  let day = ev.day ?? (lastRight && localDay(lastRight.at));
  const at = log.findIndex((x) => x.id === a.id);
  const prev = at >= 0 ? log[at] : null;
  // A changed attempt that is the card's latest is worked out again from where it started; an older
  // one changes only the tallies.
  const latest = !prev || at === log.length - 1;
  const b0 = prev && latest ? prev.b0 : box, s0 = prev && latest ? prev.s0 : streak;
  const from = prev && latest && prev.d0 !== undefined ? { days: prev.d0, day: prev.r0, up: prev.u0 } : { days, day, up };
  // A race or a game: its own tally, and nothing else changes. The card stays where it was in
  // Review, and is no more known, helped or unaided than before.
  if (a.src) {
    const t: Tally = { r: 0, w: 0, ...(ev[a.src] ?? {}) };
    const score = (o: AttemptOutcome, n: 1 | -1) => { if (o === 'right') t.r += n; else if (o !== 'skipped') t.w += n; };
    if (prev) score(prev.out, -1);
    score(a.out, 1);
    ev[a.src] = { r: Math.max(0, t.r), w: Math.max(0, t.w) };
    const played: LoggedAttempt = { id: a.id, at: prev?.at ?? now, mode: a.mode, kind: a.kind, dir: a.dir, help: a.help, out: a.out, src: a.src, b0: box, s0: streak };
    if (prev) log[at] = played; else log.push(played);
    return { ...p, last: now, ev, log: log.slice(-LOG_MAX), ...(was ? { was } : {}) };
  }
  // A blank is kept in the tallies but doesn't count as seeing the card: it stays new, or as it was.
  if (prev) {
    tally(ev, prev, -1);
    if (countsRight(prev)) right--; else if (countsWrong(prev)) wrong--;
    if (prev.out !== 'skipped') seen--;
  }
  tally(ev, a, 1);
  if (countsRight(a)) right++; else if (countsWrong(a)) wrong++;
  if (a.out !== 'skipped') seen++;
  if (latest) {
    ({ box, due, up } = schedule(b0, a, now, p.due, from.up));
    streak = nextStreak(s0, a);
    ({ days, day } = from);
    const today = localDay(prev?.at ?? now);
    if (rightAnswer(a)) { if (day !== today) { days++; day = today; } } else if (!streak) days = 0;
  }
  ev.streak = streak;
  ev.days = days;
  if (day) ev.day = day;
  if (a.kind === 'self' && a.out !== 'skipped') ev.self = selfYes(a.out) ? 1 : 0;
  const outcome: AnswerOutcome = a.ov ? 'right' : (a.out as AnswerOutcome);
  if (a.kind !== 'self' && a.out !== 'skipped' && (!ev.first || ev.firstId === a.id)) { ev.first = outcome; ev.firstId = a.id; }
  const entry: LoggedAttempt = { id: a.id, at: prev?.at ?? now, mode: a.mode, kind: a.kind, dir: a.dir, help: a.help, out: a.out, b0, s0, d0: from.days, ...(from.day ? { r0: from.day } : {}), ...(from.up ? { u0: from.up } : {}), ...(a.ov ? { ov: true as const } : {}) };
  if (prev) log[at] = entry; else log.push(entry);
  return { ...p, box, due, right, wrong, seen: Math.max(0, seen), last: now, ...(up ? { up } : {}), ev, log: log.slice(-LOG_MAX), ...(was ? { was } : {}) };
}

// ------------------------------------------------------------------ reading progress

// Earlier progress: saved before attempts were kept, so how each answer was given isn't known.
export const earlier = (p?: CardProgress) => !!p && (!!p.was || (!p.ev && p.seen > 0));
const answered = (ev: Evidence) => ev.assisted.r + ev.assisted.w + ev.unaided.r + ev.unaided.w + ev.near + ev.override;

export type Status = 'known' | 'learning' | 'new';
export function statusOf(p?: CardProgress): Status {
  if (!p || !p.seen) return 'new';
  if (!p.ev) return p.box >= 2 ? 'known' : 'learning';
  if (rightDays(p.ev) >= 2) return 'known';
  // Known in earlier progress, and not answered since.
  if (!answered(p.ev) && (p.was?.box ?? 0) >= 2) return 'known';
  return 'learning';
}
export const known = (p?: CardProgress) => statusOf(p) === 'known';
// Right twice in a row, on one day or two: what finishes a card in a set given to a class, so that a set due tomorrow
// can be finished today. It says nothing about what is remembered: that is `known`.
export const rightTwice = (p?: CardProgress) => known(p) || !!p?.seen && (p.ev?.streak ?? 0) >= 2;
export const learning = (p?: CardProgress) => statusOf(p) === 'learning';
// How full a card's bar is in the word list: known is full; one right answer is half.
export function strengthOf(p?: CardProgress): number {
  const st = statusOf(p);
  if (st === 'new') return 0;
  if (st === 'known') return 1;
  return (p!.ev ? p!.ev.streak : p!.box) >= 1 ? 0.5 : 0.2;
}
// The learner said they know it, and hasn't shown it on two days yet.
export const saidKnown = (p?: CardProgress) => !!p?.ev && p.ev.self === 1;

// One learner's progress on a set, for the teacher and the learner: the three kinds of evidence as
// separate numbers of cards, and how many cards have earlier progress.
// race and game are answers (not cards): how many were right, and how many were given.
export type Summary = { known: number; learning: number; fresh: number; confidence: number; assisted: number; unaided: number; earlier: number; override: number; near: number; skipped: number; race: Tally; game: Tally };
export function summarise(cards: Progress, ids: string[]): Summary {
  const s: Summary = { known: 0, learning: 0, fresh: 0, confidence: 0, assisted: 0, unaided: 0, earlier: 0, override: 0, near: 0, skipped: 0, race: { r: 0, w: 0 }, game: { r: 0, w: 0 } };
  for (const id of ids) {
    const p = cards[id];
    const st = statusOf(p);
    if (st === 'known') s.known++; else if (st === 'learning') s.learning++; else s.fresh++;
    if (earlier(p)) s.earlier++;
    const ev = p?.ev;
    if (!ev) continue;
    if (ev.self === 1) s.confidence++;
    if (ev.assisted.r > 0) s.assisted++;
    if (ev.unaided.r > 0) s.unaided++;
    s.override += ev.override;
    s.near += ev.near;
    s.skipped += ev.skipped;
    for (const k of ['race', 'game'] as const) { s[k].r += ev[k]?.r ?? 0; s[k].w += ev[k]?.w ?? 0; }
  }
  return s;
}

// Each screen that asks questions makes its attempt ids from one session id, so an attempt keeps
// its id when it is changed (“I was right”) and two sessions never share one.
export const sessionId = () => Math.random().toString(36).slice(2, 8);
