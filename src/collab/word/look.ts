import { all, isOn, kid, kids, num, val, type Parts } from './zip';

// How words, paragraphs and tables look in a Word file: what their styles say, one over another, then what is set
// on them alone. Only plain values come out; docxImport.ts writes them the way a Collab document keeps them.

export type RunLook = { font?: string; pt?: number; color?: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; caps?: boolean; vert?: 'sup' | 'sub' | ''; mark?: string; hidden?: boolean };
export type Edge = { w: number; s: 'solid' | 'dashed' | 'dotted' | 'double'; c: string } | null;
export type ParaLook = { jc?: string; left?: number; right?: number; first?: number; before?: number; after?: number; line?: number; rule?: string; keepNext?: boolean; keepLines?: boolean; widow?: boolean; breakBefore?: boolean; tight?: boolean; numId?: string; lvl?: number; outline?: number; tabs?: { pos: number; val: string }[]; edges?: Partial<Record<'t' | 'r' | 'b' | 'l', Edge>>; pad?: number; fill?: string; rtl?: boolean };

const HEX = /^[0-9a-f]{6}$/i;
const HIGHLIGHT: Record<string, string> = { yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#c0c0c0', black: '#000000', white: '#ffffff' };
/** A colour as #rrggbb; '' for automatic, undefined when nothing is said. */
const colour = (v: string | null | undefined) => (v == null ? undefined : HEX.test(v) ? '#' + v.toLowerCase() : '');
const fillOf = (shd: Element | null) => (shd ? colour(shd.getAttribute('w:fill')) ?? '' : undefined);

export function edgeOf(el: Element | null | undefined): Edge | undefined {
  if (!el) return undefined;
  const v = val(el) ?? 'single';
  if (v === 'nil' || v === 'none') return null;
  const w = (num(el, 'w:sz') ?? 4) / 8;
  return { w: Math.max(0.25, Math.min(12, v === 'double' ? w * 3 : w)), s: v === 'double' || v === 'triple' ? 'double' : /^dot$|dotted/i.test(v) ? 'dotted' : /dash|dot/i.test(v) ? 'dashed' : 'solid', c: colour(el.getAttribute('w:color')) || '#262420' };
}

type Theme = { major: string; minor: string };
function themeOf(z: Parts): Theme {
  const d = z.xml('word/theme/theme1.xml');
  const face = (n: string) => all(d, n)[0] && kid(all(d, n)[0], 'a:latin')?.getAttribute('typeface');
  return { major: face('a:majorFont') || '', minor: face('a:minorFont') || '' };
}
// The newest fonts in Word files are not on most devices; the names travel all the same.
const cleanFont = (f: string | null | undefined) => (f ? f.replace(/["'\\<>;{}]/g, '').trim().slice(0, 60) : '');

function readRun(pr: Element | null, theme: Theme): RunLook {
  const o: RunLook = {};
  for (const c of kids(pr)) {
    switch (c.nodeName) {
      case 'w:rFonts': {
        const t = c.getAttribute('w:asciiTheme') ?? c.getAttribute('w:hAnsiTheme');
        const f = cleanFont(t ? (/^major/.test(t) ? theme.major : theme.minor) : c.getAttribute('w:ascii') ?? c.getAttribute('w:hAnsi'));
        if (f) o.font = f;
        break;
      }
      case 'w:sz': { const n = num(c, 'w:val'); if (n) o.pt = Math.max(4, Math.min(96, n / 2)); break; }
      case 'w:color': o.color = colour(val(c)) ?? ''; break;
      case 'w:b': o.bold = isOn(c); break;
      case 'w:i': o.italic = isOn(c); break;
      case 'w:u': o.underline = isOn(c); break;
      case 'w:strike': case 'w:dstrike': o.strike = isOn(c); break;
      case 'w:caps': o.caps = isOn(c); break;
      case 'w:vanish': o.hidden = isOn(c); break;
      case 'w:vertAlign': o.vert = val(c) === 'superscript' ? 'sup' : val(c) === 'subscript' ? 'sub' : ''; break;
      case 'w:highlight': o.mark = isOn(c) ? HIGHLIGHT[val(c) ?? ''] ?? '#ffff00' : ''; break;
      case 'w:shd': { const f = fillOf(c); if (o.mark === undefined) o.mark = f === '#ffffff' ? '' : f; break; }
    }
  }
  return o;
}
const px = (twips: number | undefined) => (twips === undefined ? undefined : Math.round(twips / 15));
function readPara(pr: Element | null): ParaLook {
  const o: ParaLook = {};
  for (const c of kids(pr)) {
    switch (c.nodeName) {
      case 'w:jc': o.jc = val(c) ?? undefined; break;
      case 'w:ind': {
        const left = px(num(c, 'w:left') ?? num(c, 'w:start')), right = px(num(c, 'w:right') ?? num(c, 'w:end')), first = px(num(c, 'w:firstLine')), hang = px(num(c, 'w:hanging'));
        if (left !== undefined) o.left = left;
        if (right !== undefined) o.right = right;
        if (hang) o.first = -hang; else if (first !== undefined) o.first = first; else if (hang === 0) o.first = 0;
        break;
      }
      case 'w:spacing': {
        const before = num(c, 'w:before'), after = num(c, 'w:after'), line = num(c, 'w:line');
        if (before !== undefined) o.before = before / 20;
        if (after !== undefined) o.after = after / 20;
        if (line !== undefined) { o.line = line; o.rule = c.getAttribute('w:lineRule') ?? 'auto'; }
        break;
      }
      case 'w:keepNext': o.keepNext = isOn(c); break;
      case 'w:keepLines': o.keepLines = isOn(c); break;
      case 'w:widowControl': o.widow = isOn(c); break;
      case 'w:pageBreakBefore': o.breakBefore = isOn(c); break;
      case 'w:contextualSpacing': o.tight = isOn(c); break;
      case 'w:bidi': o.rtl = isOn(c); break;
      case 'w:outlineLvl': o.outline = num(c, 'w:val'); break;
      case 'w:numPr': { const id = val(kid(c, 'w:numId')), l = num(kid(c, 'w:ilvl'), 'w:val'); if (id !== null) o.numId = id; if (l !== undefined) o.lvl = l; break; }
      case 'w:tabs': o.tabs = kids(c).map((t) => ({ pos: px(num(t, 'w:pos')) ?? 0, val: val(t) ?? 'left' })); break;
      case 'w:pBdr': {
        const e: NonNullable<ParaLook['edges']> = {};
        for (const [k, n] of [['t', 'top'], ['r', 'right'], ['b', 'bottom'], ['l', 'left']] as const) { const x = edgeOf(kid(c, 'w:' + n)); if (x !== undefined) e[k] = x; }
        o.edges = e;
        o.pad = Math.max(0, ...kids(c).map((x) => num(x, 'w:space') ?? 0));
        break;
      }
      case 'w:shd': { const f = fillOf(c); o.fill = f === '#ffffff' ? '' : f; break; }
    }
  }
  return o;
}
const over = <T extends object>(...list: (T | undefined)[]): T => {
  const out = {} as Record<string, unknown>;
  for (const x of list) for (const [k, v] of Object.entries(x ?? {})) if (v !== undefined) out[k] = k === 'tabs' && out.tabs ? mergeTabs(out.tabs as ParaLook['tabs'], v as ParaLook['tabs']) : v;
  return out as T;
};
const mergeTabs = (a: ParaLook['tabs'] = [], b: ParaLook['tabs'] = []) => [...a.filter((t) => !b.some((x) => Math.abs(x.pos - t.pos) < 2)), ...b].sort((p, q) => p.pos - q.pos);

export type StyleInfo = { id: string; name: string; type: string; based: string; run: RunLook; para: ParaLook; el: Element };
export type Styles = ReturnType<typeof readStyles>;
export function readStyles(z: Parts) {
  const theme = themeOf(z), doc = z.xml('word/styles.xml'), list = new Map<string, StyleInfo>();
  let normal = '', table = '';
  for (const s of all(doc, 'w:style')) {
    const id = s.getAttribute('w:styleId') ?? '', type = s.getAttribute('w:type') ?? 'paragraph';
    list.set(id, { id, type, name: (val(kid(s, 'w:name')) ?? '').toLowerCase(), based: val(kid(s, 'w:basedOn')) ?? '', run: readRun(kid(s, 'w:rPr'), theme), para: readPara(kid(s, 'w:pPr')), el: s });
    if (['1', 'true'].includes(s.getAttribute('w:default') ?? '')) { if (type === 'paragraph') normal = id; if (type === 'table') table = id; }
  }
  if (!normal && list.has('Normal')) normal = 'Normal';
  const defs = all(doc, 'w:docDefaults')[0];
  const dRun: RunLook = { font: 'Times New Roman', pt: 10, ...readRun(kid(kid(defs, 'w:rPrDefault'), 'w:rPr'), theme) }, dPara = readPara(kid(kid(defs, 'w:pPrDefault'), 'w:pPr'));
  /** A style and the ones it is based on, the plainest first. */
  const chain = (id: string) => { const out: StyleInfo[] = []; for (let at = id, k = 0; at && k < 20; k++) { const s = list.get(at); if (!s || out.includes(s)) break; out.unshift(s); at = s.based; } return out; };
  const runOf = (id: string) => over<RunLook>(...chain(id).map((s) => s.run)), paraOf = (id: string) => over<ParaLook>(...chain(id).map((s) => s.para));
  return {
    list, normal, table, chain, dRun, dPara,
    /** What a style says in full, from the document’s defaults up. */
    runOf, paraOf, fullRun: (id: string) => over<RunLook>(dRun, runOf(id || normal)), fullPara: (id: string) => over<ParaLook>(dPara, paraOf(id || normal)),
    run: (el: Element | null) => readRun(el, theme), para: readPara, over,
  };
}

// ------------------------------------------------------------------ lists
export type Level = { fmt: string; text: string; start: number; left?: number; hang?: number };
export function readLists(z: Parts) {
  const d = z.xml('word/numbering.xml'), abs = new Map<string, Map<number, Level>>(), link = new Map<string, string>();
  const level = (l: Element): Level => { const ind = kid(kid(l, 'w:pPr'), 'w:ind'); return { fmt: val(kid(l, 'w:numFmt')) ?? 'decimal', text: val(kid(l, 'w:lvlText')) ?? '', start: num(kid(l, 'w:start'), 'w:val') ?? 1, left: px(num(ind, 'w:left') ?? num(ind, 'w:start')), hang: px(num(ind, 'w:hanging')) }; };
  for (const a of all(d, 'w:abstractNum')) {
    const id = a.getAttribute('w:abstractNumId') ?? '';
    abs.set(id, new Map(kids(a).filter((c) => c.nodeName === 'w:lvl').map((l) => [num(l, 'w:ilvl') ?? 0, level(l)])));
    const sl = val(kid(a, 'w:styleLink')); if (sl) link.set(sl, id);
  }
  for (const a of all(d, 'w:abstractNum')) { const n = val(kid(a, 'w:numStyleLink')); if (n && link.has(n)) abs.set(a.getAttribute('w:abstractNumId') ?? '', abs.get(link.get(n)!)!); }
  const nums = new Map<string, { abs: string; levels: Map<number, Level>; again: boolean }>();
  for (const n of all(d, 'w:num')) {
    const a = val(kid(n, 'w:abstractNumId')) ?? '', levels = new Map(abs.get(a) ?? []);
    let again = false;
    for (const o of kids(n).filter((c) => c.nodeName === 'w:lvlOverride')) {
      const at = num(o, 'w:ilvl') ?? 0, l = kid(o, 'w:lvl'), s = num(kid(o, 'w:startOverride'), 'w:val'), was = l ? level(l) : levels.get(at);
      if (was) levels.set(at, { ...was, ...(s !== undefined ? { start: s } : {}) });
      if (s !== undefined) again = true;
    }
    nums.set(n.getAttribute('w:numId') ?? '', { abs: a, levels, again });
  }
  return nums;
}
/** Which kind of bullet a list has, by its character (Word often draws them from a symbol font). */
export const bulletOf = (t: string) => (/[○o]/.test(t) ? 'circle' : /[■▪\uf0a7□]/.test(t) ? 'square' : /[–—\-−]/.test(t) ? 'dash' : /[➢→\uf0d8\uf0e0►]/.test(t) ? 'arrow' : /[✓✔\uf0fc]/.test(t) ? 'tick' : /[★✦]/.test(t) ? 'star' : '');
export const listTypeOf = (fmt: string) => (fmt === 'lowerLetter' ? 'a' : fmt === 'upperLetter' ? 'A' : fmt === 'lowerRoman' ? 'i' : fmt === 'upperRoman' ? 'I' : '1');
