export type PageSize = 'a4' | 'letter' | 'a5';
export type Margins = 'narrow' | 'normal' | 'wide';
export type PageMargins = { top: number; bottom: number; left: number; right: number }; // px at 96 per inch
// A paragraph style of the document (styles.ts). Older documents hold only the first four.
export type TextStyle = { family?: string | null; pt?: number | null; color?: string | null; bold?: boolean;
  italic?: boolean; underline?: boolean; align?: string | null; line?: string | null; before?: number | null; after?: number | null; left?: number; right?: number; first?: number;
  /** The teacher's own styles: what they are called, and the heading they are when they are one. */ name?: string; base?: string };
// p, h1 to h6, title, subtitle, quote, caption, and the teacher's own (s-…).
export type DocStyles = Record<string, TextStyle | undefined>;
export type NumberStyle = 'n' | 'page' | 'of';
export type Align = 'left' | 'center' | 'right';
// hfRich: headers and footers are rich text of their own in the document (running.ts). Older documents
// keep them as plain words in header, footer and the settings beside them, read by legacyRunning().
// sized: a new document, whose size shows on its pageless page and in a lesson too (older ones keep the app's reading size there).
export type Layout = { /** How the headings are numbered (numbering.ts). */ headNumbers?: string | null; /** Page extras (word/pageExtrasCore.ts). */ watermark?: import('./word/pageExtrasCore').Watermark | null; pageBorder?: import('./word/pageExtrasCore').PageBorder | null; lineNumbers?: import('./word/pageExtrasCore').LineNumbers | null; hyphenate?: boolean | null; language?: string | null; sized?: boolean; hfRich?: boolean; evenDifferent?: boolean; headerDistance?: number; footerDistance?: number; numberFormat?: import('./running').NumberFormat; running?: import('./running').Running; headerAlign?: Align; footerAlign?: Align; runBold?: boolean; runItalic?: boolean; runLogo?: boolean; firstDifferent?: boolean; headerFirst?: string; footerFirst?: string; numberStyle?: NumberStyle; numberAlign?: 'left' | 'center' | 'right'; styles?: DocStyles; paged: boolean; size: PageSize; margins: Margins; margin?: PageMargins | null; pageColour?: string; font: string; pt: number; orientation: 'portrait' | 'landscape'; lineSpacing: number; columns: number; header: string; footer: string; pageNumbers: boolean; pageNumberStart: number; tabs?: number[] };
// A document made since December 2026 starts at this size. It is written into the document as it is first opened
// (firstLayout): LAYOUT_DEFAULT below stays at 12, the size of every older document that never had one saved.
export const NEW_DOC_PT = 10.5;
/** What a new document starts with. `made` is the size on its file or its lesson block, there only since then, and
 * `empty` that nothing is written or set in it yet. Two people opening it at once write the same thing. */
export function firstLayout(made: number | null | undefined, empty: boolean, saved: Partial<Layout> | null): Partial<Layout> | null {
  if (!empty) return null;
  const { pt, ...rest } = saved ?? {};
  // A default saved before then holds 12 because every document did, not because it was chosen.
  const chosen = pt && (pt !== 12 || saved?.sized) ? pt : undefined;
  if (!made) return saved;
  return { ...rest, pt: chosen ?? made, sized: true };
}
export const DEFAULT_KEY = 'cd.pageDefault';
/** Your default page setup on this device, used for documents that have none yet. */
export function savedPageDefault(): Partial<Layout> | null {
  try { const v = JSON.parse(localStorage.getItem(DEFAULT_KEY) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; }
}
export const LAYOUT_DEFAULT: Layout = { paged: false, size: 'a4', margins: 'normal', font: 'Georgia', pt: 12, orientation: 'portrait', lineSpacing: 1.5, columns: 1, header: '', footer: '', pageNumbers: false, pageNumberStart: 1 };
// The font of a document that never had one saved is the one its page has always been drawn in: Fraunces when it opens
// without pages, Georgia (LAYOUT_DEFAULT) when it opens with them. The font box, print and downloads say and use the same.
export const PAGELESS_FONT = 'Fraunces';
export const readLayout = (saved: Partial<Layout>): Layout => ({ ...LAYOUT_DEFAULT, ...saved, font: saved.font ?? (saved.paged ? LAYOUT_DEFAULT.font : PAGELESS_FONT) });
/** What to save with a change: turning pages on or off keeps the font the text has now. */
export const keepFont = (saved: Partial<Layout>, change: Partial<Layout>): Partial<Layout> => (change.paged !== undefined && !saved.font && !change.font ? { ...change, font: readLayout(saved).font } : change);
// Every page is A4 now. Documents saved with Letter or A5 open and print on A4.
const A4 = { label: 'A4 (21 × 29.7 cm)', w: 794, h: 1123, css: 'A4' };
export const SIZES: Record<PageSize, { label: string; w: number; h: number; css: string }> = { a4: A4, letter: A4, a5: A4 };
export const MARGINS: Record<Margins, { label: string; px: number }> = {
  narrow: { label: 'Narrow (1.27 cm)', px: 48 }, normal: { label: 'Normal (2.54 cm)', px: 96 }, wide: { label: 'Wide (3.8 cm)', px: 144 },
};
export function pageMetrics(layout: Layout) {
  const base = SIZES.a4;
  const m = marginsOf(layout);
  return { ...base, w: layout.orientation === 'landscape' ? base.h : base.w, h: layout.orientation === 'landscape' ? base.w : base.h, margin: m.top, m };
}

// Each side's margin in px: exact margins when set (Page setup), else the preset.
export function marginsOf(layout: Pick<Layout, 'margins' | 'margin'>): PageMargins {
  const ok = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 400;
  const x = layout.margin;
  if (x && ok(x.top) && ok(x.bottom) && ok(x.left) && ok(x.right)) return { top: x.top, bottom: x.bottom, left: x.left, right: x.right };
  const p = (MARGINS[layout.margins] ?? MARGINS.normal).px;
  return { top: p, bottom: p, left: p, right: p };
}
export const PX_PER_CM = 96 / 2.54;
// Page colours that print well and keep text readable.
export const PAGE_COLOURS: { v: string; label: string }[] = [
  { v: '', label: 'White' }, { v: '#fbf7ee', label: 'Cream' }, { v: '#f3f2ef', label: 'Light grey' }, { v: '#eef4fb', label: 'Light blue' },
  { v: '#eef6ef', label: 'Light green' }, { v: '#fdf8e3', label: 'Light yellow' }, { v: '#fbeff1', label: 'Light pink' }, { v: '#f4effa', label: 'Light lilac' },
];

export { stylesCss } from './styles';
