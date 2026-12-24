import type { DocStyles, TextStyle } from './documentLayout';

// Paragraph styles: Normal text, Title, Subtitle, Headings 1 to 6, Quote, Caption and the teacher's own. A paragraph
// says which it is (its kind, its level, or `pstyle`), and how each looks is kept once, in the document's layout
// (`styles`), so changing a style changes every paragraph that uses it: on screen, in print, in the PDF and in Word.
// Nothing here touches the document's text, and a paragraph whose style is gone is Normal text, or the heading it is.
export type StyleKey = string;
type Look = TextStyle & { /** The size it starts with, times the text around it. */ em?: number; muted?: boolean };
export type StyleInfo = { k: StyleKey; label: string; cls: string; look: Look };

// `look` is what a style starts with. Normal text and Headings 1 to 3 start as the app has always drawn them.
export const BUILT_IN: StyleInfo[] = [
  { k: 'p', label: 'Normal text', cls: 'sm-p', look: {} },
  { k: 'title', label: 'Title', cls: 'sm-title', look: { em: 2.4, bold: true, line: '1.15', before: 0, after: 6 } },
  { k: 'subtitle', label: 'Subtitle', cls: 'sm-subtitle', look: { em: 1.3, muted: true, line: '1.3', before: 0, after: 14 } },
  { k: 'h1', label: 'Heading 1', cls: 'sm-h1', look: {} },
  { k: 'h2', label: 'Heading 2', cls: 'sm-h2', look: {} },
  { k: 'h3', label: 'Heading 3', cls: 'sm-h3', look: {} },
  { k: 'h4', label: 'Heading 4', cls: 'sm-h4', look: { em: 1.1, bold: true, line: '1.35', before: 10, after: 3 } },
  { k: 'h5', label: 'Heading 5', cls: 'sm-h5', look: { em: 1, bold: true, muted: true, line: '1.4', before: 9, after: 3 } },
  { k: 'h6', label: 'Heading 6', cls: 'sm-h6', look: { em: 1, bold: false, italic: true, muted: true, line: '1.4', before: 9, after: 3 } },
  { k: 'quote', label: 'Quote', cls: 'sm-quote', look: { italic: true, left: 38, right: 38, before: 4, after: 12 } },
  { k: 'caption', label: 'Caption', cls: 'sm-caption', look: { em: 0.9, muted: true, line: '1.4', before: 0, after: 10 } },
];
const BUILT = new Map(BUILT_IN.map((s) => [s.k, s]));
/** Always shown: the rest are under “More styles”. */
export const SHORT_LIST = ['p', 'title', 'h1', 'h2', 'h3'];
export const MUTED_INK = '#66615b';

const isHeading = (k: string) => /^h[1-6]$/.test(k);
export const isOwn = (k: string) => /^s-[\w-]+$/.test(k);
export const newStyleId = () => 's-' + Math.random().toString(36).slice(2, 10);

/** The style of a paragraph or heading. */
export function styleKey(type: string, attrs: Record<string, unknown> | null | undefined, styles?: DocStyles): StyleKey {
  const own = attrs?.pstyle as string | null | undefined;
  if (own && (isOwn(own) ? !styles || !!styles[own] : BUILT.has(own) && !isHeading(own) && own !== 'p')) return own;
  return type === 'heading' ? `h${Math.min(6, Math.max(1, Number(attrs?.level) || 1))}` : 'p';
}
/** Every style of the document, in the order a writer reads them: ours, then the teacher's by name. */
export function stylesOf(styles?: DocStyles): StyleInfo[] {
  const own = Object.entries(styles ?? {}).filter(([k, s]) => isOwn(k) && s).map(([k, s]) => ({ k, label: s!.name || 'My style', cls: 'sm-own', look: {} as Look }));
  return [...BUILT_IN, ...own.sort((a, b) => a.label.localeCompare(b.label))];
}
export const styleLabel = (k: StyleKey, styles?: DocStyles) => (isOwn(k) ? styles?.[k]?.name || 'My style' : BUILT.get(k)?.label ?? 'Normal text');
/** How a style looks: what it starts with, and over it what the teacher chose. */
export function lookOf(k: StyleKey, styles?: DocStyles): Look {
  const own = styles?.[k], base = own?.base && isHeading(own.base) ? lookOf(own.base, styles) : BUILT.get(k)?.look ?? {};
  const out: Look = { ...base };
  for (const [key, v] of Object.entries(own ?? {})) if (v !== undefined && v !== null) (out as Record<string, unknown>)[key] = v;
  if (own?.pt) delete out.em;
  if (own?.color) delete out.muted;
  return out;
}
/** A free name: “Example”, “Example 2”. */
export function freeName(name: string, styles?: DocStyles, except?: string): string {
  const taken = new Set(stylesOf(styles).filter((s) => s.k !== except).map((s) => s.label.toLowerCase())), clean = name.trim().replace(/\s+/g, ' ').slice(0, 40) || 'My style';
  if (!taken.has(clean.toLowerCase())) return clean;
  for (let i = 2; ; i++) if (!taken.has(`${clean} ${i}`.toLowerCase())) return `${clean} ${i}`;
}

const num = (n: unknown, min: number, max: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : null);
const FACE = (f: string) => `font-family:'${f.replace(/['"\\<>;{}]/g, '')}',Georgia,serif`;
// The words' look, and then the paragraph's: a paragraph set by hand keeps what was set, so only the first wins outright.
function rules(l: Look, colour: (c: string) => string, muted: string): [string[], string[]] {
  const pt = num(l.pt, 6, 96), line = Number(l.line);
  const words = [
    l.family ? FACE(l.family) : '', pt ? `font-size:${pt}pt` : l.em ? `font-size:${l.em}em` : '',
    l.color ? `color:${colour(l.color)}` : l.muted ? `color:${muted}` : '', l.bold === true ? 'font-weight:700' : l.bold === false ? 'font-weight:400' : '',
    l.italic === true ? 'font-style:italic' : l.italic === false ? 'font-style:normal' : '', l.underline ? 'text-decoration:underline' : '',
  ];
  const before = num(l.before, 0, 96), after = num(l.after, 0, 96), left = num(l.left, 0, 760), right = num(l.right, 0, 760), first = num(l.first, -760, 760);
  const para = [
    l.align && ['left', 'right', 'center', 'justify'].includes(l.align) ? `text-align:${l.align}` : '', line >= 0.8 && line <= 5 ? `line-height:${line}` : '',
    before != null ? `margin-top:${before}pt` : '', after != null ? `margin-bottom:${after}pt` : '',
    left ? `margin-inline-start:${left}px` : '', right ? `margin-inline-end:${right}px` : '', first ? `text-indent:${first}px` : '',
  ];
  return [words.filter(Boolean), para.filter(Boolean)];
}
export type CssFor = { /** On screen the document's styles win over the app's own sizes. */ strong?: boolean; /** Viewing draws every heading as h3 with its level beside it. */ view?: boolean; muted?: string; /** Paragraphs only: a print whose headings are not the document's own. */ paragraphs?: boolean };
/** The document's styles as CSS for its text. The styles a document never uses cost nothing. */
export function stylesCss(styles: DocStyles | undefined, scope: string, colour: (c: string) => string = (c) => c, strong: boolean | CssFor = false): string {
  const how: CssFor = typeof strong === 'object' ? strong : { strong }, out: string[] = [];
  const twice = how.strong ? scope.replace(/^(\[[^\]]+\])/, '$1$1') : scope;
  for (const { k } of stylesOf(styles)) {
    if (how.paragraphs && isHeading(k)) continue;
    const look = lookOf(k, styles);
    const tag = isHeading(k) ? (how.view ? `h3[data-level="${k[1]}"]` : k) : k === 'p' ? 'p' : isOwn(k) ? `[data-pstyle="${k}"][data-pstyle]` : `p[data-pstyle="${k}"]`;
    const [words, para] = rules(look, colour, how.muted ?? MUTED_INK);
    // Normal text is also what is inside lists and tables, which keep their own spacing.
    const inList = k === 'p' ? para.filter((r) => /^(text-align|line-height)/.test(r)) : para, free = k === 'p' ? para.filter((r) => !inList.includes(r)) : [];
    if (words.length) out.push(`${scope} ${tag}{${words.map((r) => (how.strong ? r + ' !important' : r)).join(';')}}`);
    if (inList.length) out.push(`${twice} ${tag}{${inList.join(';')}}`);
    if (free.length) out.push(`${twice} ${tag}:not(li p, td p, th p){${free.join(';')}}`);
  }
  return out.join('');
}
