import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { openPdf, pageSizes, type PageSize } from '../pdfData';

// Files made from the PDF for a tool to show and print: made again, a moment later, whenever `key` changes.
export type Made = { bytes: Uint8Array; pdf: PDFDocumentProxy; sizes: PageSize[] };
export const made = async (bytes: Uint8Array): Promise<Made> => { const pdf = await openPdf(bytes.slice()); return { bytes, pdf, sizes: await pageSizes(pdf) }; };
export function useMade<T>(run: (() => Promise<T>) | null, key: string) {
  const [out, setOut] = useState<T | null>(null), [error, setError] = useState(false), [again, setAgain] = useState(0), [busy, setBusy] = useState(true), now = useRef(run);
  now.current = run;
  useEffect(() => {
    if (!now.current) return;
    let live = true;
    setBusy(true); setError(false);
    const t = window.setTimeout(() => void now.current?.().then((v) => { if (live) { setOut(v); setBusy(false); } }).catch((e) => { console.error('pdf copies', e); if (live) { setError(true); setBusy(false); } }), 250);
    return () => { live = false; window.clearTimeout(t); };
  }, [!!run, key, again]); // eslint-disable-line react-hooks/exhaustive-deps
  return { out, error, busy, retry: () => setAgain((n) => n + 1) };
}
