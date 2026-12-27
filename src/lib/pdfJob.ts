import { download, dropJob, jobsNow } from './fileJobs';

export type MadePdf = { bytes: Uint8Array; name: string };
export const savePdf = (bytes: Uint8Array, name: string) => { const u = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' })), a = document.createElement('a'); a.href = u; a.download = `${name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Document'}.pdf`; a.click(); window.setTimeout(() => URL.revokeObjectURL(u), 60_000); };

/** A document's PDF, from the document itself or from My Files: the panel shows how far it is, then it opens in the viewer
 *  (components/PdfPreview.tsx). `show` says false when that page has closed since: then it is downloaded. */
export function pdfJob(name: string, make: (at: (part?: number, says?: string) => void) => Promise<Uint8Array>, show: (made: MadePdf) => boolean) {
  const title = name || 'Document', file = `${title}.pdf`;
  return download(file, async (at) => {
    at(undefined, 'Getting it ready…');
    const bytes = await make(at);
    at(1);
    // The viewer is open, so the panel has nothing more to say.
    if (show({ bytes, name: title })) window.setTimeout(() => jobsNow().forEach((j) => { if (j.name === file && j.state === 'done') dropJob(j.id); }), 0);
    else savePdf(bytes, title);
  }, 'We couldn’t make the PDF just now. Your document is still here.');
}
/** “Page 3 of 12”, as each page is drawn. */
export const pageOf = (at: (part?: number, says?: string) => void) => (n: number, of: number) => at((n - 1) / of, `Page ${n} of ${of}`);
