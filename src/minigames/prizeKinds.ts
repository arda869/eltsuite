import { besideWords, picturedClue } from './dress';
import type { Ctx, KindRules } from './kinds';
import type { MiniItem } from './model';
import { mateOf } from './classicRules';
import { breathOf, choicesNow, choosers, chooseTogether, climbOf, clueFor, FIRST, full, HELP, KEPT, linesOf, mayKeep, moneyOf, optionsOf, pileOf, prizesFor, quizAuto, quizNow, mateChose, quizReply, rightOf, safeFor, stepOf, teacherClimb, teacherPile, teachersOwn } from './prizeRules';
import { rightCount } from './rules';

// Top prize and Double or nothing, as the rules, the card with the question and the teacher's pane know them (kinds.ts).

export const coins = (n: number) => `${full(n)} ${n === 1 ? 'coin' : 'coins'}`;
const quoted = (s: string) => `“${s}”`;
/** What stands under the question: what came of an answer, what a help says, or what a group still has to do. */
export function noteOf(c: Ctx): string {
  const q = quizNow(c), mate = mateOf(c.people, c.me);
  // The teacher's own coins, where they play with one learner.
  if (mate && teachersOwn(c) && c.ended) {
    const ok = c.play.tv?.at(-1) === '2', head = ok ? 'You were right.' : `The answer is ${quoted(q.right)}.`;
    if (c.game.game === 'double') { const p = teacherPile(c.play); return ok ? `${head} Your pile is now ${coins(p.pile)}.` : `${head} You lost this pile.${p.kept ? ` You still have the ${coins(p.kept)} you kept.` : ''}`; }
    const { out, money } = teacherClimb(c.game, c.play); return !out ? `${head} You have ${coins(money)}.` : `The answer is ${quoted(q.right)}. ${money ? `You keep ${coins(money)}.` : 'You have no coins this time.'}`;
  }
  if (c.game.game === 'ladder') {
    const now = climbOf(c.game, c.play), step = stepOf(c), prize = prizesFor(now.steps)[step];
    if (c.ended && q.got) return step === now.steps - 1 ? `Right. You have the top prize: ${coins(prize)}.` : `Right. You have ${coins(prize)}${safeFor(now.steps).includes(step) ? ', and they are safe' : ''}.`;
    if (c.ended) return `The answer is ${quoted(q.right)}. ${now.money ? `You keep ${coins(now.money)}.` : 'You have no coins this time.'}`;
  } else {
    const p = pileOf(c.play);
    if (c.ended) return q.got ? `Right. Your pile is now ${coins(p.pile)}.` : `The answer is ${quoted(q.right)}. You lost this pile.${p.kept ? ` You still have the ${coins(p.kept)} you kept.` : ''}`;
    if ((q.k.s ?? 0) & KEPT) return `You kept ${coins(p.kept)} in all. Your new pile is ${coins(FIRST)}.`;
  }
  const helps = [(q.k.s ?? 0) & HELP.half ? `Not ${q.gone.map(quoted).join(' or ')}.` : '', (q.k.s ?? 0) & HELP.clue ? clueFor(q.options, q.right, q.gone) || clueFor(q.options, q.right) : ''].filter(Boolean).join(' ');
  if (helps) return helps;
  if (mate) {
    if (teachersOwn(c) && c.game.game === 'ladder' && teacherClimb(c.game, c.play).out) return `You’re out. ${mate.name} plays on.`;
    const waits = c.game.game !== 'ladder' || mate.teacher !== true || !teacherClimb(c.game, c.play).out;
    return choicesNow(c).length ? `You’ve chosen. Waiting for ${mate.name}.` : mateChose(c) ? `${mate.name} has chosen. Now you choose.` : waits ? `You and ${mate.name} both choose. Then you see the answer.` : '';
  }
  const n = choicesNow(c).length, all = choosers(c.people).length;
  return chooseTogether(c) ? (n ? `${n} of ${all} have chosen. Agree on one.` : 'Choose together. Most of you need to agree.') : '';
}
const SAME: Partial<KindRules> = {
  noun: ['question', 'questions'], plain: 'classic', card: true, choices: 4, hide: ['lives'],
  ask: (i) => i.c, answer: (i) => i.w, touch: 'Tap the right answer.', keys: 'Or press A, B, C, D or 1, 2, 3, 4.',
  list: (g, play) => linesOf(g, play).map((i): MiniItem => ({ ...besideWords(i), w: rightOf(i), c: i.c })),
  letters: (g) => Math.max(20, ...g.items.map((i) => i.c.length)),
  plate: (c) => (c.ended ? noteOf(c) : quizNow(c).ask || 'Look at the picture.'),
  problem: (items) => { const all = items.filter((i) => i.w.split('|')[0].trim() && (i.c.trim() || picturedClue(i))), g = { game: 'ladder' as const, title: '', items: all, settings: { time: 0, lives: 0, shuffle: false, sound: false } }, one = all.find((i) => optionsOf(g, i, '').length < 2); return one ? `Give “${rightOf(one)}” a wrong answer too.` : ''; },
  hold: (_, at) => (at && !at.play.a[at.i]?.r ? 1.2 : 0.4), reply: (c, v) => quizReply(c, v), auto: (c) => quizAuto(c), score: (g, play) => moneyOf(g, play),
};
export const LADDER: Partial<KindRules> = {
  ...SAME, stops: true, hold: (it, at) => SAME.hold!(it, at) + (at ? breathOf(at.game, at.play, at.i) : 0),
  result: (c) => { const n = climbOf(c.game, c.play), safe = safeFor(n.steps); return { title: n.top ? 'You won the top prize' : n.money ? `You won ${coins(n.money)}` : 'No coins this time', line: n.top ? coins(n.money) : '', stars: n.top ? 3 : n.done > (safe[1] ?? safe[0] ?? 99) ? 2 : n.done ? 1 : 0 }; },
  progress: (g, play) => `${rightCount(play)} of ${linesOf(g, play).length} right · ${coins(climbOf(g, play).money)}`,
};
export const DOUBLE: Partial<KindRules> = {
  ...SAME, later: true,
  result: (c) => {
    const p = pileOf(c.play), worth = moneyOf(c.game, c.play);
    if (mayKeep(c.game)) return { title: worth ? `You kept ${coins(worth)}` : 'No coins this time', line: p.best ? `Biggest pile ${full(p.best)}` : '' };
    return { title: worth ? `Biggest pile: ${coins(worth)}` : 'No coins this time', line: worth && p.pile < worth ? `You finish with ${full(p.pile)}` : '' };
  },
  progress: (g, play) => `${rightCount(play)} of ${linesOf(g, play).length} right · ${mayKeep(g) ? 'kept' : 'best'} ${coins(moneyOf(g, play))}`,
};
