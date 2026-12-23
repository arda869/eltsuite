// A paragraph's indents in px (96 per inch): the left edge, the first line (negative for a hanging
// indent) and the right edge. Older documents keep a step count (indent, 1.27 cm each).
export const INDENT_STEP = 48;
export type Indents = { left: number; first: number; right: number };
const px = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-400, Math.min(800, Math.round(v))) : null);
export function indentsOf(a: Record<string, unknown> | undefined): Indents {
  return { left: px(a?.indentPx) ?? Math.max(0, Math.min(8, Number(a?.indent) || 0)) * INDENT_STEP, first: px(a?.firstLine) ?? 0, right: px(a?.indentRight) ?? 0 };
}
export function indentCss(a: Record<string, unknown> | undefined) {
  const i = indentsOf(a);
  return [i.left ? `margin-inline-start:${i.left}px` : '', i.first ? `text-indent:${i.first}px` : '', i.right ? `margin-inline-end:${i.right}px` : ''].filter(Boolean).join(';');
}
