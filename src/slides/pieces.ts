// The pieces a task's slides are built from. Each piece knows how tall it is at a text size and how it is drawn,
// with or without its answers; pages.ts puts them on slides. A piece takes the same room either way, so an answer
// slide is the same slide with the answers written in. Every piece looks as it does in the lesson: its sizes are the
// lesson's pixels (px in deck.ts) and its colours come from the task card (look.ts).
import type { Block, MediaMap, Run, WsTask } from '../lib/worksheet';
import { resolveTable, tone, type TableLike } from '../lib/tableModel';
import { LEAST, mix, px, readable, type Cell, type El, type LeftOut, type Para, type TR, type Theme } from './deck';
import { hand, heightOf, linesOf, marksRoom, textOf, widest, widthTR, type Look, type Mode } from './text';

export { gapOf } from './text';

export type At = { x: number; y: number; w: number; h: number };
export type Pic = { data: string; w: number; h: number };
/** A sound or video: the file when it goes in the slides, or the address and QR code that open it. */
export type Sound = { title: string; label: string; video: boolean; script: string[]; data?: string; ext?: string; cover?: string; url?: string; qr?: string };
/** A piece the app draws itself (a chart, a board…), as a picture. full: with its answers in. */
export type Drawing = { block: Block; full?: boolean } | { activity: Extract<Block, { kind: 'live' }> };
export type Ctx = {
  th: Theme; gap: number; task: WsTask;
  pics: MediaMap; sounds: Record<string, Sound>;
  games: Record<string, { url: string; qr: string }>;
  draw: (what: Drawing, width: number) => Promise<Pic | null>;
  leave: (what: string, why: LeftOut['why']) => void;
  /** Lines for the speaker notes of the task. */
  say: (heading: string, lines: string[]) => void;
};

export type Unit = {
  kind: 'text' | 'reading' | 'question' | 'heading' | 'block' | 'picture';
  /** Text that flows: pieces like this next to each other become one text box. */
  paras?: (size: number, w: number, mode: Mode) => Para[];
  h: (size: number, w: number) => number;
  draw: (size: number, at: At, mode: Mode) => El[];
  /** A picture grows into the room that is left, up to this height. */
  grow?: (w: number) => number;
  /** Room before it, in lines of text. */
  gap?: number;
  keep?: boolean; // on the same slide as the next one
  seam?: boolean; // a good place to start a slide
  page?: boolean; // always starts a slide
  alone?: boolean; // has a slide to itself
  middle?: boolean; // stands in the middle of the slide
  stands?: boolean; // a box that says something on its own, such as a rule
  only?: Mode; // on the answer slides only
  most?: number; // the largest text it takes
  chars?: number;
  spare?: boolean; // left out where there is no room for it
  instead?: boolean; // there only when the spare piece isn't
  /** A picture that can stand beside the words. */
  aside?: { ratio: number; left?: boolean };
  split?: (size: number, w: number, room: number) => [Unit, Unit] | null;
};

/** The room before a piece, in inches: as between two paragraphs of a lesson when it doesn't say. */
export const gapH = (u: Unit, size: number) => ((u.gap ?? 0.7) * size) / 72;
/** How tall some pieces are, one under the other. */
export const stackH = (list: Unit[], size: number, w: number) => list.reduce((n, u, i) => n + u.h(Math.min(size, u.most ?? size), w) + (i ? gapH(u, size) : 0), 0);
/** Closer in a Dense lesson. */
export const near = (th: Theme, gap: number) => gap * th.space;

/** From one line to the next: as in the lesson, a little closer for labels. */
export const leadOf = (th: Theme, size: number, face = th.read) => Math.round(size * (face === th.label && th.style !== 'exam' ? 1.34 : Math.min(1.5, th.look.text.lead)) * th.lines);
export const plainRuns = (runs: Run[]) => runs.map((r) => r.t ?? r.ipa?.text ?? r.stress?.syl.join('') ?? r.options?.join(' / ') ?? r.sym?.text ?? r.subs?.join(' / ') ?? '').join('');
/** A small size of text beside this one, still large enough to read. */
export const small = (size: number, k = 0.76) => Math.max(LEAST, Math.round(size * k));

// ------------------------------------------------------------------ text, with the marks over its letters

type Marked = { held: Para[]; under: El[]; over: El[]; first: number };
/** What is drawn round, over and under the letters of some paragraphs, where those letters are. A paragraph that
 * has marks keeps its lines as they are here, so the marks stay on the right words. */
function marked(paras: Para[], x: number, top: number, w: number, th: Theme): Marked {
  const under: El[] = [], marks: El[] = [], out: Para[] = [];
  let y = top, owed = 0, first = 0;
  paras.forEach((p, i) => {
    if (i) y += (p.before ?? 0) / 72;
    const lines = linesOf(p, w), over = p.over ?? 0, low = p.under ?? 0, { over: _o, under: _u, ...plain } = p;
    if (!p.runs.some((r) => r.mark)) { out.push({ ...plain, ...(i ? { before: (p.before ?? 0) + owed } : {}) }); owed = 0; y += (lines.length * p.lead) / 72; return; }
    // The same lines, held, each a paragraph of its own with the room for its marks above it.
    lines.forEach((line, l) => {
      const shift = p.align === 'center' ? (w - line.real) / 2 : p.align === 'right' ? w - line.real : 0, base = y + (over + p.lead / 2) / 72, left = x + shift, seen = new Set<TR['mark']>();
      const labels: { x: number; w: number; m: Exclude<NonNullable<TR['mark']>, { k: 'frame' }>; size: number }[] = [];
      for (const bit of line.bits) {
        const m = bit.r.mark;
        if (!m || seen.has(m)) continue;
        seen.add(m);
        const all = line.bits.filter((b) => b.r.mark === m), from = left + all[0].x, to = left + Math.max(...all.map((b) => b.x + b.w)), mid = (from + to) / 2, size = bit.r.size / 72;
        if (m.k === 'frame') { const h = (Math.max(...all.map((b) => b.r.size)) * m.high) / 72; under.push({ k: 'shape', name: m.name, shape: m.radius ? 'round' : 'rect', radius: m.radius >= 9 ? h / 2 : m.radius, x: from, y: base - h / 2 + 0.01, w: to - from, h, ...(m.fill ? { fill: m.fill } : {}), ...(m.line ? { line: m.line, lw: m.lw ?? 1, dash: m.dash } : {}) }); continue; }
        if (m.k === 'label') { const lw = Math.max(widthTR({ t: m.text ?? '', face: th.label, size: 18, bold: true }) + 0.22, 0.4); labels.push({ x: mid - lw / 2, w: lw, m, size }); continue; }
        // The voice goes up or down at the end of the words.
        if (m.k === 'tone') {
          // Drawn, because an arrow that is a letter can turn into a coloured picture. One line for each turn, joined.
          const turns = [...(m.text ?? '')], step = 0.18, high = 0.15, floor = base - size * 0.52 - 0.05, rises = (t: string) => t === '↗', flat = (t: string) => t === '→';
          turns.forEach((t, n) => { const x1 = to - step * (turns.length - n) - 0.04; marks.push({ k: 'line', name: 'Intonation', x1, x2: x1 + step, y1: floor - (flat(t) ? high / 2 : rises(t) ? 0 : high), y2: floor - (flat(t) ? high / 2 : rises(t) ? high : 0), color: m.color, lw: 1.75, ...(n === turns.length - 1 ? { arrow: 'end' as const } : {}) }); });
          continue;
        }
        const d = Math.max(0.08, size * 0.27);
        marks.push({ k: 'shape', name: 'Stress', shape: m.k === 'square' ? 'round' : 'ellipse', radius: d * 0.22, x: mid - d / 2, y: base - size * 0.6 - d, w: d, h: d, ...(m.k === 'dot' ? { fill: m.color } : { line: m.color, lw: 1.5, fill: th.card }) });
      }
      // Names wider than their words move along, so none is on top of another.
      for (const where of ['above', 'below'] as const) {
        const some = labels.filter((n) => (n.m.at === 'below') === (where === 'below'));
        some.forEach((n, k) => { n.x = Math.max(n.x, k ? some[k - 1].x + some[k - 1].w + 0.03 : x); });
        for (let k = some.length - 1; k >= 0; k--) some[k].x = Math.min(some[k].x, (some[k + 1] ? some[k + 1].x - 0.03 : x + w) - some[k].w);
        some.forEach(({ x: lx, w: lw, m, size }) => marks.push({ k: 'text', name: 'Grammar label', x: lx, y: where === 'below' ? base + size * 0.62 : base - size * 0.62 - 0.31, w: lw, h: 0.31, shape: 'round', radius: 0.155, fill: th.card, line: m.color, lw: 1, paras: [{ runs: [{ t: m.text ?? '', face: th.label, size: 18, bold: true, color: m.color }], lead: 20, align: 'center' }], valign: 'middle' }));
      }
      const runs: TR[] = l && p.hang ? [{ ...p.runs[0], t: '\t', mark: undefined }] : [];
      const tab = !l && p.hang ? p.runs.findIndex((r) => r.t === '\t') : -1;
      if (tab >= 0) runs.push(...p.runs.slice(0, tab + 1));
      const skip = tab < 0 ? 0 : line.bits.findIndex((b) => b.x >= (p.hang ?? 0) - 0.001);
      line.bits.slice(tab < 0 ? 0 : skip < 0 ? line.bits.length : skip).forEach((b, k) => { const last = runs[runs.length - 1]; if (last && last.t !== '\t' && k > 0 && sameLook(last, b.r)) last.t += b.r.t; else runs.push({ ...b.r }); });
      if (!out.length) first = over / 72;
      out.push({ ...plain, runs, before: over + owed + (i && !l ? p.before ?? 0 : 0) });
      owed = low;
      y += (over + p.lead + low) / 72;
    });
  });
  return { held: out, under, over: marks, first };
}
/** Paragraphs as a text box, with their marks. */
export function textEls(name: string, paras: Para[], at: At, th: Theme, more: Partial<Extract<El, { k: 'text' }>> = {}): El[] {
  const pad = [...(more.pad ?? [0, 0, 0, 0])] as [number, number, number, number], w = at.w - pad[1] - pad[3];
  const room = at.h - pad[0] - pad[2] - heightOf(paras, w), top = at.y + pad[0] + (more.valign === 'middle' ? room / 2 : more.valign === 'bottom' ? room : 0);
  const m = marked(paras, at.x + pad[3], top, w, th);
  pad[0] += m.first;
  const box: El = { k: 'text', name, ...at, paras: m.held, ...more, ...(more.pad || pad.some(Boolean) ? { pad } : {}) };
  if (!m.under.length || !(more.fill || more.line)) return [...m.under, box, ...m.over];
  // Frames stand on the box and under its words, so the two are apart.
  const { fill, fade, line, lw, dash, radius, shape, shadow, ...words } = box as Extract<El, { k: 'text' }>;
  return [{ k: 'shape', name: 'Box', ...at, shape: shape ?? 'rect', fill, fade, line, lw, dash, radius, shadow }, ...m.under, words, ...m.over];
}
/** Where no name can stand over its words (in a table), it follows them. Frames are drawn over the table. */
const namesAfter = (p: Para): Para => ({ ...p, lead: p.lead + (p.runs.some((r) => r.mark?.k === 'frame') ? (p.over ?? 0) + (p.under ?? 0) : 0), over: undefined, under: undefined, runs: p.runs.flatMap((r, i) => { const m = r.mark; return m?.k === 'label' && p.runs[i + 1]?.mark !== m ? [{ ...r, mark: undefined }, { ...r, mark: undefined, t: `\u00a0(${m.text})`, u: undefined, uc: undefined, bold: true, color: m.color }] : [{ ...r, ...(m?.k === 'frame' ? {} : { mark: undefined }) }]; }) });
const sameLook = (a: TR, b: TR) => { const x = { ...a, t: '', br: undefined, mark: undefined }, y = { ...b, t: '', br: undefined, mark: undefined }; return JSON.stringify(x) === JSON.stringify(y) && a.mark === b.mark; };

/** What stands before a line: a list's number or bullet, an option's letter, or the name of who is speaking. */
export type Marker = { text: string; tone: 'accent' | 'soft' | 'name' | 'other'; hang: number; /** Every name in the talk, so their words all start at the same place. */ all?: string[] };
export type TextOpts = { kind?: Unit['kind']; marker?: Marker; bold?: boolean; label?: boolean; scale?: number; color?: string; align?: Para['align']; gap?: number; keep?: boolean; seam?: boolean; italic?: boolean; caps?: boolean; lead?: number; /** On the answer slide these words, from and to, are marked as wrong. */ wrong?: [number, number] };
/** Some words as a piece that flows with the ones beside it. */
export function words(c: Ctx, runs: Run[], o: TextOpts = {}): Unit {
  const { th } = c, face = o.label ? th.label : th.read, gap = near(th, o.gap ?? 0.7);
  // Words that are wrong are crossed out on the answer slide.
  let nth = 0;
  const crossed = o.wrong && runs.flatMap((r) => (r.t ?? '').split(/(\s+)/).filter(Boolean).map((t): Run => { if (!t.trim()) return { ...r, t }; const k = nth++; return k >= o.wrong![0] && k < o.wrong![1] ? { ...r, t, s: true } : { ...r, t }; }).concat(r.t ? [] : [r]));
  if (o.caps) runs = runs.map((r) => (r.t ? { ...r, t: r.t.toUpperCase() } : r));
  const paras = (size: number, _w: number, mode: Mode): Para[] => {
    const s = Math.max(LEAST, Math.round(size * (o.scale ?? 1)));
    const look: Look = { theme: th, size: s, face, gap: c.gap, ...(o.bold ? { bold: true } : {}), ...(o.italic ? { italic: true } : {}), ...(o.color ? { color: o.color } : {}) };
    const said = textOf(mode === 'answers' && crossed ? crossed : runs, look, mode).map((r) => (o.caps ? { ...r, track: s * 0.1 } : r)), m = o.marker, lead = Math.round(leadOf(th, s, face) * (o.lead ?? 1));
    return [{ runs: m ? [...markerRuns(th, m, s), { t: '\t', face: th.label, size: s, color: th.ink }, ...said] : said, lead, ...marksRoom([...said, ...(m ? markerRuns(th, m, s) : [])]), ...(m ? { hang: m.all ? Math.max(...m.all.map((name) => widthTR(markerRuns(th, { ...m, text: name }, s)[0]))) + 0.22 : (m.hang * s) / 72 } : {}), ...(o.align ? { align: o.align } : {}), before: Math.round(size * gap) }];
  };
  return {
    kind: o.kind ?? 'text', paras, gap, keep: o.keep, seam: o.seam, chars: plainRuns(runs).length,
    h: (size, w) => Math.max(heightOf(paras(size, w, 'ask'), w), heightOf(paras(size, w, 'answers'), w)),
    draw: (size, at, mode) => textEls('Text', paras(size, at.w, mode), at, th),
    split: (size, w, room) => {
      const cut = cutRuns(runs, (first) => words(c, first, o).h(size, w) <= room);
      return cut ? [words(c, cut[0], { ...o, keep: false }), words(c, cut[1], { ...o, seam: false, marker: o.marker ? { ...o.marker, text: '' } : undefined })] : null;
    },
  };
}
function markerRuns(th: Theme, m: Marker, s: number): TR[] {
  if (!m.text) return [];
  if (m.tone === 'name' || m.tone === 'other') {
    const fill = m.tone === 'other' ? '#3f3b37' : readable(th.bright, '#ffffff', 3), size = small(s, 0.7), exam = th.style === 'exam';
    const room = exam ? '' : '\u00a0\u00a0';
    return [{ t: `${room}${exam ? m.text.toUpperCase() : m.text}${room}`, face: th.label, size, bold: true, color: exam ? th.accent : '#ffffff', ...(exam ? { track: 1 } : { mark: { k: 'frame', name: 'Speaker', high: 1.42, radius: 9, fill } }) }];
  }
  if (m.text === '•') return [{ t: '•', face: 'arial', size: s, bold: true, color: th.bright }];
  return [{ t: m.text, face: th.label, size: small(s, 0.86), bold: true, color: m.tone === 'soft' ? th.soft : th.accent }];
}

/** A long paragraph cut after a sentence, as late as it still fits. */
function cutRuns(runs: Run[], fits: (first: Run[]) => boolean): [Run[], Run[]] | null {
  const at = (sentence: boolean) => runs.flatMap((r, i) => (r.t ? [...r.t.matchAll(sentence ? /[.!?…]["”’)]*\s+/g : /\s+/g)].map((m) => [i, m.index + m[0].length] as const) : []));
  for (const ends of [at(true), at(false)]) {
    for (let k = ends.length - 1; k >= 0; k--) {
      const [i, n] = ends[k], r = runs[i], first = [...runs.slice(0, i), { ...r, t: r.t!.slice(0, n).trimEnd() }], rest = [{ ...r, t: r.t!.slice(n) }, ...runs.slice(i + 1)];
      if (plainRuns(first).trim().length > 30 && plainRuns(rest).trim() && fits(first)) return [first, rest];
    }
  }
  return null;
}

// ------------------------------------------------------------------ pieces with a shape

/** Words in a shape of their own. */
export const card = (name: string, paras: Para[], at: At, th: Theme, more: Partial<Extract<El, { k: 'text' }>> = {}): El[] =>
  textEls(name, paras, at, th, { shape: th.radius ? 'round' : 'rect', radius: 0.12, fill: th.card, line: th.style === 'exam' ? th.ink : th.hair, lw: 1, valign: 'middle', pad: [0.1, 0.2, 0.1, 0.2], ...more });

export const say = (th: Theme, t: string, size: number, o: Partial<TR> & { align?: Para['align']; before?: number } = {}): Para => {
  const { align, before, ...look } = o, face = look.face ?? th.label;
  return { runs: textOf([{ t }], { theme: th, size, face, color: look.color }, 'ask').map((r) => ({ ...r, ...look, face: r.face === 'arial' ? 'arial' : face })), lead: leadOf(th, size, face), ...(align ? { align } : {}), ...(before ? { before } : {}) };
};
/** A small label in capitals, over a box or a title. */
export const kicker = (th: Theme, t: string, size: number, color = th.accent, more: { align?: Para['align']; before?: number } = {}): Para => (th.style === 'exam' ? say(th, t, Math.max(LEAST, size), { bold: true, color: th.accent, align: 'center', ...more }) : say(th, t.toUpperCase(), small(size, 0.66), { bold: true, color, track: small(size, 0.66) * 0.09, ...more }));
export const paraOf = (c: Ctx, runs: Run[], size: number, mode: Mode, o: { bold?: boolean; label?: boolean; italic?: boolean; color?: string; align?: Para['align']; before?: number } = {}): Para => {
  const face = o.label ? c.th.label : c.th.read, said = textOf(runs, { theme: c.th, size, face, gap: c.gap, ...(o.bold ? { bold: true } : {}), ...(o.italic ? { italic: true } : {}), ...(o.color ? { color: o.color } : {}) }, mode), lead = leadOf(c.th, size, face);
  return { runs: said, lead, ...marksRoom(said), ...(o.align ? { align: o.align } : {}), ...(o.before ? { before: o.before } : {}) };
};
/** Words a learner wrote. */
export const penned = (th: Theme, t: string, size: number, o: { align?: Para['align']; bold?: boolean } = {}): Para => ({ runs: [{ t, ...hand(th, size), ...(o.bold ? { bold: true } : {}) }], lead: leadOf(th, size), ...(o.align ? { align: o.align } : {}) });

type DiscLook = { fill?: string; line?: string; color?: string; size?: number; square?: boolean; lw?: number; bold?: boolean };
/** A disc with a letter or number in it. A longer one is wider, from the same left edge. */
export const disc = (th: Theme, text: string, cx: number, cy: number, d: number, o: DiscLook = {}): El => {
  const size = o.size ?? LEAST, wide = discWidth(th, text, d, size);
  return {
    k: 'text', name: 'Letter ' + text, x: cx - d / 2, y: cy - d / 2, w: wide, h: d, ...(o.square ? { shape: th.style === 'exam' ? 'rect' as const : 'round' as const, radius: d * 0.24 } : wide > d ? { shape: 'round' as const, radius: d / 2 } : { shape: 'ellipse' as const }), valign: 'middle', ...(o.fill ? { fill: o.fill } : {}), ...(o.line ? { line: o.line, lw: o.lw ?? 1 } : {}),
    paras: [{ runs: [{ t: text, face: th.label, size, bold: o.bold ?? true, color: o.color ?? th.soft }], lead: Math.round(size * 1.1), align: 'center' }],
  };
};
export const discWidth = (th: Theme, text: string, d: number, size = LEAST) => (text.length > 1 ? Math.max(d, widthTR({ t: text, face: th.label, size, bold: true }) + 0.16) : d);
/** On the class colour. */
export const onAccent = (th: Theme): DiscLook => ({ fill: readable(th.bright, '#ffffff', 3), color: '#ffffff' });

/** The circle or square before a choice: empty, or with the learner's mark in it. */
function tick(th: Theme, x: number, cy: number, d: number, on: boolean, square: boolean): El[] {
  const shape = square ? 'round' as const : 'ellipse' as const, young = th.style === 'young', exam = th.style === 'exam', color = young ? th.strong : exam ? th.accent : th.pen;
  const ring: El = { k: 'shape', name: square ? 'Square' : 'Circle', shape, radius: d * 0.24, x, y: cy - d / 2, w: d, h: d, ...(young ? { fill: on ? color : th.surface, line: on ? color : th.line, lw: 1.5 } : { fill: th.card, line: on ? color : exam ? th.ink : th.line, lw: on ? 1.5 : 1.25 }) };
  const k = young ? 0.46 : 0.5, s = d * k;
  return [ring, ...(on ? [{ k: 'shape' as const, name: 'Chosen', shape, radius: s * 0.12, x: x + (d - s) / 2, y: cy - s / 2, w: s, h: s, fill: young ? '#ffffff' : color }] : [])];
}

/** The choices of a question, as in the lesson: a circle or a square before each. Young learner has a tile for each. */
export function choices(c: Ctx, options: { letter: string; runs: Run[] }[], right: number[], o: { indent?: number; many?: boolean; most?: number; rows?: boolean } = {}): Unit {
  const { th } = c, young = th.style === 'young', exam = th.style === 'exam', tile = young || !!o.rows, n = options.length;
  const plan = (size: number, full: number) => {
    const P = px(th, size), left = (tile ? 0 : exam ? 14 : 18) * P + (o.indent ?? 0) * size / 72, w = full - left, d = (young ? 30 : o.rows ? 14 : 15) * P, before = tile ? 13 * P : exam ? 8 * P : 0, lead = d + before + (young ? 13 : 10) * P;
    const paras = (i: number, mode: Mode) => [paraOf(c, options[i].runs, size, mode, { ...(young ? { bold: true } : {}), ...(mode === 'answers' && right.includes(i) ? { color: th.pen } : {}) })];
    const gap = young ? 14 * P : 0, wants = Math.max(...options.map((_, i) => widest(paras(i, 'ask')))) + lead + (tile ? 16 : exam ? 26 : 8) * P;
    // A tile each, side by side when they fit; an exam has short ones on one line. Else one under the other.
    const cols = young ? ([n, n > 4 ? 3 : 0, n > 3 ? 2 : 0].find((k) => k && k <= 4 && (w - gap * (k - 1)) / k >= wants) ?? 1) : exam && wants * n <= w && !o.rows ? n : 1;
    const cw = young ? (w - gap * (cols - 1)) / cols : exam && cols > 1 ? Math.max(wants, 92 * P) : tile ? w : Math.min(w, wants), inner = cw - lead - (tile ? 14 : 4) * P;
    const pad = (young ? 11 : o.rows ? 8 : 2.2) * P * (th.space < 1 ? 0.5 : 1), rows = Array.from({ length: Math.ceil(n / cols) }, (_, r) => Math.max(...options.slice(r * cols, r * cols + cols).map((_x, k) => heightOf(paras(r * cols + k, 'ask'), inner))) + pad * 2);
    return { P, left, cols, cw, gap, rows, inner, paras, d, before, lead, between: (young ? 13 : o.rows ? 6 : 0) * P * th.space, lip: young ? 4 * P : 0 };
  };
  return {
    kind: 'question', gap: near(th, tile ? 0.65 : 0.3), most: o.most,
    h: (size, w) => { const p = plan(size, w); return p.rows.reduce((a, b) => a + b, 0) + (p.between + p.lip) * (p.rows.length - 1) + p.lip; },
    draw: (size, at, mode) => {
      const p = plan(size, at.w), out: El[] = [];
      let y = at.y;
      p.rows.forEach((h, r) => {
        options.slice(r * p.cols, r * p.cols + p.cols).forEach((opt, k) => {
          const i = r * p.cols + k, on = mode === 'answers' && right.includes(i), x = at.x + p.left + k * (p.cw + p.gap), one = p.paras(i, mode), box = { x, y, w: p.cw, h };
          if (young) out.push(...tileEls(th, box, p.P, on));
          else if (o.rows) out.push({ k: 'shape', name: 'Choice', shape: th.radius ? 'round' : 'rect', radius: 10 * p.P, ...box, fill: th.card, line: exam ? th.ink : th.hair, lw: 1 });
          else if (exam && on) out.push({ k: 'shape', name: 'Chosen row', shape: 'rect', ...box, fill: th.tint }, { k: 'shape', name: 'Chosen edge', shape: 'rect', x, y, w: 3 * p.P, h, fill: th.accent });
          const lh = heightOf([{ ...one[0], runs: one[0].runs.slice(0, 1) }], 99);
          out.push(...tick(th, x + p.before, tile ? y + h / 2 : y + (h - heightOf(one, p.inner)) / 2 + lh / 2, p.d, on, !!o.many));
          out.push(...textEls('Option ' + opt.letter, one, { x: x + p.lead, y, w: p.inner, h }, th, { valign: 'middle' }));
        });
        y += h + p.between + p.lip;
      });
      return out;
    },
  };
}
/** Young learner: a tile that stands on a little edge. */
export function tileEls(th: Theme, at: At, P: number, on = false, o: { line?: string; fill?: string; edge?: string; radius?: number } = {}): El[] {
  const radius = Math.min((o.radius ?? 16) * P, at.h / 2), line = o.line ?? (on ? th.bright : mix(th.ink, '#ffffff', 0.82));
  return [{ k: 'shape', name: 'Tile edge', shape: 'round', radius, x: at.x, y: at.y + 4 * P, w: at.w, h: at.h, fill: o.edge ?? (on ? mix(th.bright, th.accent, 0.3) : mix(th.ink, '#ffffff', 0.86)) }, { k: 'shape', name: 'Tile', shape: 'round', radius, ...at, fill: o.fill ?? (on ? th.tint2 : th.card), line, lw: 1.5 }];
}

type Pill = { runs: Run[]; used?: boolean };
/** Words to use, each in a pill. bank: between two lines. tray: in the dashed box they are taken from. big: words
 * to choose one of. In Exam Prep they are plain words in a box. moved: on the answer slide they are somewhere else.
 * hand: a learner wrote them. */
export function pills(c: Ctx, list: Pill[], o: { right?: number; as?: 'bank' | 'tray' | 'big' | 'plain'; moved?: boolean; hand?: boolean } = {}): Unit {
  const { th } = c, as = o.as ?? 'plain', young = th.style === 'young', exam = th.style === 'exam', held = as === 'bank' || as === 'tray';
  const plan = (size: number, full: number) => {
    const P = px(th, size), s = Math.max(LEAST, Math.round(size * (as === 'big' ? 1.04 : 0.98))), h = (as === 'big' ? 36 : young ? 38 : 27.5) * P, side = (as === 'big' ? 16 : young ? 14 : exam ? 8 : 12.5) * P, gap = (as === 'big' || exam ? 9 : 6.5) * P, down = (young ? 12 : 7) * P;
    const padX = exam || young || as === 'tray' ? 9 * P : 0, padY = (held ? (young ? 10 : as === 'tray' ? 8 : 8) : 0) * P * (th.space < 1 ? 0.7 : 1), w = full - (held ? padX * 2 : 0), rows: { i: number; x: number; w: number; paras: (m: Mode) => Para[] }[][] = [[]];
    let x = 0;
    list.forEach((item, i) => {
      const paras = (m: Mode): Para[] => {
        if (o.hand || (m === 'answers' && o.right === i)) return [penned(th, plainRuns(item.runs), s, { align: 'center' })];
        const p = paraOf(c, item.runs, s, m, { align: 'center', ...(young ? { bold: true } : {}), ...(item.used ? { color: th.soft } : {}) });
        return [{ ...p, lead: Math.min(p.lead, Math.round(s * 1.34)), runs: item.used ? p.runs.map((r) => ({ ...r, strike: true })) : p.runs }];
      };
      const wide = Math.min(w, Math.max(widest(paras('ask')), o.right === i ? widest(paras('answers')) : 0) + side * 2);
      if (x + wide > w && rows[rows.length - 1].length) { rows.push([]); x = 0; }
      rows[rows.length - 1].push({ i, x, w: wide, paras });
      x += wide + gap;
    });
    return { P, h, rows, down, padX: held ? padX : 0, padY, all: rows.length * h + (rows.length - 1) * down + padY * 2 + (young ? 4 * P : 0) };
  };
  return {
    kind: 'block', gap: near(th, 0.7),
    h: (size, w) => plan(size, w).all,
    draw: (size, at, mode) => {
      const p = plan(size, at.w), out: El[] = [], box = { x: at.x, y: at.y, w: at.w, h: p.all };
      if (as === 'tray') out.push({ k: 'shape', name: 'Words to move', shape: 'round', radius: 12 * p.P, ...box, line: exam ? th.ink : th.line, lw: 1, dash: true });
      else if (as === 'bank' && young) out.push({ k: 'shape', name: 'Word box', shape: 'round', radius: 16 * p.P, ...box, fill: th.tint, line: mix(th.bright, th.card, 0.45), lw: 1.5 });
      else if (as === 'bank' && exam) out.push({ k: 'shape', name: 'Word box', shape: 'rect', ...box, fill: th.card, line: th.ink, lw: 1 });
      else if (as === 'bank') [at.y, at.y + p.all].forEach((y) => out.push({ k: 'line', name: 'Word box', x1: at.x, y1: y, x2: at.x + at.w, y2: y, color: th.hair, lw: 1 }));
      if (!o.moved || mode === 'ask') p.rows.forEach((row, r) => row.forEach((it) => {
        const on = mode === 'answers' && o.right === it.i, spot = { x: at.x + p.padX + it.x, y: at.y + p.padY + r * (p.h + p.down), w: it.w, h: p.h };
        if (young) out.push(...tileEls(th, spot, p.P, on, { radius: 12 }), ...textEls('Word', it.paras(mode), spot, th, { valign: 'middle' }));
        else if (exam) out.push(...textEls('Word', it.paras(mode), spot, th, { valign: 'middle', ...(on ? { shape: 'rect', line: th.pen, lw: 1.5 } : {}) }));
        else out.push(...card('Word', it.paras(mode), spot, th, { radius: p.h / 2, pad: [0, 0.04, 0, 0.04], line: on ? th.pen : th.line, lw: on ? 1.5 : 1 }));
      }));
      return out;
    },
  };
}

/** Words to put in order: the line they go on, and the words under it. On the answer slide they are written there. */
export function ordering(c: Ctx, num: Run[], list: string[], answer: string | undefined): Unit {
  const { th } = c, bank = pills(c, list.map((t) => ({ runs: [{ t }] })), { moved: true }), young = th.style === 'young';
  const hint = 'Put the words in order';
  // Young learners move the tiles themselves into the line.
  const rest = [...list], sorted = young && answer ? answer.split(/\s+/).flatMap((_, i, all) => { const from = all.slice(i).join(' '), k = rest.findIndex((t) => from.startsWith(t)); return k < 0 ? [] : rest.splice(k, 1); }) : [], tiles = sorted.length === list.length ? pills(c, sorted.map((t) => ({ runs: [{ t }] })), { hand: true }) : null;
  const parts = (size: number, w: number) => { const P = px(th, size), nw = num.length ? widest([paraOf(c, num, size, 'ask')]) + 4 * P : 0, told = answer ? [penned(th, answer.replace(/ /g, '\u00a0 '), size)] : [], line = Math.max(leadOf(th, size) / 72, tiles ? tiles.h(size, w - nw - 20 * P) + 4 * P : told.length ? heightOf(told, w - nw - 12 * P) : 0) + (young ? 14 : 5) * P; return { P, nw, told, line, down: (young ? 12 : 8) * P }; };
  return {
    kind: 'question', gap: near(th, 0.7), chars: list.join(' ').length,
    h: (size, w) => { const p = parts(size, w); return p.line + p.down + bank.h(size, w - p.nw); },
    draw: (size, at, mode) => {
      const p = parts(size, at.w), x = at.x + p.nw, w = at.w - p.nw, area = { x, y: at.y, w, h: p.line }, told = mode === 'answers' && p.told.length;
      return [
        ...(num.length ? textEls('Number', [paraOf(c, num, size, 'ask')], { x: at.x, y: at.y, w: p.nw, h: p.line }, th, { valign: 'middle' }) : []),
        young ? { k: 'shape', name: 'Line to write on', shape: 'round', radius: 14 * p.P, ...area, fill: th.card, line: told ? mix(th.bright, th.card, 0.4) : th.line, lw: 1.5, dash: !told } : { k: 'line', name: 'Line to write on', x1: x, y1: at.y + p.line, x2: x + w, y2: at.y + p.line, color: th.line, lw: 1.75 },
        ...(told && tiles ? tiles.draw(size, { x: x + 10 * p.P, y: at.y + 8 * p.P, w: w - 20 * p.P, h: tiles.h(size, w - 20 * p.P) }, mode) : told ? textEls('Answer', p.told, { ...area, x: x + (young ? 12 : 4) * p.P, w: w - 14 * p.P }, th, { valign: 'middle' }) : textEls('Answer hint', [say(th, hint, small(size, 0.72), { color: mix(th.soft, th.card, 0.15) })], { ...area, x: x + (young ? 12 : 0) * p.P, w: w - 14 * p.P }, th, { valign: 'middle' })),
        ...bank.draw(size, { x, y: at.y + p.line + p.down, w, h: bank.h(size, w) }, mode),
      ];
    },
  };
}

/** Two lists to match: a short line after each word for its letter. Young learner has tiles, and a colour for each pair. */
const PAIRS = ['#8fc9ee', '#f2a3b3', '#a6d59a', '#f5cf66', '#c3b1ea', '#f6b98f'];
export function matching(c: Ctx, rows: { n: string; runs: Run[]; to: number }[], right: { letter: string; runs: Run[] }[]): Unit {
  const { th } = c, young = th.style === 'young', exam = th.style === 'exam', letterOf = (t: string) => (exam ? t.toUpperCase() : t);
  const plan = (size: number, w: number) => {
    const P = px(th, size), num = (i: number): TR[] => textOf([{ num: Number(rows[i].n) || 1 }], { theme: th, size, face: th.read }, 'ask').filter((r) => r.mark || r.t.trim());
    const nums = rows.length > 1, nw = nums ? Math.max(...rows.map((_, i) => widest([{ runs: num(i), lead: 20 }]))) + (young ? 10 : 7) * P : 0, D = (young ? 34 : 21) * P, bold = young;
    const lp = (i: number, m: Mode) => [paraOf(c, rows[i].runs, size, m, { bold })], rp = (i: number, m: Mode) => [paraOf(c, right[i].runs, size, m, { bold, ...(m === 'answers' && !young && rows.some((r) => r.to === i) ? { color: th.soft } : {}) })];
    // What stands beside the words: the room for the letter on the left, the letter on the right.
    const ls = young ? 14 * P + D + 18 * P : (exam ? 14 : 18) * P + 31 * P, rs = young ? D + 32 * P : exam ? 0.34 + 26 * P : D + 10 * P, mid = (young ? 60 : exam ? 46 : 60) * P, room = w - nw - mid - ls - rs;
    let lw = Math.max(...rows.map((_, i) => widest(lp(i, 'ask')))) + 0.04, rw = Math.max(...right.map((_, i) => widest(rp(i, 'ask')))) + 0.04;
    if (lw + rw > room) { const k = Math.max(0.3, Math.min(0.7, lw / (lw + rw))); const a = lw < room * 0.42 ? lw : rw < room * 0.42 ? room - rw : room * k; lw = a; rw = room - a; } else if (young) { const each = Math.min((room - lw - rw) / 2, 2.2); lw += each; rw += each; }
    const pad = (young ? 11 : exam ? 6 : 3.5) * P * (th.space < 1 ? 0.6 : 1), least = (young ? 50 : exam ? 34 : 31) * P;
    const hl = Math.max(least, ...rows.map((_, i) => heightOf(lp(i, 'ask'), lw) + pad * 2)), hr = Math.max(least, ...right.map((_, i) => heightOf(rp(i, 'ask'), rw) + pad * 2)), g = (young ? 16 : exam ? 2 : 3) * P * th.space;
    return { P, D, num: nums ? num : null, nw, lp, rp, lw, rw, ls, rs, mid, hl, hr, g, pad, h: Math.max(rows.length * (hl + g), right.length * (hr + g) + (exam ? 14 * P : 0)) - g + (young ? 4 * P : 0) };
  };
  return {
    kind: 'question', gap: near(th, 0.7),
    h: (size, w) => plan(size, w).h,
    draw: (size, at, mode) => {
      const p = plan(size, at.w), out: El[] = [], x1 = at.x + p.nw, x2 = x1 + p.lw + p.ls + p.mid, told = mode === 'answers', top = exam ? 7 * p.P : 0;
      const pairOf = (i: number) => PAIRS[i % PAIRS.length], pairLook = (i: number) => ({ line: mix(pairOf(i), th.ink, 0.2), fill: mix(pairOf(i), '#ffffff', 0.76), edge: mix(pairOf(i), th.ink, 0.35) });
      rows.forEach((r, i) => {
        const y = at.y + top + i * (p.hl + p.g), cy = y + p.hl / 2, has = told && r.to >= 0, letter = has ? letterOf(right[r.to].letter) : '';
        if (p.num) out.push(...textEls('Number ' + r.n, [{ runs: p.num(i), lead: leadOf(th, size) }], { x: at.x, y, w: p.nw, h: p.hl }, th, { valign: 'middle' }));
        if (young) {
          out.push(...tileEls(th, { x: x1, y, w: p.lw + p.ls, h: p.hl }, p.P, false, has ? pairLook(i) : {}), ...textEls('Question ' + r.n, p.lp(i, mode), { x: x1 + 16 * p.P, y, w: p.lw, h: p.hl }, th, { valign: 'middle' }));
          const cx = x1 + p.lw + p.ls - 12 * p.P - p.D / 2;
          out.push(has ? disc(th, letter, cx, cy, p.D, { fill: pairOf(i), color: '#2b2630' }) : { k: 'shape', name: 'Room for the letter', shape: 'ellipse', x: cx - p.D / 2, y: cy - p.D / 2, w: p.D, h: p.D, line: th.line, lw: 1.5, dash: true });
          return;
        }
        out.push(...textEls('Question ' + r.n, p.lp(i, mode), { x: x1, y, w: p.lw, h: p.hl }, th, { valign: 'middle' }));
        const sx = x1 + p.lw + (exam ? 14 : 18) * p.P, sw = 30 * p.P, pen = has ? [penned(th, letter, size, { align: 'center', bold: true })] : [];
        if (exam) out.push(...(has ? textEls('Answer ' + r.n, pen, { x: sx, y: cy - 12.5 * p.P, w: sw, h: 25 * p.P }, th, { shape: 'rect', line: th.ink, lw: 1, valign: 'middle' }) : [{ k: 'shape' as const, name: 'Room for the letter', shape: 'rect' as const, x: sx, y: cy - 12.5 * p.P, w: sw, h: 25 * p.P, fill: th.card, line: th.ink, lw: 1 }]));
        else out.push({ k: 'line', name: 'Line for the letter', x1: sx, y1: cy + 11.5 * p.P, x2: sx + sw, y2: cy + 11.5 * p.P, color: has ? th.soft : mix(th.line, th.ink, 0.35), lw: 1 }, ...(has ? textEls('Answer ' + r.n, pen, { x: sx - 0.1, y: cy - 14 * p.P, w: sw + 0.2, h: 25 * p.P }, th, { valign: 'middle' }) : []));
      });
      if (exam) out.push({ k: 'shape', name: 'Box', shape: 'rect', x: x2, y: at.y, w: p.rw + p.rs, h: right.length * (p.hr + p.g) - p.g + 14 * p.P, line: th.ink, lw: 1 });
      right.forEach((r, i) => {
        const y = at.y + top + i * (p.hr + p.g), cy = y + p.hr / 2, by = rows.findIndex((x) => x.to === i), used = told && by >= 0;
        if (young) {
          out.push(...tileEls(th, { x: x2, y, w: p.rw + p.rs, h: p.hr }, p.P, false, used ? pairLook(by) : {}), disc(th, r.letter, x2 + 12 * p.P + p.D / 2, cy, p.D, used ? { fill: pairOf(by), color: '#2b2630' } : { fill: th.surface, line: th.line, color: th.soft }));
          out.push(...textEls('Answer ' + r.letter, p.rp(i, mode), { x: x2 + p.D + 22 * p.P, y, w: p.rw, h: p.hr }, th, { valign: 'middle' }));
        } else if (exam) {
          out.push({ k: 'text', name: 'Letter ' + letterOf(r.letter), x: x2 + 12 * p.P, y, w: 0.34, h: p.hr, valign: 'middle', paras: [say(th, letterOf(r.letter), size, { bold: true, color: used ? th.soft : th.ink })] });
          out.push(...textEls('Answer ' + r.letter, p.rp(i, mode), { x: x2 + 0.34 + 18 * p.P, y, w: p.rw, h: p.hr }, th, { valign: 'middle' }));
        } else out.push(disc(th, r.letter, x2 + p.D / 2, cy, p.D, { line: used ? th.hair : th.line, color: th.soft, bold: false }), ...textEls('Answer ' + r.letter, p.rp(i, mode), { x: x2 + p.rs, y, w: p.rw, h: p.hr }, th, { valign: 'middle' }));
      });
      return out;
    },
    split: (size, w, room) => {
      if (rows.length < 4 || rows.some((r) => r.to < 0)) return null;
      const p = plan(size, w), fit = Math.floor((room + p.g) / (Math.max(p.hl, p.hr) + p.g));
      const parts = Math.ceil(Math.max(rows.length, right.length) / Math.max(2, fit)), take = Math.ceil(rows.length / Math.max(2, parts));
      const extra = right.map((_, i) => i).filter((i) => !rows.some((r) => r.to === i));
      const part = (some: typeof rows, more: number[]): Unit => { const keep = right.map((_, i) => i).filter((i) => more.includes(i) || some.some((r) => r.to === i)); return matching(c, some.map((r) => ({ ...r, to: keep.indexOf(r.to) })), keep.map((i) => right[i])); };
      return [part(rows.slice(0, take), extra.filter((_, i) => i % 2 === 0)), part(rows.slice(take), extra.filter((_, i) => i % 2 === 1))];
    },
  };
}

/** A line to write on, with the answer on it. */
export function writeOn(c: Ctx, answer: string | undefined, o: { gap?: number; w?: number; label?: string; n?: number } = {}): Unit {
  const { th } = c, boxed1 = th.style !== 'adult';
  const paras = (size: number): Para[] => [penned(th, answer ?? '', size)], lead = (size: number) => Math.max(leadOf(th, size), size * 1.5) / 72;
  const parts = (size: number, full: number) => { const P = px(th, size), label = o.label ? [say(th, o.label, small(size, 0.78), { face: th.read, color: th.soft })] : null, lw = label ? widest(label) + 10 * P : 0, w = Math.min(full - lw, o.w ?? (o.label ? 14 * size / 72 : 7.6)); return { P, label, lw, w, n: Math.max(o.n ?? 1, answer ? linesOf(paras(size)[0], w - 16 * P).length : 1), L: lead(size) }; };
  return {
    kind: 'question', gap: near(th, o.gap ?? 0.35),
    h: (size, w) => { const p = parts(size, w); return p.n * p.L + (boxed1 ? 12 : 4) * p.P; },
    draw: (size, at, mode) => {
      const p = parts(size, at.w), x = at.x + p.lw, told = mode === 'answers' && !!answer, h = p.n * p.L;
      return [
        ...(p.label ? textEls('Label', p.label, { x: at.x, y: at.y, w: p.lw, h: p.L }, th, { valign: 'middle' }) : []),
        ...(boxed1 ? [{ k: 'shape' as const, name: 'Room to write', shape: th.radius ? 'round' as const : 'rect' as const, radius: 14 * p.P, x, y: at.y, w: p.w, h: h + 12 * p.P, fill: th.card, line: th.style === 'exam' ? th.ink : mix(th.bright, th.card, 0.4), lw: th.style === 'exam' ? 1 : 1.5, dash: th.style === 'young' && !told }]
          : Array.from({ length: p.n }, (_, i): El => ({ k: 'line', name: 'Line to write on', x1: x, y1: at.y + (i + 1) * p.L, x2: x + p.w, y2: at.y + (i + 1) * p.L, color: told ? th.soft : mix(th.line, th.ink, 0.25), lw: 1 }))),
        ...(told ? textEls('Answer', paras(size).map((q) => ({ ...q, lead: Math.round(p.L * 72) })), { x: x + 8 * p.P, y: at.y + (boxed1 ? 6 * p.P : 0), w: p.w - 16 * p.P, h }, th) : []),
      ];
    },
  };
}
/** The box a longer answer is written in. Left out where there is no room for it. */
export const writeBox = (c: Ctx, under: string): Unit => ({
  kind: 'block', gap: near(c.th, 0.6), spare: true,
  h: () => 1.5, grow: () => 4.4,
  draw: (size, at) => {
    const { th } = c, P = px(th, size), low = under ? [say(th, under, small(size, 0.7), { color: th.accent })] : [], lh = low.length ? heightOf(low, at.w) + 6 * P : 0;
    return [...card('Room to write', [{ ...say(th, 'Write your answer here', size, { face: th.read, color: mix(th.soft, th.card, 0.4) }) }], { ...at, h: at.h - lh }, th, { line: th.style === 'exam' ? th.ink : th.line, valign: 'top', pad: [10 * P, 14 * P, 10 * P, 14 * P] }), ...(low.length ? textEls('How much to write', low, { x: at.x, y: at.y + at.h - lh + 6 * P, w: at.w, h: lh - 6 * P }, th) : [])];
  },
});

/** Rows with a line round each: sentences to put in order, or to choose from. */
type Row = { label: string; runs: Run[]; used?: boolean };
export function rowsOf(c: Ctx, ask: Row[], told: Row[] = ask, o: { filled?: boolean } = {}): Unit {
  const { th } = c, exam = th.style === 'exam', young = th.style === 'young';
  const plan = (size: number, w: number) => {
    const P = px(th, size), D = Math.max(0.36, (o.filled ? 25 : 21) * P), left = exam ? 0.34 + 26 * P : D + 26 * P, paras = (r: Row, faded: boolean) => [paraOf(c, r.runs, size, 'ask', faded ? { color: th.soft } : {})], pad = (o.filled ? 9 : 7) * P * (th.space < 1 ? 0.6 : 1);
    const hs = ask.map((r, i) => Math.max(heightOf(paras(r, false), w - left - 12 * P), heightOf(paras(told[i] ?? r, false), w - left - 12 * P), D) + pad * 2);
    return { P, D, left, paras, hs, g: (exam ? 6 : 7) * P * th.space };
  };
  return {
    kind: 'question', gap: near(th, 0.6), chars: ask.reduce((n, r) => n + plainRuns(r.runs).length, 0),
    h: (size, w) => { const p = plan(size, w); return p.hs.reduce((a, b) => a + b, 0) + p.g * (ask.length - 1); },
    draw: (size, at, mode) => {
      const p = plan(size, at.w), out: El[] = [];
      let y = at.y;
      (mode === 'answers' ? told : ask).forEach((r, i) => {
        const h = p.hs[i], line = r.used ? th.hair : exam ? th.ink : young ? th.line : th.hair;
        out.push({ k: 'shape', name: 'Row', shape: exam ? 'rect' : 'round', radius: 12 * p.P, x: at.x, y, w: at.w, h, fill: th.card, line, lw: 1 });
        if (exam) out.push({ k: 'text', name: 'Letter ' + r.label, x: at.x + 14 * p.P, y, w: 0.34, h, valign: 'middle', paras: [say(th, r.label, size, { bold: true, color: r.used ? th.soft : th.ink })] });
        else out.push(disc(th, r.label, at.x + 12 * p.P + p.D / 2, y + h / 2, p.D, o.filled ? { fill: th.surface, color: th.ink } : { line: th.line, color: th.soft }));
        out.push(...textEls('Sentence ' + r.label, p.paras(r, !!r.used), { x: at.x + p.left, y, w: at.w - p.left - 12 * p.P, h }, th, { valign: 'middle' }));
        y += h + p.g;
      });
      return out;
    },
    ...(told === ask || !o.filled ? { split: (size, w, room) => {
      const p = plan(size, w);
      let k = 0, used = 0;
      while (k < ask.length && used + p.hs[k] + (k ? p.g : 0) <= room) used += p.hs[k++] + (k > 1 ? p.g : 0);
      return k > 0 && k < ask.length ? [rowsOf(c, ask.slice(0, k), told.slice(0, k), o), rowsOf(c, ask.slice(k), told.slice(k), o)] : null;
    } } : {}),
  };
}

/** Boxes with a name, for words to sort into. */
export function sorting(c: Ctx, cats: Run[][], fill: string[][]): Unit {
  const { th } = c, exam = th.style === 'exam', young = th.style === 'young', n = cats.length, cols = n > 4 ? 3 : n;
  const inside = fill.map((list) => (list.length ? pills(c, list.map((t) => ({ runs: [{ t }] })), { hand: true }) : null));
  // The boxes are lower where the slide has no more room, and as high as in the lesson where it has.
  const plan = (size: number, full: number, room = 34) => {
    const P = px(th, size), gap = 10 * P, w = (full - gap * (cols - 1)) / cols, pad = 11 * P, label = (i: number) => [{ ...paraOf(c, cats[i].map((r) => (r.t ? { ...r, t: r.t.toUpperCase() } : r)), small(size, 0.68), 'ask', { bold: true, label: true, color: exam ? th.ink : th.soft }) }].map((p) => ({ ...p, runs: p.runs.map((r) => ({ ...r, track: r.size * 0.07 })) }));
    const lh = Math.max(...cats.map((_, i) => heightOf(label(i), w - pad * 2))) + 8 * P, body = Math.max((th.space < 1 ? 50 : room) * P, ...inside.map((u) => u?.h(size, w - pad * 2) ?? 0));
    return { P, gap, w, pad, label, lh, h: lh + body + pad * 1.8, rows: Math.ceil(n / cols) };
  };
  return {
    kind: 'block', gap: near(th, 0.5),
    h: (size, w) => { const p = plan(size, w); return p.rows * p.h + (p.rows - 1) * p.gap; },
    grow: (w) => { const p = plan(24, w, 74); return p.rows * p.h + (p.rows - 1) * p.gap; },
    draw: (size, at, mode) => {
      const plain = plan(size, at.w), p = { ...plain, h: Math.max(plain.h, (at.h - (plain.rows - 1) * plain.gap) / plain.rows) };
      return cats.flatMap((_, i): El[] => {
        const x = at.x + (i % cols) * (p.w + p.gap), y = at.y + Math.floor(i / cols) * (p.h + p.gap), box = { x: x + p.pad, y: y + p.pad * 0.9, w: p.w - p.pad * 2, h: p.lh };
        return [
          { k: 'shape', name: 'Column ' + (i + 1), shape: exam ? 'rect' : 'round', radius: (young ? 16 : 12) * p.P, x, y, w: p.w, h: p.h, fill: young ? th.tint : exam ? th.card : mix(th.surface, th.card, 0.4), line: young ? mix(th.bright, th.card, 0.45) : exam ? th.ink : th.line, lw: young ? 1.5 : 1 },
          ...(exam ? [{ k: 'shape' as const, name: 'Heading', shape: 'rect' as const, x: box.x - 5 * p.P, y: box.y, w: box.w + 10 * p.P, h: p.lh - 4 * p.P, fill: th.surface }, { k: 'line' as const, name: 'Rule', x1: box.x - 5 * p.P, x2: box.x + box.w + 5 * p.P, y1: box.y + p.lh - 4 * p.P, y2: box.y + p.lh - 4 * p.P, color: th.ink, lw: 1 }] : []),
          ...textEls('Heading ' + (i + 1), p.label(i), box, th, { valign: exam ? 'middle' : 'top' }),
          ...(inside[i] && mode === 'answers' ? inside[i]!.draw(size, { x: box.x, y: box.y + p.lh, w: box.w, h: p.h - p.lh }, mode) : []),
        ];
      });
    },
  };
}

/** What each letter stands for, one under the other in a box that is no wider than its words, as in an exam. */
export function keyBox(c: Ctx, lines: Run[][]): Unit {
  const { th } = c, P = (size: number) => px(th, size), paras = (size: number) => lines.map((l) => paraOf(c, l, size, 'ask')), v = (size: number) => 9 * P(size), side = (size: number) => 16 * P(size);
  const wide = (size: number, w: number) => Math.min(w, widest(paras(size)) + side(size) * 2 + 0.06);
  return {
    kind: 'block', gap: near(th, 0.7), keep: true, h: (size, w) => heightOf(paras(size), wide(size, w) - side(size) * 2) + v(size) * 2,
    draw: (size, at) => textEls('Key', paras(size), { ...at, w: wide(size, at.w) }, th, { shape: 'rect', fill: th.card, line: th.ink, lw: 1, valign: 'middle', pad: [v(size), side(size), v(size), side(size)] }),
  };
}

/** Statements with the letters to choose from after each. */
export function lettered(c: Ctx, rows: { runs: Run[]; right: string }[], letters: string[]): Unit {
  const { th } = c, exam = th.style === 'exam', young = th.style === 'young', chosen: DiscLook = young ? { fill: th.look.sun, line: mix(th.look.sun, th.ink, 0.12), color: mix(th.ink, th.look.sun, 0.1) } : { fill: exam ? th.strong : th.pen, color: '#ffffff' };
  const plan = (size: number, w: number) => {
    const P = px(th, size), D = Math.max(0.4, Math.min(34 * P, (w * 0.5) / letters.length - 4 * P)), dw = letters.length * (D + 4 * P), paras = (i: number, m: Mode) => [paraOf(c, rows[i].runs, size, m)], tw = Math.min(w - dw - 12 * P, Math.max(...rows.map((_, i) => widest(paras(i, 'ask')))) + 0.04);
    return { P, D, tw, paras, hs: rows.map((_, i) => Math.max(D, heightOf(paras(i, 'ask'), tw)) + (th.space < 1 ? 5 : 10) * P) };
  };
  return {
    kind: 'question', gap: near(th, 0.55),
    h: (size, w) => plan(size, w).hs.reduce((a, b) => a + b, 0),
    draw: (size, at, mode) => {
      const p = plan(size, at.w), out: El[] = [];
      let y = at.y;
      rows.forEach((r, i) => {
        out.push(...textEls('Statement', p.paras(i, mode), { x: at.x, y, w: p.tw, h: p.hs[i] }, th, { valign: 'middle' }));
        letters.forEach((l, k) => { const on = mode === 'answers' && r.right === l; out.push(disc(th, l, at.x + p.tw + 12 * p.P + p.D / 2 + k * (p.D + 4 * p.P), y + p.hs[i] / 2, p.D, { ...(on ? chosen : { line: exam ? th.ink : young ? mix(th.bright, th.hair, 0.55) : th.line, color: exam || young ? th.ink : th.soft }), square: exam || young })); });
        y += p.hs[i];
        if (exam) out.push({ k: 'line', name: 'Rule', x1: at.x, y1: y - 1 * p.P, x2: at.x + p.tw + 8 * p.P + letters.length * (p.D + 4 * p.P), y2: y - 1 * p.P, color: th.look.hairStrong, lw: 1 });
      });
      return out;
    },
    split: (size, w, room) => { const p = plan(size, w); let k = 0, used = 0; while (k < rows.length && used + p.hs[k] <= room) used += p.hs[k++]; return k > 1 && k < rows.length - 1 ? [lettered(c, rows.slice(0, k), letters), lettered(c, rows.slice(k), letters)] : null; },
  };
}

/** Pictures side by side, as large as there is room for. points: what is at each number on the picture. */
export function gallery(c: Ctx, pics: NonNullable<Run['pic']>[], labels?: (string | undefined)[], points?: string[]): Unit | null {
  const { th } = c;
  const list = pics.flatMap((p) => { const got = c.pics[p.key ?? p.src] ?? c.pics[p.src]; return got?.data && got.w && got.h ? [{ p, got }] : []; });
  if (!list.length) return null;
  const captions = list.map(({ p }) => (p.caption?.length && plainRuns(p.caption).trim() ? p.caption : null)), under = captions.some(Boolean) ? 0.45 : 0, GAP = 0.22;
  const best = (w: number, h: number) => {
    let top = { cols: 1, area: 0 };
    for (let cols = 1; cols <= Math.min(5, list.length); cols++) {
      const rows = Math.ceil(list.length / cols), cw = (w - GAP * (cols - 1)) / cols, ch = (h - GAP * (rows - 1)) / rows - under;
      const area = ch <= 0 ? 0 : list.reduce((n, { got }) => { const k = Math.min(cw / got.w, ch / got.h); return n + got.w * got.h * k * k; }, 0);
      if (area > top.area) top = { cols, area };
    }
    return top.cols;
  };
  const ratio = list.length === 1 ? list[0].got.w / list[0].got.h : 0;
  return {
    kind: 'picture', gap: near(th, 0.7), ...(ratio && ratio < 1.75 ? { aside: { ratio } } : {}),
    h: () => (list.length > 3 ? 3.4 : 2.7) + under, grow: (w) => (list.length === 1 ? Math.min(5.4, w / ratio + under) : 5.4),
    draw: (size, at, mode) => {
      const P = px(th, size), cols = best(at.w, at.h), rows = Math.ceil(list.length / cols), cw = (at.w - GAP * (cols - 1)) / cols, ch = (at.h - GAP * (rows - 1)) / rows - under;
      // Pictures stand at the left, as in the lesson, each as wide as it needs.
      const wide = list.map(({ got }) => got.w * Math.min(cw / got.w, ch / got.h));
      return list.flatMap(({ p, got }, i): El[] => {
        const row = Math.floor(i / cols), k = Math.min(cw / got.w, ch / got.h), w = got.w * k, h = got.h * k, x = at.x + wide.slice(row * cols, i).reduce((a, b) => a + b + GAP, 0), y = at.y + row * (ch + under + GAP), label = labels?.[i] ?? p.label.replace(/[.)]$/, ''), D = Math.max(0.4, 27 * P);
        return [
          { k: 'pic', name: 'Picture' + (label ? ' ' + label : ''), x, y, w, h, data: got.data, alt: p.alt || plainRuns(p.caption ?? []) || (label ? 'Picture ' + label : 'Picture'), radius: Math.min(w, h) > 0.8 ? (th.radius || 0) * P : 0 },
          ...(label ? [disc(th, label, x + 0.08 + D / 2, y + 0.08 + D / 2, D, { fill: '#ffffff', line: th.hair, color: th.ink })] : []),
          ...(p.pts ?? []).flatMap((pt, n): El[] => {
            const px1 = x + (pt.x / 100) * w, py = y + (pt.y / 100) * h, told = mode === 'answers' ? points?.[n] : undefined;
            if (!told) return [disc(th, String(n + 1), px1, py, D, { ...onAccent(th), line: '#ffffff', lw: 2 })];
            const text = [penned(th, told, Math.max(LEAST, size * 0.9))], tw = widest(text), left = Math.min(px1 - D / 2, x + w - tw - D - 0.3);
            return [{ k: 'shape', name: 'Label', shape: 'round', radius: D / 2 + 0.03, x: left - 0.03, y: py - D / 2 - 0.03, w: D + tw + 0.24, h: D + 0.06, fill: '#ffffff', line: th.hair, lw: 1 }, disc(th, String(n + 1), left + D / 2, py, D, onAccent(th)), ...textEls('Answer', text, { x: left + D + 0.08, y: py - D / 2, w: tw + 0.08, h: D }, th, { valign: 'middle' })];
          }),
          ...(p.tags ?? []).flatMap((tag) => { const text = [say(th, tag.text, 18, { bold: true, align: 'center' as const })], tw = widest(text) + 0.24; return card('Label', text, { x: Math.max(x, Math.min(x + w - tw, x + (tag.x / 100) * w - tw / 2)), y: y + (tag.y / 100) * h - 0.2, w: tw, h: 0.4 }, th, { pad: [0, 0.05, 0, 0.05] }); }),
          ...(captions[i] ? textEls('Caption', [paraOf(c, captions[i]!, 18, 'ask', { label: true, color: th.soft })], { x, y: y + h + 0.08, w: Math.max(w, cw - 0.1), h: 0.36 }, th) : []),
        ];
      });
    },
  };
}

/** Something the app draws, as a picture, with its answers on a second one. */
export function drawn(pic: Pic, alt: string, answers: Pic | null, o: { name?: string; most?: number; aside?: boolean } = {}): Unit {
  const ratio = pic.w / pic.h;
  return {
    kind: 'picture', gap: 0.6, ...(o.aside && ratio < 1.5 ? { aside: { ratio } } : {}),
    h: (_s, w) => Math.min(o.most ?? 5.6, 3.1, w / ratio), grow: (w) => Math.min(o.most ?? 5.8, w / ratio),
    draw: (_size, at, mode) => { const p = mode === 'answers' && answers ? answers : pic, k = Math.min(at.w / p.w, at.h / p.h); return [{ k: 'pic', name: o.name ?? 'Picture', x: at.x, y: at.y, w: p.w * k, h: p.h * k, data: p.data, alt }]; },
  };
}

type Label = Para[] | ((size: number) => Para[]) | null;
/** What a box looks like, in the lesson's pixels. bar: a line at its left. inline: a second line inside its edge.
 * head: a strip across its top. side: a photo beside its words. inset and ruled: a notebook. torn: its bottom edge. */
export type BoxLook = {
  fill?: string; line?: string; bar?: string; pad?: [v: number, h: number]; dash?: boolean; radius?: number; shadow?: boolean; symbol?: { t: string; color: string };
  inline?: string; inset?: number; ruled?: string; torn?: boolean;
  head?: { h: (size: number) => number; draw: (size: number, at: At) => El[] }; side?: { w: number; right?: boolean; draw: (at: At) => El[] };
};
/** Paper with its bottom edge torn off. */
const TORN: [number, number][] = [[0, 0], [1, 0], ...Array.from({ length: 41 }, (_, i): [number, number] => [1 - i / 40, 1 - ((i * 7) % 5) * 0.0035 - (i % 2 ? 0.006 : 0)])];
/** Pieces in a box with a name. */
export function boxed(c: Ctx, label: Label, inner: Unit[], o: BoxLook = {}): Unit {
  const { th } = c, exam = th.style === 'exam' && !o.head && !o.side && !o.torn && !o.inline, [pv, ph] = o.pad ?? [14, 18];
  const plan = (size: number, w: number) => { const P = px(th, size), v = pv * P * (th.space < 1 ? 0.75 : 1), top = o.head?.h(size) ?? 0, sw = o.side ? o.side.w * P : 0, sg = o.side ? 22 * P : 0, left = ph * P + (o.symbol ? 42 * P : 0) + (o.inset ?? 0) * P + (o.side && !o.side.right ? sw + sg : 0), said = typeof label === 'function' ? label(size) : label, iw = w - left - ph * P - (o.side?.right ? sw + sg : 0), lh = said ? heightOf(said, iw) + (inner.length ? 5 * P : 0) : 0; return { P, v, top, sw, left, said, iw, lh }; };
  return {
    kind: 'block', gap: near(th, 0.75), chars: inner.reduce((n, u) => n + (u.chars ?? 0), 0),
    h: (size, w) => { const p = plan(size, w); return p.top + p.v * 2 + Math.max(p.lh + stackH(inner, size, p.iw), o.side ? p.sw * 1.15 : 0); },
    draw: (size, at, mode) => {
      const p = plan(size, at.w), x = at.x + p.left, radius = (o.radius ?? th.radius) * p.P, look = exam ? { fill: th.card, line: th.ink, lw: 1 } : { fill: o.fill ?? th.surface, ...(o.line ? { line: o.line, lw: 1 } : {}) };
      const out: El[] = [{ k: 'shape', name: 'Box', ...(o.torn ? { shape: 'path' as const, paths: [TORN] } : { shape: radius ? 'round' as const : 'rect' as const, radius }), ...at, ...look, ...(o.dash ? { dash: true } : {}), ...(o.shadow ? { shadow: true } : {}) }];
      if (o.head) out.push(...o.head.draw(size, { x: at.x, y: at.y, w: at.w, h: p.top }));
      if (o.inline) { const g = 7 * p.P; out.push({ k: 'shape', name: 'Inner edge', shape: 'rect', x: at.x + g, y: at.y + g, w: at.w - g * 2, h: at.h - g * 2, line: o.inline, lw: 1.25 }); }
      if (o.bar && !exam) out.push({ k: 'shape', name: 'Bar', shape: 'rect', x: at.x, y: at.y + radius * 0.5, w: 3 * p.P, h: at.h - radius, fill: o.bar });
      if (o.symbol) out.push(disc(th, o.symbol.t, at.x + ph * p.P + 14 * p.P, at.y + p.v + 15 * p.P, 28 * p.P, { fill: o.symbol.color, color: '#ffffff' }));
      const y = at.y + p.top + p.v, low = at.y + at.h - p.v, step = leadOf(th, size) / 72;
      if (o.ruled) for (let line = y + step; line < at.y + at.h - 0.04; line += step) out.push({ k: 'line', name: 'Line', x1: at.x, y1: line, x2: at.x + at.w, y2: line, color: o.ruled, lw: 0.75 });
      if (o.inset) out.push({ k: 'line', name: 'Margin', x1: at.x + 32 * p.P, y1: at.y, x2: at.x + 32 * p.P, y2: at.y + at.h, color: '#e8b9b1', lw: 1 });
      if (o.side) out.push(...o.side.draw({ x: o.side.right ? at.x + at.w - ph * p.P - p.sw : at.x + ph * p.P, y, w: p.sw, h: low - y }));
      if (p.said) out.push(...textEls('Label', p.said, { x, y, w: p.iw, h: p.lh }, th));
      out.push(...drawStack(inner, size, { x, y: y + p.lh, w: p.iw, h: low - y - p.lh }, mode, th));
      return out;
    },
    split: (size, w, room) => {
      if (!inner.length) return null;
      const p = plan(size, w), left = room - p.top - p.v * 2 - p.lh, next = { ...o, side: undefined, symbol: undefined };
      let used = 0, k = 0;
      for (; k < inner.length; k++) { const h = inner[k].h(size, p.iw) + (k ? gapH(inner[k], size) : 0); if (used + h > left) break; used += h; }
      const cut = k < inner.length && left - used > 0.8 ? inner[k].split?.(size, p.iw, left - used - (k ? gapH(inner[k], size) : 0)) : null;
      if (cut) return [boxed(c, label, [...inner.slice(0, k), cut[0]], o), boxed(c, label, [cut[1], ...inner.slice(k + 1)], next)];
      while (k > 0 && inner[k - 1].keep) k--;
      return k > 0 && k < inner.length ? [boxed(c, label, inner.slice(0, k), o), boxed(c, label, inner.slice(k), next)] : null;
    },
  };
}

/** Pieces one under the other. Text that stands together is one text box. */
export function drawStack(units: Unit[], size: number, at: At, mode: Mode, th: Theme, grown?: Map<Unit, number>): El[] {
  const out: El[] = [];
  let y = at.y;
  for (let i = 0; i < units.length; i++) {
    const u = units[i], own = Math.min(size, u.most ?? size);
    if (i) y += gapH(u, size);
    if (!u.paras) { const h = grown?.get(u) ?? u.h(own, at.w); out.push(...u.draw(own, { x: at.x, y, w: at.w, h }, mode)); y += h; continue; }
    // The run of text pieces from here.
    const paras: Para[] = [...u.paras(own, at.w, mode)], from = y;
    y += u.h(own, at.w);
    while (units[i + 1]?.paras) {
      const n = units[++i], s = Math.min(size, n.most ?? size), gap = gapH(n, size), more = n.paras!(s, at.w, mode);
      paras.push(...more.map((p, k) => (k ? p : { ...p, before: Math.round(gap * 72) })));
      y += gap + n.h(s, at.w);
    }
    out.push(...textEls('Text', paras, { x: at.x, y: from, w: at.w, h: y - from }, th));
  }
  return out;
}

/** A list in two columns, read down the left one first. */
export function twoColumns(left: Unit[], right: Unit[], th: Theme): Unit {
  const GAP = 0.5;
  return {
    kind: 'block', gap: 0.7,
    h: (size, w) => Math.max(stackH(left, size, (w - GAP) / 2), stackH(right, size, (w - GAP) / 2)),
    draw: (size, at, mode) => { const w = (at.w - GAP) / 2; return [...drawStack(left, size, { ...at, w }, mode, th), ...drawStack(right, size, { ...at, x: at.x + w + GAP, w }, mode, th)]; },
  };
}
/** A piece moved in from the left, under the words of its question: by so many of the lesson's pixels. */
export function indented(c: Ctx, u: Unit, by: number): Unit {
  const at = (size: number) => by * px(c.th, size);
  return { ...u, paras: undefined, h: (size, w) => u.h(size, w - at(size)), ...(u.grow ? { grow: (w: number) => u.grow!(w - 0.4) } : {}), draw: (size, box, mode) => u.draw(size, { ...box, x: box.x + at(size), w: box.w - at(size) }, mode), split: undefined };
}

// ------------------------------------------------------------------ tables

const HARD = 0.62;
const hex = (v: string | undefined) => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined);
/** A table PowerPoint can edit: its own cells, colours and lines, with the text large enough to read. */
export function table(c: Ctx, b: Extract<Block, { kind: 'table' }>): Unit | null {
  const { th } = c, young = th.style === 'young', exam = th.style === 'exam';
  type Slot = { r: number; c: number; rs: number; cs: number; head: boolean; runs: Run[]; fill?: string; color?: string; bold?: boolean; align?: Cell['align']; valign?: Cell['valign']; ans?: string; lines?: Cell['lines']; lw?: Cell['lw'] };
  const slots: Slot[] = [];
  let shares: number[] | null = null, cols = 0, rowsN = 0, own = false, page = false;
  if (b.table) {
    const t = resolveTable(b.table as TableLike), cells = t.rows.flatMap((row, r) => row.cells.map((x, k) => ({ x, runs: b.cells?.[r]?.[k] ?? [{ t: b.rows[r]?.[k] ?? '' }] })));
    cols = Math.max(0, ...cells.map(({ x }) => x.c + x.cs)); rowsN = Math.max(0, ...cells.map(({ x }) => x.r + x.rs)); own = t.set; page = t.fit === 'page';
    if (t.cols?.length === cols) shares = t.cols.map((x) => Number(x));
    cells.forEach(({ x, runs }) => {
      const fill = hex(x.bg ? tone(x.bg, th.bright) : undefined), ink = hex(x.ink ? tone(x.ink, th.bright) ?? x.ink : undefined);
      slots.push({ r: x.r, c: x.c, rs: x.rs, cs: x.cs, head: x.head, runs, fill, color: ink ? readable(ink, fill ?? th.card) : undefined, bold: x.bold, align: x.align === 'center' || x.align === 'right' ? x.align : undefined, valign: x.valign === 'top' || x.valign === 'bottom' ? x.valign : 'middle', ...(own ? { lines: x.lines.map((l) => (l ? hex(tone(l.c, th.bright) ?? l.c) ?? th.line : '')) as Cell['lines'], lw: x.lines.map((l) => l?.w ?? 0) as Cell['lw'] } : {}) });
    });
  } else {
    cols = Math.max(0, ...b.rows.map((r) => r.length)); rowsN = b.rows.length;
    b.rows.forEach((row, r) => row.forEach((text, k) => slots.push({ r, c: k, rs: 1, cs: 1, head: !!b.head && r === 0, runs: b.cells?.[r]?.[k]?.length ? b.cells[r][k] : [{ t: text }], ans: b.fill?.[r]?.[k] })));
  }
  if (!cols || !rowsN) return null;
  // A first row that is headings goes on every slide the table needs.
  const headRows = slots.filter((s) => s.r === 0).every((s) => s.head) && slots.every((s) => s.r > 0 || s.rs === 1) ? 1 : 0;
  const make = (from: number, to: number): Unit => {
    const mine = slots.filter((s) => s.r < headRows || (s.r >= from && s.r < to)), rowAt = (r: number) => (r < headRows ? r : r - from + headRows), n = to - from + headRows;
    // As the style of the lesson has it, where the table has no look of its own.
    const fillOf = (s: Slot) => s.fill ?? (own ? undefined : young && s.head ? th.strong : undefined);
    const paras = (s: Slot, size: number, mode: Mode): Para[] => {
      if (s.ans && mode === 'answers') return [penned(th, s.ans, size, b.board ? { align: 'center' } : {})];
      const fill = fillOf(s), quiet = s.head && !own && th.style === 'adult', color = s.color ?? (fill ? readable(young && s.head ? '#ffffff' : th.ink, fill, young && s.head ? 1 : 4.5) : quiet ? th.soft : undefined);
      const lines: Run[][] = [[]];
      s.runs.forEach((r) => (r.t === '\n' ? lines.push([]) : lines[lines.length - 1].push(quiet && r.t ? { ...r, t: r.t.toUpperCase() } : r)));
      return lines.map((l) => { const p = namesAfter(paraOf(c, l, quiet ? small(size, 0.74) : size, mode, { bold: s.bold || (s.head && !quiet) || (young && s.c === 0 && !own), label: s.head && !exam, color, align: b.board ? 'center' : s.align })); return quiet ? { ...p, runs: p.runs.map((r) => ({ ...r, track: r.size * 0.04 })) } : p; });
    };
    const pads = (size: number) => { const P = px(th, size); return [(b.board ? 6 : young ? 9 : 6) * P * (th.space < 1 ? 0.6 : 1), (young ? 14 : 13) * P] as [number, number]; };
    const plan = (size: number, w: number) => {
      const [PADY, PADX] = pads(size), P = px(th, size);
      const wide = Array(cols).fill(70 * P) as number[], word = Array(cols).fill(50 * P) as number[];
      // From the whole table, so its columns are the same on every slide it goes on to.
      slots.filter((s) => s.cs === 1).forEach((s) => { const p = paras(s, size, 'ask'), a = s.ans ? paras(s, size, 'answers') : []; wide[s.c] = Math.max(wide[s.c], widest(p) + PADX * 2 + 0.06, a.length ? widest(a) + PADX * 2 + 0.06 : 0); word[s.c] = Math.max(word[s.c], ...p.flatMap((x) => x.runs.flatMap((r) => r.t.split(' ').map((t) => widthTR({ ...r, t }) + PADX * 2 + 0.06)))); });
      const total = wide.reduce((a, x) => a + x, 0);
      let cw: number[];
      if (b.board) cw = Array(cols).fill(w / cols);
      else if (shares) { const sum = shares.reduce((a, x) => a + x, 0); cw = shares.map((x) => (x / sum) * w); }
      else if (total <= w) { const full = page || young ? w : total; cw = wide.map((x) => x + (full - total) / cols); }
      else { const soft = wide.map((x) => Math.min(x, w * HARD)), sum = soft.reduce((a, x) => a + x, 0); cw = soft.map((x) => (x / sum) * w); }
      // No word is broken: columns too narrow for their longest one take room from the others, as much as each can give.
      const lacks = cw.map((x, i) => Math.max(0, Math.min(word[i], w / 2) - x)), spare = cw.map((x, i) => Math.max(0, x - word[i])), lack = lacks.reduce((a, x) => a + x, 0), give = spare.reduce((a, x) => a + x, 0);
      if (lack > 0.001 && give > 0) cw = cw.map((x, i) => x + lacks[i] * Math.min(1, give / lack) - spare[i] * Math.min(1, lack / give));
      const rh = Array(n).fill(((b.board ? 2.2 : 1.4) * size) / 72 + PADY * 2) as number[];
      const need = (s: Slot) => Math.max(...(['ask', 'answers'] as Mode[]).map((m) => heightOf(paras(s, size, m), cw.slice(s.c, s.c + s.cs).reduce((a, x) => a + x, 0) - PADX * 2 - 0.02))) + PADY * 2;
      mine.filter((s) => s.rs === 1).forEach((s) => { rh[rowAt(s.r)] = Math.max(rh[rowAt(s.r)], need(s)); });
      mine.filter((s) => s.rs > 1).forEach((s) => { const at = rowAt(s.r), last = Math.min(n, at + s.rs), has = rh.slice(at, last).reduce((a, x) => a + x, 0), more = need(s) - has; if (more > 0) rh[last - 1] += more; });
      return { cw, rh };
    };
    const edges = (s: Slot): Pick<Cell, 'lines' | 'lw'> => {
      if (s.lines) return { lines: s.lines, lw: s.lw };
      const top = rowAt(s.r) === 0, last = rowAt(s.r) + s.rs >= n, left = s.c === 0, right = s.c + s.cs >= cols;
      if (b.board) return { lines: [th.line, th.line, th.line, th.line] };
      if (exam) return { lines: [top ? th.ink : s.r === headRows && headRows ? th.ink : th.line, right ? th.ink : th.line, last || s.head ? th.ink : th.line, left ? th.ink : th.line] };
      if (young) { const inner = mix(th.bright, th.card, 0.45); return { lines: [top ? th.strong : inner, right ? th.strong : inner, last ? th.strong : inner, left ? th.strong : inner], lw: [top ? 1.5 : 1, right ? 1.5 : 1, last ? 1.5 : 1, left ? 1.5 : 1] }; }
      return { lines: [top ? th.ink : s.r === headRows && headRows ? th.line : th.hair, right ? '' : th.hair, last || s.head ? th.line : th.hair, left ? '' : th.hair], lw: [top ? 1.5 : 1, 1, 1, 1] };
    };
    return {
      kind: 'block', gap: near(th, 0.8), most: cols > 5 ? 22 : 26,
      h: (size, w) => plan(size, w).rh.reduce((a, x) => a + x, 0),
      draw: (size, at, mode) => {
        const { cw, rh } = plan(size, at.w), pad = pads(size), w = cw.reduce((a, x) => a + x, 0), flush = !own && th.style === 'adult' && !b.board;
        const cells = mine.map((s): Cell => ({ r: rowAt(s.r), c: s.c, rs: Math.min(s.rs, n - rowAt(s.r)), cs: s.cs, paras: paras(s, size, mode), ...(fillOf(s) ? { fill: fillOf(s) } : {}), ...(flush && s.c === 0 ? { flush: true } : {}), valign: s.valign ?? 'middle', ...edges(s) }));
        return framedTable({ k: 'table', name: 'Table', x: at.x, y: at.y, w, h: rh.reduce((a, x) => a + x, 0), cols: cw, rows: rh, pad, cells });
      },
      split: (size, w, room) => {
        if (to - from < 2) return null;
        const { rh } = plan(size, w);
        let used = rh.slice(0, headRows).reduce((a, x) => a + x, 0), k = headRows;
        while (k < n && used + rh[k] <= room) used += rh[k++];
        let cut = from + k - headRows;
        // Never through a merged cell, and not leaving one row on its own.
        const ok = (x: number) => !slots.some((s) => s.r < x && s.r + s.rs > x && s.r >= headRows);
        if (cut >= to) return null;
        if (to - cut === 1 && cut - from > 2) cut--;
        while (cut > from && !ok(cut)) cut--;
        return cut > from ? [make(from, cut), make(cut, to)] : null;
      },
    };
  };
  return make(headRows, rowsN);
}
/** A table with what is drawn round its words: under it where a cell is clear, else over it as an outline. */
function framedTable(t: Extract<El, { k: 'table' }>): El[] {
  const under: El[] = [], over: El[] = [], [PADY, PADX] = t.pad;
  t.cells.forEach((cell) => {
    const sum = (list: number[], from: number, n: number) => list.slice(from, from + n).reduce((a, x) => a + x, 0);
    const x = t.x + sum(t.cols, 0, cell.c) + (cell.flush ? 0 : PADX), w = sum(t.cols, cell.c, cell.cs) - PADX * (cell.flush ? 1 : 2) - 0.02, top = t.y + sum(t.rows, 0, cell.r), h = sum(t.rows, cell.r, cell.rs), tall = heightOf(cell.paras, w);
    let y = top + (cell.valign === 'top' ? PADY : cell.valign === 'bottom' ? h - PADY - tall : (h - tall) / 2);
    cell.paras.forEach((p, i) => {
      if (i) y += (p.before ?? 0) / 72;
      linesOf(p, w).forEach((line) => {
        const seen = new Set<TR['mark']>(), left = x + (p.align === 'center' ? (w - line.real) / 2 : p.align === 'right' ? w - line.real : 0);
        for (const bit of line.bits) {
          const m = bit.r.mark;
          if (m?.k !== 'frame' || seen.has(m)) continue;
          seen.add(m);
          const all = line.bits.filter((b) => b.r.mark === m), from = left + all[0].x, to = left + Math.max(...all.map((b) => b.x + b.w)), fh = (Math.max(...all.map((b) => b.r.size)) * m.high) / 72;
          (cell.fill ? over : under).push({ k: 'shape', name: m.name, shape: m.radius ? 'round' : 'rect', radius: m.radius >= 9 ? fh / 2 : m.radius, x: from, y: y + p.lead / 144 - fh / 2, w: to - from, h: fh, ...(m.fill && !cell.fill ? { fill: m.fill } : {}), ...(m.line ? { line: m.line, lw: m.lw ?? 1, dash: m.dash } : {}) });
        }
        y += p.lead / 72;
      });
    });
  });
  return [...under, { ...t, cells: t.cells.map((cell) => ({ ...cell, paras: cell.paras.map((p) => ({ ...p, runs: p.runs.map((r) => (r.mark ? { ...r, mark: undefined } : r)) })) })) }, ...over];
}

/** A grid of letters (a crossword, a word search): square cells, and the letters found on the answer slide. */
export function letterGrid(c: Ctx, b: Extract<Block, { kind: 'table' }>): Unit {
  const { th } = c, rows = b.rows.slice(1), fill = b.fill?.slice(1), cols = rows[0]?.length ?? 1, n = rows.length, cross = rows.some((r) => r.includes('■'));
  const cell = (w: number, h: number) => Math.min(0.6, w / cols, h / n);
  return {
    kind: 'picture', gap: near(th, 0.7), aside: { ratio: cols / n, left: true }, h: (_s, w) => n * Math.min(0.42, cell(w, 5.1)), grow: (w) => n * cell(w, 5.2),
    draw: (_size, at, mode) => {
      const s = cell(at.w, at.h), size = Math.max(18, Math.min(24, Math.floor(s * 72 * 0.56))), x = at.x, edge0 = th.style === 'exam' ? th.ink : th.line;
      const cells = rows.flatMap((row, r) => row.map((t, k): Cell => {
        const black = t === '■', got = fill?.[r]?.[k] ?? '', on = mode === 'answers' && !!got, edge = black ? '' : on && !cross ? th.pen : edge0;
        const text = cross ? (on ? got : '') : t.toUpperCase();
        return { r, c: k, rs: 1, cs: 1, paras: [{ runs: [{ t: text, ...(on ? hand(th, size) : { face: th.label, size, color: th.ink }) }], lead: Math.round(size * 1.05), align: 'center' }], valign: 'middle', ...(black ? {} : { fill: on && !cross ? th.tint2 : th.card }), lines: [edge, edge, edge, edge] };
      }));
      return [
        { k: 'table', name: cross ? 'Crossword' : 'Word search', x, y: at.y, w: s * cols, h: s * n, cols: Array(cols).fill(s), rows: Array(n).fill(s), pad: [0, 0], cells },
        // The number of each word, in the corner of its first square.
        ...(cross ? rows.flatMap((row, r) => row.flatMap((t, k): El[] => (/\d/.test(t) ? [{ k: 'text', name: 'Number ' + t, x: x + k * s + 0.04, y: at.y + r * s, w: s, h: 0.29, paras: [{ runs: [{ t, face: th.label, size: 18, color: th.soft }], lead: 20 }] }] : []))) : []),
      ];
    },
  };
}

// ------------------------------------------------------------------ sound, games

/** The player, as in the lesson: what it is, a button to play it, and its line of sound. */
export function soundUnit(c: Ctx, s: Sound): Unit {
  const { th } = c, film = s.video && !!s.data, exam = th.style === 'exam', plan = (size: number) => { const P = px(th, size); return { P, D: Math.max(0.62, 42 * P), h: 114 * P }; };
  const linked = !s.data && !!s.url;
  return {
    kind: 'block', gap: near(th, 0.7), h: (size) => (film ? 4.4 : Math.max(plan(size).h, s.qr && !s.data ? 1.55 : 0)), ...(film ? { grow: () => 5.4 } : {}),
    draw: (size, at) => {
      if (film) { const w = Math.min(at.w, (at.h * 16) / 9), h = (w * 9) / 16; return [{ k: 'media', name: s.title, x: at.x, y: at.y, w, h, data: s.data!, ext: s.ext ?? 'mp4', video: true, cover: s.cover ?? '', alt: `Video: ${s.title}` }]; }
      const { P, D } = plan(size), qr = s.qr && !s.data ? 1.25 : 0, w = Math.min(at.w, 720 * P + (qr ? qr + 0.2 : 0)), x = at.x + 17 * P, top = at.y + 15 * P, tile = 28 * P, low = at.y + at.h - 15 * P - D, lx = x + D + 12 * P, lw = at.x + w - lx - 20 * P - (qr ? qr + 0.15 : 0);
      const out: El[] = [{ k: 'shape', name: 'Player', shape: exam ? 'rect' : 'round', radius: 16 * P, x: at.x, y: at.y, w, h: at.h, fill: th.card, line: exam ? th.ink : th.line, lw: 1 }];
      out.push({ k: 'shape', name: 'Sound', shape: exam ? 'rect' : 'round', radius: 7 * P, x, y: top, w: tile, h: tile, fill: th.tint2 }, { k: 'shape', name: 'Note', shape: 'path', x: x + tile * 0.28, y: top + tile * 0.24, w: tile * 0.44, h: tile * 0.52, fill: th.accent, paths: NOTE });
      out.push(...textEls('Recording', [say(th, s.title || s.label, small(size, 0.94), { color: th.ink })], { x: x + tile + 10 * P, y: top, w: at.x + w - x - tile - 26 * P - (qr ? qr + 0.15 : 0), h: tile }, th, { valign: 'middle' }));
      if (s.data) out.push({ k: 'media', name: s.title || s.label, x, y: low, w: D, h: D, data: s.data, ext: s.ext ?? 'mp3', video: false, cover: s.cover ?? '', alt: `Play ${s.label}` });
      else out.push({ k: 'shape', name: s.video ? 'Video' : 'Play', x, y: low, w: D, h: D, shape: 'ellipse', fill: th.bright }, { k: 'shape', name: 'Play sign', shape: 'triangle', turn: 90, x: x + D * 0.36, y: low + D * 0.34, w: D * 0.32, h: D * 0.32, fill: '#ffffff' });
      if (linked) out.push(...textEls('Link', [{ runs: [{ t: s.video ? 'Open the video' : 'Open the recording', face: th.label, size: small(size, 0.86), bold: true, color: th.accent, link: s.url, u: true }], lead: leadOf(th, small(size, 0.86), th.label) }], { x: lx, y: low, w: lw, h: D }, th, { valign: 'middle' }));
      else out.push({ k: 'shape', name: 'Line of sound', shape: 'path', x: lx, y: low + D * 0.08, w: lw, h: D * 0.84, fill: mix(th.line, th.ink, 0.06), paths: bars(Math.round(lw / (4 * P))) });
      if (qr) out.push({ k: 'pic', name: 'QR code', x: at.x + w - qr - 0.15, y: at.y + (at.h - qr) / 2, w: qr, h: qr, data: s.qr!, alt: `QR code that opens ${s.label}`, link: s.url });
      return out;
    },
  };
}
const bars = (n: number): [number, number][][] => Array.from({ length: n }, (_, i) => { const a = i / n, b = a + 0.5 / n; return [[a, 0], [b, 0], [b, 1], [a, 1]]; });
const round8 = (cx: number, cy: number, rx: number, ry: number): [number, number][] => Array.from({ length: 12 }, (_, i) => [cx + rx * Math.cos((i * Math.PI) / 6), cy + ry * Math.sin((i * Math.PI) / 6)]);
const NOTE: [number, number][][] = [[[0.3, 0.06], [1, -0.04], [1, 0.8], [0.9, 0.8], [0.9, 0.22], [0.4, 0.3], [0.4, 0.88], [0.3, 0.88]], round8(0.22, 0.88, 0.2, 0.13), round8(0.82, 0.8, 0.2, 0.13)];

/** A game learners can open on their phones: its code, large. */
export function gameUnit(c: Ctx, name: string, g: { url: string; qr: string }): Unit {
  const { th } = c;
  return {
    kind: 'block', gap: 0.5, h: () => 3.6,
    draw: (_s, at) => [
      { k: 'shape', name: 'Box for the code', shape: th.radius ? 'round' : 'rect', radius: 0.2, x: at.x, y: at.y, w: 3.6, h: 3.6, fill: '#ffffff', line: th.style === 'exam' ? th.ink : th.line, lw: 1 },
      { k: 'pic', name: 'QR code', x: at.x + 0.2, y: at.y + 0.2, w: 3.2, h: 3.2, data: g.qr, alt: `QR code that opens ${name}`, link: g.url },
      ...textEls('Game', [say(th, name, 32, { face: th.heading, bold: true }), say(th, 'Scan the code to play on your phone.', 24, { before: 10 }), { runs: [{ t: g.url.replace(/^https?:\/\//, ''), face: th.label, size: 22, bold: true, color: th.accent, link: g.url, u: true }], lead: 30, before: 10 }], { x: at.x + 4.1, y: at.y, w: at.w - 4.1, h: 3.6 }, th, { valign: 'middle' }),
    ],
  };
}

// ------------------------------------------------------------------ pieces several kinds of element share

/** What to do with the words below it, in small grey letters. */
export const hint = (c: Ctx, t: string, num: Run[] = [], o: TextOpts = {}) => words(c, [...num, { t }], { label: true, color: c.th.soft, scale: 0.8, gap: 0.55, keep: true, ...o });
/** The name of a piece that has no box, over it. */
export const named = (c: Ctx, name: string, color = c.th.accent): Unit => { const paras = (size: number) => [kicker(c.th, name, size, color)]; return { kind: 'block', gap: near(c.th, 0.75), keep: true, h: (size, w) => heightOf(paras(size), w), paras, draw: (size, at) => textEls('Label', paras(size), at, c.th) }; };
/** Words that run into each other in columns, as in a newspaper. */
export function inColumns(c: Ctx, units: Unit[], n: number, o: { rule?: string } = {}): Unit {
  const { th } = c;
  const GAP = (size: number) => size * 1.7 / 72;
  const pour = (list: Unit[], size: number, cw: number, h: number, cols: number): { cols: Unit[][]; rest: Unit[] } => {
    const out: Unit[][] = [[]], queue = [...list];
    let used = 0, guard = 0;
    while (queue.length) {
      const u = queue[0], g = out[out.length - 1].length ? gapH(u, size) : 0, uh = u.h(size, cw);
      if (used + g + uh <= h + 0.005) { out[out.length - 1].push(queue.shift()!); used += g + uh; continue; }
      const two = guard++ < 40 ? u.split?.(size, cw, h - used - g) : null;
      if (two) { out[out.length - 1].push(two[0]); queue[0] = two[1]; }
      else if (!used) { out[out.length - 1].push(queue.shift()!); }
      if (out.length === cols) return { cols: out, rest: queue };
      out.push([]); used = 0;
    }
    return { cols: out, rest: [] };
  };
  const fit = (size: number, w: number) => {
    const cw = (w - GAP(size) * (n - 1)) / n, all = stackH(units, size, cw), step = leadOf(th, size) / 72;
    let h = all / n;
    for (let k = 0; k < 60; k++, h += step / 2) { const p = pour(units, size, cw, h, n); if (!p.rest.length && Math.max(...p.cols.map((x) => stackH(x, size, cw))) <= h + 0.01) return { cw, h, cols: p.cols }; }
    return { cw, h: all, cols: [units] };
  };
  return {
    kind: 'reading', gap: near(th, 0.7), chars: units.reduce((a, u) => a + (u.chars ?? 0), 0),
    h: (size, w) => fit(size, w).h,
    draw: (size, at, mode) => {
      const p = fit(size, at.w), step = p.cw + GAP(size);
      return p.cols.flatMap((list, i): El[] => [...(i && o.rule ? [{ k: 'line' as const, name: 'Column rule', x1: at.x + i * step - GAP(size) / 2, y1: at.y + 0.04, x2: at.x + i * step - GAP(size) / 2, y2: at.y + p.h, color: o.rule, lw: 1 }] : []), ...drawStack(list, size, { x: at.x + i * step, y: at.y, w: p.cw, h: p.h }, mode, th)]);
    },
    split: (size, w, room) => { const cw = (w - GAP(size) * (n - 1)) / n; if (room < 1.2) return null; const p = pour(units, size, cw, room, n); return p.rest.length && p.cols.every((x) => x.length) ? [inColumns(c, p.cols.flat(), n, o), inColumns(c, p.rest, n, o)] : null; },
  };
}

/** Stars, some of them filled in. */
export function stars(c: Ctx, n: number, on: number, after = '', color?: string): Unit {
  const { th } = c, D = (size: number) => 22 * px(th, size), said = (size: number) => [say(th, after, small(size, 0.76), { color: th.soft })];
  return { kind: 'question', gap: near(th, 0.35), h: (size) => Math.max(D(size), after ? 0.36 : 0), draw: (size, at) => { const d = D(size), y = at.y + (at.h - d) / 2; return [...Array.from({ length: n }, (_, i): El => ({ k: 'shape', name: 'Star', shape: 'star', x: at.x + i * d * 1.12, y, w: d, h: d, fill: i < on ? color ?? th.accent : on ? '#d9d6cd' : th.card, ...(on ? {} : { line: th.line, lw: 1.25 }) })), ...(after ? textEls('Details', said(size), { x: at.x + n * d * 1.12 + d * 0.5, y: at.y, w: at.w - n * d * 1.12 - d * 0.5, h: at.h }, th, { valign: 'middle' }) : [])]; } };
}

/** Numbers to choose from, with words at the ends. */
export function scale(c: Ctx, n: number, low = '', high = '', numbers = true, square = false): Unit {
  const { th } = c;
  return {
    kind: 'question', gap: near(th, 0.4), h: (size) => Math.max(0.42, 34 * px(th, size)),
    draw: (size, at) => {
      const P = px(th, size), end = (t: string) => [say(th, t, small(size, 0.7), { color: th.soft })], lw = low ? widest(end(low)) + 10 * P : 0, hw = high ? widest(end(high)) + 4 * P : 0, D = Math.min(at.h, (at.w - lw - hw - 10 * P) / n - 5 * P), step = D + 5 * P, y = at.y + at.h / 2;
      return [
        ...(low ? textEls('Low end', end(low), { x: at.x, y: at.y, w: lw, h: at.h }, th, { valign: 'middle' }) : []),
        ...Array.from({ length: n }, (_, i): El => disc(th, numbers ? String(i + 1) : '', at.x + lw + D / 2 + step * i, y, D, { fill: th.card, line: th.style === 'exam' ? th.ink : th.line, color: th.soft, square: square || th.style === 'exam', size: small(size, 0.8) })),
        ...(high ? textEls('High end', end(high), { x: at.x + lw + step * n + 6 * P, y: at.y, w: hw, h: at.h }, th, { valign: 'middle' }) : []),
      ];
    },
  };
}

/** A frame to draw in, on the board or on the slide. */
export const drawArea = (c: Ctx): Unit => ({ kind: 'block', gap: near(c.th, 0.6), h: () => 3, grow: () => 6, draw: (size, at) => [{ k: 'shape', name: 'Room to draw', shape: c.th.radius ? 'round' : 'rect', radius: c.th.radius * px(c.th, size), ...at, fill: c.th.card, line: c.th.style === 'exam' ? c.th.ink : c.th.line, lw: 1, dash: true }] });

/** A page out of a book. */
export const PAPER = { fill: '#fffdf8', line: '#ece6dc' };

