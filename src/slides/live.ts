// Activities, games and things that live on a screen, as slides. An activity whose words can stand at the front of
// the room is written on the slide; a board is the app's own drawing; what only works on learners' screens is left
// out and said in the window (test/lesson-slides-decided.mjs has the decision for every card of the Add window).
import type { Block, CutCard, Run } from '../lib/worksheet';
import type { ActivityConfig, ActivityItem } from '../communicative/model';
import { ACTIVITY_LABELS, plainText } from '../communicative/model';
import { printActivity } from '../communicative/print';
import { crosswordLetters, crosswordOf, hangmanPattern, slotCells, wordOf } from '../communicative/gameModel';
import { isEvidence } from '../communicative/pairModel';
import { snapGroup, snapQuestion } from '../communicative/snap';
import { fishQuestion, fishSets } from '../communicative/goFish';
import { passLines } from '../communicative/passWrite';
import { thingToWrite } from '../communicative/paperShapes';
import { cueAttrs, cueField } from '../lib/cueCards';
import { miniName, type MiniGame } from '../minigames/model';
import { mix, px, SLIDE, type El, type Para } from './deck';
import { frame, heightOf, textOf, widest } from './text';
import { boxed, card, choices, disc, drawArea, drawn, drawStack, gallery, gameUnit, gapH, kicker, letterGrid, matching, named, pills, plainRuns, say, scale, small, stackH, table, textEls, twoColumns, words, writeOn, type At, type Ctx, type Marker, type Unit } from './pieces';
import { cardWords, unitsOf } from './units';

type Live = Extract<Block, { kind: 'live' }>;
/** last: the list's last number, so that every line starts at the same place. */
const nth = (n: number, last = n): Marker => ({ text: String(n), tone: 'accent', hang: Math.max(1.5, 0.75 + String(last).length * 0.52) });
const letter = (n: number, big = true) => String.fromCharCode((big ? 65 : 97) + (n % 26));
/** The same order every time for the same words, so a slide made again is the same slide. */
export function mixed<T>(list: readonly T[], seed: string): T[] {
  let h = 17;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; const j = h % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.length > 2 && out.every((x, i) => x === list[i]) ? [...out.slice(1), out[0]] : out;
}
const plainHtml = (html: string) => html.replace(/<(?:\/li|\/p|br|\/h\d|\/span|\/small)[^>]*>/g, '\n').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '’').replace(/&nbsp;/g, ' ').split('\n').map((t) => t.trim()).filter(Boolean);

/** The card stock of a role or cue card. */
const STOCK = { fill: '#fffdf6', line: '#ece7da' };
type CardWords = { kicker?: Run[]; title?: Run[]; inner: Unit[]; pic?: Unit | null; note?: Run[]; n?: string };
/** What is on a card: its small name and title over a dashed line, then the rest. */
function onCard(c: Ctx, o: CardWords, big = false): Unit[] {
  const { th } = c, tag = o.kicker?.length ? plainRuns(o.kicker) : '', named = !!o.title?.length && !!plainRuns(o.title).trim();
  const top = (size: number): Para[] => [{ runs: [...(tag ? [{ ...kicker(th, `\u00a0${tag}\u00a0`, size).runs[0], mark: frame('Role', { high: 1.35, radius: 9, fill: mix(th.card, th.bright, 0.14) }) }, { t: named ? '\u00a0\u00a0' : '', face: th.read, size, color: th.ink }] : []), ...(named ? textOf(o.title!, { theme: th, size: Math.round(size * (big ? 1.5 : 1.12)), face: th.read, bold: true }, 'ask') : [])].filter((r) => r.t), lead: Math.round(size * (big ? 1.9 : 1.5)) }];
  const head: Unit[] = tag || named ? [{ kind: 'text', gap: 0, keep: true, h: (size, w) => heightOf(top(size), w) + 9 * px(th, size), draw: (size, at) => [...textEls('Card name', top(size), at, th), ...(o.inner.length || o.pic ? [{ k: 'line' as const, name: 'Rule', x1: at.x, y1: at.y + at.h, x2: at.x + at.w, y2: at.y + at.h, color: mix(th.ink, STOCK.fill, 0.75), lw: 1, dash: true }] : [])] }] : [];
  return [...head, ...o.inner.map((u, i) => (i || !head.length ? u : { ...u, gap: 0.45 })), ...(o.note?.length && plainRuns(o.note).trim() ? [words(c, o.note, { label: true, color: th.soft, scale: 0.84, gap: 0.6 })] : [])];
}
const cardEls = (c: Ctx, at: At, P: number, n?: string): El[] => {
  const { th } = c, exam = th.style === 'exam', r = 10 * P;
  return [{ k: 'shape', name: 'Card', shape: exam ? 'rect' : 'round', radius: r, ...at, ...(exam ? { fill: th.card, line: th.ink, lw: 1 } : { fill: STOCK.fill, line: STOCK.line, lw: 1, shadow: true }) }, ...(exam ? [] : [{ k: 'shape' as const, name: 'Card edge', shape: 'top' as const, radius: Math.min(r, 0.07), x: at.x, y: at.y, w: at.w, h: 0.075, fill: mix(th.bright, '#ffffff', 0.12) }]), ...(n ? textEls('Card number', [say(th, n, 18, { color: mix(th.soft, '#ffffff', 0.05), align: 'right' })], { x: at.x + at.w - 0.75, y: at.y + at.h - 0.42, w: 0.62, h: 0.38 }, th, { valign: 'middle' }) : [])];
};
/** Cards beside each other, as they lie in the lesson: as many in a row as can still be read. */
function cardsOut(c: Ctx, list: CardWords[]): Unit[] {
  const { th } = c, G = 0.3, WIDE = SLIDE.w - 1.5, all = list.map((o) => ({ o, inner: onCard(c, o) })), side = (size: number) => 18 * px(th, size), top = (size: number) => 17 * px(th, size), low = (size: number, n?: string) => (n ? 0.36 : 14 * px(th, size));
  const tall = (x: (typeof all)[number], size: number, w: number) => top(size) + stackH(x.inner, size, w - side(size) * 2) + (x.o.pic ? 1.7 : 0) + low(size, x.o.n);
  const wide = (cols: number, w: number, size: number) => (cols === 1 ? Math.min(w, 520 * px(th, size)) : (w - G * (cols - 1)) / cols);
  const cols = [list.length === 4 ? 2 : Math.min(3, list.length), 2, 1].find((k) => k <= list.length && all.every((x) => tall(x, 22, wide(k, WIDE, 22)) <= 5)) ?? 1;
  const row = (some: typeof all, from: number): Unit => ({
    kind: 'block', seam: true, gap: 0.8, chars: some.reduce((n, x) => n + x.inner.reduce((m, u) => m + (u.chars ?? 20), 0), 0), most: 26, h: (size, w) => Math.max(...some.map((x) => tall(x, size, wide(cols, w, size)))), ...(some.some((x) => x.o.pic) ? { grow: () => 4.8 } : {}),
    draw: (size, at, mode) => some.flatMap((x, k): El[] => {
      const w = wide(cols, at.w, size), P = px(th, size), box = { x: at.x + k * (w + G), y: at.y, w, h: at.h }, ih = stackH(x.inner, size, w - side(size) * 2), room = at.h - top(size) - ih - low(size, x.o.n);
      return [...cardEls(c, box, P, x.o.n), ...drawStack(x.inner, size, { x: box.x + side(size), y: at.y + top(size), w: w - side(size) * 2, h: ih }, mode, th), ...(x.o.pic ? x.o.pic.draw(size, { x: box.x + side(size), y: at.y + top(size) + ih + 0.12, w: w - side(size) * 2, h: Math.max(0.6, room - 0.16) }, mode) : [])];
    }),
    ...(some.length === 1 ? { split: (size: number, w: number, room: number) => {
      const x = some[0], iw = wide(cols, w, size) - side(size) * 2;
      let used = top(size) + low(size, x.o.n), k = 0;
      for (; k < x.inner.length; k++) { const more = x.inner[k].h(size, iw) + (k ? gapH(x.inner[k], size) : 0); if (used + more > room) break; used += more; }
      while (k > 0 && x.inner[k - 1].keep) k--;
      return k > 0 && k < x.inner.length ? [row([{ o: { ...x.o, pic: undefined }, inner: x.inner.slice(0, k) }], from), row([{ o: x.o, inner: x.inner.slice(k) }], from)] as [Unit, Unit] : null;
    } } : {}),
  });
  return Array.from({ length: Math.ceil(all.length / cols) }, (_, r) => row(all.slice(r * cols, r * cols + cols), r * cols));
}

/** One card for a game, on a slide of its own: read from anywhere in the room. */
function bigCard(c: Ctx, o: CardWords): Unit {
  const { th } = c, PAD = 0.45, word = !o.inner.length && !o.pic && !o.kicker?.length, inner = word ? [words(c, o.title ?? [], { bold: true, scale: 2.2, align: 'center' })] : onCard(c, o, true), pw = o.pic ? 0.42 : 0, iw = (w: number) => (w - PAD * 2) * (1 - pw) - (pw ? 0.3 : 0);
  return {
    kind: 'block', alone: true, chars: inner.reduce((n, u) => n + (u.chars ?? 20), 0), h: (size, w) => Math.max(o.pic ? 3.4 : 1.6, stackH(inner, size, iw(w)) + PAD * 2), grow: () => (o.pic ? 5 : 3.6),
    draw: (size, at, mode) => { const w = iw(at.w), h = stackH(inner, size, w); return [...cardEls(c, at, px(th, size)), ...drawStack(inner, size, { x: at.x + PAD, y: at.y + (o.pic || !word ? PAD : (at.h - h) / 2), w, h }, mode, th), ...(o.pic ? o.pic.draw(size, { x: at.x + PAD + w + 0.3, y: at.y + PAD, w: at.w - PAD * 2 - w - 0.3, h: at.h - PAD * 2 }, mode) : [])]; },
  };
}

/** Cards in a grid, with a number to choose them by. back: what the answer slide shows on each. */
function cardGrid(c: Ctx, cards: { front: Run[]; back?: Run[]; pic?: Unit | null }[], o: { numbers?: boolean; letters?: boolean } = {}): Unit[] {
  const { th } = c, longest = Math.max(...cards.map((x) => plainRuns(x.front).length + (x.back ? plainRuns(x.back).length : 0)));
  const cols = cards.length === 1 ? 1 : longest > 150 ? 1 : longest > 70 || cards.length === 2 || cards.length === 4 ? 2 : longest > 24 || cards.length <= 6 ? 3 : 4, rows = cols === 1 ? 2 : cols === 4 ? 3 : 2, per = cols * rows;
  const out: Unit[] = [];
  for (let from = 0; from < cards.length; from += per) {
    const some = cards.slice(from, from + per), lines = Math.ceil(some.length / cols);
    const text = (x: (typeof some)[number], size: number, mode: 'ask' | 'answers'): Para[] => {
      const u = words(c, x.front, { align: 'center', bold: !!x.back }), back = x.back ? words(c, x.back, { align: 'center', color: th.accent, gap: 0.3, label: true }) : null;
      return [...u.paras!(size, 0, mode), ...(back && mode === 'answers' ? back.paras!(size, 0, mode).map((p) => ({ ...p, before: 8 })) : [])];
    };
    const pad = o.numbers || o.letters ? 0.62 : 0.2, inner = (w: number) => (w - 0.25 * (cols - 1)) / cols - pad * 2;
    out.push({
      kind: 'block', seam: true, gap: 0.5, most: 30,
      h: (size, w) => lines * Math.max(1.1, Math.max(...some.map((x) => heightOf(text(x, size, 'answers'), inner(w)))) + 0.36 + (some.some((x) => x.pic) ? 1.5 : 0)) + (lines - 1) * 0.25,
      grow: () => (cards.length === 1 ? 3 : 4.9),
      draw: (size, at, mode) => {
        const cw = (at.w - 0.25 * (cols - 1)) / cols, ch = Math.min(2.6, (at.h - 0.25 * (lines - 1)) / lines);
        return some.flatMap((x, i): El[] => {
          const box = { x: at.x + (i % cols) * (cw + 0.25), y: at.y + Math.floor(i / cols) * (ch + 0.25), w: cw, h: ch }, paras = text(x, size, mode), th2 = x.pic ? heightOf(paras, inner(at.w)) : 0;
          return [
            ...card(`Card ${from + i + 1}`, paras, box, th, { pad: x.pic ? [ch - th2 - 0.12, pad, 0.1, pad] : [0.1, pad, 0.1, pad], ...(x.pic ? { valign: 'bottom' as const } : {}) }),
            ...(x.pic ? x.pic.draw(size, { x: box.x + 0.2, y: box.y + 0.12, w: cw - 0.4, h: Math.max(0.6, ch - th2 - 0.32) }, mode) : []),
            ...(o.numbers || o.letters ? [disc(th, o.letters ? letter(from + i) : String(from + i + 1), box.x + 0.33, box.y + 0.33, 0.42, { line: th.line })] : []),
          ];
        });
      },
    });
  }
  return out;
}

const listed = (c: Ctx, list: Run[][], from = 1): Unit[] => list.map((runs, i) => words(c, runs, { kind: 'question', ...(list.length > 1 ? { marker: nth(from + i, from + list.length - 1) } : {}), gap: 0.62 }));
const inLetters = (c: Ctx, list: Run[][]): Unit[] => list.map((runs, i) => words(c, runs, { kind: 'question', marker: { text: letter(i), tone: 'accent', hang: 1.5 }, gap: 0.55 }));

async function activityUnits(c: Ctx, b: Live, a: ActivityConfig): Promise<Unit[]> {
  const { th } = c, name = ACTIVITY_LABELS[a.kind], S = a.settings;
  const runsOf = (i: ActivityItem, field: string, plain = ''): Run[] => c.task.activityRuns?.[i.id]?.[field] ?? [{ t: plain }];
  const title = (i: ActivityItem): Run[] => runsOf(i, 'title', i.title.trim() || plainText(i.content));
  const pic = (p: ActivityItem['picture']) => (p?.src ? gallery(c, [{ src: p.src, size: 'l', label: '', alt: p.alt, caption: undefined }]) : null);
  const body = async (i: ActivityItem) => { const blocks = c.task.activityBlocks?.[i.id] ?? []; return plainText(i.content).trim() === i.title.trim() ? [] : unitsOf(c, blocks); };
  const useful = (t?: string): Unit[] => (t?.trim() ? [boxed(c, (z) => [kicker(th, 'Useful language', z, th.soft)], t.split('\n').filter((x) => x.trim()).map((x, i) => words(c, [{ t: x }], { gap: i ? 0.25 : 0 })))] : []);
  // How to play, the words to call and the answers go in the speaker notes, as they do in the teacher's notes on paper.
  try { for (const p of printActivity(a, { sheet: true, renderItem: () => '' })) if (p.teacher) c.say(p.label, plainHtml(p.html).filter((t) => t !== p.label)); } catch { /* an activity that isn't finished has no notes */ }
  if (b.answers.length) c.say('Answers', b.answers.map((x) => [x.label, x.text].filter(Boolean).join(': ')));
  const board = async (width = 1000) => { const p = await c.draw({ activity: b }, width); return p ? [drawn(p, `${name}: ${a.items.map((i) => i.title.trim() || plainText(i.content)).filter(Boolean).join('; ')}`, null, { name, most: 5.6 })] : listed(c, a.items.map(title)); };
  // The words on a board are small from the back of the room: they're large on the slides after it.
  const squares = (): Unit[] => {
    const all = a.items.flatMap((i, n) => { const own = i.special && i.special !== 'start' && i.special !== 'finish' ? [] : title(i); return plainRuns(own).trim() ? [words(c, own, { kind: 'question', marker: nth(n + 1, a.items.length), gap: 0.5 })] : []; });
    if (!a.items.some((i) => (i.title.trim() || plainText(i.content)).length > 22)) return [];
    const col = (list: Unit[]) => twoColumns(list.slice(0, Math.ceil(list.length / 2)), list.slice(Math.ceil(list.length / 2)), th), out: Unit[] = [];
    // As few slides as they need, with about as many on each.
    let n = 1, each = all.length;
    const parts = () => Array.from({ length: n }, (_, k) => all.slice(k * each, (k + 1) * each)).filter((x) => x.length);
    while (each > 2 && (each > 24 || parts().some((x) => col(x).h(20, SLIDE.w - 1.4) > 4.4))) each = Math.ceil(all.length / ++n);
    if (all.length) parts().forEach((x) => out.push({ ...col(x), page: true, most: 24 }));
    return out;
  };
  const pairsOf = (items: ActivityItem[]) => {
    const right = mixed(items.map((_, i) => i), a.id + a.kind);
    // Six pairs at a time, so each half is large enough to read.
    const out: Unit[] = [];
    for (let k = 0; k < items.length; k += 6) { const some = items.slice(k, k + 6), order = right.filter((i) => i >= k && i < k + 6); out.push({ ...matching(c, some.map((it, i) => ({ n: String(k + i + 1), runs: title(it), to: order.indexOf(k + i) })), order.map((i, n) => ({ letter: letter(n, false), runs: runsOf(items[i], 'match', items[i].match ?? '') }))), seam: true }); }
    return out;
  };
  switch (a.kind) {
    case 'board': case 'counters': case 'languageMaze': { const drawing = await board(1100); return [...drawing, ...(drawing[0]?.kind === 'picture' ? squares() : []), ...useful(S.useful)]; }
    case 'bingo': {
      const size = S.gridSize ?? 4, n = size * size - (S.freeCentre ? 1 : 0);
      return [words(c, [{ t: `Draw a card with ${size} × ${size} squares. Write ${n} of these in it.` }], { label: true, bold: true, keep: true }), a.items.some((i) => i.picture?.src && !plainRuns(title(i)).trim()) ? gallery(c, a.items.flatMap((i) => (i.picture?.src ? [{ src: i.picture.src, size: 'm', label: '', alt: i.picture.alt }] : []))) ?? pills(c, a.items.map((i) => ({ runs: title(i) }))) : pills(c, a.items.map((i) => ({ runs: title(i) })))];
    }
    case 'dominoes': case 'memory': case 'findPartner':
      if (a.items.some((i) => i.picture?.src || i.matchPicture?.src)) {
        const got = a.items.flatMap((i) => { const p = i.picture?.src ? i.picture : i.matchPicture; return p?.src ? [{ p, i }] : []; });
        const pics = gallery(c, got.map(({ p }) => ({ src: p.src, size: 'm', label: '', alt: p.alt })), got.map((_, k) => letter(k)));
        if (pics && got.length === a.items.length) { const order = mixed(got, a.id); return [pics, pills(c, order.map(({ i, p }) => ({ runs: [{ t: (p === i.picture ? i.match : i.title) || i.title || '' }] }))), { ...answerList(c, got.map(({ i, p }, k) => `${letter(k)}  ${(p === i.picture ? i.match : i.title) || i.title}`)), only: 'answers' }]; }
      }
      return pairsOf(a.items);
    case 'tiles': return pairsOf(a.items);
    case 'snap': return [words(c, [{ t: snapQuestion(a) }], { label: true, bold: true, keep: true }), ...groupCards(c, a.items.map((i) => ({ name: '', words: snapGroup(i) })), a.id)];
    case 'goFish': {
      const sets = fishSets(a.items), ask = a.items.find((i) => i.title.trim());
      return [...(ask ? [words(c, [{ t: `“${fishQuestion(a, ask)}”` }], { bold: true, keep: true })] : []), ...groupCards(c, sets.map((s) => ({ name: s.name, words: s.cards.map((i) => i.title) })), a.id)];
    }
    case 'strips': {
      const order = mixed(a.items, a.id);
      return [...inLetters(c, order.map(title)), writeOn(c, a.items.map((i) => letter(order.indexOf(i))).join('   '), { gap: 0.7, w: 8 })];
    }
    case 'cue': case 'caseConference': {
      const kinds: Record<string, string> = { information: 'Information', secret: 'Secret objective', opinion: 'Opinion', problem: 'Problem', character: '', role: '', evidence: 'Evidence' }, out: Unit[] = [];
      // What a partner has on their card is for them alone. So the cards stay on paper, in the speaker notes too, and the slide
      // says to look at them. Everybody reads the evidence; a card with no partner is no secret either.
      const own = a.items.filter((i) => a.kind === 'cue' || !isEvidence(i)), secret = own.length > 1, cards = secret ? a.items.filter((i) => !own.includes(i)) : a.items;
      const made: CardWords[] = [];
      for (const [n, i] of cards.entries()) {
        const more = kinds[i.cardType ?? ''] ?? '';
        made.push({ ...(cards.length > 1 ? { n: String(n + 1) } : {}), ...(more ? { kicker: [{ t: more }] } : {}), title: i.title.trim() ? runsOf(i, 'title', i.title) : [], pic: pic(i.picture), inner: [...(await body(i)), ...useful(i.useful || (a.kind === 'cue' ? S.useful : ''))] });
      }
      out.push(...cardsOut(c, made));
      if (secret) {
        c.leave(name, 'cards');
        c.say('Cards', own.map((i, n) => [a.kind === 'cue' ? `${letter(n)}:` : '', plainRuns(title(i)).trim() && `${plainRuns(title(i)).trim()}.`, plainText(i.content).trim() === i.title.trim() ? '' : plainText(i.content).trim()].filter(Boolean).join(' ')));
        out.push(words(c, [{ t: 'Look at your card. Don’t show it to anyone.' }], { kind: 'question', bold: true, gap: 0.9 }), ...useful([S.useful, ...own.map((i) => i.useful)].filter((t) => t?.trim()).filter((t, n, all) => all.indexOf(t) === n).join('\n')));
      }
      if (a.kind === 'caseConference' && (S.caseQuestion?.trim() || S.caseOptions?.length)) out.push({ ...words(c, [{ t: S.caseQuestion?.trim() || 'What do you decide?' }], { kind: 'question', bold: true, keep: !!S.caseOptions?.length }), page: true }, ...(S.caseOptions?.length ? [choices(c, S.caseOptions.map((t, i) => ({ letter: letter(i), runs: [{ t }] })), [])] : []));
      return out;
    }
    case 'taboo': return a.items.map((i): Unit => bigCard(c, { title: title(i), pic: pic(i.picture), inner: [...(i.taboo?.length ? [words(c, [{ t: 'Don’t say' }], { label: true, bold: true, color: th.accent, keep: true }), ...i.taboo.filter((t) => t.trim()).map((t, n) => words(c, runsOf(i, `taboo.${n}`, t), { gap: 0.25, marker: { text: '×', tone: 'soft', hang: 1.1 } }))] : [])] }));
    case 'backToBoard': return a.items.map((i): Unit => bigCard(c, { title: [{ t: wordOf(i) }], pic: pic(i.picture), inner: [] }));
    case 'survey': return (await Promise.all(a.items.map(async (i, n): Promise<Unit[]> => { const p = pic(i.picture); return [{ ...words(c, title(i), { kind: 'question', bold: true, ...(a.items.length > 1 ? { marker: nth(n + 1) } : {}), keep: true, gap: 0.9 }) }, ...(p ? [p] : []), ...(i.options?.length ? [choices(c, i.options.map((t, k) => ({ letter: letter(k, false), runs: runsOf(i, `options.${k}`, t) })), [], {})] : [])]; }))).flat();
    case 'findSomeone': return [words(c, [{ t: 'Find someone who …' }], { label: true, bold: true, color: th.accent, keep: true }), ...a.items.map((i, n) => words(c, runsOf(i, 'title', i.title).map((r, k) => (k ? r : { ...r, t: (r.t ?? '').replace(/^\s*find someone who\s*(?:…|\.\.\.)?\s*/i, '') })), { kind: 'question', marker: nth(n + 1), gap: 0.45 })), ...useful(S.useful)];
    case 'ranking': return [...cardGrid(c, mixed(a.items, a.id).map((i) => ({ front: title(i), pic: pic(i.picture) })), { letters: true }), ...useful(S.useful)];
    case 'opinion': return a.items.flatMap((i): Unit[] => { const p = pic(i.picture); return [{ ...words(c, title(i), { kind: 'question', bold: true, scale: 1.15, keep: true, gap: 0.9 }), seam: true }, ...(p ? [{ ...p, keep: true }] : []), { ...scale(c, 5, S.lowLabel || 'Strongly disagree', S.highLabel || 'Strongly agree', false), gap: 0.8, keep: !!S.askReason }, ...(S.askReason ? [words(c, [{ t: 'Because …' }], { italic: true, color: th.soft })] : [])]; });
    case 'spot': {
      // Partners look at different pictures, so neither is shown to the class: they print, one each.
      c.leave(name, 'cards');
      if (S.differences?.length) c.say('Differences', S.differences.map((d) => d.label));
      return [words(c, [{ t: 'Look at your picture. Don’t show it to your partner.' }], { kind: 'question', bold: true }), ...useful(S.useful)];
    }
    case 'speaking': {
      const t = S.seconds ?? 60, m = Math.floor(t / 60), s = t % 60;
      const long = S.timerDirection === 'up' ? '' : [m ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : '', s ? `${s} seconds` : ''].filter(Boolean).join(' ');
      return [...a.items.filter((i) => plainRuns(title(i)).trim()).map((i) => words(c, title(i), { kind: 'question', bold: true })), ...(long ? [pills(c, [{ runs: [{ t: `Time: ${long}` }] }])] : [])];
    }
    case 'guessChart': return cardGrid(c, a.items.map((i) => ({ front: [{ t: thingToWrite(i.title) }] })), { numbers: true });
    case 'logicGrid': {
      const rows = S.logicRows ?? [], cols = S.logicColumns ?? [], grid = table(c, { kind: 'table', head: true, rows: [['', ...cols], ...rows.map((r) => [r, ...cols.map(() => '')])], cells: [['', ...cols].map((t) => [{ t }]), ...rows.map((r) => [[{ t: r, bold: true }], ...cols.map(() => [{ t: ' ' }])])], ...(S.logicSolution ? { fill: [['', ...cols.map(() => '')], ...rows.map((_, r) => ['', ...cols.map((_c, k) => (S.logicSolution![r] === k ? '✓' : ''))])] } : {}) });
      return [...listed(c, a.items.map(title)), ...(grid ? [{ ...grid, seam: true, gap: 0.9 }] : [])];
    }
    case 'formFill': return [...(S.formTitle ? [words(c, [{ t: S.formTitle }], { kind: 'heading', bold: true, scale: 1.15, keep: true })] : []), ...a.items.flatMap((i): Unit[] => {
      const label = [...title(i), ...(i.required === false ? [{ t: ' (optional)', italic: true }] : [])], kind = i.fieldKind ?? 'short';
      const head = words(c, label, { kind: 'question', bold: true, label: true, keep: true, gap: 0.6 });
      if (kind === 'tick' || kind === 'choice') return [head, { ...pills(c, (i.options ?? []).map((t, n) => ({ runs: [{ t: kind === 'tick' ? '□  ' : '○  ' }, ...runsOf(i, `options.${n}`, t)] }))), gap: 0.3 }];
      if (kind === 'rating') return [head, scale(c, 5)];
      return [head, writeOn(c, S.hasAnswerKey ? i.accepted?.[0] : undefined, { w: kind === 'date' ? 5 : undefined })];
    })];
    case 'passWrite': return [...a.items.map((i) => i.title.trim()).filter(Boolean).map((t) => words(c, [{ t }], { bold: true, kind: 'question' })), words(c, [{ t: `Write the next line, then pass it on. ${passLines(a)} lines in each story.` }], { label: true, color: th.soft })];
    case 'pairedCrossword': {
      const { rows, cols, slots } = crosswordOf(a.items), cells: string[][] = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: cols }, () => (r ? '■' : ''))), fill: string[][] = cells.map((r) => r.map(() => ''));
      const said = Object.fromEntries(a.items.map((i) => [i.id, crosswordLetters(wordOf(i))]));
      slots.forEach((s) => slotCells(s).forEach((at, k) => { const [r, col] = at.split(',').map(Number); if (k === 0) cells[r + 1][col] = String(s.n); else if (cells[r + 1][col] === '■') cells[r + 1][col] = ' '; fill[r + 1][col] = said[s.item]?.[k] ?? ''; }));
      c.leave(name, 'print');
      return rows ? [letterGrid(c, { kind: 'table', rows: cells, fill })] : [];
    }
    case 'hangman': return a.items.map((i): Unit => bigCard(c, { inner: [words(c, [{ letters: hangmanPattern(wordOf(i), []).map((ch) => ch || '_').join(''), ans: wordOf(i) }], { align: 'center', kind: 'question', scale: 1.8 }), ...(i.question?.trim() ? [words(c, [{ t: i.question }], { align: 'center', color: th.soft, italic: true, gap: 1.2 })] : [])] }));
    case 'ships': case 'secretPicture': {
      // What a pair needs is private, so each has a printed sheet. The slide has the words for every square.
      c.leave(name, 'print');
      const down = a.items.map((i) => i.title.trim()), across = a.items.map((i) => (i.match ?? '').trim()).filter(Boolean);
      const grid = table(c, { kind: 'table', head: true, rows: [['', ...across], ...down.filter(Boolean).map((r) => [r, ...across.map(() => ' ')])] });
      return grid ? [{ ...grid, most: 22 }] : [];
    }
    case 'sealedBids': return a.items.flatMap((i, n) => { const ok = i.verdict === 'correct'; return [words(c, title(i), { kind: 'question', marker: nth(n + 1), keep: true, gap: 0.6 }), { ...verdict(c, ok ? 'Correct' : i.correction?.trim() || 'Not correct', ok) }]; });
    case 'compareAccounts': return listed(c, a.items.map(title));
    default: return listed(c, a.items.map(title).filter((r) => plainRuns(r).trim()));
  }
}

/** Whether a sentence is right, under it on the answer slide. */
function verdict(c: Ctx, text: string, ok: boolean): Unit {
  const { th } = c, u = words(c, [{ t: `${ok ? '✓' : '→'} ${text}` }], { label: true, bold: true, color: th.accent });
  return { kind: 'question', gap: 0.08, h: (size, w) => u.h(size, w - 0.6), draw: (size, at, mode) => (mode === 'answers' ? u.draw(size, { ...at, x: at.x + 0.6, w: at.w - 0.6 }, mode) : []) };
}
const answerList = (c: Ctx, lines: string[]): Unit => { const { th } = c, paras = (size: number) => lines.map((t, i) => say(th, t, size, { bold: true, color: th.accent, ...(i ? { before: 6 } : {}) })); return { kind: 'block', gap: 0.4, page: true, h: (size, w) => heightOf(paras(size), w), draw: (size, at) => textEls('Answers', paras(size), at, th) }; };

/** Cards that go together in groups: mixed up, then sorted on the answer slide. */
function groupCards(c: Ctx, groups: { name: string; words: string[] }[], seed: string): Unit[] {
  const { th } = c, all = mixed(groups.flatMap((g) => g.words), seed).filter((t) => t.trim());
  const rows = (size: number): Para[][] => groups.map((g) => [{ runs: [...(g.name ? say(th, g.name + '   ', size, { bold: true, color: th.accent }).runs : []), ...say(th, g.words.filter((t) => t.trim()).join(g.name ? ',  ' : '  =  '), size, { face: th.read }).runs], lead: Math.round(size * 1.35) }]);
  return [
    pills(c, all.map((t) => ({ runs: [{ t }] }))),
    { kind: 'block', only: 'answers', page: true, gap: 0.4, h: (size, w) => rows(size).reduce((n, p) => n + heightOf(p, w - 0.5) + 0.34, 0), draw: (size, at) => { let y = at.y; return rows(size).flatMap((p) => { const h = heightOf(p, at.w - 0.5) + 0.24, w = Math.min(at.w, Math.max(6, widest(p) + 0.6)), els = card('Group', p, { x: at.x, y, w, h }, th, { pad: [0.08, 0.2, 0.08, 0.25] }); y += h + 0.1; return els; }); } },
  ];
}

export async function liveUnits(c: Ctx, b: Live): Promise<Unit[]> {
  const { th } = c, a = b.attrs, paper = () => unitsOf(c, b.blocks);
  switch (b.type) {
    case 'communicativeActivity': return b.activity ? activityUnits(c, b, b.activity) : [];
    case 'miniGame': {
      const mini = (a.mini ?? {}) as Partial<MiniGame>, kind = miniName(mini.game as MiniGame['game']), title = String(mini.title ?? '').trim(), name = title ? `${title} (${kind})` : kind;
      const link = c.games[String(a.id ?? '')], onPaper = b.blocks.length > 1;
      if (!link && !onPaper) { c.leave(name, 'link'); return []; }
      const out: Unit[] = link ? [gameUnit(c, title || kind, link)] : [];
      if (onPaper) {
        const units = await paper();
        out.push(...units);
        if (b.answers.length) { c.say('Answers', b.answers.map((x) => x.text)); const lines = b.answers.length === 1 ? b.answers[0].text.split(/, (?=\d+ )/) : b.answers.map((x) => `${x.n}  ${x.text}`); out.push(...lines.map((t, i): Unit => ({ ...words(c, [{ t: t.replace(/^\d+\s+/, '') }], { label: true, bold: true, color: th.accent, marker: nth(Number(/^\d+/.exec(t)?.[0] ?? i + 1)), gap: 0.35 }), only: 'answers', ...(i ? {} : { page: true }) }))); }
      }
      return out;
    }
    case 'cueCards': {
      const cue = cueAttrs(a), rich = (id: string, f: 'kicker' | 'title' | 'close' | 'note', plain: string): Run[] => (b.blocks.find((x): x is Extract<Block, { kind: 'cue' }> => x.kind === 'cue')?.rich?.[cueField(id, f)] ?? [{ t: plain }]);
      const some = cue.cards.filter((x) => x.title || x.text || x.points.some(Boolean));
      return cardsOut(c, some.map((x, n) => ({ ...(some.length > 1 ? { n: String(n + 1) } : {}),
        kicker: x.kicker ? rich(x.id, 'kicker', x.kicker) : [], title: rich(x.id, 'title', x.title), note: rich(x.id, 'note', x.note),
        inner: [...x.text.split('\n').filter((t) => t.trim()).map((t, i) => words(c, [{ t }], { bold: true, gap: i ? 0.35 : 0.6 })), ...x.points.filter((t) => t.trim()).map((t) => words(c, [{ t }], { marker: { text: '•', tone: 'accent', hang: 1 }, gap: 0.3 })), ...(x.close.trim() ? [words(c, rich(x.id, 'close', x.close), { gap: 0.4, italic: true })] : [])],
      })));
    }
    case 'randomPick': return cardsOf(c, b.cards, a.mode === 'wheel' || a.mode === 'cards' || a.mode === 'boxes');
    case 'flashDeck': return cardGrid(c, b.cards.map((x) => ({ front: cardWords(x), back: x.blocks.flatMap((y) => (y.kind === 'p' ? y.runs : [])) })));
    case 'speakingPractice': {
      c.leave('Speaking practice with AI', 'live');
      const roles = ([['learnerRole', 'Your role'], ['partnerRole', 'Your partner']] as const).filter(([k]) => String(a[k] ?? '').trim()), dark = '#173e36', green = '#487263', line = (who: string, t: string, gap = 0.4) => words(c, [{ t: who + ': ', bold: true }, { t }], { gap });
      return [boxed(c, (z) => [kicker(th, 'Speaking practice', z, green)], [...(a.title ? [words(c, [{ t: String(a.title) }], { bold: true, scale: 1.4, color: dark, keep: true, gap: 0.2 })] : []), ...(a.scenario ? [line('Your task', String(a.scenario))] : []), ...roles.map(([k, who]) => line(who, String(a[k]))), ...(a.focus ? [boxed(c, (z) => [kicker(th, 'Today’s focus', z, green)], [words(c, [{ t: String(a.focus) }], { bold: true })], { fill: '#f9fcfa', bar: '#5f9b86', radius: 4, pad: [10, 14] })] : [])], { fill: '#f2f8f4', line: '#cbded3', radius: 18, pad: [22, 24] })];
    }
    case 'board': {
      const name = a.mode === 'postits' ? 'Post-it wall' : 'Message board';
      c.leave(name, 'live');
      return String(a.prompt ?? '').trim() ? [named(c, name), words(c, [{ t: String(a.prompt) }], { kind: 'question', bold: true, keep: true, gap: 0.3 }), { ...drawArea(c), gap: 0.5 }] : [];
    }
    case 'drawBoard': return [...(a.prompt ? [words(c, [{ t: String(a.prompt) }], { kind: 'question', bold: true, keep: true })] : []), drawArea(c)];
    case 'upload': c.leave('File upload', 'live'); return a.note ? [words(c, b.blocks[0]?.kind === 'p' ? b.blocks[0].runs.slice(0, -1) : [{ t: String(a.note) }])] : [];
    case 'collab': c.leave(a.title ? `Shared document “${String(a.title)}”` : 'Shared document', 'live'); return [];
    case 'linkCard': return a.url ? [linkUnit(c, String(a.title || a.url), String(a.url), String(a.note ?? ''))] : [];
    case 'bankLink': c.leave('Notebook entry', 'live'); return [];
    case 'lessonLink': c.leave('Link to another task', 'live'); return [];
    case 'refList': c.leave('Reference list', 'live'); return [];
    case 'investigation': c.leave('Language investigation', 'live'); return a.prompt ? [words(c, [{ t: String(a.prompt) }], { kind: 'question' })] : [];
    case 'classroomGame': c.leave('Classroom game', 'live'); return [];
    case 'poll': c.leave('Poll', 'live'); return [];
    default: return paper();
  }
}

async function cardsOf(c: Ctx, cards: CutCard[], numbers: boolean): Promise<Unit[]> {
  // Cards with their own words, or with only a name.
  const full = await Promise.all(cards.map(async (x, i) => { const named = !/^Card \d+$/.test(x.title) || !x.blocks.length; return { x, named, inner: await unitsOf(c, x.blocks), text: x.blocks.flatMap((y, k) => (y.kind === 'p' ? [...(k ? [{ t: ' ' }] : []), ...y.runs] : [])), i }; }));
  if (full.every((f) => f.x.blocks.length <= 1 && f.x.blocks.every((y) => y.kind === 'p' && !y.runs.some((r) => r.pic || r.stack)) && plainRuns(f.text).length < 130)) return cardGrid(c, full.map((f) => ({ front: f.named ? [...cardWords(f.x).map((r) => (f.text.length ? { ...r, bold: true } : r)), ...(f.text.length ? [{ t: '\n' }, ...f.text] : [])] : f.text })), { numbers });
  return cardsOut(c, full.map((f) => ({ ...(full.length > 1 ? { n: String(f.i + 1) } : {}), title: f.named ? cardWords(f.x) : [], inner: f.inner })));
}

function linkUnit(c: Ctx, title: string, url: string, note: string): Unit {
  const { th } = c, where = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '');
  const paras = (size: number): Para[] => [kicker(th, 'Web page', size), { runs: say(th, title === url ? where : title, Math.round(size * 1.06), { face: th.read, bold: true, link: url }).runs, lead: Math.round(size * 1.4) }, ...(note ? [say(th, note, small(size, 0.8), { color: th.soft })] : []), say(th, `${where} ↗`, small(size, 0.76), { color: th.soft, link: url })];
  return { kind: 'block', gap: 0.7, h: (size, w) => heightOf(paras(size), Math.min(w, 560 * px(th, size)) - 32 * px(th, size)) + 28 * px(th, size), draw: (size, at) => { const P = px(th, size); return card('Link', paras(size), { ...at, w: Math.min(at.w, 560 * P) }, th, { radius: 14 * P, shadow: true, pad: [14 * P, 16 * P, 14 * P, 16 * P] }); } };
}
