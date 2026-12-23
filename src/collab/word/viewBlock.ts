import type { CSSProperties } from 'react';
import { indentsOf } from '../indents';

/** CSS written as text, as React takes it. */
export const cssObject = (css: string): CSSProperties => Object.fromEntries(css.split(';').filter(Boolean).map((d) => { const at = d.indexOf(':'); return [d.slice(0, at).replace(/-(\w)/g, (_m, c: string) => c.toUpperCase()), d.slice(at + 1)]; }));
// A document's paragraph or heading where it is only read (Viewing, a header or footer shown): the spacing, the
// indents and the style it has in the editor.
export function blockProps(a: Record<string, unknown> | undefined, box?: string): { style: CSSProperties; [data: `data-${string}`]: string | undefined } {
  const i = indentsOf(a), pt = (v: unknown) => (typeof v === 'number' ? `${v}pt` : undefined);
  return {
    style: {
      textAlign: (a?.textAlign as 'left') || undefined, lineHeight: (a?.lineHeight as string) || undefined, marginTop: pt(a?.spaceBefore), marginBottom: pt(a?.spaceAfter),
      marginInlineStart: i.left ? `${i.left}px` : undefined, marginInlineEnd: i.right ? `${i.right}px` : undefined, textIndent: i.first ? `${i.first}px` : undefined, ...(box ? cssObject(box) : {}),
    },
    'data-no-lines': a?.noLines ? '' : undefined,
    'data-pstyle': (a?.pstyle as string) || undefined,
    // Where pages may break in it, so someone reading has the same pages as someone writing.
    'data-keep-next': a?.keepNext == null ? undefined : String(a.keepNext), 'data-keep-lines': a?.keepLines === false ? 'false' : undefined, 'data-widow': a?.widowControl === false ? 'false' : undefined, 'data-break-before': a?.breakBefore ? 'true' : undefined,
  };
}
