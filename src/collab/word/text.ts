import type { JSONContent } from '@tiptap/react';
import type { DocStyles, Layout } from '../documentLayout';
import { isOwn, lookOf, styleKey, styleLabel, stylesOf } from '../styles';

// What this part of Collab adds to a Word file: the styles here, and the rest beside it. export.ts calls these from
// single lines marked “word/text”.
type Docx = typeof import('docx');
const twips = (px: number) => Math.round(px * 15), points = (n: number) => Math.round(n * 20);
const WORD_ID: Record<string, string> = { title: 'Title', subtitle: 'Subtitle', quote: 'Quote', caption: 'Caption', h4: 'Heading4', h5: 'Heading5', h6: 'Heading6' };
/** The Word style of a paragraph, when it has one of ours that is not Body or Heading 1 to 3. */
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
