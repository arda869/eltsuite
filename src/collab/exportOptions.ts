import { tell } from '../lib/ask';
import type { CiteStyle } from '../lib/cite';
import type { Thread } from './Comments';
import type { Layout } from './documentLayout';

// What can be chosen for a file made from a document, and the window it prints from. The files themselves are made in
// export.ts, which is large and comes when one is asked for.

export type ExportOpts = { style: CiteStyle; font: string; size: number; spacing: number; title: boolean; pageNumbers: boolean; wordCount: boolean; answerKey?: boolean; layout?: Layout;
  // For headers and footers: whose document it is, and where its pictures are kept.
  author?: string; space?: string;
  // In a Word document: the comments and suggestions to keep, for someone who may see them. Without it the file is a
  // clean copy, with suggestions as if accepted and no comments.
  review?: { threads: Record<string, Thread> } };
export const EXPORT_DEFAULT: ExportOpts = { style: 'apa', font: 'Arial', size: 12, spacing: 1.5, title: false, pageNumbers: true, wordCount: false, answerKey: true };
export const FONTS = ['Arial', 'Calibri', 'Times New Roman', 'Georgia', 'Verdana'];

// A shared document can allow learner downloads without exposing its answer key.
// Comments and suggestions go only to people who can comment (mayReview): someone who can only read gets a clean copy.
export const exportForRole = (options: ExportOpts, teacher: boolean, mayReview = teacher): ExportOpts => ({ ...options, ...(teacher ? {} : { answerKey: false }), review: mayReview ? options.review : undefined });
/** The page a document prints from, opened in the click itself: a browser stops one that opens later. */
export function printWindow(): Window | null {
  const w = window.open('', '_blank');
  if (!w) { void tell('Your browser stopped the print page from opening. Allow pop-ups for ELT Suite, then print again.'); return null; }
  // A long document takes a while to lay out: the new page says so instead of staying empty.
  if (w.document.body) {
    w.document.title = 'Getting the document ready to print…';
    w.document.body.innerHTML = '<p role="status" style="font:16px/1.5 system-ui,sans-serif;color:#66615b;text-align:center;margin:30vh 24px 0">Getting the document ready to print…</p>';
  }
  return w;
}
export const notPrinted = (w: Window) => { w.close(); void tell('We couldn’t get the document ready to print. Try again. Your document is still here.'); };
