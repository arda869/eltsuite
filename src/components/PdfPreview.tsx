import { plural } from '../lib/count';
import { usePhone } from '../lib/useMedia';
import { PictureViewer } from './PictureViewer';
import { ShareOut } from './ShareOut';
import './enlarge.css';
import { FileName } from './FileName';
import { copyText } from '../lib/copyText';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../lib/auth';
import { FileIcon } from './FileIcon';
import { UiIcon } from './UiIcon';
import { tell } from '../lib/ask';
import { docLink, useSharedDoc } from '../lib/sharedDocs';
import { openPdf } from '../pdf/pdfData';
import { later } from './later';
const ShareDialog = later(() => import('../pages/DocPage').then((m) => m.ShareDialog));

// A PDF that was just made, in a viewer: download it, or save it in My Files, and once it is
// saved, share it or copy its link. Leaving without saving asks first. Learners have no My Files,
// so they download it (a learner printing a lesson from their class, or a Collab document).
export function PdfPreview({ bytes, name, onClose, onDownload }: { bytes: Uint8Array; name: string; onClose: () => void; onDownload?: () => void }) {
  const { user, profile } = useAuth();
  const canSave = profile?.role !== 'learner';
  const [title, setTitle] = useState(name);
  const [busy, setBusy] = useState(false);
  const [id, setId] = useState('');
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const d = useSharedDoc(id || undefined);
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [bytes]);
  const leave = () => onClose();
  const [count, setCount] = useState(0);
  // The browser's back button closes the viewer, as it would a page, instead of leaving the lesson
  // behind it.
  const closeRef = useRef(onClose);
  const historyKey = useRef(`pdf-${Math.random().toString(36).slice(2)}`);
  const hasHistoryEntry = useRef(false);
  const cleanupBack = useRef<number | null>(null);
  closeRef.current = onClose;
  useEffect(() => {
    // StrictMode runs effect cleanup and setup again in development. Keep that
    // first history entry instead of navigating back and closing the new viewer.
    if (cleanupBack.current !== null) window.clearTimeout(cleanupBack.current);
    cleanupBack.current = null;
    if (!hasHistoryEntry.current) {
      history.pushState({ ...(history.state ?? {}), pv: historyKey.current }, '');
      hasHistoryEntry.current = true;
    }
    let popped = false;
    const pop = () => {
      if (history.state?.pv === historyKey.current) return; // still on this viewer's step
      popped = true;
      hasHistoryEntry.current = false;
      closeRef.current();
    };
    window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener('popstate', pop);
      if (!popped && hasHistoryEntry.current) {
        cleanupBack.current = window.setTimeout(() => {
          cleanupBack.current = null;
          if (history.state?.pv === historyKey.current) history.back();
          hasHistoryEntry.current = false;
        }, 0);
      }
    };
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !sharing && leave();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!user) return;
    setBusy(true);
    try {
      setId(await (await import('../pdf/pageTools')).newPdf({ uid: user.uid, name: user.displayName || 'Teacher' }, title.trim() || name, bytes));
    } catch (e) {
      console.error(e);
      void tell('We couldn’t save the PDF. Check your connection and how much space you have left, then try again.');
    } finally {
      setBusy(false);
    }
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = (title.trim() || name) + '.pdf';
    a.click();
    onDownload?.();
  };
  return createPortal(
    // Clicks stay here: the dialog that made the PDF is behind it.
    <div className="pv" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      <header className="pv-bar">
        <button type="button" className="dp-ib" onClick={() => leave()} aria-label="Close" data-tip="Close">
          <UiIcon name="prev" size={16} />
        </button>
        <FileIcon kind="pdf" size={28} />
        <span className="pv-names">
          <FileName label="File name" value={title} onType={setTitle} disabled={!!id} />
          <span className="dp-sub">{[count ? `${count} ${count === 1 ? 'page' : 'pages'}` : '', id ? 'saved in My Files' : ''].filter(Boolean).join(', ') || 'PDF'}</span>
        </span>
        <span className="dp-acts">
          {canSave && !id && <button type="button" className="btn" disabled={busy} onClick={() => void save()}><UiIcon name="archive" size={16} /> {busy ? 'Saving…' : 'Save in My Files'}</button>}
          {id && <>
            <a className="btn" href={`/doc/${id}`} target="_blank" rel="noopener">Open in My Files</a>
            <button type="button" className="btn" onClick={() => void copyText(docLink(id)).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1600)))}><UiIcon name="link" size={16} /> {copied ? 'Copied' : 'Copy link'}</button>
            <ShareOut link={docLink(id)} title={title.trim() || name} />
            <button type="button" className="btn" disabled={!d} onClick={() => setSharing(true)}><UiIcon name="groups" size={16} /> Share</button>
          </>}
          <button type="button" className="btn primary" onClick={download}><UiIcon name="import" size={16} /> Download</button>
        </span>
      </header>
      <PdfPages bytes={bytes} onCount={setCount} />
      {sharing && d && <ShareDialog d={d} onClose={() => setSharing(false)} />}
    </div>,
    document.body,
  );
}

// The pages, drawn here with pdf.js, so the preview looks the same in every browser.
function PdfPages({ bytes, onCount }: { bytes: Uint8Array; onCount: (n: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // On a phone a page is too small to read: a press opens it larger.
  const phone = usePhone(), [open, setOpen] = useState(0), press = useRef(phone);
  press.current = phone;
  const [n, setN] = useState(0);
  useEffect(() => {
    let dead = false;
    void (async () => {
      const pdf = await openPdf(bytes.slice());
      if (dead) return;
      setN(pdf.numPages);
      onCount(pdf.numPages);
      const host = ref.current;
      if (!host) return;
      host.innerHTML = '';
      const width = Math.min(900, host.clientWidth - 32);
      for (let i = 1; i <= pdf.numPages && !dead; i++) {
        const page = await pdf.getPage(i);
        const v1 = page.getViewport({ scale: 1 });
        const scale = (width / v1.width) * (window.devicePixelRatio || 1);
        const v = page.getViewport({ scale });
        const c = document.createElement('canvas');
        c.width = Math.round(v.width);
        c.height = Math.round(v.height);
        c.style.width = width + 'px';
        c.className = 'pv-page';
        c.setAttribute('aria-label', `Page ${i}`);
        if (press.current) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'enlarge pv-press';
          b.setAttribute('aria-label', `View larger: Page ${i}`);
          b.onclick = () => setOpen(i);
          b.append(c);
          host.append(b);
        } else host.append(c);
        await page.render({ canvasContext: c.getContext('2d')!, viewport: v } as Parameters<typeof page.render>[0]).promise;
      }
    })();
    return () => void (dead = true);
  }, [bytes]);
  return <>
    <div className="pv-pages" ref={ref} aria-label={n ? plural(n, 'page') : 'Opening the pages'}>
      <span className="hint">Opening the pages…</span>
    </div>
    {open > 0 && createPortal(<PictureViewer name={`Page ${open} of ${n}`} label={`Page ${open}, larger`} start={2} onClose={() => setOpen(0)} others={n > 1 ? { place: `${open} of ${n}`, onPrev: open > 1 ? () => setOpen(open - 1) : undefined, onNext: open < n ? () => setOpen(open + 1) : undefined } : undefined}><LargePage bytes={bytes} n={open} /></PictureViewer>, document.body)}
  </>;
}

/** One page, sharp at the largest zoom of the viewer. */
function LargePage({ bytes, n }: { bytes: Uint8Array; n: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let dead = false;
    void (async () => {
      const page = await (await openPdf(bytes.slice())).getPage(n), v = page.getViewport({ scale: 2000 / page.getViewport({ scale: 1 }).width }), c = ref.current;
      if (dead || !c) return;
      c.width = Math.round(v.width);
      c.height = Math.round(v.height);
      await page.render({ canvasContext: c.getContext('2d')!, viewport: v } as Parameters<typeof page.render>[0]).promise;
    })().catch(() => {});
    return () => void (dead = true);
  }, [bytes, n]);
  return <canvas ref={ref} role="img" aria-label={`Page ${n}`} width={210} height={297} />;
}
