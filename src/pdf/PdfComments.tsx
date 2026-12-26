import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { PdfNotes } from '../comments/PdfNotes';
import type { FileComment } from '../comments/fileNotes';
import { firstRev, follow, type Trail } from './pagePlan';

// Comments on a PDF's pages. They are the file's comments (sharedDocs/{id}/comments), with a `spot` on a page, so
// anyone who can comment on the file can place one, not only people who can edit it.

// Where a comment is now: the pages may have moved since it was made (null: its page was deleted).
export const spotNow = (c: Pick<FileComment, 'spot' | 'rev'>, trail: Trail, rev: number) => (c.spot ? follow(trail, c.rev ?? firstRev(trail, rev), rev, c.spot) : null);

export function PdfPageComments(p: Omit<React.ComponentProps<typeof PdfNotes>, 'stack'>) {
  const [stack, setStack] = useState<HTMLElement | null>(null);
  useEffect(() => {
    let raf = 0;
    const find = () => { const el = document.querySelector<HTMLElement>('.pdff .pdf-stack'); if (el) setStack(el); else raf = requestAnimationFrame(find); };
    find();
    return () => cancelAnimationFrame(raf);
  }, [p.pages.length]);
  return stack && createPortal(<PdfNotes {...p} stack={stack} />, stack);
}
