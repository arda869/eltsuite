import { gatesOf, keyOf, legOf, linesIn, questionOf, streakTo, type Lane } from './dashRules';
import { besideWords, picturedClue } from './dress';
import type { KindRules } from './kinds';
import { playable, type MiniItem } from './model';
import { answerRight, askedLater, markOf, noted, seedOf, type MiniMark } from './rules';

// Track dash, as the rules, the plate and the teacher's pane know it (kinds.ts). The run itself is in dashRules.ts.
// Hearts are only about English, three for each question: running into something costs stars, never a heart.

const tenth = (n: number) => Math.round(n * 10) / 10;
type Q = ReturnType<typeof questionOf>;
const GAP = /_{2,}|\.{3,}|…/g;
/** The answer in its sentence, when the question has one gap for it: “I am tired.” */
const whole = (q: Q) => ((q.ask.match(GAP) ?? []).length === 1 ? q.ask.replace(GAP, () => q.right) : q.right);
const found = (q: Q, m: MiniMark) => (m.r ? `“${whole(q)}” is right.` : m.q ? 'That track is closed. This question will come up again soon.' : `The answer is “${whole(q)}”${/[.?!…]$/.test(whole(q)) ? '' : '.'}`);
export const TRACK: Partial<KindRules> = {
  noun: ['question', 'questions'], later: true, picks: (g, play, i) => { const one = linesIn(g, seedOf(play))[i], at = one ? playable(g.items, 'track').findIndex((x) => x.w === one.w && x.c === one.c) : -1; return at < 0 ? [] : [at]; }, steers: true, plain: 'classic', choices: 3,
  touch: 'Swipe left or right to change track, up to jump, down to slide.', keys: 'Or use the arrow keys, or W, A, S and D.',
  ask: (i) => i.c || (picturedClue(i) ? '' : i.w), answer: (i) => i.w,
  list: (g, play) => linesIn(g, play && seedOf(play)).map((i): MiniItem => { const q = questionOf(i); return { w: q.right, c: i.c.trim() || (picturedClue(i) ? '' : q.ask), ...besideWords(i) }; }),
  hold: () => -0.4,
  letters: (g) => Math.max(34, ...g.items.map((i) => Math.max(questionOf(i).ask.length, whole(questionOf(i)).length + 12))),
  // What was found out stays there, as a whole sentence, until the next question is asked.
  plate: (c) => {
    const lines = linesIn(c.game, seedOf(c.play)), it = lines[c.i];
    if (c.ended) return found(questionOf(it), markOf(c.play, c.i));
    if (c.still || c.g - c.from >= legOf(c.game, c.play, it, c.i, c.from).ask) return questionOf(it).ask;
    const last = lines.map((_, i) => i).filter((i) => markOf(c.play, i).t !== undefined).sort((x, y) => markOf(c.play, y).t! - markOf(c.play, x).t!)[0];
    return last === undefined ? 'Jump over, slide under or go round.' : found(questionOf(lines[last]), markOf(c.play, last));
  },
  // g: the track the runner was on at the gates, and the stars it had. a: an answer chosen with nothing moving.
  reply: (c, v) => {
    if (c.ended) return c.play;
    const it = linesIn(c.game, seedOf(c.play))[c.i], gates = gatesOf(c.game, it, keyOf(seedOf(c.play), c.i, c.from)), { right } = questionOf(it), from = tenth(c.from), m = markOf(c.play, c.i);
    let said: string | null, stars = 0;
    if (v.startsWith('g:')) { const [, l, s] = v.split(':'); said = gates[Number(l) as Lane]?.w ?? null; stars = Math.max(0, Math.min(60, Number(s) || 0)); } else { said = v.slice(2); if (!gates.some((g) => g?.w === said)) return c.play; }
    const play = stars && said === right ? noted(c.play, c.i, { b: (m.b ?? 0) + stars }, c.g) : c.play, shut = said === null ? 1 : 0;
    return said === right ? answerRight(c.game, noted(play, c.i, { f: from }, c.g), c.i, c.g, c.me) : askedLater(c.game, noted(play, c.i, { q: shut }, c.g), c.i, said, c.g, from, c.me);
  },
  facts: (c) => { const n = streakTo(c.play, -1); return n > 1 ? [{ text: `${n} in a row` }] : []; },
};
