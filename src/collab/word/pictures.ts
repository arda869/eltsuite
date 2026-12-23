import type { JSONContent } from '@tiptap/react';

// Pictures standing in the words of a document, as pictures in the words of a Word file: cropped as they show, with
// their description. One with something on it (words placed on it, a cover, a mark, a caption) is still drawn as it
// prints (prepareDocumentPrint in export.ts).

export type WordPicture = { type: 'png' | 'jpg'; data: Uint8Array; w: number; h: number; alt: string };
const NAMED: Record<string, number> = { s: 180, m: 300, l: 460 };
const INLINE = new Set(['text', 'hardBreak', 'docTab', 'footnote', 'dateChip', 'personChip', 'bookmark', 'cite', 'sym', 'ipa', 'stress', 'picture', 'placedThing', 'equation', 'mergeField', 'runField', 'crossRef', 'indexEntry']);
const simple = (n: JSONContent) => {
  const a = n.attrs ?? {};
  return /^data:image\//.test(String(a.src)) && !a.cover && !a.filter && !a.mark && !a.placement && !a.tags?.length && !a.credit && !n.content?.length;
};
/** Whether a paragraph can go to Word as words and real pictures. */
export const wordsAndPictures = (n: JSONContent) => ['paragraph', 'heading'].includes(n.type ?? '') && !!n.content?.some((c) => c.type === 'picture') && n.content.every((c) => INLINE.has(c.type ?? '') && (c.type !== 'picture' || simple(c)));

export async function wordPicture(n: JSONContent, room: number): Promise<WordPicture | null> {
  try {
    const a = n.attrs!, src = String(a.src), img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = src; });
    const [x, y, cw, ch] = String(a.crop || '0 0 1 1').split(' ').map(Number), sw = img.naturalWidth * cw, sh = img.naturalHeight * ch;
    let w = Number(a.w) || (a.size === 'full' ? room : NAMED[a.size as string] ?? 300), h = Number(a.h) || w / (Number(a.crop ? a.ar : 0) || sw / sh);
    if (w > room) { h *= room / w; w = room; }
    const kind = /^data:image\/(png|jpeg)/.exec(src)?.[1], cut = !!a.crop || !!a.h;
    let data: Uint8Array, type: WordPicture['type'] = kind === 'jpeg' ? 'jpg' : 'png';
    if (kind && !cut) data = Uint8Array.from(atob(src.split(',')[1]), (c) => c.charCodeAt(0));
    else {
      // Cropped (a set height crops too, never stretches), or a kind of picture Word may not know: drawn again.
      const k = Math.max(w / sw, h / sh), uw = w / k, uh = h / k, scale = Math.min(3, Math.max(1, 1 / k)), c = document.createElement('canvas');
      c.width = Math.round(w * scale); c.height = Math.round(h * scale);
      c.getContext('2d')!.drawImage(img, x * img.naturalWidth + (sw - uw) / 2, y * img.naturalHeight + (sh - uh) / 2, uw, uh, 0, 0, c.width, c.height);
      type = kind === 'jpeg' ? 'jpg' : 'png';
      data = new Uint8Array(await (await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no()), type === 'jpg' ? 'image/jpeg' : 'image/png', 0.92))).arrayBuffer());
    }
    return { type, data, w: Math.round(w), h: Math.round(h), alt: a.decorative ? '' : String(a.alt ?? '') };
  } catch { return null; }
}
