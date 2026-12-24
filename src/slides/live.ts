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
import { SLIDE, type El, type Para } from './deck';
import { heightOf, widest } from './text';
import { boxed, card, cardWords, choices, disc, drawArea, drawn, drawStack, gallery, gameUnit, letterGrid, matching, pills, plainRuns, say, scale, table, textEls, twoColumns, unitsOf, words, writeOn, type Ctx, type Marker, type Unit } from './units';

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

/** A card with a name, on a slide of its own: read from anywhere in the room. */
function bigCard(c: Ctx, o: { letter?: string; kicker?: Run[]; title?: Run[]; inner: Unit[]; pic?: Unit | null; note?: Run[] }): Unit {
  const { th } = c, P = 0.45, L = o.letter ? 0.85 : 0;
  const head: Unit[] = [...(o.kicker?.length ? [words(c, o.kicker, { label: true, bold: true, color: th.accent, scale: 0.85, keep: true, gap: 0 })] : []), ...(o.title?.length && plainRuns(o.title).trim() ? [{ ...words(c, o.title, { bold: true, scale: 1.3, keep: true, gap: 0.15 }) }] : [])];
  const inner = [...head, ...o.inner.map((u, i) => (i || !head.length ? u : { ...u, gap: 0.6 })), ...(o.note?.length && plainRuns(o.note).trim() ? [words(c, o.note, { label: true, italic: true, color: th.soft, gap: 0.7 })] : [])];
  const pw = o.pic ? 0.4 : 0, stack = (size: number, w: number) => inner.reduce((n, u, i) => n + u.h(size, w) + (i ? ((u.gap ?? 0.5) * size) / 72 : 0), 0);
  const iw = (w: number) => (w - P * 2 - L) * (1 - pw) - (pw ? 0.3 : 0);
  // A card with only a word on it has the word large, in the middle. One with a letter starts beside it.
  const word = !o.inner.length && !o.pic && !o.letter && !o.kicker?.length && !o.note?.length;
  if (word) inner.splice(0, inner.length, words(c, o.title ?? [], { bold: true, scale: 2, align: 'center' }));
  return {
    kind: 'block', alone: true, big: true, chars: inner.reduce((n, u) => n + (u.chars ?? 40), 0), h: (size, w) => Math.max(o.pic ? 3.4 : 1.6, stack(size, iw(w)) + P * 2), grow: () => (o.pic ? 5.2 : 4.6), most: 40,
    draw: (size, at, mode) => {
      const w = iw(at.w), h = stack(size, w), els: El[] = [{ k: 'shape', name: 'Card', shape: th.radius ? 'round' : 'rect', radius: th.radius * 1.6, ...at, fill: th.card, line: th.hair, lw: 1 }, { k: 'shape', name: 'Card edge', shape: 'rect', x: at.x + (th.radius ? 0.3 : 0), y: at.y, w: at.w - (th.radius ? 0.6 : 0), h: 0.08, fill: th.accent }];
      if (o.letter) els.push(disc(th, o.letter, at.x + P + 0.25, at.y + P + 0.04 + (head.length ? (size * (o.kicker?.length ? 0.85 : 1.3) * 1.36) / 144 : 0.27), 0.62, true, 24));
      els.push(...drawStack(inner, size, { x: at.x + P + L, y: at.y + (o.pic || o.letter ? P + (o.letter ? 0.04 : 0) : Math.max(P, (at.h - h) / (word ? 2 : 2.6))), w, h }, mode, th));
      if (o.pic) els.push(...o.pic.draw(size, { x: at.x + P + L + w + 0.3, y: at.y + P, w: at.w - P * 2 - L - w - 0.3, h: at.h - P * 2 }, mode));
      return els;
    },
    split: (size, w, room) => {
      let used = P * 2, k = 0;
      for (; k < inner.length; k++) { const more = inner[k].h(size, iw(w)) + (k ? ((inner[k].gap ?? 0.5) * size) / 72 : 0); if (used + more > room) break; used += more; }
      while (k > 0 && inner[k - 1].keep) k--;
      if (k <= head.length || k >= inner.length) return null;
      return [bigCard(c, { ...o, inner: inner.slice(head.length, k), note: undefined }), bigCard(c, { ...o, inner: inner.slice(k), pic: undefined, note: undefined })];
    },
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
            ...(o.numbers || o.letters ? [disc(th, o.letters ? letter(from + i) : String(from + i + 1), box.x + 0.33, box.y + 0.33, 0.42, false)] : []),
          ];
        });
      },
    });
  }
  return out;
}

const listed = (c: Ctx, list: Run[][], from = 1): Unit[] => list.map((runs, i) => words(c, runs, { kind: 'question', ...(list.length > 1 ? { marker: nth(from + i, from + list.length - 1) } : {}), gap: 0.62 }));
const lettered = (c: Ctx, list: Run[][]): Unit[] => list.map((runs, i) => words(c, runs, { kind: 'question', marker: { text: letter(i), tone: 'accent', hang: 1.5 }, gap: 0.55 }));

async function activityUnits(c: Ctx, b: Live, a: ActivityConfig): Promise<Unit[]> {
  const { th } = c, name = ACTIVITY_LABELS[a.kind], S = a.settings;
  const runsOf = (i: ActivityItem, field: string, plain = ''): Run[] => c.task.activityRuns?.[i.id]?.[field] ?? [{ t: plain }];
  const title = (i: ActivityItem): Run[] => runsOf(i, 'title', i.title.trim() || plainText(i.content));
  const pic = (p: ActivityItem['picture']) => (p?.src ? gallery(c, [{ src: p.src, size: 'l', label: '', alt: p.alt, caption: undefined }]) : null);
  const body = async (i: ActivityItem) => { const blocks = c.task.activityBlocks?.[i.id] ?? []; return plainText(i.content).trim() === i.title.trim() ? [] : unitsOf(c, blocks); };
  const useful = (t?: string): Unit[] => (t?.trim() ? [boxed(c, [say(th, 'Useful language', 20, { bold: true, color: th.accent })], t.split('\n').filter((x) => x.trim()).map((x, i) => words(c, [{ t: x }], { gap: i ? 0.25 : 0 })))] : []);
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
      return [...lettered(c, order.map(title)), writeOn(c, a.items.map((i) => letter(order.indexOf(i))).join('   '), { gap: 0.7, w: 8 })];
    }
    case 'cue': case 'caseConference': {
      const kinds: Record<string, string> = { information: 'Information', secret: 'Secret objective', opinion: 'Opinion', problem: 'Problem', character: '', role: '', evidence: 'Evidence' }, out: Unit[] = [];
      const cards = a.kind === 'cue' ? a.items : [...a.items.filter(isEvidence), ...a.items.filter((i) => !isEvidence(i))];
      let roles = 0;
      for (const i of cards) {
        const proof = a.kind === 'caseConference' && isEvidence(i), more = kinds[i.cardType ?? ''] ?? '';
        out.push(bigCard(c, { ...(proof || cards.length === 1 ? {} : { letter: letter(roles++) }), ...(more ? { kicker: [{ t: more }] } : {}), title: i.title.trim() ? runsOf(i, 'title', i.title) : [], pic: pic(i.picture), inner: [...(await body(i)), ...useful(i.useful || (a.kind === 'cue' ? S.useful : ''))] }));
      }
      if (a.kind === 'caseConference' && (S.caseQuestion?.trim() || S.caseOptions?.length)) out.push({ ...words(c, [{ t: S.caseQuestion?.trim() || 'What do you decide?' }], { kind: 'question', bold: true, keep: !!S.caseOptions?.length }), page: true }, ...(S.caseOptions?.length ? [choices(c, S.caseOptions.map((t, i) => ({ letter: letter(i), runs: [{ t }] })), [])] : []));
      return out;
    }
    case 'taboo': return a.items.map((i): Unit => bigCard(c, { title: title(i), pic: pic(i.picture), inner: [...(i.taboo?.length ? [words(c, [{ t: 'Don’t say' }], { label: true, bold: true, color: th.accent, keep: true }), ...i.taboo.filter((t) => t.trim()).map((t, n) => words(c, runsOf(i, `taboo.${n}`, t), { gap: 0.25, marker: { text: '×', tone: 'soft', hang: 1.1 } }))] : [])] }));
    case 'backToBoard': return a.items.map((i): Unit => bigCard(c, { title: [{ t: wordOf(i) }], pic: pic(i.picture), inner: [] })).map((u) => ({ ...u, most: 44 }));
    case 'survey': return (await Promise.all(a.items.map(async (i, n): Promise<Unit[]> => { const p = pic(i.picture); return [{ ...words(c, title(i), { kind: 'question', bold: true, ...(a.items.length > 1 ? { marker: nth(n + 1) } : {}), keep: true, gap: 0.9 }) }, ...(p ? [p] : []), ...(i.options?.length ? [choices(c, i.options.map((t, k) => ({ letter: letter(k, false), runs: runsOf(i, `options.${k}`, t) })), [], { indent: a.items.length > 1 ? 0.45 : 0 })] : [])]; }))).flat();
    case 'findSomeone': return [words(c, [{ t: 'Find someone who …' }], { label: true, bold: true, color: th.accent, keep: true }), ...a.items.map((i, n) => words(c, runsOf(i, 'title', i.title).map((r, k) => (k ? r : { ...r, t: (r.t ?? '').replace(/^\s*find someone who\s*(?:…|\.\.\.)?\s*/i, '') })), { kind: 'question', marker: nth(n + 1), gap: 0.45 })), ...useful(S.useful)];
    case 'ranking': return [...cardGrid(c, mixed(a.items, a.id).map((i) => ({ front: title(i), pic: pic(i.picture) })), { letters: true }), ...useful(S.useful)];
    case 'opinion': return a.items.flatMap((i): Unit[] => { const p = pic(i.picture); return [{ ...words(c, title(i), { kind: 'question', bold: true, scale: 1.15, keep: true, gap: 0.9 }), seam: true }, ...(p ? [{ ...p, keep: true }] : []), { ...scale(c, 5, S.lowLabel || 'Strongly disagree', S.highLabel || 'Strongly agree', false), gap: 0.8, keep: !!S.askReason }, ...(S.askReason ? [words(c, [{ t: 'Because …' }], { italic: true, color: th.soft })] : [])]; });
    case 'spot': {
      const views = (S.versions ?? []).flatMap((v, n) => { const p = gallery(c, [{ src: v.picture.src, size: 'full', label: '', alt: v.picture.alt }], [letter(n)]); return p ? [{ ...p, aside: undefined, alone: true } as Unit] : []; });
      if (S.differences?.length) c.say('Differences', S.differences.map((d) => d.label));
      return views;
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
    case 'hangman': return a.items.map((i): Unit => bigCard(c, { inner: [words(c, [{ letters: hangmanPattern(wordOf(i), []).map((ch) => ch || '_').join(''), ans: wordOf(i) }], { align: 'center', kind: 'question', scale: 1.7 }), ...(i.question?.trim() ? [words(c, [{ t: i.question }], { align: 'center', color: th.soft, italic: true, gap: 1.2 })] : [])] })).map((u) => ({ ...u, most: 44 }));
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
      return cue.cards.filter((x) => x.title || x.text || x.points.some(Boolean)).map((x) => bigCard(c, {
        kicker: x.kicker ? rich(x.id, 'kicker', x.kicker) : [], title: rich(x.id, 'title', x.title), note: rich(x.id, 'note', x.note),
        inner: [...x.text.split('\n').filter((t) => t.trim()).map((t, i) => words(c, [{ t }], { gap: i ? 0.35 : 0.6 })), ...x.points.filter((t) => t.trim()).map((t) => words(c, [{ t }], { marker: { text: '•', tone: 'accent', hang: 1 }, gap: 0.3 })), ...(x.close.trim() ? [words(c, rich(x.id, 'close', x.close), { gap: 0.4 })] : [])],
      }));
    }
    case 'randomPick': return cardsOf(c, b.cards, a.mode === 'wheel' || a.mode === 'cards' || a.mode === 'boxes');
    case 'flashDeck': return cardGrid(c, b.cards.map((x) => ({ front: cardWords(x), back: x.blocks.flatMap((y) => (y.kind === 'p' ? y.runs : [])) })));
    case 'speakingPractice': {
      c.leave('Speaking practice with AI', 'live');
      const roles = ([['learnerRole', 'You'], ['partnerRole', 'Your partner']] as const).filter(([k]) => String(a[k] ?? '').trim());
      return [...(a.title ? [words(c, [{ t: String(a.title) }], { kind: 'heading', bold: true, scale: 1.1, keep: true })] : []), ...(a.scenario ? [words(c, [{ t: String(a.scenario) }])] : []), ...(a.focus ? [words(c, [{ t: String(a.focus) }], { label: true, color: th.soft })] : []), ...roles.map(([k, who]) => boxed(c, [say(th, who, 22, { bold: true, color: th.accent })], [words(c, [{ t: String(a[k]) }])], { fill: th.card, line: th.hair }))];
    }
    case 'board': if (!String(a.prompt ?? '').trim()) { c.leave('Message board', 'live'); return []; } c.leave('Message board', 'live'); return [words(c, [{ t: String(a.prompt) }], { kind: 'question', bold: true })];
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
  if (full.every((f) => f.x.blocks.length <= 1 && f.x.blocks.every((y) => y.kind === 'p' && !y.runs.some((r) => r.pic || r.stack)) && plainRuns(f.text).length < 130)) return cardGrid(c, full.map((f) => ({ front: f.named ? [...cardWords(f.x).map((r) => (f.text.length ? { ...r, bold: true, kw: true } : r)), ...(f.text.length ? [{ t: '\n' }, ...f.text] : [])] : f.text })), { numbers });
  return full.map((f) => bigCard(c, { letter: String(f.i + 1), title: f.named ? cardWords(f.x) : [], inner: f.inner }));
}

function linkUnit(c: Ctx, title: string, url: string, note: string): Unit {
  const { th } = c;
  const paras = (size: number): Para[] => [{ runs: say(th, title, size, { bold: true, color: th.accent, u: true, link: url }).runs, lead: Math.round(size * 1.28) }, ...(title === url ? [] : [say(th, url.replace(/^https?:\/\//, ''), 20, { color: th.soft, before: 2 })]), ...(note ? [say(th, note, Math.min(size, 24), { face: th.read, before: 6 })] : [])];
  return { kind: 'block', gap: 0.5, h: (size, w) => heightOf(paras(size), w - 0.6) + 0.4, draw: (size, at) => card('Link', paras(size), { ...at, w: Math.min(at.w, Math.max(5, widest(paras(size)) + 0.7)) }, th, { pad: [0.2, 0.3, 0.2, 0.3] }) };
}
