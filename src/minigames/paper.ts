import type { JSONContent } from '@tiptap/core';
import type { Block, Run } from '../lib/worksheet';
import { answerOf, asksFrom, bareThing, besideOf, boardOf, BY, GAP, promptAt, sentenceFor, setOf, shownSet, trayAt, WHY, whyOf } from './classicRules';
import { gatesOf, linesIn, questionOf } from './dashRules';
import { pictureAt } from './dress';
import { kindOf } from './kinds';
import { MINI_SETTINGS, miniName, newMini, playable, wholeItems, type MiniGame } from './model';
import { optionsOf, rightOf } from './prizeRules';

export type MiniPaper = { blocks: Block[]; /** How many questions it numbers. */ count: number; /** Its lines of the answer key, by the question they start from. */ answers: { n: number; label?: string; text: string }[] };
const line = (t: string, more: Partial<Run> = {}): Block => ({ kind: 'p', runs: [{ t, ...more }] });
const range = (a: number, count: number) => (count > 1 ? { label: `${a}–${a + count - 1}` } : {});

/** What stands on paper for a minigame. Some have a paper version: a board to play on, sets or answers to circle, or a tray to
 *  study and cover. The others are played on screen only, and one line says so. The only place that decides it, so a code to
 *  scan can stand here too (worksheet.ts prints whatever this gives). `before`: how many questions the task has had. */
export function minigameOnPaper(attrs: JSONContent['attrs'], before = 0): MiniPaper {
  const had = attrs?.mini as MiniGame | null, mini: MiniGame = { ...newMini(), ...had, items: wholeItems(had?.items), settings: { ...MINI_SETTINGS, ...had?.settings } };
  const name = miniName(mini.game), title = mini.title.trim(), made = mini.game === 'noughts' ? board(mini, before) : mini.game === 'odd' ? sets(mini, before) : mini.game === 'missing' ? tray(mini, before) : mini.game === 'track' || kindOf(mini.game).card ? choices(mini, before) : null;
  return made ?? { blocks: [line(`${title ? `${title} (${name})` : name} is played on screen.`, { italic: true })], count: 0, answers: [] };
}

/** Its order on paper: always the same one for the same game. */
const seedFor = (g: MiniGame) => 'paper:' + g.items.map((i) => i.w).join('|');

function board(g: MiniGame, before: number): MiniPaper | null {
  const all = playable(g.items, 'noughts'), { size, row, give } = boardOf(g.settings), S = size * size; if (!all.length) return null;
  const boards = Math.max(1, Math.min(2, Math.floor(all.length / S))), blocks: Block[] = [line(`Two teams. One is crosses and one is noughts. Choose a square and answer. A right answer wins the square${give ? ', and a wrong one gives it to the other team' : ''}. ${row === 4 ? 'Four' : 'Three'} in a row wins.`)], key: string[] = []; let n = before;
  for (let b = 0; b < boards; b++) {
    const cells = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x): Run[] => {
      const it = all[promptAt(all.length, seedFor(g), S, b, y * size + x)], a = answerOf(it.c); n++;
      key.push(`${n} ${a.how === 'say' ? '(learners’ own answer)' : a.right.join(' / ')}`);
      return [{ num: n }, { t: ' ' + it.w }, ...(a.how === 'choose' ? [{ t: `\n${[...a.options].sort((p, q) => p.localeCompare(q, 'en')).join(' · ')}`, italic: true }] : [])];
    }));
    blocks.push({ kind: 'table', board: size, rows: cells.map((r) => r.map((c) => c.map((x) => x.t ?? '').join('').trim())), cells, structure: cells.map((r) => r.map(() => ({ header: false, colspan: 1, rowspan: 1 }))) });
  }
  return { blocks, count: n - before, answers: [{ n: before + 1, ...range(before + 1, n - before), text: key.join(', ') }] };
}

function sets(g: MiniGame, before: number): MiniPaper | null {
  const all = playable(g.items, 'odd'), seed = seedFor(g); if (!all.length) return null;
  const why = (g.settings.why ?? WHY.choose) !== WHY.none, choosing = all.some((it) => whyOf(all, it, g.settings) === 1);
  const blocks: Block[] = [line(`Circle the odd one out.${why ? ' Then write why.' : ''}`)], answers: MiniPaper['answers'] = [];
  // The reasons to choose from, each one once.
  const reasons = choosing ? [...new Set(all.flatMap((it) => setOf(it).map((x) => x.why).filter(Boolean)))].sort((a, b) => a.localeCompare(b, 'en')) : [];
  if (reasons.length > 1) blocks.push({ kind: 'box', label: '', words: reasons });
  all.forEach((it, i) => {
    const n = before + i + 1, set = shownSet(it, i, seed), odd = set.filter((x) => x.odd);
    blocks.push({ kind: 'p', runs: [{ num: n }, ...set.flatMap((x): Run[] => [...(x.p ? [{ t: ' ' }, { pic: { src: x.p, size: 's', mm: 20, label: '', alt: x.w } }] : []), { t: `\u2003${x.w}\u2003` }])] });
    if (why) blocks.push({ kind: 'lines', n: 0, count: 1 });
    answers.push({ n, text: odd.map((x) => (x.why && why ? `${x.w} (${x.why.replace(/[.\s]+$/, '')})` : x.w)).join(' / ') });
  });
  return { blocks, count: all.length, answers };
}

function choices(g: MiniGame, before: number): MiniPaper | null {
  const quiz = !!kindOf(g.game).card, all = quiz ? playable(g.items, g.game) : linesIn(g, null), seed = seedFor(g), answers: MiniPaper['answers'] = []; if (!all.length) return null;
  const blocks: Block[] = [line('Circle the right answer.')];
  all.forEach((it, i) => {
    const n = before + i + 1, right = quiz ? rightOf(it) : questionOf(it).right, pic = quiz ? pictureAt(it, 'c') : it.p?.[0], from = quiz ? optionsOf(g, it, seed + i) : gatesOf(g, it, seed + i);
    blocks.push({ kind: 'p', runs: [{ num: n }, ...(pic ? [{ t: ' ' }, { pic: { src: pic, size: 's' as const, mm: 20, label: '', alt: '' } }] : []), ...(it.c ? [{ t: ' ' + it.c }] : []), { t: '   ' }, { options: from.flatMap((x) => (x ? [x.w] : [])) }] });
    answers.push({ n, text: right });
  });
  return { blocks, count: all.length, answers };
}

function tray(g: MiniGame, before: number): MiniPaper | null {
  const all = playable(g.items, 'missing'); if (all.length < 4) return null;
  // The hardest round: as many things as there are, and up to three of them go.
  const seed = seedFor(g), t = trayAt(all, { ...g.settings, rounds: 1, change: 1 }, seed, 0), most = Math.min(all.length, g.settings.things ?? 10, 12), order = [...new Set([...t.before, ...all.map((_, i) => i)])].filter((x): x is number => x !== null).slice(0, most), goes = Math.min(3, Math.max(1, Math.floor(most / 3)));
  const full = { ...t, before: order, after: order.map((x, q) => (q % Math.ceil(most / goes) === 1 ? null : x)) }, places = full.after.flatMap((x, q) => (x === null ? [q] : [])), all3 = { ...full, kind: 'goes' as const, places, answers: places.map((q) => order[q]) };
  const study: Block = { kind: 'box', label: '', words: order.map((x) => all[x].w) }, pictures = order.some((x) => all[x].p?.[0]);
  const show = (list: number[]): Block => (pictures ? { kind: 'p', runs: list.flatMap((x): Run[] => (all[x].p?.[0] ? [{ pic: { src: all[x].p![0], size: 's', mm: 24, label: '', alt: all[x].w } }] : [{ t: `  ${all[x].w}  ` }])) } : { ...study, words: list.map((x) => all[x].w) } as Block);
  const left = [...full.after].filter((x): x is number => x !== null).reverse(), frame = (g.settings.frame ?? '').trim(), say = g.settings.by === BY.say, see = g.settings.see || Math.round(asksFrom(t)) + 15;
  const answers: MiniPaper['answers'] = [], blocks: Block[] = [line(`Look for ${see} seconds. Then cover the first box.`), show(order), line(`${places.length === 1 ? 'One thing is' : `${['', '', 'Two', 'Three'][places.length]} things are`} missing here. ${say ? 'Say' : 'Write'} what ${places.length === 1 ? 'it is' : 'they are'}.`), show(left)];
  all3.answers.forEach((x, k) => {
    const n = before + k + 1, [a, it, b] = sentenceFor(frame, all[x].w, besideOf(all, all3, k)), gap: Run = { blank: Math.max(16, (it.length + 4) * 2) };
    // Its verb would tell how many: on paper both stand there, to choose from. Everything after the gap is for the learner.
    const [p0, p1 = ''] = frame ? [frame.split(GAP)[0], frame.split(GAP).slice(1).join('…')] : ['', ''], rest = p1.split('…');
    blocks.push({ kind: 'p', runs: [{ num: n }, { t: ' ' }, ...(p0 ? [{ t: p0 }] : []), gap, ...rest.flatMap((x, i): Run[] => [...(i ? [{ blank: 24 } as Run] : []), ...(x ? [{ t: x }] : [])])] });
    answers.push({ n, text: frame ? a + it + b : bareThing(it) === it ? it : all[x].w });
  });
  return { blocks, count: places.length, answers };
}
