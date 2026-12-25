import type { JSONContent } from '@tiptap/react';
import type { DocStyles, Layout } from '../documentLayout';
import { PAD, readBox, SIDES } from '../box';
import { indentsOf } from '../indents';
import { BULLETS, headType, isHeadScheme, schemeType, type Numbers } from '../numbering';
import { isOwn, lookOf, styleKey, styleLabel, stylesOf } from '../styles';

// What this part of Collab adds to a Word file: the styles here, and the rest beside it. export.ts calls these from
// single lines marked “word/text”.
type Docx = typeof import('docx');
const twips = (px: number) => Math.round(px * 15), points = (n: number) => Math.round(n * 20);
const WORD_ID: Record<string, string> = { title: 'Title', subtitle: 'Subtitle', quote: 'Quote', caption: 'Caption', h4: 'Heading4', h5: 'Heading5', h6: 'Heading6' };
/** The Word style of a paragraph, when it has one of ours that is not Normal text or Heading 1 to 3. */
export function wordStyleOf(n: JSONContent, styles?: DocStyles): string | undefined {
  const k = styleKey(n.type ?? '', n.attrs, styles);
  return isOwn(k) ? 'Own' + k.replace(/[^\w]/g, '') : WORD_ID[k];
}
export function wordStyles(D: Docx, o: { font: string; size: number }, layout: Layout | undefined, hex: (c?: string) => string) {
  const styles = layout?.styles;
  return stylesOf(styles).flatMap(({ k }) => {
    const id = isOwn(k) ? 'Own' + k.replace(/[^\w]/g, '') : WORD_ID[k];
    if (!id) return [];
    const l = lookOf(k, styles), level = Number(/^h([1-6])$/.exec(isOwn(k) ? styles?.[k]?.base ?? '' : k)?.[1] ?? 0), base = styles?.[k]?.base;
    const start = l.pt ?? (level && level < 4 ? o.size * [2, 1.5, 1.2][level - 1] : o.size * (l.em ?? 1));
    const color = l.color ? hex(l.color).replace('#', '') : l.muted ? '66615B' : '000000';
    return [{
      id, name: isOwn(k) ? styleLabel(k, styles) : id.replace(/(\d)$/, ' $1'), basedOn: isOwn(k) && base && /^h[1-6]$/.test(base) ? 'Heading' + base[1] : 'Normal', next: level || k === 'title' || k === 'subtitle' || k === 'caption' ? 'Normal' : id, quickFormat: true,
      run: { font: l.family ?? o.font, size: Math.round(start * 2), bold: l.bold ?? (level > 0), italics: !!l.italic, ...(l.underline ? { underline: {} } : {}), ...(color ? { color } : {}) },
      paragraph: {
        spacing: { before: points(l.before ?? 0), after: points(l.after ?? 7.5), line: Math.round(Number(l.line ?? layout?.lineSpacing ?? 1.5) * 240) },
        ...(l.left || l.right || l.first ? { indent: { left: twips(l.left ?? 0), right: twips(l.right ?? 0), ...((l.first ?? 0) < 0 ? { hanging: twips(-l.first!) } : l.first ? { firstLine: twips(l.first) } : {}) } } : {}),
        ...(l.align ? { alignment: { left: D.AlignmentType.LEFT, center: D.AlignmentType.CENTER, right: D.AlignmentType.RIGHT, justify: D.AlignmentType.JUSTIFIED }[l.align as 'left'] } : {}),
        ...(level ? { outlineLevel: level - 1, keepNext: true, keepLines: true } : {}),
      },
    }];
  });
}

// ------------------------------------------------------------------------------------------ lists and numbered headings
// Word's own numbering, for the lists whose numbers or bullets are ours (a scheme, going on, a drawn bullet) and for
// numbered headings. The numbers themselves are the ones paper.ts worked out.
const FMT: Record<string, 'DECIMAL' | 'LOWER_LETTER' | 'UPPER_LETTER' | 'LOWER_ROMAN' | 'UPPER_ROMAN'> = { '1': 'DECIMAL', a: 'LOWER_LETTER', A: 'UPPER_LETTER', i: 'LOWER_ROMAN', I: 'UPPER_ROMAN' };
type Place = { reference: string; level: number };
let places = new Map<JSONContent, Place>(), headPlaces = new Map<JSONContent, Place>();
/** Whether this list, or one it is in, is one of ours. */
export const wordList = (n: JSONContent) => { const li = n.content?.[0]; return !!li && places.has(li); };
export const numberingOf = (li: JSONContent) => places.get(li);
export const headNumbering = (n: JSONContent) => (n.type === 'heading' && headPlaces.has(n) ? { numbering: headPlaces.get(n)! } : {});
const STEP = 720;
export const wordIndent = (li: JSONContent) => ((places.get(li)?.level ?? 0) + 1) * STEP;
export function wordNumbering(D: Docx) {
  const configs = [...plan.values()].map((c) => ({ reference: c.reference, levels: Array.from({ length: 9 }, (_, i) => c.level(i)).map((l, i) => ({
    level: i, format: l.bullet ? D.LevelFormat.BULLET : D.LevelFormat[FMT[l.type] ?? 'DECIMAL'], text: l.text, start: l.start, alignment: D.AlignmentType.LEFT, ...(c.head ? { suffix: D.LevelSuffix.SPACE } : {}),
    style: { paragraph: { indent: c.head ? { left: 0, hanging: 0 } : { left: STEP * (i + 1), hanging: 500 } } },
  })) }));
  return configs.length ? { numbering: { config: configs } } : {};
}
type Plan = { reference: string; head?: boolean; level: (i: number) => { type: string; text: string; start: number; bullet?: boolean } };
let plan = new Map<string, Plan>();
/** Reads the document's numbers once, before its paragraphs are written. */
export function planWord(doc: JSONContent, n: Numbers<JSONContent>, layout?: Layout) {
  plan = new Map(); places = new Map(); headPlaces = new Map();
  const legal = (i: number) => (i ? Array.from({ length: i + 1 }, (_, j) => `%${j + 1}`).join('.') : '%1.');
  const starts = new Map<string, number>();
  for (const [list, l] of n.lists) {
    // A list that another goes on from is Word's too, so the numbers run on between them.
    if (!l.drawn && ![...n.lists.values()].some((x) => x !== l && x.run === l.run && x.drawn)) continue;
    // One set of numbers for a scheme and everything in it, and for a list and what goes on from it.
    const outer = l.scheme ? [...n.lists].reverse().find(([o, x]) => x.scheme === l.scheme && contains(o, list)) : undefined, reference = `list-${outer ? outer[1].run : l.run}`;
    if (!plan.has(reference)) { const s = l.scheme, type = String(list.attrs?.listType ?? '1'); plan.set(reference, { reference, level: (i) => ({ type: s ? schemeType(s, i) : type, text: s === 'legal' ? legal(i) : `%${i + 1}.`, start: starts.get(`${reference} ${i}`) ?? 1 }) }); }
    // The list outside comes after the ones in it here, and one that goes on starts later: the lowest is where it opens.
    const at = `${reference} ${l.level}`;
    starts.set(at, Math.min(l.start, starts.get(at) ?? Infinity));
    list.content?.forEach((li) => places.set(li, { reference, level: l.level }));
  }
  const bullets = (x: JSONContent, level: number) => {
    const list = x.type === 'bulletList', mark = list ? BULLETS.find((b) => b.k === x.attrs?.bullet)?.mark : undefined;
    if (mark) { const reference = `bullet-${x.attrs!.bullet}`; plan.set(reference, { reference, level: () => ({ type: '1', text: mark, start: 1, bullet: true }) }); x.content?.forEach((li) => places.set(li, { reference, level })); }
    x.content?.forEach((c) => bullets(c, list || x.type === 'orderedList' ? level + 1 : level));
  };
  bullets(doc, 0);
  const s = layout?.headNumbers;
  if (!isHeadScheme(s)) return;
  let set = 0;
  for (const [h, x] of n.heads) {
    // Starting again needs numbers of its own, which open where the levels above have got to.
    if (!set || x.restarts || (x.level === 0 && x.counts[0] === 1)) { set++; const from = x.counts, reference = `heads-${set}`; plan.set(reference, { reference, head: true, level: (i) => ({ type: headType(s, i), text: s === 'outline' ? `%${i + 1}.` : (s === 'unit' && i === 0 ? 'Unit ' : '') + Array.from({ length: i + 1 }, (_, j) => `%${j + 1}`).join('.'), start: from[i] ?? 1 }) }); }
    headPlaces.set(h, { reference: `heads-${set}`, level: x.level });
  }
}
const contains = (n: JSONContent, x: JSONContent): boolean => n === x || !!n.content?.some((c) => contains(c, x));

// ------------------------------------------------------------------------------------------ borders and shading
const LINE: Record<string, 'SINGLE' | 'DASHED' | 'DOTTED' | 'DOUBLE'> = { solid: 'SINGLE', dashed: 'DASHED', dotted: 'DOTTED', double: 'DOUBLE' };
/** A paragraph's borders and shading. Word draws them outside the text, so the text comes in by as much: the box sits
 *  where it does on the page. Neighbours that match share one box in Word too. */
export function boxDocx(D: Docx, n: JSONContent, indent = true) {
  const b = readBox(n.attrs?.box), quiet = n.attrs?.noLines ? { suppressLineNumbers: true } : {};
  if (!b) return quiet;
  const pad = b.pad ?? PAD, i = indentsOf(n.attrs), names = { t: 'top', r: 'right', b: 'bottom', l: 'left' } as const;
  const inside = (s: 'l' | 'r') => (b[s] ? points(b[s]!.w + pad) : 0);
  return { ...quiet,
    border: Object.fromEntries(SIDES.flatMap((s) => (b[s] ? [[names[s], { style: D.BorderStyle[LINE[b[s]!.s]], size: Math.max(2, Math.round(b[s]!.w * 8)), color: b[s]!.c.slice(1), space: Math.round(Math.min(31, pad)) }]] : []))),
    ...(b.fill ? { shading: { type: D.ShadingType.CLEAR, color: 'auto', fill: b.fill.slice(1) } } : {}),
    ...(indent ? { indent: { left: twips(i.left) + inside('l'), right: twips(i.right) + inside('r'), ...(i.first < 0 ? { hanging: twips(-i.first) } : i.first > 0 ? { firstLine: twips(i.first) } : {}) } } : {}),
  };
}
