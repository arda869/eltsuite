export type PageSize = 'a4' | 'letter' | 'a5';
export type Margins = 'narrow' | 'normal' | 'wide';
export type PageMargins = { top: number; bottom: number; left: number; right: number }; // px at 96 per inch
export type TextStyle = { family?: string | null; pt?: number | null; color?: string | null; bold?: boolean };
export type DocStyles = Partial<Record<'p' | 'h1' | 'h2' | 'h3', TextStyle>>;
export type NumberStyle = 'n' | 'page' | 'of';
export type Align = 'left' | 'center' | 'right';
// hfRich: headers and footers are rich text of their own in the document (running.ts). Older documents
// keep them as plain words in header, footer and the settings beside them, read by legacyRunning().
// sized: a new document, whose size shows on its pageless page and in a lesson too (older ones keep the app's reading size there).
export type Layout = { sized?: boolean; hfRich?: boolean; evenDifferent?: boolean; headerDistance?: number; footerDistance?: number; numberFormat?: import('./running').NumberFormat; running?: import('./running').Running; headerAlign?: Align; footerAlign?: Align; runBold?: boolean; runItalic?: boolean; runLogo?: boolean; firstDifferent?: boolean; headerFirst?: string; footerFirst?: string; numberStyle?: NumberStyle; numberAlign?: 'left' | 'center' | 'right'; styles?: DocStyles; paged: boolean; size: PageSize; margins: Margins; margin?: PageMargins | null; pageColour?: string; font: string; pt: number; orientation: 'portrait' | 'landscape'; lineSpacing: number; columns: number; header: string; footer: string; pageNumbers: boolean; pageNumberStart: number; tabs?: number[] };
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
export const LAYOUT_DEFAULT: Layout = { paged: false, size: 'a4', margins: 'normal', font: 'Georgia', pt: 12, orientation: 'portrait', lineSpacing: 1.5, columns: 1, header: '', footer: '', pageNumbers: false, pageNumberStart: 1 };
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

// The document's own paragraph styles (Format > Update Heading 1 to match) as CSS for the text.
const STYLE_TAG: Record<string, string> = { p: 'p', h1: 'h1', h2: 'h2', h3: 'h3' };
export function stylesCss(styles: DocStyles | undefined, scope: string, colour: (c: string) => string = (c) => c, strong = false): string {
  if (!styles) return '';
  return Object.entries(styles).map(([k, st]) => {
    if (!st || !STYLE_TAG[k]) return '';
    const rules = [st.family ? `font-family:'${st.family.replace(/['"\\]/g, '')}',Georgia,serif` : '', st.pt ? `font-size:${Math.max(6, Math.min(96, st.pt))}pt` : '', st.color ? `color:${colour(st.color)}` : '', st.bold === true ? 'font-weight:700' : st.bold === false ? 'font-weight:400' : ''].filter(Boolean).join(';');
    // On screen the document's styles win over the app's own heading sizes.
    return rules ? `${scope} ${STYLE_TAG[k]}{${strong ? rules.split(';').map((r) => r + ' !important').join(';') : rules}}` : '';
  }).join('');
}
