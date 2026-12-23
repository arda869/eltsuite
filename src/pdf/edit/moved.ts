import { turnEdit } from './scan';
import type { PdfEdit } from './types';

// Pages turned, moved, added or deleted: each record goes with its page, or goes. Letters keep their
// numbers, because the page's own instructions don't change; a changed line of a scan turns with its page.
export function movedEdits(list: PdfEdit[], map: (number | null | undefined)[], rev: number, turns: (page: number) => number = () => 0): PdfEdit[] {
  return list.flatMap((e): PdfEdit[] => {
    const to = map[e.page];
    if (to === null || to === undefined) return [];
    const id = e.id.replace(/^\d+:/, `${to}:`);
    if (e.k !== 'scan') return [{ ...e, page: to, base: rev, id }];
    const t = turnEdit(e, turns(e.page));
    return [{ ...t, page: to, base: rev, id, line: { ...t.line, page: to, id } }];
  });
}
