import type { JSONContent } from '@tiptap/react';
import type { GapBox, PdfEdit } from './edit/types';
import type { PdfRef } from './edit/client';
import type { PageSize } from './pdfData';

// The gaps a teacher made in a PDF's own words (Make gaps), as answer boxes for a lesson: the learner writes in the
// gap on screen, and the word that was there is its right answer.

export type MadeGap = { gap: GapBox; size: number; page: number };
/** `page` in the box is its place among the pages kept. */
export function boxesFor(gaps: MadeGap[], keep: number[], pages: PageSize[], newId: () => string): JSONContent[] {
  return gaps.filter((g) => keep.includes(g.page) && !g.gap.view.turn && g.gap.answer.trim())
    .sort((a, b) => a.page - b.page)
    .map(({ gap, size, page }) => {
      const tall = Math.max(gap.view.h, (size * 1.5) / pages[page].h), word = gap.answer.trim(), all = [word, ...(gap.also ?? [])];
      // Its first letter is on the page: the learner may write the whole word or the rest of it.
      const answers = [...new Set(gap.first ? all.flatMap((w) => [w, w.slice(1)]) : all)].filter((w) => w.trim());
      return {
        type: 'pdfBox',
        attrs: { page: keep.indexOf(page), x: gap.view.x, y: Math.max(0, gap.view.y - (tall - gap.view.h) / 2), w: gap.view.w, h: tall, fs: Math.round(size) },
        content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: newId(), answers } }] }],
      };
    });
}
export async function gapBoxes(file: PdfRef, edits: PdfEdit[], keep: number[], pages: PageSize[], newId: () => string): Promise<JSONContent[]> {
  const made: MadeGap[] = [], { listWords } = await import('./edit/client');
  for (const page of keep) {
    const here = edits.filter((e) => e.page === page);
    if (!here.some((e) => e.k === 'text' && e.gaps?.length)) continue;
    for (const b of (await listWords(file, page, here)).blocks) for (const gap of b.gaps) made.push({ gap, size: b.size, page });
  }
  return boxesFor(made, keep, pages, newId);
}
