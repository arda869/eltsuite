import type { Editor } from '@tiptap/core';
import type { OcrPage } from '../ocr';
import type { PageSize } from '../pdfData';
import { tell } from '../../lib/ask';
import { stillPictures } from '../protected';
import { annotatedPdf, printPdf } from '../pdfExport';
import { editedFile, finishPdf, withAnswersIn, type PdfRef } from '../edit/client';
import type { PdfEdit, Stamp } from '../edit/types';
import { wordStamps, type Words } from './explain';
import { headerStamps, topLine, type Header } from './header';
import { edgesOf } from './edges';

// The two copies of a PDF. Both are made from it as it is now.
// The learner's is a new file holding only the pages chosen: gaps are empty because the words were cut
// from the page, boxes marked as the answer key are left out, and nothing else of the first file is in it.
export type CopyOf = { file: PdfRef; editor: Editor; edits: PdfEdit[]; pages: PageSize[]; ocr: Record<number, OcrPage>; header?: Header; words?: Words };
export const printMade = (bytes: () => Uint8Array | Promise<Uint8Array>) => void (async () => printPdf(await bytes()))().catch((e) => { console.error('print', e); void tell(e instanceof Error && /pop-ups/.test(e.message) ? e.message : 'We couldn’t get the PDF ready to print. Try again. Your PDF is safe.'); });
export async function learnersCopy({ file, editor, edits, pages, ocr, header, words }: CopyOf, keep: number[]): Promise<Uint8Array> {
  const bytes = await annotatedPdf(await editedFile(file, edits), editor, { answers: false, ocr });
  return stillPictures(bytes, await finishPdf(bytes, keep, [...headerStamps(header, pages, keep, await edgesOf(file, pages, edits)), ...wordStamps(words, pages, keep)]));
}
export async function teachersCopy({ file, editor, edits, pages, ocr, header, words }: CopyOf): Promise<Uint8Array> {
  const by = new Map<number, PdfEdit[]>();
  for (const e of edits) by.set(e.page, [...(by.get(e.page) ?? []), e]);
  const full: PdfEdit[] = [];
  for (const [n, list] of by) full.push(...(list.some((e) => e.k === 'text' && e.gaps?.length) ? await withAnswersIn(file, n, list) : list));
  const bytes = await annotatedPdf(await editedFile(file, full), editor, { answers: true, ocr });
  const edges = await edgesOf(file, pages, edits), ours: Stamp[] = headerStamps(header && { ...header, name: false }, pages, undefined, edges);
  return stillPictures(bytes, await finishPdf(bytes, pages.map((_, i) => i), [...ours, ...wordStamps(words, pages), ...topLine('Teacher’s copy', pages, edges, ours)]));
}
