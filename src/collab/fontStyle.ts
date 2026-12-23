import { Mark, mergeAttributes } from '@tiptap/core';

// Fonts and sizes on part of the text: one mark with both.
export const FontStyle = Mark.create({
  name: 'fontStyle',
  // Outside every other mark, so pronunciation marks (stress dots, the schwa, linking) on bigger text
  // are sized and placed for that text, not for the page's normal size.
  priority: 999,
  addAttributes() {
    return {
      family: { default: null, parseHTML: (el) => (el as HTMLElement).style.fontFamily?.replace(/["']/g, '') || null },
      pt: { default: null, parseHTML: (el) => parseFloat((el as HTMLElement).style.fontSize) || null },
      // Kept as written: a mistake left on purpose. Nothing corrects it and the spelling check passes over it
      // (writing/). Part of this mark, not one of its own: an older copy of the app would delete words with a mark it doesn't know.
      asWritten: { default: null, parseHTML: (el) => (el as HTMLElement).hasAttribute('data-as-written') || null, renderHTML: (a) => (a.asWritten ? { 'data-as-written': '', spellcheck: 'false' } : {}) },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-font]' }];
  },
  renderHTML({ HTMLAttributes }) {
    const { family, pt, ...rest } = HTMLAttributes as { family?: string | null; pt?: number | null };
    const style = [family ? `font-family:'${family}'` : '', pt ? `font-size:${pt}pt` : ''].filter(Boolean).join(';');
    return ['span', mergeAttributes(rest, { 'data-font': '', style }), 0];
  },
});
export const fontCss = (a?: { family?: string | null; pt?: number | null }) => ({ ...(a?.family ? { fontFamily: `'${a.family}'` } : {}), ...(a?.pt ? { fontSize: `${a.pt}pt` } : {}) });
