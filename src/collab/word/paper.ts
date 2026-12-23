import { indentCss } from '../indents';

// A paragraph or heading on paper: what was set on it by hand, as attributes for its tag (export.ts).
const ALIGN = ['left', 'right', 'center', 'justify'], pt = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 400;
export const attrText = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function paragraphAttrs(a: Record<string, unknown> | undefined): string {
  const line = Number(a?.lineHeight);
  const css = [
    ALIGN.includes(String(a?.textAlign)) ? `text-align:${a!.textAlign}` : '', indentCss(a),
    a?.lineHeight && line >= 0.5 && line <= 10 ? `line-height:${line}` : '', pt(a?.spaceBefore) ? `margin-top:${a!.spaceBefore}pt` : '', pt(a?.spaceAfter) ? `margin-bottom:${a!.spaceAfter}pt` : '',
  ].filter(Boolean).join(';');
  return (css ? ` style="${css}"` : '') + (a?.pstyle ? ` data-pstyle="${attrText(String(a.pstyle))}"` : '');
}
