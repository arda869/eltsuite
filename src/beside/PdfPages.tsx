import { useEffect, useState } from 'react';
import { PhonePages } from '../pdf/given/PhonePages';
import { PdfStack } from '../pdf/PdfStack';
import { forgetPdf, loadPdf, openPdf, pageSizes, type PageSize } from '../pdf/pdfData';

/** A PDF read here, from the address it was fetched to: its pages, one under the other. */
export function PdfPages({ src, name }: { src: string; name: string }) {
  const [pages, setPages] = useState<PageSize[] | null>(null), [error, setError] = useState(false);
  useEffect(() => {
    let on = true;
    loadPdf(src).then(async (b) => { const pdf = await openPdf(b.slice()); const p = await pageSizes(pdf); void pdf.destroy(); if (on) setPages(p); }).catch((e) => { console.error(e); if (on) setError(true); });
    return () => { on = false; forgetPdf(src); };
  }, [src]);
  return error ? <p className="error" role="alert">We couldn’t show this PDF here. Download it to read it.</p> : !pages ? <p className="placeholder" role="status">Opening the PDF…</p>
    : <PhonePages lesson name={name}><PdfStack src={src} pages={pages} /></PhonePages>;
}
