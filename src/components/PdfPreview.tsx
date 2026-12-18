import { copyText } from '../lib/copyText';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../lib/auth';
import { UiIcon } from './UiIcon';
import { ask, tell } from '../lib/ask';
import { docLink, newSharedDoc, useSharedDoc } from '../lib/sharedDocs';
import { openPdf, pageSizes, saveFilePdf } from '../pdf/pdfData';
import { ShareDialog } from '../pages/DocPage';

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
  const leave = async () => {
    if (canSave && !id && !(await ask('This PDF isn’t saved in My Files. You can make it again at any time.', { ok: 'Close without saving', cancel: 'Keep it open' }))) return;
    onClose();
  };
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
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !sharing && void leave();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const pages = await pageSizes(await openPdf(bytes.slice()));
      const nid = await newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, 'pdf', title.trim() || name);
      await saveFilePdf(nid, bytes, pages);
      setId(nid);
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
        <button type="button" className="dp-ib" onClick={() => void leave()} aria-label="Close" data-tip="Close">
          <UiIcon name="prev" size={16} />
        </button>
        <span className="pv-kind" aria-hidden="true">
          <UiIcon name="annotate" size={16} />
        </span>
        <span className="pv-names">
          <input className="dp-title" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="File name" disabled={!!id} />
          <span className="dp-sub">{id ? 'Saved in My Files' : canSave ? 'Not saved yet' : 'Download it to keep it'}</span>
        </span>
        <span className="dp-acts">
          {canSave ? (
            <button type="button" className="dp-ib" onClick={download} aria-label="Download" data-tip="Download the PDF">
              <UiIcon name="import" size={16} />
            </button>
          ) : (
            <button type="button" className="btn primary dp-share" onClick={download}>
              <UiIcon name="import" size={15} /> Download
            </button>
          )}
          {!canSave ? null : !id ? (
            <button type="button" className="btn primary dp-share" disabled={busy} onClick={() => void save()}>
              <UiIcon name="archive" size={15} /> {busy ? 'Saving…' : 'Save in My Files'}
            </button>
          ) : (
            <>
              <button type="button" className="btn primary dp-share" disabled={!d} onClick={() => setSharing(true)}>
                <UiIcon name="lock" size={15} /> Share
              </button>
              <button type="button" className="btn small-btn" onClick={() => void copyText(docLink(id)).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1600)))}>
                <UiIcon name="link" size={14} /> {copied ? 'Copied' : 'Copy link'}
              </button>
              <a className="btn small-btn" href={`/doc/${id}`} target="_blank" rel="noopener">
                Open in My Files
              </a>
            </>
          )}
        </span>
      </header>
      <PdfPages bytes={bytes} />
      {sharing && d && <ShareDialog d={d} onClose={() => setSharing(false)} />}
    </div>,
    document.body,
  );
}

// The pages, drawn here with pdf.js, so the preview looks the same in every browser.
function PdfPages({ bytes }: { bytes: Uint8Array }) {
  const ref = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let dead = false;
    void (async () => {
      const pdf = await openPdf(bytes.slice());
      if (dead) return;
      setN(pdf.numPages);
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
        host.append(c);
        await page.render({ canvasContext: c.getContext('2d')!, viewport: v } as Parameters<typeof page.render>[0]).promise;
      }
    })();
    return () => void (dead = true);
  }, [bytes]);
  return (
    <div className="pv-pages" ref={ref} aria-label={n ? `${n} pages` : 'Opening the pages'}>
      <span className="hint">Opening the pages…</span>
    </div>
  );
}
