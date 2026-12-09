import { useCallback, useEffect, useRef, useState } from 'react';

type Popout = { window: Window; target: HTMLElement; alwaysOnTop: boolean };
type DocumentPictureInPicture = { requestWindow: (options: { width: number; height: number }) => Promise<Window> };
type PopoutOptions = { title?: string; width?: number; height?: number; className?: string };

// The portal keeps the original React state, live callbacks and permissions.
// Document Picture-in-Picture supplies always-on-top where the browser supports
// it. Other browsers keep the same content in a movable, resizable window.
export function useLivePopout(sessionKey: string, { title = 'Live teaching controls · ELT Suite', width = 520, height = 760, className = '' }: PopoutOptions = {}) {
  const [popout, setPopout] = useState<Popout | null>(null);
  const [blocked, setBlocked] = useState(false);
  const current = useRef<Window | null>(null);
  const opening = useRef(false);
  const mounted = useRef(true);
  const dock = useCallback(() => {
    const other = current.current;
    current.current = null;
    setPopout(null);
    setBlocked(false);
    if (other && !other.closed) other.close();
  }, []);
  const popOut = useCallback(async () => {
    if (current.current && !current.current.closed) { current.current.focus(); return; }
    if (opening.current) return;
    opening.current = true;
    let other: Window | null = null;
    let alwaysOnTop = false;
    try {
      const capability = (window as Window & { documentPictureInPicture?: DocumentPictureInPicture }).documentPictureInPicture;
      if (capability) {
        try { other = await capability.requestWindow({ width, height }); alwaysOnTop = true; }
        catch { /* A denied or unavailable capability can still use a normal window. */ }
      }
      if (!other) other = window.open('', `elt-popout-${sessionKey.replace(/[^A-Za-z0-9_-]/g, '-')}`, `popup=yes,width=${width},height=${height},left=120,top=80,resizable=yes,scrollbars=yes,toolbar=no,menubar=no,location=no,status=no`);
      if (!other) { setBlocked(true); return; }
      if (!mounted.current) { other.close(); return; }
      const doc = other.document;
      doc.head.replaceChildren();
      doc.body.replaceChildren();
      const meta = doc.createElement('meta'); meta.name = 'viewport'; meta.content = 'width=device-width, initial-scale=1'; doc.head.appendChild(meta);
      const base = doc.createElement('base'); base.href = document.baseURI; doc.head.appendChild(base);
      document.head.querySelectorAll('link[rel="stylesheet"], style').forEach(style => doc.head.appendChild(style.cloneNode(true)));
      doc.title = title;
      doc.documentElement.dataset.theme = document.documentElement.dataset.theme ?? '';
      doc.body.className = className;
      const target = doc.createElement('div'); target.id = 'live-popout-root'; doc.body.appendChild(target);
      current.current = other;
      setBlocked(false);
      setPopout({ window: other, target, alwaysOnTop });
      other.focus();
    } catch {
      other?.close(); current.current = null; setBlocked(true);
    } finally { opening.current = false; }
  }, [sessionKey, title, width, height, className]);
  useEffect(() => {
    if (!popout) return;
    const other = popout.window;
    const closed = () => { if (current.current !== other) return; current.current = null; setPopout(null); };
    other.addEventListener('pagehide', closed);
    other.addEventListener('beforeunload', closed);
    const poll = window.setInterval(() => { if (other.closed) closed(); }, 750);
    return () => { other.removeEventListener('pagehide', closed); other.removeEventListener('beforeunload', closed); window.clearInterval(poll); };
  }, [popout]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; if (current.current && !current.current.closed) current.current.close(); }; }, []);
  return { popout, popOut, dock, blocked };
}
