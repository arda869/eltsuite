import { plainI } from '../lib/plainI';
import type { Card, FlashConfig } from '../lib/flash';

// How a typed answer is checked. Kept apart from the screens (and free of browser code) so the same
// rule marks Learn, Write, Spell and Test, and so test/flash-scoring.test.mjs can check it.
//
// The answer is the whole text on the card: “now or never” is one answer. Other ways of writing it
// (colour and color) count only when the teacher lists them (Card.alts). Sets made before this rule
// split answers on “/”, “;”, “,” and “ or ”; they keep doing so until the teacher checks those
// answers on the set page (FlashConfig.answers becomes 'whole').
//
// A near miss (one letter in five) is shown with the difference, but it is never right: “dessert”
// is a different word from “desert”. A blank answer is never right either.

export type Verdict = 'right' | 'close' | 'wrong';
// What became of one question: skipped is a blank, near is a near miss.
export type Outcome = 'right' | 'wrong' | 'near' | 'skipped';
export type AnswerRule = { alts?: string[]; split?: boolean; strict?: boolean };

export const normalise = (s: string) => plainI(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, "'").replace(/\([^)]*\)/g, ' ').replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();

export function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// The separators the older rule split answers on.
const OLD_SPLIT = /[\/;,]| or /;
// An answer the older rule would have split, so the teacher should say what it means.
export const ambiguous = (answer: string) => OLD_SPLIT.test(answer);
// The parts the older rule accepted on their own.
export const partsOf = (answer: string) => answer.split(OLD_SPLIT).map((x) => x.trim()).filter(Boolean);

// Every answer that counts as right.
export function accepted(answer: string, rule: AnswerRule = {}): string[] {
  const list = [answer, ...(rule.split ? partsOf(answer) : []), ...(rule.alts ?? [])].map(normalise).filter(Boolean);
  return [...new Set(list)];
}

export function check(typed: string, answer: string, rule: AnswerRule = {}): Verdict {
  const t = normalise(typed);
  if (!t) return 'wrong';
  const options = accepted(answer, rule);
  if (options.includes(t)) return 'right';
  if (rule.strict) return 'wrong';
  const near = options.some((o) => o.length > 3 && distance(t, o) <= Math.max(1, Math.floor(o.length / 5)));
  return near ? 'close' : 'wrong';
}

// One question's outcome. The same outcome gives the score, the answer review and the progress.
export function writtenOutcome(typed: string | undefined, answer: string, rule: AnswerRule = {}): Outcome {
  if (!normalise(typed ?? '')) return 'skipped';
  const v = check(typed ?? '', answer, rule);
  return v === 'right' ? 'right' : v === 'close' ? 'near' : 'wrong';
}
export function choiceOutcome(picked: string | undefined, answer: string): Outcome {
  if (!picked) return 'skipped';
  return normalise(picked) === normalise(answer) ? 'right' : 'wrong';
}
// A blank true or false answer is skipped, whatever the statement: it is never read as “false”.
export function trueFalseOutcome(picked: string | undefined, isTrue: boolean): Outcome {
  if (picked !== 'true' && picked !== 'false') return 'skipped';
  return (picked === 'true') === isTrue ? 'right' : 'wrong';
}
export function matchOutcome(picked: string | undefined, id: string): Outcome {
  if (!picked) return 'skipped';
  return picked === id ? 'right' : 'wrong';
}
export const credited = (o: Outcome) => o === 'right';

// The rule for one card's answer: the alternatives the teacher listed for that field, and the older
// rule until the set's answers are checked.
export function ruleFor(cfg: Pick<FlashConfig, 'answers'>, card: Pick<Card, 'alts'>, field?: string, strict = false): AnswerRule {
  return { alts: (field && card.alts?.[field]) || [], split: cfg.answers !== 'whole', strict };
}

// The answers in a set that the older rule splits: what the teacher checks before the new rule applies.
export type ToCheck = { card: string; field: string; text: string; parts: string[]; guess: 'any' | 'one' };
export function answersToCheck(cfg: FlashConfig, cards: Pick<Card, 'id' | 'f'>[]): ToCheck[] {
  if (cfg.answers === 'whole') return [];
  const onCard = cfg.fields.filter((f) => f.type === 'text' && (cfg.front.includes(f.id) || cfg.back.includes(f.id)));
  // Nobody types a whole example sentence or a word class, so a comma in one is no question.
  const example = cfg.roles?.example ?? 'example';
  const fields = onCard.filter((f) => (f.id !== example && f.id !== 'pos') || onCard.length < 3);
  const out: ToCheck[] = [];
  for (const c of cards) for (const f of fields) {
    const v = c.f[f.id];
    const text = typeof v === 'string' ? v.trim() : '';
    if (!text || text.startsWith('data:') || !ambiguous(text)) continue;
    const parts = partsOf(text);
    if (parts.length < 2) continue;
    // A slash or a semicolon usually lists other ways to say it; “or” and commas are usually part
    // of one phrase or a definition. The teacher decides.
    out.push({ card: c.id, field: f.id, text, parts, guess: /[\/;]/.test(text) ? 'any' : 'one' });
  }
  return out;
}

// A test's score in per cent. A test with no questions has no score (not 0/0).
export const testPercent = (right: number, asked: number): number | null => (asked > 0 ? (Math.max(0, Math.min(right, asked)) / asked) * 100 : null);
