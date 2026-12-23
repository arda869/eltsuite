import type { CSSProperties } from 'react';
import { indentsOf } from '../indents';

// A document's paragraph or heading where it is only read (Viewing, a header or footer shown): the spacing, the
// indents and the style it has in the editor.
export function blockProps(a: Record<string, unknown> | undefined): { style: CSSProperties; [data: `data-${string}`]: string | undefined } {
  const i = indentsOf(a), pt = (v: unknown) => (typeof v === 'number' ? `${v}pt` : undefined);
  return {
    style: {
      textAlign: (a?.textAlign as 'left') || undefined, lineHeight: (a?.lineHeight as string) || undefined, marginTop: pt(a?.spaceBefore), marginBottom: pt(a?.spaceAfter),
      marginInlineStart: i.left ? `${i.left}px` : undefined, marginInlineEnd: i.right ? `${i.right}px` : undefined, textIndent: i.first ? `${i.first}px` : undefined,
    },
    'data-pstyle': (a?.pstyle as string) || undefined,
  };
}
