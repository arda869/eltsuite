import { endMark } from '../lib/fullStop';
import type { Ctx, KindRules, Panel } from './kinds';
import { playable, type MiniGame, type MiniItem } from './model';
import {
  agreed, alone, answerOf, asksFrom, besideOf, bonusFor, boardOf, BY, COMPUTER, computerGo, computersTurn, joined, matchOf, mateOf, mayAnswer, namesThing, promptAt, pairOf, QUESTION, reasonsFor, roundsIn,
  sameWords, sentenceFor, setOf, setTime, shownSet, sideOf, SIDES, streakOf, trayAt, trayChoices, votesOf, watched, whyOf, winnerOf, type Here, type Side, type Tray,
} from './classicRules';
import { chance } from './soundRules';
import { answerRight, answerWrong, baseOf, lostTurn, markOf, noted, rightCount, seedOf, type MiniPlay } from './rules';

// How the three classroom games are played, in the words the rest of the minigames know them by (kinds.ts). What a learner does is
// one short text (`reply`), and what comes of it is worked out here, on the play: nothing in it depends on one screen.

const things = (g: MiniGame) => playable(g.items ?? [], g.game);
const crowd = (people: Here[]) => { const all = people.filter((p) => !p.teacher); return all.length ? all : people; };

// Noughts and crosses ------------------------------------------------------------------------------

const matchNow = (g: MiniGame, play: MiniPlay | null) => matchOf(g, play, things(g).length);
/** A side with one player has a name: “You”, “The computer”, or who it is where a teacher and one learner play. */
const sideName = (c: Ctx, side: Side) => {
  if (alone(c.people)) return computersTurn(c.play, c.people, side) ? 'The computer' : watched(c.people, c.me)?.name ?? 'You';
  const two = pairOf(c.people); if (!two) return SIDES[side];
  const who = sideOf(c.play, two.learner.id) === side ? two.learner : two.teacher; return who.id === c.me ? 'You' : who.name;
};
const byName = (c: Ctx) => alone(c.people) || !!pairOf(c.people);
const best = (answers: string[]) => answers.join(' / ');
export const NOUGHTS: Partial<KindRules> = {
  noun: ['prompt', 'prompts'], fixed: true, hide: ['time', 'lives', 'shuffle'], plain: 'classic', ask: (i) => i.w, answer: (i) => i.c,
  touch: 'Choose a square and answer to win it.', keys: 'Or press the number of the square.',
  list: (g, play) => {
    const all = things(g), told = (i: MiniItem): MiniItem => ({ w: i.w, c: best(answerOf(i.c).right), ...(i.p ? { p: i.p, about: i.about } : {}), ...(i.rich?.w ? { rich: { w: i.rich.w } } : {}) });
    if (!play) return all.map(told);
    const m = matchNow(g, play), out = m.turns.map((t) => told(all[t.item]));
    if (m.over) return out;
    const q = markOf(play, m.turn).q;
    return [...out, q === undefined ? { w: '', c: '' } : told(all[promptAt(all.length, seedOf(play), m.board.length, m.game, q)])];
  },
  hold: (_, c) => { const t = c && matchNow(c.game, c.play).turns[c.i]; return t?.end ? 1.6 : t?.ok ? 0 : -0.6; },
  letters: (g) => Math.max(44, ...things(g).map((i) => Math.max(i.w.length, i.c.includes('|') ? 0 : i.c.length + 34))),
  plate: (c) => {
    const m = matchNow(c.game, c.play), t = c.ended ? m.turns[c.i] : null, k = markOf(c.play, c.i), it = c.words[c.i];
    if (t) {
      const who = sideName(c, t.side), you = who === 'You';
      if (t.end === 'won') { const w = sideName(c, t.winner!); return w !== 'You' && byName(c) ? `${w} wins this game.` : `${w} win this game.`; }
      if (t.end) return 'A draw. Nobody has a line.';
      const right = t.ok && it.c ? `“${it.c}” is right. ` : '';
      if (t.ok) return `${right}${who} ${you || !byName(c) ? 'take' : 'takes'} the square.`;
      // Whose mistake it was is said: the computer's go must never look like the learner's.
      const give = boardOf(c.game.settings).give, them = sideName(c, (1 - t.side) as Side);
      return `${!you && byName(c) ? `${who} got that wrong.` : you ? 'Not this time.' : `Not this time, ${who.toLowerCase()}.`} ${give ? (them !== 'You' && byName(c) ? `${them} gets the square.` : `${them} get the square.`) : 'The square stays open.'}`;
    }
    if (k.q !== undefined) return it.w;
    if (computersTurn(c.play, c.people, m.side)) return 'The computer is choosing a square…';
    if (byName(c)) return sideName(c, m.side) === 'You' ? 'Your turn. Choose a square.' : `${sideName(c, m.side)} is choosing a square.`;
    return mayAnswer(c.play, c.people, c.me, m.side) ? `${SIDES[m.side]}, it’s your turn. Choose a square.` : `${SIDES[m.side]} are choosing a square.`;
  },
  panel: (c): Panel | null => {
    const m = matchNow(c.game, c.play), k = markOf(c.play, c.i);
    if (c.ended || k.q === undefined || m.over) return null;
    const all = things(c.game), it = all[promptAt(all.length, seedOf(c.play), m.board.length, m.game, k.q)], a = answerOf(it.c), id = `${c.i}`, can = mayAnswer(c.play, c.people, c.me, m.side), them = byName(c) ? `${sideName(c, m.side)} is answering.` : `${SIDES[m.side]} are answering.`;
    if (computersTurn(c.play, c.people, m.side)) return { id, how: 'wait', can: false, note: 'The computer is thinking…' };
    if (a.how === 'choose') return { id, how: 'choose', can, note: can ? '' : them, options: [...a.options].sort((x, y) => chance(`${seedOf(c.play)}:${c.i}:${x}`) - chance(`${seedOf(c.play)}:${c.i}:${y}`)).map((o) => ({ v: 'a:' + o, label: o })) };
    if (a.how === 'type') return { id, how: 'type', can, note: can ? '' : them };
    // Said aloud: the other side says whether it was good. Alone, the learner does, honestly.
    const one = alone(c.people) && !watched(c.people, c.me), judge = one || mayAnswer(c.play, c.people, c.me, (1 - m.side) as Side);
    return { id, how: 'say', can: judge, note: one ? 'Say your answer aloud. Was it a good one?' : can && !judge ? `Say your answer aloud. ${mateOf(c.people, c.me)?.name ?? 'The other side'} decides.` : judge ? 'Listen to their answer. Do you accept it?' : them, yes: one ? 'Yes, take the square' : 'Accept it', no: one ? 'Not this time' : 'Don’t accept it' };
  },
  reply: (c, v) => {
    const m = matchNow(c.game, c.play), k = markOf(c.play, c.i), what = v.slice(2);
    if (m.over || c.ended || computersTurn(c.play, c.people, m.side)) return c.play;
    const can = mayAnswer(c.play, c.people, c.me, m.side);
    if (v.startsWith('q:')) { const q = Number(what); return can && k.q === undefined && m.board[q] === null ? noted(c.play, c.i, { q, /* The teacher's go is never counted as the learner's. */ ...(pairOf(c.people)?.teacher.id === c.me ? { c: 1 as const } : {}) }, c.g) : c.play; }
    if (k.q === undefined) return c.play;
    const all = things(c.game), a = answerOf(all[promptAt(all.length, seedOf(c.play), m.board.length, m.game, k.q)].c);
    if (v === 'ok' || v === 'no') {
      if (a.how !== 'say' || watched(c.people, c.me) || !(alone(c.people) || mayAnswer(c.play, c.people, c.me, (1 - m.side) as Side))) return c.play;
      return v === 'ok' ? answerRight(c.game, c.play, c.i, c.g, c.me) : lostTurn(c.game, c.play, c.i, 'not accepted', c.g, c.me);
    }
    if (!can || a.how === 'say' || !what.trim()) return c.play;
    return a.right.some((r) => sameWords(r, what)) ? answerRight(c.game, c.play, c.i, c.g, c.me) : lostTurn(c.game, c.play, c.i, what.trim().slice(0, 80), c.g, c.me);
  },
  auto: (c) => {
    const play = joined(c.play, c.people), m = matchNow(c.game, play);
    if (m.over || c.ended || !computersTurn(play, c.people, m.side)) return play;
    const b = boardOf(c.game.settings), go = computerGo(m.board, m.side, b.size, b.row, b.level, `${seedOf(play)}:${c.i}`), at = c.g - c.from, k = markOf(play, c.i), q = k.q ?? go.q;
    if (at >= go.after) {
      const t = c.from + go.after, all = things(c.game), a = answerOf(all[promptAt(all.length, seedOf(play), m.board.length, m.game, q)].c), wrong = a.options.filter((o) => !a.right.some((r) => sameWords(r, o)));
      const next = noted(play, c.i, { q, c: 1 }, c.g);
      return go.right ? answerRight(c.game, next, c.i, t, COMPUTER) : lostTurn(c.game, next, c.i, wrong[Math.floor(chance(`${seedOf(play)}:${c.i}:said`) * wrong.length)] ?? 'I don’t know', t, COMPUTER);
    }
    return k.q === undefined && at >= go.after * 0.4 ? noted(play, c.i, { q, c: 1 }, c.g) : play;
  },
  facts: (c) => {
    const m = matchNow(c.game, c.play), many = boardOf(c.game.settings, c.play.bo).best > 1, at = c.ended ? m.turns[c.i]?.side : m.side;
    return ([0, 1] as Side[]).map((s) => {
      const name = byName(c) ? sideName(c, s).replace('The computer', 'Computer') : SIDES[s] + (crowd(c.people).some((p) => p.id === c.me) && sideOf(c.play, c.me) === s ? ' (you)' : '');
      return { icon: s ? 'o' as const : 'x' as const, text: many ? `${name} ${m.wins[s]}` : name, now: !m.over && at === s };
    });
  },
  result: (c) => {
    const m = matchNow(c.game, c.play), w = winnerOf(m), who = w === null ? '' : sideName(c, w), games = m.wins[0] + m.wins[1] + m.drawn;
    return { title: w === null ? 'A draw' : who !== 'You' && byName(c) ? `${who} wins` : `${who} win`, line: games > 1 ? `${Math.max(...m.wins)} to ${Math.min(...m.wins)}${m.drawn ? `, ${m.drawn} drawn` : ''}` : '', stars: byName(c) && pairOf(c.people)?.teacher.id !== c.me ? (w === null ? 2 : who === 'You' ? 3 : 1) : null };
  },
  progress: (g, play) => { const m = matchNow(g, play), theirs = Object.values(play.a).filter((k) => (k.r || k.x) && !k.c).length; return `Crosses ${m.wins[0]}, noughts ${m.wins[1]} · ${rightCount(play)} of ${theirs} right`; },
};

// Odd one out --------------------------------------------------------------------------------------

const oddNow = (c: Ctx) => { const all = things(c.game), it = all[baseOf(c.i)], k = markOf(c.play, c.i), shown = shownSet(it, c.i, seedOf(c.play)); return { all, it, k, shown, found: k.p ? shown[k.q ?? -1] ?? null : null, why: whyOf(all, it, c.game.settings) }; };
const many = (c: Ctx) => crowd(c.people).length > 1;
/** One of several people has chosen. When more than half agree, it is the group's answer. */
const settleVotes = (c: Ctx, play: MiniPlay): MiniPlay => {
  const k = markOf(play, c.i), say = many(c) && !c.ended ? agreed(k, crowd(c.people)) : null;
  if (say === null) return play;
  return judge({ ...c, play: noted(play, c.i, { k: (k.k ?? 0) + 1 }, c.g) }, say);
};
const judge = (c: Ctx, v: string): MiniPlay => {
  const { all, it, k, shown, found, why } = oddNow(c), what = v.slice(2), right = (q?: number) => { const n = k.n || k.c ? 0 : bonusFor(streakOf(c.play) + 1), more = { ...(n ? { b: n } : {}), ...(q !== undefined ? { q } : {}) }; return answerRight(c.game, Object.keys(more).length ? noted(c.play, c.i, more, c.g) : c.play, c.i, c.g, c.me); };
  if (v.startsWith('t:') && !k.p) {
    const n = Number(what), t = shown[n];
    if (!t || k.w?.includes(t.w)) return c.play;
    if (!t.odd) return answerWrong(c.game, c.play, c.i, t.w, c.g, c.me);
    return why && (why === 2 || t.why) ? noted(c.play, c.i, { p: 1, q: n }, c.g) : right(n);
  }
  if (!found) return c.play;
  if (why === 1 && v.startsWith('a:') && reasonsFor(all, it, found, `${seedOf(c.play)}:${c.i}`).includes(what) && !k.w?.includes(what)) return sameWords(what, found.why) ? right() : answerWrong(c.game, c.play, c.i, what, c.g, c.me);
  if (why === 2 && v === 'ok') return right();
  if (why === 2 && v === 'no') return answerRight(c.game, noted(c.play, c.i, { n: (k.n ?? 0) + 1 }, c.g), c.i, c.g, c.me);
  return c.play;
};
export const ODD: Partial<KindRules> = {
  noun: ['set', 'sets'], plain: 'classic', hide: ['time'], ask: () => 'Which is the odd one out?', answer: (i) => i.w,
  rush: { name: 'It gets faster', hint: 'Each set has a little less time than the one before.', always: true, ends: (_, placed, n, s) => setTime(s, n, placed > 0) },
  touch: 'Tap the one that doesn’t belong.', keys: 'Or press the number on the odd one: 1, 2, 3…',
  list: (g) => things(g).map((i) => { const odd = setOf(i).filter((x) => x.odd); return { w: odd.map((x) => x.w).join(' or '), c: odd.map((x) => x.why).filter(Boolean).join(' ') || setOf(i).map((x) => x.w).join(', ') }; }),
  hold: (i) => Math.min(2, i.c.length / 40),
  letters: (g) => Math.max(40, ...things(g).map((i) => i.c.length + 14)),
  plate: (c) => {
    const { shown, found, k } = oddNow(c), odd = found ?? shown.find((x) => x.odd)!;
    if (c.ended) return [k.o ? 'Out of time.' : '', cap(odd.w) + endMark(odd.w), odd.why].filter(Boolean).join(' ');
    return found ? `Why is “${found.w}” the odd one out?` : 'Which is the odd one out?';
  },
  panel: (c): Panel | null => {
    const { all, it, k, found, why } = oddNow(c);
    if (c.ended || !found || !why) return null;
    const id = `${c.i}:${k.k ?? 0}`, votes = many(c) ? votesOf(k, crowd(c.people)) : [];
    if (why === 2) return { id, how: 'say', can: true, note: many(c) ? 'Say your reason to the group.' : 'Say your reason aloud.', show: found.why, yes: 'That’s right', no: 'Not quite' };
    return { id, how: 'choose', can: true, long: true, note: many(c) ? agree(votes.length, c) : '', options: reasonsFor(all, it, found, `${seedOf(c.play)}:${c.i}`).map((r) => ({ v: 'a:' + r, label: r, tried: k.w?.includes(r), votes: votes.filter((x) => x.c === 'a:' + r).map((x) => x.name) })) };
  },
  reply: (c, v) => {
    if (c.ended) return c.play;
    const k = markOf(c.play, c.i);
    // A group chooses together: each says what they think.
    if (!many(c) || v === 'ok' || v === 'no') return judge(c, v);
    return settleVotes(c, noted(c.play, c.i, { v: { ...k.v, [c.me]: { k: k.k ?? 0, c: v } } }, c.g));
  },
  // Somebody left, and the rest agree already.
  auto: (c) => settleVotes(c, c.play),
  note: (c) => { const { k, found } = oddNow(c); return many(c) && !c.ended && !found ? agree(votesOf(k, crowd(c.people)).length, c) : ''; },
  facts: (c) => { const n = streakOf(c.play); return n > 1 ? [{ text: `${n} in a row` }] : []; },
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const agree = (n: number, c: Ctx) => (n ? `${n} of ${crowd(c.people).length} have chosen. Agree on one.` : 'Choose together. Most of you need to agree.');

// What’s missing -----------------------------------------------------------------------------------

export const trayNow = (g: MiniGame, seed: string, i: number): Tray => trayAt(things(g), g.settings, seed, i);
const whole = (g: MiniGame, all: MiniItem[], t: Tray, k: number) => sentenceFor(g.settings.frame ?? '', all[t.answers[k]].w, besideOf(all, t, k));
export const MISSING: Partial<KindRules> = {
  noun: ['round', 'rounds'], plain: 'classic', fixed: true, hide: ['time', 'shuffle'], ask: () => 'What’s missing?', answer: (i) => i.c,
  touch: 'Look at everything. Then name the missing thing.', keys: 'Or press the number of the answer.',
  picks: (g, play, i) => trayNow(g, seedOf(play), i).answers,
  list: (g, play) => {
    const all = things(g), n = roundsIn(g.settings, play && seedOf(play));
    return Array.from({ length: n }, (_, r) => {
      if (!play) return { w: `Round ${r + 1}`, c: '' };
      const t = trayAt(all, g.settings, seedOf(play), r);
      return { w: t.answers.map((x) => all[x].w).join(' and '), c: t.answers.map((_, k) => whole(g, all, t, k).join('')).join(' ') };
    });
  },
  hold: (i) => Math.min(2, i.c.length / 40),
  letters: (g) => Math.max(24, (g.settings.frame?.length ?? 0) + 2 * Math.max(0, ...things(g).map((i) => i.w.length))),
  plate: (c) => {
    const t = trayNow(c.game, seedOf(c.play), c.i), at = c.g - c.from, all = things(c.game), k = markOf(c.play, c.i);
    if (c.ended) return t.answers.map((_, n) => cap(whole(c.game, all, t, n).join(''))).join(c.game.settings.frame?.trim() ? ' ' : ' and ');
    if (at < t.see) return 'Look carefully.';
    if (at < asksFrom(t)) return 'Something is changing…';
    return k.p && t.answers.length > 1 ? 'Yes. And what else?' : QUESTION[t.kind];
  },
  panel: (c): Panel | null => {
    const t = trayNow(c.game, seedOf(c.play), c.i), k = markOf(c.play, c.i), all = things(c.game), s = c.game.settings, id = `${c.i}:${k.p ?? 0}`;
    if (c.ended || c.g - c.from < asksFrom(t)) return null;
    const next = t.answers.findIndex((x) => x !== k.q);
    if (s.by === BY.say) return { id, how: 'say', can: true, note: s.frame?.trim() ? `Say the answer in a sentence: ${s.frame.trim()}` : 'Say the answer aloud. Then look at it.', show: t.answers.map((_, n) => cap(whole(c.game, all, t, n).join(''))).join(' '), first: true, yes: 'I was right', no: 'Not this time' };
    if (s.by === BY.type) { const [a, , b] = whole(c.game, all, t, next); return { id, how: 'type', can: true, frame: s.frame?.trim() ? [a, b] : undefined }; }
    return { id, how: 'choose', can: true, options: trayChoices(all, t, s, seedOf(c.play), c.i).map((x) => ({ v: 'a:' + all[x].w, label: all[x].w, tried: k.w?.includes(all[x].w), got: !!k.p && k.q === x })) };
  },
  reply: (c, v) => {
    const t = trayNow(c.game, seedOf(c.play), c.i), k = markOf(c.play, c.i), all = things(c.game), said = v.slice(2).trim();
    if (c.ended || c.g - c.from < asksFrom(t)) return c.play;
    if (v === 'ok') return answerRight(c.game, c.play, c.i, c.g, c.me);
    if (v === 'no') return lostTurn(c.game, c.play, c.i, 'not this time', c.g, c.me);
    if (!said) return c.play;
    const hit = t.answers.find((x) => namesThing(said, all[x].w));
    if (hit === undefined) return k.w?.some((w) => sameWords(w, said)) ? c.play : answerWrong(c.game, c.play, c.i, said.slice(0, 60), c.g, c.me);
    if (k.p && k.q === hit) return c.play;
    return t.answers.length > 1 && !k.p ? noted(c.play, c.i, { p: 1, q: hit }, c.g) : answerRight(c.game, c.play, c.i, c.g, c.me);
  },
};
