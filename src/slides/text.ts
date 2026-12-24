// Words on a slide: a task's runs (src/lib/worksheet.ts) as formatted text, measured by the widths of the fonts
// PowerPoint will use, so a slide is never fuller than it looks here.
import type { Run } from '../lib/worksheet';
import { refText } from '../lib/identity';
import { hasGlyph, widthOf, type Face } from './metrics';
import { LEAST, px, readable, type Frame, type Para, type TR, type Theme } from './deck';

export type Mode = 'ask' | 'answers';
/** How words look where they stand. gap: the width of a gap at one point, in inches (gapOf). */
export type Look = { theme: Theme; size: number; face: Face; color?: string; bold?: boolean; italic?: boolean; gap?: number };

const NB = '\u00a0';
/** PowerPoint sets some letters a hair wider than their widths say, so lines are measured a little full. */
const SAFE = 1.025;
const measure = (r: Pick<TR, 't' | 'face' | 'size' | 'bold' | 'sup' | 'track'>, much: number) => widthOf(r.t, r.face, r.size * (r.sup ? RAISED : 1), r.bold) * much + ((r.track ?? 0) * [...r.t].length) / 72;
export const widthTR = (r: Pick<TR, 't' | 'face' | 'size' | 'bold' | 'sup' | 'track'>) => measure(r, SAFE);
/** Raised letters are drawn at this much of their size. */
export const RAISED = 0.66;

/** Text cut where the font has no letter for it: those are in Arial, which has the sounds of English. */
function lettered(r: TR): TR[] {
  if (r.face === 'arial' || ![...r.t].some((c) => !hasGlyph(r.face, c))) return [r];
  const out: TR[] = [];
  for (const c of r.t) {
    const face = hasGlyph(r.face, c) ? r.face : 'arial', last = out[out.length - 1];
    if (last && last.face === face) last.t += c;
    else out.push({ ...r, t: c, face, ...(out.length ? { br: undefined } : {}) });
  }
  return out;
}

/** What a learner writes: their hand, in their pen. */
export const hand = (th: Theme, size: number): Pick<TR, 'face' | 'size' | 'color'> => ({ face: th.hand, size: Math.max(LEAST, Math.round(size * th.handSize)), color: th.pen });
/** A frame round some letters. */
export const frame = (name: string, o: Omit<Frame, 'k' | 'name'>): Frame => ({ k: 'frame', name, ...o });

const cssColour = (c: string | undefined, th: Theme, on: string): string | undefined => {
  if (!c) return undefined;
  if (/^#[0-9a-f]{6}$/i.test(c)) return readable(c, on);
  if (/^#[0-9a-f]{3}$/i.test(c)) return readable('#' + [...c.slice(1)].map((x) => x + x).join(''), on);
  return th.accent;
};
const hlColour = (c: string | undefined, th: Theme) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : th.tint);

/** Spaces that make exactly this width, for the ends of a gap: a little closer or wider than usual. */
const spaces = (width: number, face: Face, size: number, least = 1): Pick<TR, 't' | 'track'> => { const one = widthTR({ t: NB, face, size }), n = Math.max(least, Math.round(width / one)), track = Math.round(((width - n * one) / n) * 7200) / 100; return { t: NB.repeat(n), ...(track && Math.abs(track) < size * 0.2 ? { track } : {}) }; };

const ARROWS: Record<string, string> = { fall: '↘', rise: '↗', fallrise: '↘↗', risefall: '↗↘', level: '→' };

/** A task's runs as text. The answers mode has the same words in the same places, with the answers written in. */
export function textOf(runs: Run[], look: Look, mode: Mode): TR[] {
  const { theme: th, size, face } = look, color = look.color ?? th.ink;
  const base: TR = { t: '', face, size, color, ...(look.bold ? { bold: true } : {}), ...(look.italic ? { italic: true } : {}) };
  const out: TR[] = [];
  let br = false;
  const put = (t: string, more: Partial<TR> = {}) => {
    if (!t) return;
    for (const r of lettered({ ...base, ...more, t, ...(br ? { br: true } : {}) })) out.push(r);
    br = false;
  };
  const P = px(th, size), boxes = th.style !== 'adult';
  /** drop: a word is put in it, so it is a box. Young learner and Exam Prep have a box for every gap. */
  const gap = (width: number, ans: string | undefined, o: { drop?: boolean; n?: string; letter?: boolean } = {}) => {
    const told = mode === 'answers' && !!ans, h = hand(th, size), box = o.drop || boxes;
    const f: Frame | undefined = box ? frame('Gap', { high: th.style === 'young' ? 2.05 : th.style === 'exam' ? 1.6 : 1.42, radius: th.style === 'exam' ? 0 : (th.style === 'young' ? 14 : 8) * P, fill: th.card, line: th.style === 'exam' ? th.ink : th.style === 'young' ? readable(th.bright, th.card, 1.6) : th.line, lw: th.style === 'young' ? 2 : 1, dash: th.style !== 'exam' && !told }) : undefined;
    const look: Partial<TR> = f ? { mark: f, bold: false, italic: false } : { u: true, uc: told ? th.soft : th.line, bold: false, italic: false };
    const own: Partial<TR> = { ...h, ...look, ...(o.letter ? { bold: true } : {}) };
    let left = width;
    if (o.n) { const n: TR = { ...base, ...look, t: `${NB}${o.n}${NB}`, face: th.label, size: Math.max(LEAST, Math.round(size * 0.72)), color: th.soft }; put(n.t, n); left -= widthTR(n); }
    const blank = (wide: number, least = 1) => { const { t, ...more } = spaces(wide, h.face, h.size, least); put(t, { ...own, ...more }); };
    if (!told) return blank(left, 4);
    const w = widthTR({ t: ans!, ...h, bold: !!o.letter }), side = Math.max(f ? 6 * P : 0, (left - w) / 2);
    // An answer longer than any gap runs on like the words around it.
    if (side > 0) blank(side);
    put(w > left && !f ? ans! : ans!.replace(/ /g, NB), own);
    if (side > 0) blank(side);
  };
  /** A question's number, as the lesson writes it: small and raised, in a disc, or on the line for an exam. */
  const label = (t: string) => {
    if (th.style === 'exam') return put(`${t}${NB}`, { face: th.label, bold: true, italic: false, color: th.accent });
    if (th.style === 'young') { const s = Math.max(LEAST, Math.round(size * 0.72)), look: Partial<TR> = { face: th.label, size: s, bold: true, italic: false, color: th.strong, mark: frame('Number ' + t, { high: 1.5, radius: 9, fill: th.tint2 }) }, side = spaces(Math.max(0.05, ((s * 1.5) / 72 - widthTR({ t, face: th.label, size: s, bold: true })) / 2), th.label, s); put(side.t, { ...look, track: side.track }); put(t, look); put(side.t, { ...look, track: side.track }); return put(NB, { size: s }); }
    put(t, numberLook(th, size)); put(NB, { size: Math.max(LEAST, Math.round(size * 0.7)) });
  };
  runs.forEach((r, i) => {
    const next = runs[i + 1];
    if (r.pic) return;
    // A gap for a letter, or for a sentence of a text, has its number inside it.
    if ((r.num !== undefined || r.ql) && next?.blank && next.blank <= 6 && next.drop) return;
    if (r.num !== undefined || r.ql) return label(String(r.ql ?? r.num));
    if (r.ol) return put(`${r.ol}${NB}${NB}`, { face: th.label, bold: true, color: th.soft });
    if (r.blank) { const before = runs[i - 1], short = r.blank <= 6; return gap(short ? (r.drop ? 62 : 30) * P : size * (look.gap ?? 0.06), r.ans, { drop: r.drop, letter: short && (r.ans?.length ?? 0) <= 1, ...(short && r.drop && before?.num !== undefined ? { n: String(before.num) } : {}) }); }
    if (r.letters) {
      const want = [...(r.ans ?? '')], h = hand(th, size), told = mode === 'answers', slot = 15 * P;
      [...r.letters].forEach((c, k) => {
        if (c === ' ') return put(NB + NB + NB, h);
        if (c !== '_') put(c, { bold: true });
        else {
          const w = told && want[k] ? widthTR({ t: want[k], ...h }) : 0, side = spaces(Math.max(0.01, (slot - w) / 2), h.face, h.size).t;
          put(told && want[k] ? side + want[k] + side : side + side, { ...h, u: true, uc: th.soft });
        }
        put(NB, { ...h, size: LEAST });
      });
      return;
    }
    if (r.options) return r.options.forEach((o, k) => {
      const on = mode === 'answers' && !!r.right?.includes(k), young = th.style === 'young', word = o.replace(/ /g, NB);
      if (k) put(young ? `${NB}/${NB}` : `${NB}/${NB}`, { color: th.look.muted, bold: false });
      const f: Frame | undefined = on || young ? frame('Choice', { high: young ? 1.75 : 1.36, radius: th.style === 'exam' ? 0 : 9, ...(on ? { fill: young ? th.tint2 : th.card, line: young ? th.bright : th.pen, lw: 1.25 } : { fill: th.card, line: th.line, lw: 1.5 }) }) : undefined;
      put(`${NB}${word}${NB}`, { bold: young, ...(on ? { color: th.pen } : {}), ...(f ? { mark: f } : {}) });
    });
    if (r.stack) return;
    if (r.aref) return put(refText(r.aref), { bold: true, face: th.label, color: th.accent });
    if (r.ipa) { if (r.ipa.show) put((r.ipa.accent === 'GA' ? 'US' : 'UK') + NB, { bold: true, face: th.label, color: th.soft }); return put(`/${r.ipa.text}/`, { face: 'arial', italic: false, color: look.color ?? th.soft }); }
    if (r.stress) return r.stress.syl.forEach((syl, k) => {
      const on = k === r.stress!.on;
      put(syl, on ? { mark: { k: 'square', at: 'above', color: th.accent } } : {});
    });
    if (r.sym) return put(`${NB}${r.sym.text}${NB}`, { face: th.label, bold: true, italic: false, hl: r.sym.tone === 'accent' ? th.tint2 : th.surface, color: r.sym.tone === 'accent' ? th.accent : th.ink });
    if (r.math) return put(r.math.source, { italic: true });
    if (r.icon) return;
    if (r.phon) return put(r.phon.type === 'phonCard' ? `/${String(r.phon.a.sound ?? '')}/` : '', { face: 'arial' });
    if (r.pl) {
      if (r.pl.k === 'pause' || r.pl.k === 'stop') return put(r.pl.k === 'stop' ? ' ‖ ' : ' | ', { color: th.accent, bold: true, face: th.label });
      put('‿', { color: th.accent, bold: true, face: 'arial' });
      if (['j', 'w', 'r'].includes(r.pl.k)) put(`/${r.pl.k}/`, { color: th.accent, face: 'arial', sup: true });
      return;
    }
    if (r.subs) { put(`${NB}|${NB}`, { color: th.bright }); put(r.subs.map((s) => s.replace(/ /g, NB)).join(`${NB}/ `)); return put(`${NB}|${NB}`, { color: th.bright }); }
    if (r.t === undefined) return;
    const more: Partial<TR> = {};
    if (r.bold || r.kw) more.bold = true;
    // A key word, in its box; and the word to change, in a small grey tag.
    if (r.kw && !r.stem) { more.face = th.label; more.track = size * 0.08; if (/^[^a-z]+$/.test(r.t)) more.mark = frame('Key word', { high: 1.5, radius: 4 * P, fill: th.card, line: th.ink, lw: 1.25 }); }
    if (more.mark) return put(`${NB}${NB}${r.t.trim().replace(/ /g, NB)}${NB}${NB}`, more);
    if (r.stem) return put(`${NB}${r.t.toUpperCase().replace(/ /g, NB)}${NB}`, { face: th.label, size: Math.max(LEAST, Math.round(size * 0.72)), bold: true, track: 1, color: th.soft, mark: frame('Word to change', { high: 1.3, radius: 4 * P, fill: th.surface }) });
    if (r.italic) more.italic = true;
    if (r.u) more.u = true;
    if (r.s) more.strike = true;
    if (r.hl) more.hl = hlColour(r.hl, th);
    if (r.color) more.color = cssColour(r.color, th, r.hl ? hlColour(r.hl, th) : th.card);
    if (r.def) { more.u = true; more.uc = th.line; }
    if (r.ex) { more.color = th.soft; more.italic = true; }
    if (r.hit && mode === 'answers') more.hl = th.look.found;
    let after: (() => void) | null = null, tail = r.t;
    for (const w of r.wrap ?? []) {
      if (w.className === 'pr-ss') {
        const strong = w['data-l'] !== 'weak' && w['data-l'] !== 'second';
        if (w['data-l'] === 'weak') more.color = th.soft;
        else more.mark = { k: strong ? 'dot' : 'ring', at: 'above', color: th.bright };
      } else if (w.className === 'pr-it') {
        const arrow = ARROWS[String(w['data-t']).replace(/[^a-z]/g, '')] ?? '↘';
        // The arrow stands once, at the end of the words it goes with.
        if (!('data-cont' in w) || !next?.wrap?.some((x) => x.className === 'pr-it')) more.mark = { k: 'tone', text: arrow, at: 'above', color: th.bright };
      } else if (w.className === 'pr-sd') {
        if (w['data-k'] === 'drop') { more.strike = true; more.color = th.soft; }
        else if (w['data-to'] || w['data-k'] === 'schwa') { const to = w['data-to'] || 'ə'; after = () => put(`/${to}/`, { color: th.accent, face: 'arial', sup: true }); more.u = true; more.uc = th.accent; }
        else more.color = th.soft;
      } else if (w.className === 'pr-gl') {
        more.mark = { k: 'label', text: w['data-text'], at: w['data-at'] === 'below' ? 'below' : 'above', color: w['data-tone'] === 'ink' ? th.ink : th.accent };
        more.u = true; more.uc = more.mark.color;
      }
    }
    // Lines inside the words.
    tail.split('\n').forEach((part, k) => { if (k) br = true; put(part, more); });
    (after as (() => void) | null)?.();
  });
  return out;
}

export const numberLook = (th: Theme, size: number): Partial<TR> => ({ face: th.label, size: Math.round(Math.max(LEAST, size * 0.78) / RAISED), bold: true, italic: false, color: th.accent, sup: true });

/** How wide the gaps of a task are, for one point of text: the longest answer, so no gap gives its own away. */
export function gapOf(runs: Run[], th: Theme): number {
  // In a lesson a gap is about five letters wide, and longer when its answer is.
  const widths = runs.flatMap((r) => (r.blank && r.blank > 6 && r.ans ? [widthOf(r.ans, th.hand, th.handSize)] : []));
  const usual = widths.filter((w) => w <= 0.17);
  return Math.min(0.18, Math.max(0.085, (usual.length ? Math.max(...usual) : widths.length ? 0.17 : 0.08) + 0.016));
}

type Bit = { r: TR; x: number; w: number };
/** x and w of what is in a line are where the words really are. The line's own w has a little room to spare, for boxes
 * and for where it is broken; real is without it, for words in the middle or at the right, and for what is drawn round them. */
export type Line = { bits: Bit[]; w: number; real: number };
/** Lines of a paragraph at a width, broken between words as PowerPoint does. */
export function linesOf(p: Para, width: number): Line[] {
  const hang = p.hang ?? 0;
  const lines: Line[] = [{ bits: [], w: 0, real: 0 }];
  let x = 0, real = 0;
  const line = () => lines[lines.length - 1];
  const start = () => { lines.push({ bits: [], w: 0, real: 0 }); x = real = hang; };
  const add = (r: TR, w: number, ends = true) => { const own = measure(r, 1); line().bits.push({ r, x: real, w: own }); x += w; real += own; if (ends) { line().w = x; line().real = real; } };
  // A word can be in several looks: it moves to the next line whole.
  let word: { r: TR; w: number }[] = [];
  const flush = () => {
    if (!word.length) return;
    const w = word.reduce((n, b) => n + b.w, 0);
    if (x + w > width + 0.001 && line().bits.some((b) => b.r.t.trim())) start();
    if (w > width - hang) {
      // Longer than a line: broken where it has to be, letter by letter.
      for (const b of word) for (const c of b.r.t) { const one = { ...b.r, t: c }, cw = widthTR(one); if (x + cw > width && line().bits.length) start(); add(one, cw); }
    } else for (const b of word) add(b.r, b.w);
    word = [];
  };
  for (const r of p.runs) {
    if (r.br) { flush(); start(); }
    if (r.t === '\t') { flush(); x = Math.max(x + 0.02, hang); real = Math.max(real + 0.02, hang); continue; }
    for (const part of r.t.split(/( +)/)) {
      if (!part) continue;
      const one = { ...r, t: part, br: undefined };
      if (part[0] === ' ') { flush(); add(one, widthTR(one), false); }
      else word.push({ r: one, w: widthTR(one) });
    }
  }
  flush();
  return lines;
}

/** Room a mark above or below the words needs. */
export const marksRoom = (runs: TR[]): Pick<Para, 'over' | 'under'> => {
  const label = (at: 'above' | 'below') => runs.some((r) => r.mark?.k === 'label' && (r.mark.at === 'below') === (at === 'below')), dot = runs.find((r) => r.mark && r.mark.k !== 'label' && r.mark.k !== 'frame'), tone = runs.some((r) => r.mark?.k === 'tone');
  const over = label('above') ? 21 : tone ? 15 : dot ? Math.round(dot.size * 0.34) : 0;
  return { ...(over ? { over } : {}), ...(label('below') ? { under: 21 } : {}) };
};

export function heightOf(paras: Para[], width: number): number {
  return paras.reduce((h, p, i) => h + (i ? (p.before ?? 0) / 72 : 0) + (linesOf(p, width).length * (p.lead + (p.over ?? 0) + (p.under ?? 0))) / 72, 0);
}
export const widest = (paras: Para[], width = 100) => Math.max(0, ...paras.flatMap((p) => linesOf(p, width).map((l) => l.w)));
export const plainOf = (paras: Para[]) => paras.map((p) => p.runs.map((r) => (r.br ? ' ' : '') + r.t).join('')).join('\n').replace(/\u00a0+/g, ' ').trim();
