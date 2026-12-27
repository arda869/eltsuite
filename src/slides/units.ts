// A task's blocks as pieces (pieces.ts): what each kind of question, box and element of a lesson becomes on a slide.
import type { Block, CutCard, Run } from '../lib/worksheet';
import { genreLabel } from '../lib/rubric';
import { isReading } from '../editor/readingLooks';
import { FACES } from '../lib/surveyScore';
import { CARD, mix, px, SLIDE, themeOf, type El } from './deck';
import { lookOf } from './look';
import { heightOf, plainOf, widest } from './text';
import { liveUnits } from './live';
import { diagramUnits } from './diagrams';
import { partsKnow, partUnits, quote, readingUnits, textBox } from './readings';
import { boxed, choices, disc, drawArea, drawn, drawStack, gallery, hint, indented, keyBox, kicker, letterGrid, lettered, matching, named, near, onAccent, ordering, PAPER, paraOf, pills, plainRuns, rowsOf, say, scale, small, sorting, soundUnit, stackH, stars, table, textEls, words, writeBox, writeOn, type Ctx, type Marker, type TextOpts, type Unit } from './pieces';

const listMarker = (t: string): Marker => ({ text: t, tone: 'accent', hang: Math.max(1.5, 0.9 + t.length * 0.5) });
type P = Extract<Block, { kind: 'p' }>;
type Names = { all: string[]; order: string[] };
const speakerIn = (b: Block): string => (b.kind === 'p' && b.runs[0]?.bold && / {3}$/.test(b.runs[0].t ?? '') ? b.runs[0].t!.trim() : '');

function paragraph(c: Ctx, b: P, names: Names): Unit[] {
  const out: Unit[] = [];
  // Pictures stand on their own, before or after the words they came with.
  const pics = b.runs.flatMap((r) => (r.pic ? [r.pic] : []));
  let runs = b.runs.filter((r) => !r.pic && r.t !== '');
  while (runs.length && runs[0].t !== undefined && !runs[0].t.trim() && pics.length) runs = runs.slice(1);
  const first = b.runs.findIndex((r) => r.t?.trim() || r.num !== undefined), picFirst = pics.length > 0 && b.runs.findIndex((r) => r.pic) < (first < 0 ? 1e9 : first);
  const pictures = pics.length ? gallery(c, pics) : null;
  if (pictures && picFirst) out.push(pictures);
  const stack = runs.find((r) => r.stack), said = runs.filter((r) => r !== stack);
  if (said.some((r) => (r.t ?? 'x').trim())) {
    let marker: Marker | undefined, rest = said;
    const asked = said.some((r) => r.num !== undefined || r.blank || r.letters || r.options) || !!stack, who = speakerIn(b);
    if (b.list) {
      const mark = b.mark;
      marker = mark ? listMarker(b.list === 'number' && /^\w+$/.test(mark) ? mark + '.' : mark) : { text: b.list === 'bullet' && b.mark === undefined ? '•' : '', tone: 'accent', hang: 1.4 };
    } else if (said[0]?.ol) { marker = { text: said[0].ol, tone: 'soft', hang: 1.3 }; rest = said.slice(1); }
    else if (who) { marker = { text: who, tone: names.order.indexOf(who) % 2 ? 'other' : 'name', hang: 0, all: names.all }; rest = said.slice(1); }
    if (rest[0]?.t) rest = [{ ...rest[0], t: rest[0].t.replace(/^ +/, '') }, ...rest.slice(1)];
    const long = plainRuns(rest).length;
    out.push(words(c, rest, b.heading ? { kind: 'heading', bold: true, scale: 1.08, keep: true, seam: true, gap: 0.9 } : { kind: asked ? 'question' : long > 180 ? 'reading' : 'text', marker, keep: !!stack, gap: marker?.tone === 'name' || marker?.tone === 'other' ? 0.5 : b.list ? 0.32 : 0.7 }));
  }
  if (stack) out.push(choices(c, stack.stack!.map((s, i) => ({ letter: /^\S+/.exec(s)?.[0] ?? '', runs: stack.stackRuns?.[i] ?? [{ t: s.replace(/^\S+\s+/, '') }] })), stack.right ?? [], { many: !!stack.many }));
  if (pictures && !picFirst) out.push(pictures);
  return out;
}

/** A question of the pack (sort, order, label, find the mistake…), as its own piece of the lesson. */
function packUnits(c: Ctx, node: NonNullable<Block['from']>, made: Block[]): Unit[] | null {
  const { th } = c, kind = String(node.attrs?.kind), data = (node.attrs?.data ?? {}) as Record<string, unknown>;
  const ps = made.filter((b): b is P => b.kind === 'p'), box = made.find((b) => b.kind === 'box'), lines = made.find((b) => b.kind === 'lines'), first = ps[0]?.runs ?? [], num = first[0]?.num !== undefined ? [first[0]] : [], said = first.slice(num.length);
  const wordsIn = (b: typeof box) => (b?.kind === 'box' ? b.words.map((w, i) => ({ runs: b.rich?.[i] ?? [{ t: w }] })) : []), ans = lines?.kind === 'lines' ? lines.ans : undefined;
  switch (kind) {
    case 'categorise': {
      const t = made.find((b) => b.kind === 'table');
      if (t?.kind !== 'table') return null;
      return [hint(c, 'Put each word in the right column.', num), { ...pills(c, wordsIn(box), { as: 'tray', moved: true }), gap: 0.4, keep: true }, sorting(c, t.rows[0].map((x, i) => (t.cells?.[0]?.[i]?.length ? t.cells[0][i] : [{ t: x }])), t.rows[0].map((_, i) => (t.fill ?? []).slice(1).flatMap((r) => (r[i] ? [r[i]] : []))))];
    }
    case 'transform': {
      const min = Number(data.min) || 0, max = Number(data.max) || 0, range = min && max ? (min === max ? `${min}` : `${min}–${max}`) : max ? `up to ${max}` : min ? `at least ${min}` : '';
      return ps.length < 2 ? null : [words(c, first, { kind: 'question', keep: true }), words(c, ps[1].runs, { kind: 'question', keep: !!range, gap: 0.45 }), ...(range ? [{ ...indented(c, hint(c, `${range} words, using the word in capitals`, [], { keep: false }), 18), gap: 0.35 }] : [])];
    }
    case 'highlight': {
      const k = said.findIndex((r) => r.t === ' ');
      return ps.length > 1 || k < 0 ? null : [words(c, [...num, ...said.slice(0, k)], { kind: 'question', bold: true, keep: true }), words(c, said.slice(k + 1), { kind: 'question', gap: 0.55 })];
    }
    case 'sentences': {
      const items = ps.slice(1).map((p) => p.runs.filter((r) => !r.ol)), order = (ans ?? '').split(/\s+/).map((l) => l.charCodeAt(0) - 65).filter((i) => i >= 0 && i < items.length), row = (runs: Run[], i: number) => ({ label: String(i + 1), runs });
      return [hint(c, 'Put the sentences in the right order.', num), { ...rowsOf(c, items.map(row), order.length === items.length ? order.map((from, i) => row(items[from], i)) : items.map(row), { filled: true }), gap: 0.35 }];
    }
    case 'label': {
      const pic = made.flatMap((b) => (b.kind === 'p' ? b.runs.flatMap((r) => (r.pic ? [r.pic] : [])) : []))[0], at = pic && gallery(c, [pic], undefined, ps[ps.length - 1].runs.filter((r) => r.blank).map((r) => r.ans ?? ''));
      return at ? [hint(c, 'Put each label on the right point.', num), { ...pills(c, wordsIn(box), { as: 'tray', moved: true }), gap: 0.4 }, { ...at, gap: 0.6 }] : null;
    }
    case 'odd': return [hint(c, 'Which one is different?', num), { ...pills(c, wordsIn(box), { as: 'big', right: box?.kind === 'box' ? box.right : undefined }), kind: 'question', gap: 0.4 }];
    case 'gapped': {
      // The first gap keeps its number: it stands in the gap.
      const one = said.findIndex((r) => r.blank);
      const after = said.find((r) => r.num !== undefined)?.num;
      if (one >= 0 && said[one - 1]?.num === undefined && (num.length || after)) said.splice(one, 0, num.pop() ?? { num: after! - 1 });
      const parts: Run[][] = [[]];
      said.forEach((r) => (r.t?.includes('\n') ? r.t.split('\n') : [null]).forEach((t, i) => { if (i) parts.push([]); parts[parts.length - 1].push(t === null ? r : { ...r, t }); }));
      const used = new Set(said.flatMap((r) => (r.blank && r.ans ? [r.ans] : []))), rows = ps.slice(1).map((p) => ({ label: p.runs[0]?.ol ?? '', runs: p.runs.slice(1) })), extra = rows.length - said.filter((r) => r.blank).length;
      return [hint(c, `Put the right sentence in each gap.${extra === 1 ? ' One sentence is extra.' : extra > 1 ? ` ${['', '', 'Two', 'Three', 'Four'][extra] ?? extra} sentences are extra.` : ''}`, num), ...parts.filter((x) => plainRuns(x).trim() || x.some((r) => r.blank)).map((x, i) => words(c, x, { kind: 'reading', gap: i ? 0.7 : 0.35 })), rowsOf(c, rows, rows.map((r) => ({ ...r, used: used.has(r.label) })))];
    }
    case 'crossword': case 'wordsearch': {
      const t = made.find((b) => b.kind === 'table'), cross = kind === 'crossword';
      if (t?.kind !== 'table') return null;
      // Every clue on its own line, under Across or Down.
      const lists = ps.slice(1).map((p) => ({ name: (p.runs[0]?.t ?? '').replace(/:\s*$/, ''), clues: plainRuns(p.runs.slice(1)).split(/\s+·\s+/).map((x) => /^(?:(\d+) )?(.*?)( \(\d+\))?$/.exec(x)!) }));
      const line = (m: RegExpExecArray, i: number) => words(c, [{ t: cross ? m[2] : m[0] }, ...(cross && m[3] ? [{ t: m[3], color: th.soft }] : [])], { ...(cross ? { marker: { text: m[1] ?? '', tone: 'accent' as const, hang: 1.2 } } : {}), scale: 0.94, gap: i ? 0.32 : 0.25 });
      return [letterGrid(c, t), ...lists.flatMap((l) => [cross ? named(c, l.name, th.soft) : hint(c, `Find ${l.clues.length} ${l.clues.length === 1 ? 'word' : 'words'}.`), ...l.clues.map(line)])];
    }
    case 'matching': {
      const letters = ((data.options as string[] | undefined) ?? []).filter(Boolean), names = made.find((b) => b.kind === 'callout'), asks = ps.filter((p) => p.runs.some((r) => r.blank));
      if (!letters.length || !asks.length) return null;
      const list = names?.kind === 'callout' ? names.blocks.flatMap((b, i): Run[] => (b.kind === 'p' ? [...(i ? [{ t: '\u00a0\u00a0\u00a0\u00a0 ' }] : []), { t: (b.runs[0]?.ol ?? '') + '\u00a0', bold: true }, ...b.runs.slice(1)] : [])) : [];
      return [...(list.length ? [c.th.style === 'exam' && names?.kind === 'callout' ? keyBox(c, names.blocks.flatMap((b) => (b.kind === 'p' ? [[{ t: (b.runs[0]?.ol ?? '') + '\u00a0\u00a0\u00a0', bold: true }, ...b.runs.slice(1)]] : []))) : words(c, list, { label: true, color: th.soft, scale: 0.86, keep: true })] : []), lettered(c, asks.map((p) => ({ runs: p.runs.filter((r) => !r.blank), right: p.runs.find((r) => r.blank)?.ans ?? '' })), letters)];
    }
    case 'dictation': { const n = /\((\d+) words\)/.exec(plainRuns(said))?.[1]; return [hint(c, `Listen to your teacher and write the sentence.${n ? ` ${n} words.` : ''}`, num), writeOn(c, ans, { n: 2, w: 9 })]; }
    case 'pairs': return ps.slice(1).map((p) => beside(c, p.runs.filter((r) => r.num), pills(c, (p.runs.find((r) => r.options)?.options ?? plainRuns(p.runs.filter((r) => !r.num)).split(' / ')).map((t) => ({ runs: [{ t }] })), { as: 'big', right: p.runs.find((r) => r.options)?.right?.[0] })));
    case 'fix': {
      const from = said.findIndex((r) => r.t?.startsWith('Find and correct')), text = said.slice(from + 1), was = plainRuns(text).split(/\s+/).filter(Boolean), now = (ans ?? '').split(/\s+/).filter(Boolean);
      let a = 0, z = 0;
      while (a < was.length && was[a] === now[a]) a++;
      while (z < was.length - a && z < now.length - a && was[was.length - 1 - z] === now[now.length - 1 - z]) z++;
      const fixed = now.slice(a, now.length - z).join(' ');
      return [words(c, [...num, ...text], { kind: 'question', keep: true, wrong: ans ? [a, was.length - z] : undefined }), { ...writeOn(c, fixed || (ans ? 'Leave it out' : undefined), { label: 'Correction' }), gap: 0.35 }];
    }
    case 'speaking': {
      const inner = ps.flatMap((p, i) => (i ? paragraph(c, p, { all: [], order: [] }) : [words(c, p.runs.filter((r) => !/^Speaking: $/.test(r.t ?? '')), { bold: true, scale: 1.1, keep: true })]));
      return [boxed(c, (s) => [kicker(th, 'Speaking', s, th.soft)], inner, { fill: th.card, line: th.style === 'young' ? th.line : th.hair, radius: 16, shadow: th.style === 'adult' })];
    }
  }
  return null;
}
/** A piece with a question's number before it. */
function beside(c: Ctx, num: Run[], u: Unit): Unit {
  const { th } = c, nw = (size: number) => (num.length ? widest([paraOf(c, num, size, 'ask')]) + 8 * px(th, size) : 0);
  return { ...u, kind: 'question', gap: near(th, 0.5), h: (size, w) => u.h(size, w - nw(size)), draw: (size, at, mode) => [...(num.length ? textEls('Number', [paraOf(c, num, size, 'ask')], { x: at.x, y: at.y, w: nw(size), h: Math.min(at.h, 38 * px(th, size)) }, th, { valign: 'middle' }) : []), ...u.draw(size, { ...at, x: at.x + nw(size), w: at.w - nw(size) }, mode)] };
}

/** What one block becomes. Pictures the app draws are made here, so everything after this is plain layout. */
async function blockUnits(c: Ctx, b: Block, names: Names): Promise<Unit[]> {
  const { th } = c;
  switch (b.kind) {
    case 'p': {
      // The chart, and how a sound is made, are drawings.
      const chart = b.runs.find((r) => r.phon);
      if (!chart) return paragraph(c, b, names);
      const card = chart.phon!.type === 'phonCard', alone = !plainRuns(b.runs.filter((r) => r !== chart)).trim(), sound = String(chart.phon!.a.sound ?? ''), how = chart.phon!.a.kind === 'how';
      // A sound's card in the middle of a sentence is written there, as its symbol.
      if (card && !how && !alone) return paragraph(c, b, names);
      const pic = await c.draw({ block: { kind: 'p', runs: [chart] } }, 640), rest = b.runs.filter((r) => r !== chart);
      if (!pic && card) return paragraph(c, b, names);
      return [...(alone ? [] : paragraph(c, { ...b, runs: rest }, names)), ...(pic ? [drawn(pic, !card ? 'The phonemic chart: the sounds of English' : how ? `How to make the sound /${sound}/` : `The sound /${sound}/`, null, { name: 'Sounds', ...(card && !how ? { most: 3 } : {}) })] : [])];
    }
    case 'box': return b.words.length ? [{ ...pills(c, b.words.map((w, i) => ({ runs: b.rich?.[i] ?? [{ t: w }], used: b.used?.includes(w) })), { as: b.right === undefined ? 'bank' : 'big', right: b.right }), ...(b.right === undefined ? { keep: true } : {}) }] : [];
    case 'match': return b.left.length ? [matching(c, b.left.map((t, i) => ({ n: String(b.n + i), runs: b.leftRuns?.[i] ?? [{ t }], to: b.key?.[i] ? b.key[i].charCodeAt(0) - 97 : -1 })), b.right.map((t, i) => ({ letter: String.fromCharCode(97 + i), runs: b.rightRuns?.[i] ?? [{ t }] })))] : [];
    case 'lines': {
      if (b.count === 0) {
        // A writing task: where it's written and how much to write, and the model on a slide of its own.
        const genre = genreLabel(b.from?.attrs?.genre), out: Unit[] = [...(genre ? [chip(c, genre)] : []), ...(b.prompt || b.from ? [writeBox(c, b.prompt ?? '')] : []), ...(b.prompt ? [{ ...words(c, [{ t: b.prompt[0].toUpperCase() + b.prompt.slice(1) }], { label: true, color: th.accent, scale: 0.86, gap: 0.5 }), instead: true }] : [])];
        if (b.ans) out.push(...[words(c, [{ t: 'A model answer' }], { label: true, bold: true, color: th.accent, keep: true }), ...b.ans.split(/\n+/).filter((t) => t.trim()).map((t) => words(c, [{ t }], { kind: 'reading' }))].map((u, i): Unit => ({ ...u, only: 'answers', ...(i ? {} : { page: true }) })));
        return out;
      }
      return b.ans ? [writeOn(c, b.ans)] : [];
    }
    case 'table': {
      if (b.rows.length > 1 && b.rows[0].every((x) => x === '') && !b.table && b.rows[1].length > 2 && b.rows.slice(1).every((r) => r.every((x) => [...x].length <= 2))) return [letterGrid(c, b)];
      // A board with pictures on its squares (Noughts and crosses) is drawn as on paper: a table's own cells hold words only.
      if (b.board && b.cells?.some((row) => row.some((x) => x.some((r) => r.pic)))) { const pic = await c.draw({ block: b }, 900); if (pic) return [drawn(pic, b.rows.flat().join('; '), null, { name: 'Board', most: 5.2 })]; }
      const t = table(c, b);
      return t ? [t] : [];
    }
    case 'note': return [words(c, [{ t: b.text }], { label: true, color: th.soft, scale: 0.86 })];
    case 'pagebreak': case 'nextcolumn': return [];
    case 'callout': return calloutUnits(c, b);
    case 'glossary': return b.items.length ? [{ ...words(c, [{ t: 'Useful words' }], { kind: 'heading', label: true, bold: true, color: th.accent, keep: true }), seam: true, page: b.items.length > 3 }, ...b.items.map((it) => words(c, [{ t: it.word, bold: true }, ...(it.d.ipa ? [{ t: ' ' }, { ipa: { text: it.d.ipa.replace(/^\/|\/$/g, ''), accent: 'RP', show: false } }] : []), ...(it.d.pos ? [{ t: ` (${it.d.pos})`, italic: true }] : []), { t: it.d.meaning ? `  ${it.d.meaning}` : '' }], { gap: 0.45 }))] : [];
    case 'dict': {
      const d = b.d as Record<string, string | undefined>, img = d.image ? gallery(c, [{ src: d.image, size: 'm', label: '', alt: b.word }]) : null;
      const inner = [
        words(c, [{ t: b.word, bold: true }], { scale: 1.5, color: th.accent, keep: true, lead: 0.86 }),
        ...(d.ipa || d.pos ? [words(c, [...(d.ipa ? [{ ipa: { text: d.ipa.replace(/^\/|\/$/g, ''), accent: 'RP', show: false } }, { t: '   ' }] : []), ...(d.pos ? [{ t: d.pos, italic: true }] : [])], { gap: 0.1, color: th.soft, keep: true })] : []),
        ...(d.meaning ? [words(c, [{ t: d.meaning }], { gap: 0.5 })] : []),
        ...(d.example ? [words(c, [{ t: '▸ ', color: th.accent }, { t: d.example.replace(/^["“]|["”]$/g, ''), italic: true }], { gap: 0.4 })] : []),
        ...(['forms', 'patterns', 'collocations', 'family'] as const).flatMap((k) => (d[k] ? [words(c, [{ t: `${{ forms: 'Forms', patterns: 'Patterns', collocations: 'Goes with', family: 'Word family' }[k]}  `, bold: true }, { t: d[k]! }], { gap: 0.4 })] : [])),
      ];
      return [...(img ? [img] : []), boxed(c, null, inner, { ...PAPER, radius: 2, pad: [16, 22], shadow: true })];
    }
    case 'form': return formUnits(c, b);
    case 'draw': return [...(b.prompt ? [words(c, [{ t: b.prompt }], { bold: true, keep: true })] : []), drawArea(c)];
    case 'timeline': case 'figure': case 'snake': case 'calendar': case 'clock': {
      const again: Block | null = b.kind === 'snake' ? (b.rings?.length ? b : null) : (b.kind === 'calendar' || b.kind === 'clock') && b.full ? { ...b, attrs: b.full } : null;
      const plain: Block = b.kind === 'snake' ? { ...b, rings: undefined } : b, wide = b.kind === 'clock' ? 460 : 640;
      // The words over and under it are text.
      const own = (b.kind === 'timeline' ? b.a : b.kind === 'calendar' || b.kind === 'clock' ? b.attrs : {}) as Record<string, unknown>, rich = 'rich' in b ? b.rich : undefined, line = (f: string, o: TextOpts) => (typeof own[f] === 'string' && (own[f] as string).trim() ? [words(c, rich?.[f]?.length ? rich[f] : [{ t: own[f] as string }], o)] : []);
      const [pic, answered] = await Promise.all([c.draw({ block: plain }, wide), again ? c.draw({ block: again, full: true }, wide) : null]);
      return pic ? [...line('title', { bold: true, keep: true }), ...line('prompt', { keep: true }), { ...drawn(pic, altOf(b), answered, { name: NAMES[b.kind], aside: b.kind === 'clock' }), ...(own.sentence ? { keep: true } : {}) }, ...line('sentence', { italic: true, align: 'center', gap: 0.4 })] : [];
    }
    case 'cue': case 'activity': return []; // an activity is a live block here (worksheet.ts, keyed)
    case 'panels': return panelUnits(c, b);
    case 'diagram': return diagramUnits(c, b, await cellTexts(b.cells.map((x) => x.blocks)));
    case 'media': { const s = c.sounds[b.id]; return s ? [soundUnit(c, s)] : []; }
    case 'subtask': {
      const inner = await unitsOf(c, b.blocks);
      return [band(c, b.letter, b.runs?.length ? b.runs : b.text ? [{ t: b.text }] : []), ...inner];
    }
    case 'live': return liveUnits(c, b);
  }
}
const NAMES: Record<string, string> = { timeline: 'Timeline', figure: 'Figure', snake: 'Word snake', calendar: 'Calendar', clock: 'Clock' };
function altOf(b: Block): string {
  if (b.kind === 'figure') { const f = b.figure as { title?: string; kind?: string }; return [b.caption, f.title].filter(Boolean).join('. ') || 'A chart or map'; }
  if (b.kind === 'timeline') { const a = b.a as unknown as { title?: string; sentence?: string }; return ['Timeline', a.title, a.sentence].filter(Boolean).join(': '); }
  if (b.kind === 'calendar') return `Calendar${b.attrs.title ? ': ' + String(b.attrs.title) : ''}`;
  if (b.kind === 'clock') return `Clock${b.attrs.prompt ? ': ' + String(b.attrs.prompt) : ''}`;
  if (b.kind === 'snake') return `Word snake: ${b.letters}`;
  return 'Picture';
}
/** The words in the boxes of a diagram, as runs: anything else in them is left to the app's own drawing. */
const cellTexts = async (cells: Block[][]) => cells.map((list) => list.map((b) => (b.kind === 'p' && !b.runs.some((r) => r.pic || r.stack) ? { runs: b.runs, bullet: b.list === 'bullet' } : null)));
/** Part of a task, with its letter: a band across the card, as in the lesson. */
function band(c: Ctx, letter: string, runs: Run[]): Unit {
  const { th } = c, young = th.style === 'young';
  const plan = (size: number, w: number) => { const P = px(th, size), D = Math.max(0.38, 24 * P), said = runs.length ? [paraOf(c, runs, size, 'ask', { bold: true, ...(young ? { label: true } : { color: th.accent }) })] : [], h = Math.max(D, said.length ? heightOf(said, w - D - 12 * P) : 0) + 16 * P; return { P, D, said, h }; };
  return {
    kind: 'heading', gap: near(th, 1), keep: true, seam: true,
    h: (size, w) => plan(size, w).h,
    draw: (size, at, mode) => {
      const p = plan(size, at.w), wide = at.w > SLIDE.w - 2, x = wide ? CARD.x : at.x, w = wide ? CARD.w : at.w;
      return [
        ...(th.style === 'exam' ? [{ k: 'line' as const, name: 'Rule', x1: x, y1: at.y, x2: x + w, y2: at.y, color: th.ink, lw: 1 }] : [{ k: 'shape' as const, name: 'Band', shape: 'rect' as const, x, y: at.y, w, h: p.h, fill: th.look.head.from, fade: th.look.head.to }, ...(th.look.head.line ? [at.y, at.y + p.h].map((y): El => ({ k: 'line', name: 'Band edge', x1: x, y1: y, x2: x + w, y2: y, color: th.look.head.line, lw: 1 })) : [])]),
        disc(th, letter, at.x + p.D / 2, at.y + p.h / 2, p.D, { ...onAccent(th), ...(young ? { fill: th.strong } : { square: true }) }),
        ...(p.said.length ? textEls('Instruction', mode ? p.said : p.said, { x: at.x + p.D + 11 * p.P, y: at.y, w: at.w - p.D - 11 * p.P, h: p.h }, th, { valign: 'middle' }) : []),
      ];
    },
  };
}
/** A word in a small grey pill: the kind of text to write. */
function chip(c: Ctx, t: string): Unit {
  const { th } = c, said = (size: number) => [say(th, t, small(size, 0.72), { bold: true, color: th.soft, align: 'center' })];
  return { kind: 'text', gap: near(th, 0.5), keep: true, h: (size) => 26 * px(th, size), draw: (size, at) => textEls('Kind of text', said(size), { x: at.x, y: at.y, w: widest(said(size)) + 24 * px(th, size), h: at.h }, th, { shape: th.radius ? 'round' : 'rect', radius: at.h / 2, fill: th.surface, valign: 'middle' }) };
}

/** Every box but a reading text looks the same in every lesson style: drawn as in a regular lesson. */
const regular = (c: Ctx): Ctx => (c.th.style === 'adult' ? c : { ...c, th: themeOf(lookOf(c.th.bright, 'adult'), 'adult', { embed: c.th.hand === 'kalam', dense: c.th.space < 1 }) });
async function calloutUnits(from: Ctx, b: Extract<Block, { kind: 'callout' }>): Promise<Unit[]> {
  const c = b.box && !b.part && !b.closed && b.style !== 'paper' && !isReading(b.style) ? regular(from) : from;
  if (b.part) return partUnits(c, b);
  if (b.style === 'names') return unitsOf(c, b.blocks);
  if (b.box) partsKnow(b);
  const inner = await unitsOf(c, b.blocks);
  const label = b.labelRuns?.length ? b.labelRuns : b.label.trim() ? [{ t: b.label }] : null;
  if (b.closed) {
    c.say(b.label.trim() || 'Reveal', inner.flatMap((u) => (u.paras ? [plainOf(u.paras(20, 11, 'answers'))] : [])).map((t) => t.replace(/\t/g, ' ')));
    return [closedBox(c, label ?? [{ t: 'What’s the answer?' }], inner)];
  }
  if (b.box && isReading(b.style)) return readingUnits(c, b, inner);
  return textBox(c, b, label, inner, from.th.style === 'young');
}
/** Something learners open: its button, and under it what it says, on the answer slide. */
function closedBox(c: Ctx, label: Run[], inner: Unit[]): Unit {
  const { th } = c;
  const plan = (size: number, w: number) => { const P = px(th, size), said = [paraOf(c, label, small(size, 0.84), 'ask', { bold: true, label: true, color: th.accent })], h = 36 * P; return { P, said, h, w: Math.min(w, widest(said) + 50 * P), gap: 8 * P }; };
  return {
    kind: 'block', gap: near(th, 0.7),
    h: (size, w) => { const p = plan(size, w); return p.h + (inner.length ? p.gap + stackH(inner, size, w - 36 * p.P) + 24 * p.P : 0); },
    draw: (size, at, mode) => {
      const p = plan(size, at.w), open = mode === 'answers' && inner.length, y = at.y + p.h + p.gap;
      return [
        { k: 'shape', name: 'Button', shape: th.radius ? 'round' : 'rect', radius: 10 * p.P, x: at.x, y: at.y, w: p.w, h: p.h, fill: th.card, line: th.style === 'exam' ? th.ink : th.line, lw: 1 },
        { k: 'shape', name: 'Chevron', shape: 'path', turn: open ? 90 : 0, x: at.x + 14 * p.P, y: at.y + p.h / 2 - 5 * p.P, w: 7 * p.P, h: 10 * p.P, fill: th.accent, paths: [[[0, 0.1], [0.18, 0], [1, 0.5], [0.18, 1], [0, 0.9], [0.62, 0.5]]] },
        ...textEls('Label', p.said, { x: at.x + 30 * p.P, y: at.y, w: p.w - 32 * p.P, h: p.h }, th, { valign: 'middle' }),
        ...(open ? [{ k: 'shape' as const, name: 'Box', shape: th.radius ? 'round' as const : 'rect' as const, radius: th.radius * p.P, x: at.x, y, w: at.w, h: at.y + at.h - y, fill: th.style === 'exam' ? th.card : th.surface, ...(th.style === 'exam' ? { line: th.ink, lw: 1 } : {}) }, ...drawStack(inner, size, { x: at.x + 18 * p.P, y: y + 12 * p.P, w: at.w - 36 * p.P, h: at.h }, mode, th)] : []),
      ];
    },
  };
}

const KICK: Record<string, string> = { reflect: 'Self-reflection', survey: 'Questionnaire' };
function formUnits(c: Ctx, b: Extract<Block, { kind: 'form' }>): Unit[] {
  const { th } = c, survey = b.from?.type === 'survey' || !!b.score, many = b.items.length > 1;
  const row = (list: string[]): Unit => pills(c, list.map((t) => ({ runs: [{ t }] })), { as: 'big' });
  const inner: Unit[] = b.title ? [words(c, [{ t: b.title }], { kind: 'heading', bold: true, scale: 1.06, keep: true })] : [];
  b.items.forEach((it, i) => {
    const opts: Unit[] = [];
    if (it.type === 'scale' || it.type === 'stars') {
      const most = it.points && it.points > 1 ? it.points : 5;
      opts.push(it.type === 'stars' ? stars(c, Math.min(10, most), 0) : scale(c, most, it.low, it.high, true, survey));
    } else if (it.type === 'faces') opts.push(row(FACES));
    else if (it.type === 'thumbs') opts.push(row(['Yes', 'Not sure', 'No']));
    else if (it.options?.length) opts.push(choices(c, it.options.map((t, k) => ({ letter: String.fromCharCode(97 + k), runs: [{ t }] })), [], { many: it.type === 'checklist', rows: th.style !== 'young' }));
    else opts.push(writeOn(c, undefined, { w: 20 }));
    inner.push(words(c, [{ t: it.prompt }], { kind: 'question', ...(many ? { marker: { text: String(i + 1), tone: 'accent', hang: 1.25 } } : {}), bold: survey, keep: opts.length > 0, gap: i || b.title ? 0.75 : 0.5 }), ...opts.map((u) => ({ ...u, gap: near(th, 0.4) })));
  });
  const kick = b.peer ? 'Feedback for a classmate' : KICK[b.from?.type ?? ''] ?? '', out: Unit[] = [boxed(c, kick ? (s) => [kicker(th, kick, s, survey ? th.soft : th.accent)] : null, inner, { fill: mix(th.surface, th.card, 0.45), line: th.hair, radius: 16 })];
  if (b.score) {
    out.push({ ...words(c, [{ t: 'Your score' }], { kind: 'heading', bold: true, scale: 1.06, keep: true }), page: true }, ...b.score.key.map((k) => words(c, [{ t: k.text }], { marker: listMarker(String(k.n)), gap: 0.35 })));
    if (b.score.ranges.length) out.push(...b.score.ranges.map((r, i): Unit => ({ ...boxed(c, (s) => [kicker(th, r.range, s, th.accent), say(th, r.name, s, { face: th.read, bold: true, before: 2 })], [words(c, [{ t: r.text }])], { fill: th.card, line: th.hair }), ...(i ? {} : { page: true }) })));
  }
  return out;
}
async function panelUnits(c: Ctx, b: Extract<Block, { kind: 'panels' }>): Promise<Unit[]> {
  const { th } = c;
  const list = await Promise.all(b.panels.map(async (p) => {
    const pics = p.blocks.flatMap((x) => (x.kind === 'p' ? x.runs.flatMap((r) => (r.pic ? [r.pic] : [])) : []));
    const rest = await unitsOf(c, p.blocks.map((x) => (x.kind === 'p' ? { ...x, runs: x.runs.filter((r) => !r.pic) } : x)));
    return { ...p, pic: pics.length ? gallery(c, pics.slice(0, 1).map((x) => ({ ...x, label: '', caption: undefined }))) : null, rest };
  }));
  const cols = Math.min(list.length || 1, b.cols > 3 ? 4 : Math.max(2, b.cols)), out: Unit[] = [];
  for (let i = 0; i < list.length; i += cols) {
    const some = list.slice(i, i + cols), gap = 0.2;
    const parts = (size: number, w: number) => some.map((p) => {
      const s = Math.min(size, cols > 2 ? 22 : 26), P = px(th, s), iw = w - 22 * P, said = p.bubble ? [say(th, p.bubble, s, { face: th.read, align: 'center' })] : null, bs = small(s, 0.84), badge = p.badge ? Math.max(0.4, 24 * P) : 0;
      const bh = said ? heightOf(said, iw - 0.2) + 0.2 : 0, rh = stackH(p.rest, s, iw);
      return { p, s, P, iw, said, bs, badge, bh, rh, top: 9 * P + (badge ? badge + 6 * P : 0) };
    });
    const fixed = (size: number, w: number) => Math.max(...parts(size, w).map((x) => x.top + x.bh + (x.said ? 14 * x.P : 0) + x.rh + 14 * x.P));
    out.push({
      kind: 'block', gap: near(th, 0.6), seam: true, h: (size, w) => fixed(size, (w - gap * (cols - 1)) / cols) + (some.some((p) => p.pic) ? 1.9 : 0), ...(some.some((p) => p.pic) ? { grow: () => 5.2 } : {}),
      draw: (size, at, mode) => {
        const cw = (at.w - gap * (cols - 1)) / cols;
        return parts(size, cw).flatMap(({ p, s, P, iw, said, bs, badge, bh, rh, top }, k): El[] => {
          const x = at.x + k * (cw + gap), els: El[] = [{ k: 'shape', name: 'Panel ' + (p.badge || i + k + 1), shape: th.radius ? 'round' : 'rect', radius: th.radius * P, x, y: at.y, w: cw, h: at.h, fill: th.card, line: th.style === 'exam' ? th.ink : th.hair, lw: 1 }];
          if (p.badge) { const t = [say(th, p.badge, bs, { bold: true, color: '#ffffff', align: 'center' })]; els.push(...textEls('Panel name', t, { x: x + 10 * P, y: at.y + 9 * P, w: Math.max(badge, widest(t) + 16 * P), h: badge }, th, { shape: th.radius ? 'round' : 'rect', radius: 6 * P, fill: th.ink, valign: 'middle' })); }
          let y = at.y + top;
          if (said) { els.push(...textEls('Speech', said, { x: x + 10 * P, y, w: iw, h: bh }, th, { shape: 'bubble', fill: '#ffffff', line: th.ink, lw: 1, valign: 'middle', pad: [0.06, 0.1, 0.06, 0.1] })); y += bh + 14 * P; }
          const low = at.y + at.h - 9 * P - rh;
          if (p.pic) els.push(...p.pic.draw(s, { x: x + 10 * P, y, w: iw, h: Math.max(0.8, low - y - 8 * P) }, mode));
          els.push(...drawStack(p.rest, s, { x: x + 10 * P, y: p.pic ? low : y, w: iw, h: rh }, mode, th));
          return els;
        });
      },
    });
  }
  return out;
}

/** The blocks of a task, as pieces. */
export async function unitsOf(c: Ctx, blocks: Block[]): Promise<Unit[]> {
  const order = [...new Set(blocks.map(speakerIn).filter(Boolean))], names: Names = { all: order, order };
  const out: Unit[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i], node = b.from;
    if (node?.type === 'blockquote') {
      let end = i;
      while (blocks[end + 1]?.from === node) end++;
      const inner = (await Promise.all(blocks.slice(i, end + 1).map((x) => blockUnits(c, x, names)))).flat();
      out.push(quote(c, inner));
      i = end; continue;
    }
    // What one question printed as is one piece of the lesson.
    if (node?.type === 'pq') {
      const made = blocks.slice(i, i + Math.max(1, blocks.slice(i).findIndex((x) => x.from !== node) < 0 ? blocks.length - i : blocks.slice(i).findIndex((x) => x.from !== node))), pack = packUnits(c, node, made);
      if (pack) { out.push(...pack); i += made.length - 1; continue; }
    }
    const next = blocks[i + 1];
    if (node?.type === 'order' && b.kind === 'p' && next?.kind === 'lines' && next.from === node) {
      const at = b.runs.findIndex((r) => r.num !== undefined), list = plainRuns(b.runs.filter((r) => r.t !== undefined)).split(' / ').map((t) => t.trim()).filter(Boolean);
      if (list.length > 1) { out.push(ordering(c, at >= 0 ? [b.runs[at]] : [], list, next.ans)); i++; continue; }
    }
    out.push(...(await blockUnits(c, b, names)));
  }
  return out;
}
export const cardWords = (x: CutCard) => x.titleRuns ?? [{ t: x.title }];
