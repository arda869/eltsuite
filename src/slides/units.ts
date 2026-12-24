// The pieces a task's slides are built from. Each piece knows how tall it is at a text size and how it is drawn,
// with or without its answers; pages.ts puts them on slides. A piece takes the same room either way, so an answer
// slide is the same slide with the answers written in.
import type { Block, CutCard, MediaMap, Run, WsTask } from '../lib/worksheet';
import { resolveTable, tone, type TableLike } from '../lib/tableModel';
import { boxWords, isReading } from '../editor/readingLooks';
import { FACES } from '../lib/surveyScore';
import { mix, readable, type Cell, type El, type LeftOut, type Para, type TR, type Theme } from './deck';
import { gapOf, heightOf, linesOf, marksRoom, plainOf, textOf, widest, widthTR, type Look, type Mode } from './text';
import { liveUnits } from './live';
import { diagramUnits } from './diagrams';

export type At = { x: number; y: number; w: number; h: number };
export type Pic = { data: string; w: number; h: number };
/** A sound or video: the file when it goes in the slides, or the address and QR code that open it. */
export type Sound = { title: string; label: string; video: boolean; script: string[]; data?: string; ext?: string; cover?: string; url?: string; qr?: string };
/** A piece the app draws itself (a chart, a board…), as a picture. */
export type Drawing = { block: Block } | { activity: Extract<Block, { kind: 'live' }> };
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
  big?: boolean; // a card read from across the room: its text is as large as it can be
  stands?: boolean; // a box that says something on its own, such as a rule
  only?: Mode; // on the answer slides only
  most?: number; // the largest text it takes
  chars?: number;
  /** A picture that can stand beside the words. */
  aside?: { ratio: number };
  split?: (size: number, w: number, room: number) => [Unit, Unit] | null;
};

const spaceLead = (size: number, look: Theme, face = look.read) => Math.round(size * (face === 'georgia' ? 1.38 : 1.28));
export const plainRuns = (runs: Run[]) => runs.map((r) => r.t ?? r.ipa?.text ?? r.stress?.syl.join('') ?? r.options?.join(' / ') ?? r.sym?.text ?? r.subs?.join(' / ') ?? '').join('');

// ------------------------------------------------------------------ text, with the marks over its letters

/** Paragraphs as a text box. Marks over the letters are drawn where their letters are; a paragraph that has
 * them keeps its lines as they are here, so the marks stay over the right words. */
export function textEls(name: string, paras: Para[], at: At, th: Theme, more: Partial<Extract<El, { k: 'text' }>> = {}): El[] {
  const pad = [...(more.pad ?? [0, 0, 0, 0])] as [number, number, number, number], w = at.w - pad[1] - pad[3], marks: El[] = [], out: Para[] = [];
  const room = at.h - pad[0] - pad[2] - heightOf(paras, w);
  let y = at.y + pad[0] + (more.valign === 'middle' ? room / 2 : more.valign === 'bottom' ? room : 0), owed = 0;
  paras.forEach((p, i) => {
    if (i) y += (p.before ?? 0) / 72;
    const lines = linesOf(p, w), over = p.over ?? 0, under = p.under ?? 0, { over: _o, under: _u, ...plain } = p;
    if (!p.runs.some((r) => r.mark)) { out.push({ ...plain, ...(i ? { before: (p.before ?? 0) + owed } : {}) }); owed = 0; y += (lines.length * p.lead) / 72; return; }
    // The same lines, held, each a paragraph of its own with the room for its marks above it.
    lines.forEach((line, l) => {
      const shift = p.align === 'center' ? (w - line.w) / 2 : p.align === 'right' ? w - line.w : 0, base = y + (over + p.lead / 2) / 72, left = at.x + pad[3] + shift, seen = new Set<TR['mark']>();
      const labels: { x: number; w: number; m: NonNullable<TR['mark']>; size: number }[] = [];
      for (const bit of line.bits) {
        const m = bit.r.mark;
        if (!m || seen.has(m)) continue;
        seen.add(m);
        const all = line.bits.filter((b) => b.r.mark === m), mid = left + (all[0].x + Math.max(...all.map((b) => b.x + b.w))) / 2, size = bit.r.size / 72;
        if (m.k === 'label') { const lw = Math.max(widthTR({ t: m.text ?? '', face: th.label, size: 18, bold: true }) + 0.14, 0.3); labels.push({ x: mid - lw / 2, w: lw, m, size }); continue; }
        const d = Math.max(0.07, size * 0.24);
        marks.push({ k: 'shape', name: 'Stress', shape: 'ellipse', x: mid - d / 2, y: base - size * 0.6 - d, w: d, h: d, ...(m.k === 'dot' ? { fill: m.color } : { line: m.color, lw: 1.5, fill: th.card }) });
      }
      // Names wider than their words move along, so none is on top of another.
      for (const where of ['above', 'below'] as const) {
        const some = labels.filter((x) => (x.m.at === 'below') === (where === 'below'));
        some.forEach((x, k) => { x.x = Math.max(x.x, k ? some[k - 1].x + some[k - 1].w : at.x + pad[3]); });
        for (let k = some.length - 1; k >= 0; k--) some[k].x = Math.min(some[k].x, (some[k + 1]?.x ?? at.x + at.w - pad[1]) - some[k].w);
        some.forEach(({ x, w: lw, m, size }) => marks.push({ k: 'text', name: 'Grammar label', x, y: where === 'below' ? base + size * 0.6 : base - size * 0.6 - 0.27, w: lw, h: 0.28, paras: [{ runs: [{ t: m.text ?? '', face: th.label, size: 18, bold: true, color: m.color }], lead: 20, align: 'center' }], valign: 'middle' }));
      }
      const runs: TR[] = l && p.hang ? [{ ...p.runs[0], t: '\t', mark: undefined }] : [];
      if (!l && p.hang && p.runs[1]?.t === '\t') runs.push(p.runs[0], p.runs[1]);
      line.bits.slice(l === 0 && runs.length ? 1 : 0).forEach((b, k) => { const last = runs[runs.length - 1]; if (last && last.t !== '\t' && k > 0 && sameLook(last, b.r)) last.t += b.r.t; else runs.push({ ...b.r }); });
      if (!out.length) pad[0] += over / 72;
      out.push({ ...plain, runs, before: over + owed + (i && !l ? p.before ?? 0 : 0) });
      owed = under;
      y += (over + p.lead + under) / 72;
    });
  });
  return [{ k: 'text', name, ...at, paras: out, ...more, ...(more.pad || pad.some(Boolean) ? { pad } : {}) }, ...marks];
}
/** Where no name can stand over its words (in a table), it follows them. */
const namesAfter = (p: Para): Para => ({ ...p, over: undefined, under: undefined, runs: p.runs.flatMap((r, i) => (r.mark?.k === 'label' && p.runs[i + 1]?.mark !== r.mark ? [{ ...r, mark: undefined }, { ...r, mark: undefined, t: `\u00a0(${r.mark.text})`, u: undefined, uc: undefined, bold: true, color: r.mark.color }] : [{ ...r, mark: undefined }])) });
const sameLook = (a: TR, b: TR) => { const x = { ...a, t: '', br: undefined }, y = { ...b, t: '', br: undefined }; return JSON.stringify(x) === JSON.stringify(y) && a.mark === b.mark; };

export type Marker = { text: string; tone: 'accent' | 'soft' | 'name'; hang: number };
type TextOpts = { kind?: Unit['kind']; marker?: Marker; bold?: boolean; label?: boolean; scale?: number; color?: string; align?: Para['align']; gap?: number; keep?: boolean; seam?: boolean; italic?: boolean };
/** Some words as a piece that flows with the ones beside it. */
export function words(c: Ctx, runs: Run[], o: TextOpts = {}): Unit {
  const { th } = c, face = o.label ? th.label : th.read;
  const paras = (size: number, _w: number, mode: Mode): Para[] => {
    const s = Math.max(18, Math.round(size * (o.scale ?? 1)));
    const look: Look = { theme: th, size: s, face, gap: c.gap, ...(o.bold ? { bold: true } : {}), ...(o.italic ? { italic: true } : {}), ...(o.color ? { color: o.color } : {}) };
    const said = textOf(runs, look, mode);
    const m = o.marker;
    return [{
      runs: m ? [{ t: m.text, face: th.label, size: s, bold: true, color: m.tone === 'soft' ? th.soft : th.accent }, { t: '\t', face: th.label, size: s, color: th.ink }, ...said] : said,
      lead: spaceLead(s, th, face), ...marksRoom(said), ...(m ? { hang: (m.hang * s) / 72 } : {}), ...(o.align ? { align: o.align } : {}), before: Math.round(size * (o.gap ?? 0.5)),
    }];
  };
  const unit: Unit = {
    kind: o.kind ?? 'text', paras, gap: o.gap ?? 0.5, keep: o.keep, seam: o.seam, chars: plainRuns(runs).length,
    h: (size, w) => Math.max(heightOf(paras(size, w, 'ask'), w), heightOf(paras(size, w, 'answers'), w)),
    draw: (size, at, mode) => textEls('Text', paras(size, at.w, mode), at, th),
    split: (size, w, room) => {
      const cut = cutRuns(runs, (first) => unitH(words(c, first, o), size, w) <= room);
      return cut ? [words(c, cut[0], { ...o, keep: false }), words(c, cut[1], { ...o, seam: false, marker: o.marker ? { ...o.marker, text: '' } : undefined })] : null;
    },
  };
  return unit;
}
const unitH = (u: Unit, size: number, w: number) => u.h(size, w);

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
  textEls(name, paras, at, th, { shape: th.radius ? 'round' : 'rect', radius: th.radius, fill: th.card, line: th.hair, lw: 1, valign: 'middle', pad: [0.1, 0.2, 0.1, 0.2], ...more });

export const say = (th: Theme, t: string, size: number, o: Partial<TR> & { align?: Para['align']; before?: number } = {}): Para => {
  const { align, before, ...look } = o, face = look.face ?? th.label;
  return { runs: textOf([{ t }], { theme: th, size, face, color: look.color }, 'ask').map((r) => ({ ...r, ...look, face: r.face === 'arial' ? 'arial' : face })), lead: spaceLead(size, th, face), ...(align ? { align } : {}), ...(before ? { before } : {}) };
};
const paraOf = (c: Ctx, runs: Run[], size: number, mode: Mode, o: { bold?: boolean; label?: boolean; color?: string; align?: Para['align']; before?: number } = {}): Para => {
  const face = o.label ? c.th.label : c.th.read, said = textOf(runs, { theme: c.th, size, face, gap: c.gap, ...(o.bold ? { bold: true } : {}), ...(o.color ? { color: o.color } : {}) }, mode);
  return { runs: said, lead: spaceLead(size, c.th, face), ...marksRoom(said), ...(o.align ? { align: o.align } : {}), ...(o.before ? { before: o.before } : {}) };
};

/** A disc with a letter or number in it. A longer one is wider, from the same left edge. */
export const disc = (th: Theme, text: string, cx: number, cy: number, d: number, on: boolean, size = 18): El => ({
  k: 'text', name: 'Letter ' + text, x: cx - d / 2, y: cy - d / 2, w: discWidth(th, text, d, size), h: d, ...(text.length > 2 ? { shape: 'round' as const, radius: d / 2 } : { shape: th.style === 'exam' ? 'rect' as const : 'ellipse' as const }), valign: 'middle', ...(on ? { fill: th.accent } : { fill: th.card, line: th.line, lw: 1.25 }),
  paras: [{ runs: [{ t: text, face: th.label, size, bold: true, color: on ? '#ffffff' : th.soft }], lead: Math.round(size * 1.1), align: 'center' }],
});

export const discWidth = (th: Theme, text: string, d: number, size = 18) => (text.length > 2 ? Math.max(d, widthTR({ t: text, face: th.label, size, bold: true }) + 0.26) : d);

/** Choices to pick from, each in a box of its own, with its letter. */
export function choices(c: Ctx, options: { letter: string; runs: Run[] }[], right: number[], o: { indent?: number; most?: number } = {}): Unit {
  const { th } = c, D = 0.46;
  const plan = (size: number, full: number) => {
    const w = full - (o.indent ?? 0), n = options.length, gap = 0.18;
    const paras = (i: number, mode: Mode) => [paraOf(c, options[i].runs, size, mode, { ...(mode === 'answers' && right.includes(i) ? { color: th.accent } : {}) })];
    const wants = Math.max(...options.map((_, i) => widest(paras(i, 'ask')))) + D + 0.55;
    // Side by side when every choice fits on one line, else two across, else a list.
    const cols = [n, n > 4 ? 3 : 0, n > 3 ? 2 : 0].find((k) => k && k <= 4 && (w - gap * (k - 1)) / k >= wants) ?? 1;
    const cw = cols === 1 ? Math.min(w, Math.max(wants + 0.3, w * 0.62)) : (w - gap * (cols - 1)) / cols, inner = cw - D - 0.5;
    const rows = Array.from({ length: Math.ceil(n / cols) }, (_, r) => Math.max(...options.slice(r * cols, r * cols + cols).map((_x, k) => heightOf(paras(r * cols + k, 'ask'), inner))) + (cols === 1 && n > 4 ? 0.16 : 0.26));
    return { cols, cw, gap, rows, inner, paras };
  };
  return {
    kind: 'question', gap: 0.35, most: o.most ?? 28,
    h: (size, w) => { const p = plan(size, w); return p.rows.reduce((a, b) => a + b, 0) + 0.12 * (p.rows.length - 1); },
    draw: (size, at, mode) => {
      const p = plan(size, at.w), out: El[] = [];
      let y = at.y;
      p.rows.forEach((h, r) => {
        options.slice(r * p.cols, r * p.cols + p.cols).forEach((opt, k) => {
          const i = r * p.cols + k, on = mode === 'answers' && right.includes(i), x = at.x + (o.indent ?? 0) + k * (p.cw + p.gap);
          out.push(...card('Option ' + opt.letter, p.paras(i, mode), { x, y, w: p.cw, h }, th, { pad: [0.06, 0.14, 0.06, D + 0.28], ...(on ? { fill: th.tint, line: th.accent, lw: 2.25 } : {}) }));
          out.push(disc(th, opt.letter, x + 0.14 + D / 2, y + h / 2, D, on));
        });
        y += h + 0.12;
      });
      return out;
    },
  };
}

/** Words to use, each in a pill. */
export function pills(c: Ctx, list: { runs: Run[]; used?: boolean }[], o: { right?: number; align?: 'center'; letters?: boolean } = {}): Unit {
  const { th } = c;
  const plan = (size: number, w: number) => {
    const s = Math.min(size, 28), h = (s * 1.75) / 72, rows: { i: number; x: number; w: number; paras: (m: Mode) => Para[] }[][] = [[]];
    let x = 0;
    list.forEach((item, i) => {
      const paras = (m: Mode): Para[] => { const p = paraOf(c, item.runs, s, m, { align: 'center', ...(m === 'answers' && o.right === i ? { color: th.accent } : {}) }); return [{ ...p, runs: p.runs.map((r) => ({ ...r, ...(item.used ? { strike: true, color: th.soft } : {}) })) }]; };
      const wide = Math.min(w, widest(paras('ask')) + 0.44);
      if (x + wide > w && rows[rows.length - 1].length) { rows.push([]); x = 0; }
      rows[rows.length - 1].push({ i, x, w: wide, paras });
      x += wide + 0.14;
    });
    return { h, rows };
  };
  return {
    kind: 'block', gap: 0.5,
    h: (size, w) => { const p = plan(size, w); return p.rows.length * p.h + (p.rows.length - 1) * 0.12; },
    draw: (size, at, mode) => {
      const p = plan(size, at.w);
      return p.rows.flatMap((row, r) => {
        const last = row[row.length - 1], shift = o.align === 'center' ? (at.w - last.x - last.w) / 2 : 0;
        return row.flatMap((it) => {
          const on = mode === 'answers' && o.right === it.i;
          return card('Word', it.paras(mode), { x: at.x + shift + it.x, y: at.y + r * (p.h + 0.12), w: it.w, h: p.h }, th, { radius: th.style === 'exam' ? 0 : p.h / 2, pad: [0.02, 0.1, 0.02, 0.1], ...(on ? { fill: th.tint, line: th.accent, lw: 2.25 } : { line: th.line }) });
        });
      });
    },
  };
}

/** Two lists to match. The answers are lines from one to the other. */
export function matching(c: Ctx, rows: { n: string; runs: Run[]; to: number }[], right: { letter: string; runs: Run[] }[]): Unit {
  const { th } = c, PAD = 0.09, D = 0.42;
  const plan = (size: number, w: number) => {
    const lp = (i: number, m: Mode) => [paraOf(c, rows[i].runs, size, m)], rp = (i: number, m: Mode) => [paraOf(c, right[i].runs, size, m)];
    const wantL = Math.max(...rows.map((_, i) => widest(lp(i, 'ask')))) + 0.95, wantR = Math.max(...right.map((_, i) => widest(rp(i, 'ask')))) + 0.95, mid = Math.max(1.3, Math.min(2.2, w * 0.16)), room = w - mid;
    let lw = wantL, rw = wantR;
    if (lw + rw > room) { const share = Math.max(0.3, Math.min(0.7, wantL / (wantL + wantR))); lw = wantL < room * 0.4 ? wantL : wantR < room * 0.4 ? room - wantR : room * share; rw = room - lw; } else { const more = (room - lw - rw) / 2; lw += Math.min(more, 1.2); rw += Math.min(more, 1.2); }
    const lh = Math.max(...rows.map((_, i) => heightOf(lp(i, 'ask'), lw - 0.9))) + PAD * 2, rh = Math.max(...right.map((_, i) => heightOf(rp(i, 'ask'), rw - 0.9))) + PAD * 2;
    const least = (size * 1.8) / 72, hl = Math.max(least, lh), hr = Math.max(least, rh), g = 0.12;
    return { lp, rp, lw, rw, mid, hl, hr, g, h: Math.max(rows.length * (hl + g), right.length * (hr + g)) - g };
  };
  const unit: Unit = {
    kind: 'question', gap: 0.5, most: 26,
    h: (size, w) => plan(size, w).h,
    draw: (size, at, mode) => {
      const p = plan(size, at.w), out: El[] = [], x2 = at.x + Math.min(at.w - p.rw, p.lw + p.mid);
      // The shorter list spreads out to the length of the longer one.
      const lg = rows.length > 1 ? Math.min(0.5, (p.h - rows.length * p.hl) / (rows.length - 1)) : 0, rg = right.length > 1 ? Math.min(0.5, (p.h - right.length * p.hr) / (right.length - 1)) : 0;
      const ly = (i: number) => at.y + i * (p.hl + lg), ry = (i: number) => at.y + i * (p.hr + rg);
      if (mode === 'answers') rows.forEach((r, i) => { if (r.to >= 0) out.push({ k: 'line', name: `Answer ${r.n}: ${right[r.to].letter}`, x1: at.x + p.lw, y1: ly(i) + p.hl / 2, x2, y2: ry(r.to) + p.hr / 2, color: th.accent, lw: 2.5 }); });
      rows.forEach((r, i) => {
        out.push(...card('Question ' + r.n, p.lp(i, mode), { x: at.x, y: ly(i), w: p.lw, h: p.hl }, th, { pad: [0.04, 0.12, 0.04, 0.72] }));
        out.push({ k: 'text', name: 'Number ' + r.n, x: at.x + 0.08, y: ly(i), w: 0.58, h: p.hl, valign: 'middle', paras: [say(th, r.n, size, { bold: true, color: th.accent, align: 'center' })] });
      });
      right.forEach((r, i) => {
        const on = mode === 'answers' && rows.some((x) => x.to === i);
        out.push(...card('Answer ' + r.letter, p.rp(i, mode), { x: x2, y: ry(i), w: p.rw, h: p.hr }, th, { pad: [0.04, 0.12, 0.04, 0.72], ...(on ? { line: th.accent, lw: 1.75 } : {}) }));
        out.push(disc(th, r.letter, x2 + 0.36, ry(i) + p.hr / 2, D, on));
      });
      return out;
    },
    split: (size, w, room) => {
      if (rows.length < 4) return null;
      const p = plan(size, w), fit = Math.floor((room + p.g) / (Math.max(p.hl, p.hr) + p.g));
      const parts = Math.ceil(Math.max(rows.length, right.length) / Math.max(2, fit)), take = Math.ceil(rows.length / Math.max(2, parts));
      const extra = right.map((_, i) => i).filter((i) => !rows.some((r) => r.to === i));
      const part = (some: typeof rows, more: number[]): Unit => { const keep = right.map((_, i) => i).filter((i) => more.includes(i) || some.some((r) => r.to === i)); return matching(c, some.map((r) => ({ ...r, to: keep.indexOf(r.to) })), keep.map((i) => right[i])); };
      if (rows.some((r) => r.to < 0)) return null;
      return [part(rows.slice(0, take), extra.filter((_, i) => i % 2 === 0)), part(rows.slice(take), extra.filter((_, i) => i % 2 === 1))];
    },
  };
  return unit;
}

/** A line to write on, with the answer on it. */
export function writeOn(c: Ctx, answer: string | undefined, o: { gap?: number; w?: number } = {}): Unit {
  const { th } = c;
  const paras = (size: number): Para[] => [say(th, answer ?? '', size, { bold: true, color: th.accent })];
  const lead = (size: number) => spaceLead(size, th, th.label) / 72;
  const lines = (size: number, w: number) => Math.max(1, answer ? linesOf(paras(size)[0], w).length : 1);
  return {
    kind: 'question', gap: o.gap ?? 0.2,
    h: (size, w) => lines(size, Math.min(w, o.w ?? w) - 0.7) * lead(size) + 0.12,
    draw: (size, at, mode) => {
      const w = Math.min(at.w, o.w ?? at.w) - 0.7, x = at.x + 0.7, L = lead(size);
      return [
        ...Array.from({ length: lines(size, w) }, (_, i): El => ({ k: 'line', name: 'Line to write on', x1: x, y1: at.y + (i + 1) * L + 0.03, x2: x + w, y2: at.y + (i + 1) * L + 0.03, color: th.line, lw: 1.25 })),
        ...(mode === 'answers' && answer ? textEls('Answer', paras(size), { x, y: at.y, w, h: at.h }, th) : []),
      ];
    },
  };
}

/** Pictures side by side, as large as there is room for. */
export function gallery(c: Ctx, pics: NonNullable<Run['pic']>[], labels?: (string | undefined)[]): Unit | null {
  const { th } = c;
  const list = pics.flatMap((p) => { const got = c.pics[p.key ?? p.src] ?? c.pics[p.src]; return got?.data && got.w && got.h ? [{ p, got }] : []; });
  if (!list.length) return null;
  const captions = list.map(({ p }) => (p.caption?.length && plainRuns(p.caption).trim() ? p.caption : null)), under = captions.some(Boolean) ? 0.45 : 0;
  const best = (w: number, h: number) => {
    let top = { cols: 1, area: 0 };
    for (let cols = 1; cols <= Math.min(5, list.length); cols++) {
      const rows = Math.ceil(list.length / cols), cw = (w - 0.25 * (cols - 1)) / cols, ch = (h - 0.25 * (rows - 1)) / rows - under;
      const area = ch <= 0 ? 0 : list.reduce((n, { got }) => { const k = Math.min(cw / got.w, ch / got.h); return n + got.w * got.h * k * k; }, 0);
      if (area > top.area) top = { cols, area };
    }
    return top.cols;
  };
  const ratio = list.length === 1 ? list[0].got.w / list[0].got.h : 0;
  return {
    kind: 'picture', gap: 0.5, ...(ratio && ratio < 1.75 ? { aside: { ratio } } : {}),
    h: () => (list.length > 3 ? 3.4 : 2.7) + under, grow: (w) => (list.length === 1 ? Math.min(5.4, w / ratio + under) : 5.4),
    draw: (_size, at) => {
      const cols = best(at.w, at.h), rows = Math.ceil(list.length / cols), cw = (at.w - 0.25 * (cols - 1)) / cols, ch = (at.h - 0.25 * (rows - 1)) / rows - under;
      return list.flatMap(({ p, got }, i): El[] => {
        const inRow = Math.min(cols, list.length - Math.floor(i / cols) * cols), shift = ((cols - inRow) * (cw + 0.25)) / 2;
        const k = Math.min(cw / got.w, ch / got.h), w = got.w * k, h = got.h * k, x = at.x + shift + (i % cols) * (cw + 0.25) + (cw - w) / 2, y = at.y + Math.floor(i / cols) * (ch + under + 0.25) + (ch - h) / 2, label = labels?.[i] ?? p.label.replace(/[.)]$/, '');
        return [
          { k: 'pic', name: 'Picture' + (label ? ' ' + label : ''), x, y, w, h, data: got.data, alt: p.alt || plainRuns(p.caption ?? []) || (label ? 'Picture ' + label : 'Picture') },
          ...(label ? [disc(th, label, x + 0.32, y + 0.32, 0.48, true, 20)] : []),
          ...(p.pts ?? []).map((pt, n) => disc(th, String(n + 1), x + (pt.x / 100) * w, y + (pt.y / 100) * h, 0.44, true)),
          ...(p.tags ?? []).flatMap((tag) => { const text = [say(th, tag.text, 18, { bold: true, align: 'center' as const })], tw = widest(text) + 0.24; return card('Label', text, { x: Math.max(x, Math.min(x + w - tw, x + (tag.x / 100) * w - tw / 2)), y: y + (tag.y / 100) * h - 0.2, w: tw, h: 0.4 }, th, { pad: [0, 0.05, 0, 0.05] }); }),
          ...(captions[i] ? textEls('Caption', [paraOf(c, captions[i]!, 18, 'ask', { align: 'center', label: true, color: th.soft })], { x: x - 0.2, y: y + h + 0.08, w: w + 0.4, h: 0.36 }, th) : []),
        ];
      });
    },
  };
}

/** Something the app draws, as a picture, with its answers on a second one. */
export function drawn(pic: Pic, alt: string, answers: Pic | null, o: { name?: string; most?: number; aside?: boolean } = {}): Unit {
  const ratio = pic.w / pic.h;
  return {
    kind: 'picture', gap: 0.4, ...(o.aside && ratio < 1.5 ? { aside: { ratio } } : {}),
    h: (_s, w) => Math.min(o.most ?? 5.6, Math.max(2.6, Math.min(3.6, w / ratio))), grow: (w) => Math.min(o.most ?? 5.8, w / ratio),
    draw: (_size, at, mode) => { const p = mode === 'answers' && answers ? answers : pic, k = Math.min(at.w / p.w, at.h / p.h); return [{ k: 'pic', name: o.name ?? 'Picture', x: at.x + (at.w - p.w * k) / 2, y: at.y + (at.h - p.h * k) / 2, w: p.w * k, h: p.h * k, data: p.data, alt }]; },
  };
}

/** Pieces in a tinted box with a name. closed: what it holds is only on the answer slide. */
export function boxed(c: Ctx, label: Para[] | null, inner: Unit[], o: { fill?: string; line?: string; bar?: string; closed?: boolean; pad?: number } = {}): Unit {
  const { th } = c, P = o.pad ?? 0.26;
  const top = (w: number) => (label ? heightOf(label, w - P * 2) + (inner.length ? 0.1 : 0) : 0);
  const stack = (size: number, w: number) => inner.reduce((n, u, i) => n + u.h(size, w) + (i ? ((u.gap ?? 0.5) * size) / 72 : 0), 0);
  return {
    kind: 'block', gap: 0.6,
    h: (size, w) => P * 2 + top(w) + stack(size, w - P * 2 - (o.bar ? 0.1 : 0)),
    draw: (size, at, mode) => {
      const x = at.x + P + (o.bar ? 0.1 : 0), w = at.w - P * 2 - (o.bar ? 0.1 : 0), out: El[] = [{ k: 'shape', name: 'Box', shape: th.radius ? 'round' : 'rect', radius: th.radius, ...at, fill: o.fill ?? th.tint, ...(o.line ? { line: o.line, lw: 1.25, dash: o.closed } : {}) }];
      if (o.bar) out.push({ k: 'shape', name: 'Bar', shape: 'rect', x: at.x, y: at.y + Math.min(0.12, th.radius), w: 0.08, h: at.h - Math.min(0.12, th.radius) * 2, fill: o.bar });
      let y = at.y + P;
      if (label) { const h = heightOf(label, w); out.push(...textEls('Label', label, { x, y, w, h }, th)); y += h + 0.1; }
      if (!o.closed || mode === 'answers') out.push(...drawStack(inner, size, { x, y, w, h: at.y + at.h - P - y }, mode, th));
      return out;
    },
    split: (size, w, room) => {
      if (o.closed || !inner.length) return null;
      const inside = w - P * 2 - (o.bar ? 0.1 : 0), left = room - P * 2 - top(w);
      let used = 0, k = 0;
      for (; k < inner.length; k++) { const h = inner[k].h(size, inside) + (k ? ((inner[k].gap ?? 0.5) * size) / 72 : 0); if (used + h > left) break; used += h; }
      while (k > 0 && inner[k - 1].keep) k--;
      if (k > 0 && k < inner.length) return [boxed(c, label, inner.slice(0, k), o), boxed(c, label, inner.slice(k), o)];
      const cut = k === 0 ? inner[0].split?.(size, inside, left) : null;
      return cut ? [boxed(c, label, [cut[0]], o), boxed(c, label, [cut[1], ...inner.slice(1)], o)] : null;
    },
  };
}

/** Pieces one under the other. Text that stands together is one text box. extra: more room between them. */
export function drawStack(units: Unit[], size: number, at: At, mode: Mode, th: Theme, extra = 0, grown?: Map<Unit, number>): El[] {
  const out: El[] = [];
  let y = at.y;
  for (let i = 0; i < units.length; i++) {
    const u = units[i], own = Math.min(size, u.most ?? size);
    if (i) y += ((u.gap ?? 0.5) * size) / 72 + extra;
    if (!u.paras) { const h = grown?.get(u) ?? u.h(own, at.w); out.push(...u.draw(own, { x: at.x, y, w: at.w, h }, mode)); y += h; continue; }
    // The run of text pieces from here.
    const paras: Para[] = [...u.paras(own, at.w, mode)], from = y;
    y += u.h(own, at.w);
    while (units[i + 1]?.paras) {
      const n = units[++i], s = Math.min(size, n.most ?? size), gap = ((n.gap ?? 0.5) * size) / 72 + extra, more = n.paras!(s, at.w, mode);
      paras.push(...more.map((p, k) => (k ? p : { ...p, before: Math.round(gap * 72) })));
      y += gap + n.h(s, at.w);
    }
    out.push(...textEls('Text', paras, { x: at.x, y: from, w: at.w, h: y - from }, th));
  }
  return out;
}

/** A list in two columns, read down the left one first. */
export function twoColumns(left: Unit[], right: Unit[], th: Theme): Unit {
  const GAP = 0.5, tall = (list: Unit[], size: number, w: number) => list.reduce((n, u, i) => n + u.h(size, w) + (i ? ((u.gap ?? 0.5) * size) / 72 : 0), 0);
  return {
    kind: 'block', gap: 0.6,
    h: (size, w) => Math.max(tall(left, size, (w - GAP) / 2), tall(right, size, (w - GAP) / 2)),
    draw: (size, at, mode) => { const w = (at.w - GAP) / 2; return [...drawStack(left, size, { ...at, w }, mode, th), ...drawStack(right, size, { ...at, x: at.x + w + GAP, w }, mode, th)]; },
  };
}

// ------------------------------------------------------------------ tables

const HARD = 0.62;
/** A table PowerPoint can edit: its own cells, colours and lines, with the text large enough to read. */
export function table(c: Ctx, b: Extract<Block, { kind: 'table' }>): Unit | null {
  const { th } = c;
  type Slot = { r: number; c: number; rs: number; cs: number; head: boolean; runs: Run[]; fill?: string; color?: string; bold?: boolean; align?: Cell['align']; valign?: Cell['valign']; ans?: string };
  const slots: Slot[] = [];
  let shares: number[] | null = null, cols = 0, rowsN = 0;
  if (b.table) {
    const t = resolveTable(b.table as TableLike), cells = t.rows.flatMap((row, r) => row.cells.map((x, k) => ({ x, runs: b.cells?.[r]?.[k] ?? [{ t: b.rows[r]?.[k] ?? '' }] })));
    cols = Math.max(0, ...cells.map(({ x }) => x.c + x.cs)); rowsN = Math.max(0, ...cells.map(({ x }) => x.r + x.rs));
    if (t.cols?.length === cols) shares = t.cols.map((x) => Number(x));
    cells.forEach(({ x, runs }) => {
      const fill = x.bg ? tone(x.bg, th.bright) : undefined, ink = x.ink ? tone(x.ink, th.bright) : undefined;
      slots.push({ r: x.r, c: x.c, rs: x.rs, cs: x.cs, head: x.head, runs, fill: fill && /^#[0-9a-f]{6}$/i.test(fill) ? fill : undefined, color: ink && /^#[0-9a-f]{6}$/i.test(ink) ? readable(ink, fill && /^#[0-9a-f]{6}$/i.test(fill) ? fill : th.card) : undefined, bold: x.bold || x.head, align: x.align === 'center' || x.align === 'right' ? x.align : undefined, valign: x.valign === 'top' || x.valign === 'bottom' ? x.valign : 'middle' });
    });
  } else {
    cols = Math.max(0, ...b.rows.map((r) => r.length)); rowsN = b.rows.length;
    b.rows.forEach((row, r) => row.forEach((text, k) => slots.push({ r, c: k, rs: 1, cs: 1, head: !!b.head && r === 0, bold: !!b.head && r === 0, runs: b.cells?.[r]?.[k]?.length ? b.cells[r][k] : [{ t: text }], ans: b.fill?.[r]?.[k] })));
  }
  if (!cols || !rowsN) return null;
  // A first row or column that is headings goes on every slide the table needs.
  const headRows = slots.filter((s) => s.r === 0).every((s) => s.head) && slots.every((s) => s.r > 0 || s.rs === 1) ? 1 : 0;
  const make = (from: number, to: number): Unit => {
    const mine = slots.filter((s) => s.r < headRows || (s.r >= from && s.r < to)), rowAt = (r: number) => (r < headRows ? r : r - from + headRows), n = to - from + headRows;
    const paras = (s: Slot, size: number, mode: Mode): Para[] => {
      if (s.ans && mode === 'answers') return [say(th, s.ans, size, { bold: true, color: th.accent, ...(b.board ? { align: 'center' as const } : {}) })];
      const color = s.color ?? (s.fill ? readable(s.head ? th.accent : th.ink, s.fill) : s.head ? th.accent : undefined);
      const lines: Run[][] = [[]];
      s.runs.forEach((r) => (r.t === '\n' ? lines.push([]) : lines[lines.length - 1].push(r)));
      return lines.map((l) => namesAfter(paraOf(c, l, size, mode, { bold: s.bold, label: s.head, color, align: b.board ? 'center' : s.align })));
    };
    const PADX = 0.14, PADY = 0.09;
    const plan = (size: number, w: number) => {
      const wide = Array(cols).fill(0.9) as number[], word = Array(cols).fill(0.7) as number[];
      mine.filter((s) => s.cs === 1).forEach((s) => { const p = paras(s, size, 'ask'), a = s.ans ? paras(s, size, 'answers') : []; wide[s.c] = Math.max(wide[s.c], widest(p) + PADX * 2 + 0.06, a.length ? widest(a) + PADX * 2 + 0.06 : 0); word[s.c] = Math.max(word[s.c], ...p.flatMap((x) => x.runs.flatMap((r) => r.t.split(' ').map((t) => widthTR({ ...r, t }) + PADX * 2 + 0.06)))); });
      const total = wide.reduce((a, x) => a + x, 0);
      let cw: number[];
      if (b.board) cw = Array(cols).fill(w / cols);
      else if (shares) { const sum = shares.reduce((a, x) => a + x, 0); cw = shares.map((x) => (x / sum) * w); }
      else if (total <= w) { const full = Math.max(total, Math.min(w, Math.max(w * 0.7, total * 1.25))); cw = wide.map((x) => x + ((full > w * 0.82 ? w : full) - total) / cols); }
      else { const soft = wide.map((x) => Math.min(x, w * HARD)), sum = soft.reduce((a, x) => a + x, 0); cw = soft.map((x) => (x / sum) * w); }
      // No word is broken: a column too narrow for its longest one takes room from the widest.
      for (let k = 0; k < 6; k++) cw.forEach((x, i) => { const need = Math.min(word[i], w / 2) - x; if (need > 0.001) { const j = cw.indexOf(Math.max(...cw)); if (j !== i && cw[j] - need > word[j]) { cw[j] -= need; cw[i] += need; } } });
      const rh = Array(n).fill(((b.board ? 2.2 : 1.4) * size) / 72 + PADY * 2) as number[];
      const need = (s: Slot) => Math.max(...(['ask', 'answers'] as Mode[]).map((m) => heightOf(paras(s, size, m), cw.slice(s.c, s.c + s.cs).reduce((a, x) => a + x, 0) - PADX * 2 - 0.02))) + PADY * 2;
      mine.filter((s) => s.rs === 1).forEach((s) => { rh[rowAt(s.r)] = Math.max(rh[rowAt(s.r)], need(s)); });
      mine.filter((s) => s.rs > 1).forEach((s) => { const at = rowAt(s.r), last = Math.min(n, at + s.rs), has = rh.slice(at, last).reduce((a, x) => a + x, 0), more = need(s) - has; if (more > 0) rh[last - 1] += more; });
      return { cw, rh };
    };
    return {
      kind: 'block', gap: 0.5, most: cols > 5 ? 22 : 26,
      h: (size, w) => plan(size, w).rh.reduce((a, x) => a + x, 0),
      draw: (size, at, mode) => {
        const { cw, rh } = plan(size, at.w), w = cw.reduce((a, x) => a + x, 0), edge = b.board ? th.line : th.hair;
        const tall = Math.max(1, Math.min(b.board ? 1.6 : 1.25, at.h / rh.reduce((a, x) => a + x, 0)));
        return [{ k: 'table', name: 'Table', x: at.x, y: at.y, w, h: rh.reduce((a, x) => a + x, 0) * tall, cols: cw, rows: rh.map((x) => x * tall), pad: [PADY, PADX], cells: mine.map((s): Cell => ({ r: rowAt(s.r), c: s.c, rs: Math.min(s.rs, n - rowAt(s.r)), cs: s.cs, paras: paras(s, size, mode), fill: s.fill ?? (s.head ? th.tint : th.card), valign: s.valign ?? 'middle', lines: [edge, edge, edge, edge] })) }];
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

/** A grid of letters (a crossword, a word search): square cells, and the letters found on the answer slide. */
export function letterGrid(c: Ctx, b: Extract<Block, { kind: 'table' }>): Unit {
  const { th } = c, rows = b.rows.slice(1), fill = b.fill?.slice(1), cols = rows[0]?.length ?? 1, n = rows.length, cross = rows.some((r) => r.includes('■'));
  const cell = (w: number, h: number) => Math.min(0.62, w / cols, h / n);
  const unit: Unit = {
    kind: 'picture', gap: 0.4, aside: { ratio: cols / n }, h: (_s, w) => n * cell(w, 5.1), grow: (w) => n * cell(w, 5.2),
    draw: (_size, at, mode) => {
      const s = cell(at.w, at.h), size = Math.max(18, Math.min(24, Math.floor(s * 72 * 0.62))), x = at.x + (at.w - s * cols) / 2;
      const none = '';
      const cells = rows.flatMap((row, r) => row.map((t, k): Cell => {
        const black = t === '■', got = fill?.[r]?.[k] ?? '', on = mode === 'answers' && !!got, edge = black ? none : th.line;
        const text = cross ? (on ? got : '') : t.toUpperCase();
        return { r, c: k, rs: 1, cs: 1, paras: [{ runs: [{ t: text, face: th.label, size, bold: on || !cross, color: on ? th.accent : th.ink }], lead: Math.round(size * 1.05), align: 'center' }], valign: 'middle', ...(black ? {} : { fill: on && !cross ? th.tint : th.card }), lines: [edge, edge, edge, edge] };
      }));
      return [
        { k: 'table', name: cross ? 'Crossword' : 'Word search', x, y: at.y, w: s * cols, h: s * n, cols: Array(cols).fill(s), rows: Array(n).fill(s), pad: [0, 0], cells },
        // The number of each word, in the corner of its first square.
        ...(cross && mode === 'ask' ? rows.flatMap((row, r) => row.flatMap((t, k): El[] => (/\d/.test(t) ? [{ k: 'text', name: 'Number ' + t, x: x + k * s, y: at.y + r * s, w: s, h: s, valign: 'middle', paras: [{ runs: [{ t, face: th.label, size: 18, bold: true, color: th.accent }], lead: 19, align: 'center' }] }] : []))) : []),
      ];
    },
  };
  return unit;
}

// ------------------------------------------------------------------ sound, games

export function soundUnit(c: Ctx, s: Sound): Unit {
  const { th } = c, H = s.video && s.data ? 4.6 : 1.75;
  const link = (label: string): Para => ({ runs: [{ t: label, face: th.label, size: 20, bold: true, color: th.accent, link: s.url, u: true }], lead: 27, before: 4 });
  return {
    kind: 'block', gap: 0.5, h: () => H, ...(s.video && s.data ? { grow: () => 5.4 } : {}),
    draw: (_size, at) => {
      if (s.video && s.data) { const w = Math.min(at.w, (at.h * 16) / 9), h = (w * 9) / 16; return [{ k: 'media', name: s.title, x: at.x + (at.w - w) / 2, y: at.y, w, h, data: s.data, ext: s.ext ?? 'mp4', video: true, cover: s.cover ?? '', alt: `Video: ${s.title}` }]; }
      const D = 0.95, w = at.w, out: El[] = [{ k: 'shape', name: 'Box', shape: th.radius ? 'round' : 'rect', radius: th.radius, x: at.x, y: at.y, w, h: H, fill: th.tint }];
      const text = [say(th, s.label, 20, { bold: true, color: th.accent }), ...(s.title && s.title !== s.label ? [say(th, s.title, 26, { face: th.read, before: 2 })] : []), ...(!s.data && s.url ? [link(s.video ? 'Open the video' : 'Open the recording')] : [])];
      const qr = s.qr && !s.data ? 1.45 : 0;
      if (s.data) out.push({ k: 'media', name: s.title || s.label, x: at.x + 0.35, y: at.y + (H - D) / 2, w: D, h: D, data: s.data, ext: s.ext ?? 'mp3', video: false, cover: s.cover ?? '', alt: `Play ${s.label}` });
      else out.push({ k: 'text', name: s.video ? 'Video' : 'Recording', x: at.x + 0.35, y: at.y + (H - D) / 2, w: D, h: D, shape: 'ellipse', fill: th.accent, valign: 'middle', paras: [] }, { k: 'shape', name: 'Play', shape: 'triangle', turn: 90, x: at.x + 0.35 + D * 0.36, y: at.y + (H - D) / 2 + D * 0.32, w: D * 0.36, h: D * 0.36, fill: '#ffffff' });
      out.push(...textEls('Recording', text, { x: at.x + 1.6, y: at.y + 0.12, w: w - 1.9 - (qr ? qr + 0.3 : 0), h: H - 0.24 }, th, { valign: 'middle' }));
      if (qr) out.push({ k: 'shape', name: 'Box for the code', shape: 'rect', x: at.x + w - qr - 0.15, y: at.y + 0.15, w: qr, h: qr, fill: '#ffffff' }, { k: 'pic', name: 'QR code', x: at.x + w - qr - 0.07, y: at.y + 0.23, w: qr - 0.16, h: qr - 0.16, data: s.qr!, alt: `QR code that opens ${s.label}`, link: s.url });
      return out;
    },
  };
}

/** A game learners can open on their phones: its code, large. */
export function gameUnit(c: Ctx, name: string, g: { url: string; qr: string }): Unit {
  const { th } = c;
  return {
    kind: 'block', gap: 0.5, middle: true, h: () => 3.6,
    draw: (_s, at) => [
      { k: 'shape', name: 'Box for the code', shape: th.radius ? 'round' : 'rect', radius: th.radius, x: at.x, y: at.y, w: 3.6, h: 3.6, fill: '#ffffff', line: th.hair, lw: 1 },
      { k: 'pic', name: 'QR code', x: at.x + 0.2, y: at.y + 0.2, w: 3.2, h: 3.2, data: g.qr, alt: `QR code that opens ${name}`, link: g.url },
      ...textEls('Game', [say(th, name, 36, { face: th.heading, bold: true }), say(th, 'Scan the code to play on your phone.', 24, { before: 10 }), { runs: [{ t: g.url.replace(/^https?:\/\//, ''), face: th.label, size: 22, bold: true, color: th.accent, link: g.url, u: true }], lead: 30, before: 10 }], { x: at.x + 4.1, y: at.y, w: at.w - 4.1, h: 3.6 }, th, { valign: 'middle' }),
    ],
  };
}

// ------------------------------------------------------------------ a task's blocks

const LINE_AS: Record<string, TextOpts> = {
  title: { bold: true, label: true, gap: 0.55, keep: true }, note: { label: true, gap: 0.15, scale: 0.9 }, option: { gap: 0.2 }, dish: { bold: true, gap: 0.35 }, price: { bold: true, label: true, gap: 0 }, desc: { gap: 0.1, scale: 0.9 },
  kick: { bold: true, label: true, scale: 0.85, gap: 0.2, keep: true }, head: { bold: true, scale: 1.35, gap: 0.2, keep: true }, intro: { italic: true, gap: 0.3 }, small: { label: true, scale: 0.8, gap: 0.2 }, strong: { bold: true, gap: 0.35 },
};
const lineUnit = (c: Ctx, as: string, runs: Run[]) => { const o = LINE_AS[as] ?? {}; return words(c, runs, { ...o, ...(as === 'kick' ? { color: c.th.accent } : as === 'small' ? { color: c.th.soft } : {}) }); };

const listMarker = (t: string): Marker => ({ text: t, tone: 'accent', hang: Math.max(1.5, 0.75 + t.length * 0.52) });

function paragraph(c: Ctx, b: Extract<Block, { kind: 'p' }>, speakers: number): Unit[] {
  const out: Unit[] = [];
  // Pictures stand on their own, before or after the words they came with.
  const pics = b.runs.flatMap((r) => (r.pic ? [r.pic] : []));
  let runs = b.runs.filter((r) => !r.pic && r.t !== '');
  while (runs.length && runs[0].t !== undefined && !runs[0].t.trim() && pics.length) runs = runs.slice(1);
  const first = b.runs.findIndex((r) => r.t?.trim() || r.num !== undefined), picFirst = pics.length > 0 && b.runs.findIndex((r) => r.pic) < (first < 0 ? 1e9 : first);
  const pictures = pics.length ? gallery(c, pics) : null;
  if (pictures && picFirst) out.push(pictures);
  const stack = runs.find((r) => r.stack);
  const said = runs.filter((r) => r !== stack);
  if (said.some((r) => (r.t ?? 'x').trim())) {
    if (b.as) { out.push(lineUnit(c, b.as, said)); }
    else {
      let marker: Marker | undefined, rest = said, asked = said.some((r) => r.num !== undefined || r.blank || r.letters || r.options) || !!stack;
      if (b.list) {
        const mark = b.mark?.replace(/\.$/, '');
        marker = mark ? { ...listMarker(mark), ...(b.list === 'bullet' ? { tone: 'accent' as const } : {}) } : { text: b.list === 'bullet' && b.mark === undefined ? '•' : '', tone: 'accent', hang: b.list === 'bullet' ? 1 : 1.5 };
      } else if (said[0]?.num !== undefined || said[0]?.ql) { marker = listMarker(String(said[0].ql ?? said[0].num)); rest = said.slice(1); asked = true; }
      else if (/^\d{1,2}\.\s/.test(said[0]?.t ?? '')) { marker = listMarker(/^\d+/.exec(said[0].t!)![0]); rest = [{ ...said[0], t: said[0].t!.replace(/^\d+\.\s+/, '') }, ...said.slice(1)]; asked = true; }
      else if (said[0]?.ol) { marker = { text: said[0].ol, tone: 'soft', hang: 1.3 }; rest = said.slice(1); }
      else if (said[0]?.bold && / {3}$/.test(said[0].t ?? '')) { marker = { text: said[0].t!.trim(), tone: 'name', hang: speakers }; rest = said.slice(1); }
      if (rest[0]?.t) rest = [{ ...rest[0], t: rest[0].t.replace(/^ +/, '') }, ...rest.slice(1)];
      const long = plainRuns(rest).length;
      out.push(words(c, rest, b.heading ? { kind: 'heading', bold: true, label: true, scale: 1.2, keep: true, seam: true, gap: 0.8 } : { kind: asked ? 'question' : long > 180 ? 'reading' : 'text', marker, keep: !!stack, gap: asked ? 0.62 : marker?.tone === 'name' ? 0.35 : b.list ? 0.4 : 0.55 }));
    }
  }
  if (stack) out.push(choices(c, stack.stack!.map((s, i) => ({ letter: /^\S+/.exec(s)?.[0] ?? '', runs: stack.stackRuns?.[i] ?? [{ t: s.replace(/^\S+\s+/, '') }] })), stack.right ?? [], { indent: said.length && (b.list || said[0]?.num !== undefined) ? 0.45 : 0 }));
  if (pictures && !picFirst) out.push(pictures);
  return out;
}

/** What one block becomes. Pictures the app draws are made here, so everything after this is plain layout. */
async function blockUnits(c: Ctx, b: Block, speakers: number): Promise<Unit[]> {
  const { th } = c;
  switch (b.kind) {
    case 'p': {
      // The chart, and how a sound is made, are drawings.
      const chart = b.runs.find((r) => r.phon?.type === 'phonChart' || r.phon?.a.kind === 'how');
      if (!chart) return paragraph(c, b, speakers);
      const pic = await c.draw({ block: { kind: 'p', runs: [chart] } }, 900), rest = b.runs.filter((r) => r !== chart);
      return [...(plainRuns(rest).trim() ? paragraph(c, { ...b, runs: rest }, speakers) : []), ...(pic ? [drawn(pic, chart.phon!.type === 'phonChart' ? 'The phonemic chart: the sounds of English' : `How to make the sound /${String(chart.phon!.a.sound ?? '')}/`, null, { name: 'Sounds' })] : [])];
    }
    case 'box': return b.words.length ? [{ ...pills(c, b.words.map((w, i) => ({ runs: b.rich?.[i] ?? [{ t: w }], used: b.used?.includes(w) })), { right: b.right }), ...(b.right === undefined ? { keep: true } : {}) }] : [];
    case 'match': return b.left.length ? [matching(c, b.left.map((t, i) => ({ n: String(b.n + i), runs: b.leftRuns?.[i] ?? [{ t }], to: b.key?.[i] ? b.key[i].charCodeAt(0) - 97 : -1 })), b.right.map((t, i) => ({ letter: String.fromCharCode(97 + i), runs: b.rightRuns?.[i] ?? [{ t }] })))] : [];
    case 'lines': {
      if (b.count === 0) {
        // A writing task: how much to write, and the model on a slide of its own.
        const out: Unit[] = b.prompt ? [words(c, [{ t: `Write ${b.prompt}.` }], { label: true, bold: true, color: th.accent, gap: 0.6 })] : [];
        if (b.ans) out.push(...[words(c, [{ t: 'A model answer' }], { label: true, bold: true, color: th.accent, keep: true }), ...b.ans.split(/\n+/).filter((t) => t.trim()).map((t) => words(c, [{ t }], { kind: 'reading' }))].map((u, i): Unit => ({ ...u, only: 'answers', ...(i ? {} : { page: true }) })));
        return out;
      }
      return b.ans ? [writeOn(c, b.ans)] : [];
    }
    case 'table': {
      if (b.rows.length > 1 && b.rows[0].every((x) => x === '') && !b.table && b.rows[1].length > 2 && b.rows.slice(1).every((r) => r.every((x) => [...x].length <= 2))) return [letterGrid(c, b)];
      const t = table(c, b);
      return t ? [t] : [];
    }
    case 'note': return [words(c, [{ t: b.text }], { label: true, color: th.soft })];
    case 'pagebreak': return [];
    case 'callout': return calloutUnits(c, b);
    case 'glossary': return b.items.length ? [{ ...words(c, [{ t: 'Useful words' }], { kind: 'heading', label: true, bold: true, color: th.accent, keep: true }), seam: true, page: b.items.length > 3 }, ...b.items.map((it) => words(c, [{ t: it.word, bold: true }, ...(it.d.ipa ? [{ t: ' ' }, { ipa: { text: it.d.ipa.replace(/^\/|\/$/g, ''), accent: 'RP', show: false } }] : []), ...(it.d.pos ? [{ t: ` (${it.d.pos})`, italic: true }] : []), { t: it.d.meaning ? `  ${it.d.meaning}` : '' }], { gap: 0.4 }))] : [];
    case 'dict': {
      const d = b.d as Record<string, string | undefined>, img = d.image ? gallery(c, [{ src: d.image, size: 'm', label: '', alt: b.word }]) : null;
      return [
        ...(img ? [img] : []),
        words(c, [{ t: b.word, bold: true }], { scale: 1.6, keep: true }),
        ...(d.ipa || d.pos ? [words(c, [...(d.ipa ? [{ ipa: { text: d.ipa.replace(/^\/|\/$/g, ''), accent: 'RP', show: false } }, { t: '   ' }] : []), ...(d.pos ? [{ t: d.pos, italic: true }] : [])], { gap: 0.15, color: th.soft, keep: true })] : []),
        ...(d.meaning ? [words(c, [{ t: d.meaning }], { gap: 0.6 })] : []),
        ...(d.example ? [words(c, [{ t: `“${d.example.replace(/^["“]|["”]$/g, '')}”`, italic: true }], { gap: 0.4 })] : []),
        ...(['forms', 'patterns', 'collocations', 'family'] as const).flatMap((k) => (d[k] ? [words(c, [{ t: `${{ forms: 'Forms', patterns: 'Patterns', collocations: 'Goes with', family: 'Word family' }[k]}  `, bold: true, kw: true }, { t: d[k]! }], { gap: 0.35 })] : [])),
      ];
    }
    case 'form': return formUnits(c, b);
    case 'draw': return [...(b.prompt ? [words(c, [{ t: b.prompt }], { keep: true })] : []), drawArea(c)];
    case 'timeline': case 'figure': case 'snake': case 'calendar': case 'clock': {
      const again: Block | null = b.kind === 'snake' ? (b.rings?.length ? b : null) : (b.kind === 'calendar' || b.kind === 'clock') && b.full ? { ...b, attrs: b.full } : null;
      const plain: Block = b.kind === 'snake' ? { ...b, rings: undefined } : b, wide = b.kind === 'clock' ? 460 : 860;
      const [pic, answered] = await Promise.all([c.draw({ block: plain }, wide), again ? c.draw({ block: again }, wide) : null]);
      return pic ? [drawn(pic, altOf(b), answered, { name: NAMES[b.kind], aside: b.kind === 'clock' })] : [];
    }
    case 'cue': return [];
    case 'panels': return panelUnits(c, b);
    case 'diagram': return diagramUnits(c, b, await cellTexts(b.cells.map((x) => x.blocks)));
    case 'media': { const s = c.sounds[b.id]; return s ? [soundUnit(c, s)] : []; }
    case 'subtask': {
      const inner = await unitsOf(c, b.blocks);
      const head = b.runs?.length || b.text ? [words(c, b.runs?.length ? b.runs : [{ t: b.text }], { kind: 'heading', label: true, bold: true, marker: listMarker(b.letter), keep: true, seam: true, gap: 0.9 })] : [];
      return [...head, ...inner];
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

/** A white frame to draw in, on the board or on the slide. */
export const drawArea = (c: Ctx): Unit => ({ kind: 'block', gap: 0.5, h: () => 3, grow: () => 6, draw: (_s, at) => [{ k: 'shape', name: 'Room to draw', shape: c.th.radius ? 'round' : 'rect', radius: c.th.radius, ...at, fill: c.th.card, line: c.th.line, lw: 1.25, dash: true }] });

async function calloutUnits(c: Ctx, b: Extract<Block, { kind: 'callout' }>): Promise<Unit[]> {
  const { th } = c;
  if (b.part) {
    const pic = b.part.src ? gallery(c, [{ src: b.part.src, size: 'm', label: '', alt: b.part.alt }]) : null, inner = await unitsOf(c, b.blocks);
    if (b.part.kind === 'quote') return inner.map((u) => ({ ...u, gap: 0.6 }));
    if (b.part.style === 'quiz' && b.part.n && b.part.kind === 'item') {
      const [title, ...rest] = b.blocks;
      const letters = rest.filter((x) => x.kind === 'p' && x.as === 'option');
      if (title?.kind === 'p') return [words(c, title.runs, { kind: 'question', bold: true, marker: listMarker(String(b.part.n)), keep: true, gap: 0.8 }), ...(letters.length ? [choices(c, letters.map((x, i) => ({ letter: String.fromCharCode(97 + i), runs: (x as Extract<Block, { kind: 'p' }>).runs })), [], { indent: 0.45, most: 24 })] : []), ...(await unitsOf(c, rest.filter((x) => !letters.includes(x as never))))];
    }
    const text = boxed(c, null, inner, { fill: th.card, line: th.hair, pad: 0.22 });
    return pic ? [{ ...pic, keep: true, h: () => 2.2, grow: () => 3.2 }, text] : [text];
  }
  if (b.style === 'names') return unitsOf(c, b.blocks);
  const inner = await unitsOf(c, b.blocks), chars = inner.reduce((n, u) => n + (u.chars ?? 60), 0);
  const label = b.labelRuns?.length ? b.labelRuns : b.label.trim() ? [{ t: b.label }] : null;
  if (b.closed) {
    c.say(b.label.trim() || 'Reveal', inner.flatMap((u) => (u.paras ? [plainOf(u.paras(20, 11, 'answers'))] : [])).map((t) => t.replace(/\t/g, ' ')));
    return [boxed(c, [paraOf(c, label ?? [{ t: 'What’s the answer?' }], 24, 'ask', { bold: true, label: true, color: th.accent })], inner, { fill: th.card, line: th.accent, closed: true })];
  }
  if (b.box && isReading(b.style)) {
    const said = boxWords(b.box), photo = b.box.src ? gallery(c, [{ src: String(b.box.src), size: 'l', label: '', alt: String(b.box.alt ?? '') }]) : null;
    return [...said.before.map((l) => lineUnit(c, l.as, [{ t: l.t }])), ...(photo ? [photo] : []), ...inner, ...said.after.map((l) => lineUnit(c, l.as, [{ t: l.t }]))];
  }
  if (b.style === 'speech') return [bubble(c, label ?? [], inner, b.box?.side === 'right')];
  // A long text in a box is the slide itself: its label becomes the heading.
  if (chars > 520 || b.style === 'paper') return [...(label ? [words(c, label, { kind: 'heading', bold: true, scale: b.style === 'paper' ? 1.25 : 1.08, keep: true, seam: true })] : []), ...inner];
  return [{ ...boxed(c, label ? [paraOf(c, label, 22, 'ask', { bold: true, label: true, color: th.accent })] : null, inner, { fill: th.tint, bar: th.accent }), stands: true }];
}

/** A piece moved in from the left, under the words of its question. */
export function indented(u: Unit, by: number): Unit {
  return { ...u, paras: undefined, h: (size, w) => u.h(size, w - by), ...(u.grow ? { grow: (w: number) => u.grow!(w - by) } : {}), draw: (size, at, mode) => u.draw(size, { ...at, x: at.x + by, w: at.w - by }, mode), split: undefined };
}

/** What someone says, in a speech bubble with their name. */
export function bubble(c: Ctx, name: Run[], inner: Unit[], right: boolean): Unit {
  const { th } = c, W = 0.78;
  const nameW = 1.7, stack = (size: number, w: number) => inner.reduce((n, u, i) => n + u.h(size, w) + (i ? (0.4 * size) / 72 : 0), 0);
  return {
    kind: 'text', gap: 0.35, h: (size, w) => stack(size, w * W - nameW - 0.5) + 0.36,
    draw: (size, at, mode) => {
      const w = at.w * W, x = right ? at.x + at.w - w : at.x, bx = right ? x : x + nameW;
      return [
        ...textEls('Speaker', [{ ...paraOf(c, name, Math.min(size, 22), 'ask', { bold: true, label: true, color: th.accent }), align: right ? 'left' : 'right' }], { x: right ? x + w - nameW + 0.25 : x, y: at.y, w: nameW - 0.25, h: at.h }, th, { valign: 'middle' }),
        { k: 'shape', name: 'Speech bubble', shape: 'round', radius: 0.2, x: bx, y: at.y, w: w - nameW, h: at.h, fill: right ? th.tint : th.card, line: right ? th.tint2 : th.hair, lw: 1 },
        ...drawStack(inner, size, { x: bx + 0.25, y: at.y + 0.18, w: w - nameW - 0.5, h: at.h - 0.36 }, mode, th),
      ];
    },
  };
}

function formUnits(c: Ctx, b: Extract<Block, { kind: 'form' }>): Unit[] {
  const { th } = c;
  const row = (list: string[], round: boolean): Unit => pills(c, list.map((t) => ({ runs: [{ t: (round ? '○  ' : '□  ') + t }] })));
  const out: Unit[] = b.title ? [words(c, [{ t: b.title }], { kind: 'heading', bold: true, scale: 1.1, keep: true })] : [];
  b.items.forEach((it, i) => {
    const opts: Unit[] = [];
    if (it.type === 'scale' || it.type === 'stars') {
      const most = it.points && it.points > 1 ? it.points : 5;
      opts.push(it.type === 'stars' ? words(c, [{ t: Array(Math.min(10, most)).fill('☆').join(' ') }], { label: true, color: th.accent, scale: 1.4, gap: 0.15 }) : scale(c, most, it.low, it.high));
    } else if (it.type === 'faces') opts.push(row(FACES, true));
    else if (it.type === 'thumbs') opts.push(row(['Yes', 'Not sure', 'No'], true));
    else if (it.options?.length) opts.push(it.letters ? choices(c, it.options.map((t, k) => ({ letter: String.fromCharCode(97 + k), runs: [{ t }] })), [], { most: 24 }) : row(it.options, it.type !== 'checklist'));
    else opts.push(writeOn(c, undefined));
    out.push(words(c, [{ t: it.prompt }], { kind: 'question', ...(b.items.length > 1 ? { marker: listMarker(String(i + 1)) } : {}), keep: opts.length > 0, gap: 0.8 }), ...opts.map((u) => ({ ...(b.items.length > 1 ? indented(u, 0.45) : u), gap: 0.3 })));
  });
  if (b.score) {
    out.push({ ...words(c, [{ t: 'Your score' }], { kind: 'heading', label: true, bold: true, keep: true }), page: true }, ...b.score.key.map((k) => words(c, [{ t: k.text }], { marker: listMarker(String(k.n)), gap: 0.3, label: true })));
    if (b.score.ranges.length) out.push(...b.score.ranges.map((r, i): Unit => ({ ...boxed(c, [say(th, `${r.range}  ${r.name}`, 24, { bold: true, color: th.accent })], [words(c, [{ t: r.text }])], { fill: th.card, line: th.hair }), ...(i ? {} : { page: true }) })));
  }
  return out;
}

/** Numbers on a line from one end to the other, with words at the ends. */
export function scale(c: Ctx, n: number, low = '', high = '', numbers = true): Unit {
  const { th } = c;
  return {
    kind: 'question', gap: 0.4, h: () => 1.12,
    draw: (_s, at) => {
      const w = Math.min(at.w, 9.6), x = at.x + 0.45, step = (w - 0.9) / Math.max(1, n - 1), y = at.y + 0.3;
      return [
        { k: 'line', name: 'Scale', x1: x + 0.1, y1: y, x2: x + 0.1 + step * (n - 1), y2: y, color: th.line, lw: 1.5 },
        ...Array.from({ length: n }, (_, i): El => disc(th, numbers ? String(i + 1) : '', x + 0.1 + step * i, y, numbers ? 0.52 : 0.34, false, 20)),
        ...(low ? textEls('Low end', [say(th, low, 20, { color: th.soft })], { x: at.x + 0.2, y: at.y + 0.68, w: w / 2 - 0.2, h: 0.4 }, th) : []),
        ...(high ? textEls('High end', [say(th, high, 20, { color: th.soft, align: 'right' })], { x: at.x + w / 2 + 0.2, y: at.y + 0.68, w: w / 2 - 0.1, h: 0.4 }, th) : []),
      ];
    },
  };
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
    const some = list.slice(i, i + cols), gap = 0.28;
    const parts = (size: number, w: number) => some.map((p) => {
      const s = Math.min(size, cols > 2 ? 22 : 26), iw = w - 0.36, said = p.bubble ? [say(th, p.bubble, s, { face: th.read, align: 'center' })] : null;
      const bh = said ? heightOf(said, iw - 0.7) + 0.24 : p.badge ? 0.5 : 0, rh = p.rest.reduce((n, u, k) => n + u.h(s, iw) + (k ? 0.12 : 0), 0);
      return { p, s, iw, said, bh, rh };
    });
    const fixed = (size: number, w: number) => Math.max(...parts(size, w).map((x) => x.bh + x.rh)) + 0.7;
    out.push({
      kind: 'block', gap: 0.5, seam: true, h: (size, w) => fixed(size, (w - gap * (cols - 1)) / cols) + (some.some((p) => p.pic) ? 1.9 : 0), ...(some.some((p) => p.pic) ? { grow: () => 5.2 } : {}),
      draw: (size, at, mode) => {
        const cw = (at.w - gap * (cols - 1)) / cols;
        return parts(size, cw).flatMap(({ p, s, iw, said, bh, rh }, k): El[] => {
          const x = at.x + k * (cw + gap), els: El[] = [{ k: 'shape', name: 'Panel ' + (p.badge || i + k + 1), shape: th.radius ? 'round' : 'rect', radius: th.radius, x, y: at.y, w: cw, h: at.h, fill: th.card, line: th.hair, lw: 1 }];
          if (p.badge) els.push(disc(th, p.badge, x + 0.42, at.y + 0.42, 0.5, true, 20));
          if (said) els.push(...textEls('Speech', said, { x: x + 0.78, y: at.y + 0.16, w: iw - 0.62, h: bh }, th, { shape: 'bubble', fill: '#ffffff', line: th.ink, lw: 1.25, valign: 'middle', pad: [0.06, 0.1, 0.06, 0.1] }));
          const top = at.y + 0.22 + bh + (said ? 0.12 : 0), low = at.y + at.h - 0.18 - rh;
          if (p.pic) els.push(...p.pic.draw(s, { x: x + 0.18, y: top, w: iw, h: Math.max(0.8, low - top - 0.12) }, mode));
          els.push(...drawStack(p.rest, s, { x: x + 0.18, y: p.pic ? low : top, w: iw, h: rh }, mode, th));
          return els;
        });
      },
    });
  }
  return out;
}

/** The blocks of a task, as pieces. */
export async function unitsOf(c: Ctx, blocks: Block[]): Promise<Unit[]> {
  const names = blocks.flatMap((b) => (b.kind === 'p' && b.runs[0]?.bold && / {3}$/.test(b.runs[0].t ?? '') ? [widthTR({ t: b.runs[0].t!.trim(), face: c.th.label, size: 72, bold: true })] : []));
  const speakers = Math.min(6, (names.length ? Math.max(...names) : 1) + 0.6);
  const out: Unit[] = [], said = blocks.map((b) => (b.kind === 'p' ? plainRuns(b.runs) : '')).join(' ');
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i], next = blocks[i + 1];
    // A dish and its price are one line. How much to write is said once, by the teacher when they have.
    if (b.kind === 'p' && b.as === 'dish' && next?.kind === 'p' && next.as === 'price') { out.push(lineUnit(c, 'dish', [...b.runs, { t: '   ' }, ...next.runs.map((r) => ({ ...r, bold: true, kw: true }))])); i++; continue; }
    if (b.kind === 'lines' && b.count === 0 && b.prompt && new RegExp(`\\b${/\d+/.exec(b.prompt)?.[0] ?? '-'}\\b[^.!?]*\\bwords\\b`, 'i').test(said)) { out.push(...(await blockUnits(c, { ...b, prompt: undefined }, speakers))); continue; }
    out.push(...(await blockUnits(c, b, speakers)));
  }
  return out;
}
export const cardWords = (x: CutCard) => x.titleRuns ?? [{ t: x.title }];
export { gapOf, mix };
