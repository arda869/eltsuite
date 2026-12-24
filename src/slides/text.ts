// Words on a slide: a task's runs (src/lib/worksheet.ts) as formatted text, measured by the widths of the fonts
// PowerPoint will use, so a slide is never fuller than it looks here.
import type { Run } from '../lib/worksheet';
import { refText } from '../lib/identity';
import { hasGlyph, widthOf, type Face } from './metrics';
import { mix, readable, type Para, type TR, type Theme } from './deck';

export type Mode = 'ask' | 'answers';
/** How words look where they stand. gap: the width of a gap at one point, in inches (gapOf). */
export type Look = { theme: Theme; size: number; face: Face; color?: string; bold?: boolean; italic?: boolean; gap?: number };

const NB = '\u00a0';
/** PowerPoint sets some letters a hair wider than their widths say, so lines are measured a little full. */
const SAFE = 1.025;
export const widthTR = (r: Pick<TR, 't' | 'face' | 'size' | 'bold' | 'sup'>) => widthOf(r.t, r.face, r.size * (r.sup ? 0.66 : 1), r.bold) * SAFE;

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

const cssColour = (c: string | undefined, th: Theme, on: string): string | undefined => {
  if (!c) return undefined;
  if (/^#[0-9a-f]{6}$/i.test(c)) return readable(c, on);
  if (/^#[0-9a-f]{3}$/i.test(c)) return readable('#' + [...c.slice(1)].map((x) => x + x).join(''), on);
  return th.accent;
};
const hlColour = (c: string | undefined, th: Theme) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : th.tint);

/** Spaces that make this width, for the ends of a gap. */
const spaces = (width: number, face: Face, size: number, least = 1) => NB.repeat(Math.max(least, Math.round(width / widthOf(NB, face, size))));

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
  const gap = (width: number, ans: string | undefined) => {
    const f = th.label;
    if (mode === 'answers' && ans) {
      const w = widthOf(ans, f, size, true);
      // An answer longer than any gap runs on like the words around it.
      const side = Math.max(0, (width - w) / 2);
      const said = w > width ? ans : ans.replace(/ /g, NB);
      return put(spaces(side, f, size) + said + spaces(side, f, size), { face: f, bold: true, italic: false, u: true, uc: th.accent, color: th.accent });
    }
    put(spaces(width, f, size, 4), { face: f, bold: false, italic: false, u: true, uc: th.line });
  };
  const label = (t: string) => put(t, { face: th.label, bold: true, italic: false, color: th.accent });
  runs.forEach((r, i) => {
    const next = runs[i + 1];
    if (r.pic) return;
    if (r.num !== undefined || r.ql) return label(`${r.ql ?? r.num}${NB}`);
    if (r.ol) return put(`${r.ol}${NB}${NB}`, { face: th.label, bold: true, color: th.soft });
    if (r.blank) return gap(r.blank <= 6 ? size * 0.026 : size * (look.gap ?? 0.06), r.ans);
    if (r.letters) {
      const want = [...(r.ans ?? '')];
      [...r.letters].forEach((c, k) => {
        if (c === ' ') return put(NB + NB + NB, { face: th.label });
        if (c !== '_') return put(c, { face: th.label, bold: true });
        if (mode === 'answers' && want[k]) put(want[k], { face: th.label, bold: true, u: true, uc: th.accent, color: th.accent });
        else put(NB + NB + NB, { face: th.label, u: true, uc: th.line });
        put(NB, { face: th.label });
      });
      return;
    }
    if (r.options) return r.options.forEach((o, k) => {
      const on = mode === 'answers' && !!r.right?.includes(k);
      if (k) put(' / ', { color: th.soft, bold: false });
      put(o.replace(/ /g, NB), { bold: true, face: th.label, ...(on ? { color: th.accent, u: true, uc: th.accent } : mode === 'answers' && r.right?.length ? { color: th.soft } : {}) });
    });
    if (r.stack) return;
    if (r.aref) return put(refText(r.aref), { bold: true, face: th.label, color: th.accent });
    if (r.ipa) { if (r.ipa.show) put((r.ipa.accent === 'GA' ? 'US' : 'UK') + NB, { bold: true, face: th.label, color: th.soft }); return put(`/${r.ipa.text}/`, { face: 'arial', italic: false }); }
    if (r.stress) return r.stress.syl.forEach((syl, k) => {
      const on = k === r.stress!.on;
      if (k) put('·', { color: th.soft });
      put(syl, on ? { bold: true, color: th.accent, mark: { k: 'dot', at: 'above', color: th.accent } } : {});
    });
    if (r.sym) return put(`${NB}${r.sym.text}${NB}`, { face: th.label, bold: true, italic: false, hl: r.sym.tone === 'accent' ? th.tint : mix(th.hair, '#ffffff', 0.5), color: r.sym.tone === 'accent' ? th.accent : th.ink });
    if (r.math) return put(r.math.source, { italic: true });
    if (r.icon) return;
    if (r.phon) return put(r.phon.type === 'phonCard' ? `/${String(r.phon.a.sound ?? '')}/` : '', { face: 'arial' });
    if (r.pl) {
      if (r.pl.k === 'pause' || r.pl.k === 'stop') return put(r.pl.k === 'stop' ? ' ‖ ' : ' | ', { color: th.accent, bold: true, face: th.label });
      put('‿', { color: th.accent, bold: true, face: 'arial' });
      if (['j', 'w', 'r'].includes(r.pl.k)) put(`/${r.pl.k}/`, { color: th.accent, face: 'arial', sup: true });
      return;
    }
    if (r.subs) return put(` ${r.subs.join(' / ')} `, { hl: th.tint });
    if (r.t === undefined) return;
    const more: Partial<TR> = {};
    if (r.bold || r.kw) more.bold = true;
    if (r.kw && !r.stem) { more.face = th.label; more.color = th.accent; }
    if (r.stem) { more.face = th.label; more.color = th.soft; }
    if (r.italic) more.italic = true;
    if (r.u) more.u = true;
    if (r.s) more.strike = true;
    if (r.hl) more.hl = hlColour(r.hl, th);
    if (r.color) more.color = cssColour(r.color, th, r.hl ? hlColour(r.hl, th) : th.back);
    if (r.def) { more.u = true; more.uc = th.line; }
    if (r.ex) { more.color = th.soft; more.italic = true; }
    if (r.hit && mode === 'answers') { more.color = th.accent; more.bold = undefined; more.hl = th.tint; more.u = true; more.uc = th.accent; }
    let after: (() => void) | null = null, tail = r.t;
    for (const w of r.wrap ?? []) {
      if (w.className === 'pr-ss') {
        const strong = w['data-l'] !== 'weak' && w['data-l'] !== 'second';
        if (w['data-l'] === 'weak') more.color = th.soft;
        else more.mark = { k: strong ? 'dot' : 'ring', at: 'above', color: th.accent };
        if (strong) more.bold = true;
      } else if (w.className === 'pr-it') {
        const arrow = ARROWS[String(w['data-t']).replace(/[^a-z]/g, '')] ?? '↘';
        // The arrow stands once, at the end of the words it goes with.
        if (!('data-cont' in w) || !next?.wrap?.some((x) => x.className === 'pr-it')) after = () => put(NB + arrow, { color: th.accent, bold: true, face: 'calibri' });
        more.u = true; more.uc = th.accent;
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

/** How wide the gaps of a task are, for one point of text: the longest answer, so no gap gives its own away. */
export function gapOf(runs: Run[], th: Theme): number {
  const widths = runs.flatMap((r) => (r.blank && r.blank > 6 && r.ans ? [widthOf(r.ans, th.label, 1, true)] : []));
  const usual = widths.filter((w) => w <= 0.17);
  return Math.min(0.17, Math.max(0.062, (usual.length ? Math.max(...usual) : widths.length ? 0.17 : 0.08) + 0.014));
}

type Bit = { r: TR; x: number; w: number };
export type Line = { bits: Bit[]; w: number };
/** Lines of a paragraph at a width, broken between words as PowerPoint does. */
export function linesOf(p: Para, width: number): Line[] {
  const hang = p.hang ?? 0;
  const lines: Line[] = [{ bits: [], w: 0 }];
  let x = 0;
  const line = () => lines[lines.length - 1];
  const start = () => { lines.push({ bits: [], w: 0 }); x = hang; };
  // A word can be in several looks: it moves to the next line whole.
  let word: { r: TR; w: number }[] = [];
  const flush = () => {
    if (!word.length) return;
    const w = word.reduce((n, b) => n + b.w, 0);
    if (x + w > width + 0.001 && line().bits.some((b) => b.r.t.trim())) start();
    if (w > width - hang) {
      // Longer than a line: broken where it has to be, letter by letter.
      for (const b of word) for (const c of b.r.t) { const one = { ...b.r, t: c }, cw = widthTR(one); if (x + cw > width && line().bits.length) start(); line().bits.push({ r: one, x, w: cw }); x += cw; line().w = x; }
    } else for (const b of word) { line().bits.push({ r: b.r, x, w: b.w }); x += b.w; line().w = x; }
    word = [];
  };
  for (const r of p.runs) {
    if (r.br) { flush(); start(); }
    if (r.t === '\t') { flush(); x = Math.max(x + 0.02, hang); continue; }
    for (const part of r.t.split(/( +)/)) {
      if (!part) continue;
      const one = { ...r, t: part, br: undefined };
      if (part[0] === ' ') { flush(); const w = widthTR(one); line().bits.push({ r: one, x, w }); x += w; }
      else word.push({ r: one, w: widthTR(one) });
    }
  }
  flush();
  return lines;
}

/** Room a mark above or below the words needs. */
export const marksRoom = (runs: TR[]): Pick<Para, 'over' | 'under'> => {
  const label = (at: 'above' | 'below') => runs.some((r) => r.mark?.k === 'label' && (r.mark.at === 'below') === (at === 'below')), dot = runs.find((r) => r.mark && r.mark.k !== 'label');
  const over = label('above') ? 21 : dot ? Math.round(dot.size * 0.3) : 0;
  return { ...(over ? { over } : {}), ...(label('below') ? { under: 21 } : {}) };
};

export function heightOf(paras: Para[], width: number): number {
  return paras.reduce((h, p, i) => h + (i ? (p.before ?? 0) / 72 : 0) + (linesOf(p, width).length * (p.lead + (p.over ?? 0) + (p.under ?? 0))) / 72, 0);
}
export const widest = (paras: Para[], width = 100) => Math.max(0, ...paras.flatMap((p) => linesOf(p, width).map((l) => l.w)));
export const plainOf = (paras: Para[]) => paras.map((p) => p.runs.map((r) => (r.br ? ' ' : '') + r.t).join('')).join('\n').replace(/\u00a0+/g, ' ').trim();
