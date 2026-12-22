import type { PdfEdit } from './types';

// Pages turned, moved, added or deleted: each record goes with its page, or goes. Letters keep their
// numbers, because the page's own instructions don't change.
export function movedEdits(list: PdfEdit[], map: (number | null | undefined)[], rev: number): PdfEdit[] {
  return list.flatMap((e) => { const to = map[e.page]; return to === null || to === undefined ? [] : [{ ...e, page: to, base: rev, id: e.id.replace(/^\d+:/, `${to}:`) }]; });
}
