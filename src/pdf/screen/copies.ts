import type { Editor } from '@tiptap/core';
import type { OcrPage } from '../ocr';
import type { PageSize } from '../pdfData';
import { annotatedPdf } from '../pdfExport';
import { editedFile, finishPdf, withAnswersIn, type PdfRef } from '../edit/client';
import type { PdfEdit, Stamp } from '../edit/types';
import { headerStamps, type Header } from './header';

// The two copies of a PDF. Both are made from it as it is now.
// The learner's is a new file holding only the pages chosen: gaps are empty because the words were cut
// from the page, boxes marked as the answer key are left out, and nothing else of the first file is in it.
export type CopyOf = { file: PdfRef; editor: Editor; edits: PdfEdit[]; pages: PageSize[]; ocr: Record<number, OcrPage>; header?: Header };
export async function learnersCopy({ file, editor, edits, pages, ocr, header }: CopyOf, keep: number[]): Promise<Uint8Array> {
  const bytes = await annotatedPdf(await editedFile(file, edits), editor, { answers: false, ocr });
  return finishPdf(bytes, keep, headerStamps(header, pages, keep));
}
export async function teachersCopy({ file, editor, edits, pages, ocr, header }: CopyOf): Promise<Uint8Array> {
  const by = new Map<number, PdfEdit[]>();
  for (const e of edits) by.set(e.page, [...(by.get(e.page) ?? []), e]);
  const full: PdfEdit[] = [];
  for (const [n, list] of by) full.push(...(list.some((e) => e.k === 'text' && e.gaps?.length) ? await withAnswersIn(file, n, list) : list));
  const bytes = await annotatedPdf(await editedFile(file, full), editor, { answers: true, ocr });
  const mark: Stamp[] = pages.map((p, page) => ({ page, t: 'Teacher’s copy', x: 42 * (p.w / 595), y: 27 * (p.w / 595), size: 8.5 * (p.w / 595), bold: true, c: '#a6463a' }));
  return finishPdf(bytes, pages.map((_, i) => i), [...headerStamps(header && { ...header, name: false }, pages), ...mark]);
}
