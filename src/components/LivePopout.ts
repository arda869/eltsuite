import { useCallback, useEffect, useRef, useState } from 'react';
import { emojiIn } from '../emoji/pictures';

type Popout = { window: Window; target: HTMLElement; alwaysOnTop: boolean };
type DocumentPictureInPicture = { requestWindow: (options: { width: number; height: number }) => Promise<Window> };
export type PopoutSize = 'compact' | 'standard' | 'wide';
type PopoutSizes = Record<PopoutSize, { width: number; height: number }>;
type PopoutOptions = { title?: string; width?: number; height?: number; className?: string; sizes?: PopoutSizes; sizeKey?: string; defaultSize?: PopoutSize };
export const POPOUT_SIZES: PopoutSize[] = ['compact', 'standard', 'wide'];
/** The layout follows the window's real size, so a window the teacher drags smaller turns compact too. */
export function popoutLayout(width: number, height: number): PopoutSize { return height < 200 || width < 300 ? 'compact' : width >= 720 ? 'wide' : 'standard'; }
/**
 * Where live answers go. The teacher’s own window is never part of what learners see; the page is, while it is
 * presented or while the teacher shares their screen in a call. Then the page keeps them off it.
 */
export function liveAnswersPlace({ present, popped, sharing }: { present: boolean; popped: boolean; sharing: boolean }): { render: boolean; page: 'panel' | 'window-note' | 'share-note' | 'nothing' } {
  if (popped) return { render: true, page: present || sharing ? 'nothing' : 'window-note' };
  if (present) return { render: false, page: 'nothing' };
  if (sharing) return { render: false, page: 'share-note' };
  return { render: true, page: 'panel' };
}
const storedSize = (key?: string): PopoutSize | null => { try { const value = key ? localStorage.getItem(`elt.popoutSize.${key}`) : null; return value === 'compact' || value === 'standard' || value === 'wide' ? value : null; } catch { return null; } };

// The portal keeps the original React state, live callbacks and permissions.
const SHEETS = 'link[rel="stylesheet"], style';
/** Gives the other window this page's styles, and the ones that come later: a part fetched when it is first needed brings its own. */
function dress(doc: Document) {
  const copies = new Map<Element, Node>();
  const add = () => {
    let next: Node | null = null;
    // From the last to the first, so each goes in before the one it comes before here.
    for (const sheet of [...document.head.querySelectorAll(SHEETS)].reverse()) {
      let copy = copies.get(sheet);
      if (!copy) { copy = doc.importNode(sheet, true); copies.set(sheet, copy); doc.head.insertBefore(copy, next); }
      next = copy;
    }
  };
  add();
  const more = new MutationObserver(add);
  more.observe(document.head, { childList: true });
  return () => more.disconnect();
}

// Document Picture-in-Picture supplies always-on-top where the browser supports
// it. Other browsers keep the same content in a movable, resizable window.
export function useLivePopout(sessionKey: string, { title = 'Live teaching controls · ELT Suite', width = 520, height = 760, className = '', sizes, sizeKey, defaultSize = 'standard' }: PopoutOptions = {}) {
  const [popout, setPopout] = useState<Popout | null>(null);
  const [size, setSize] = useState<PopoutSize>(() => storedSize(sizeKey) ?? defaultSize);
  const [layout, setLayout] = useState<PopoutSize>(size);
  const sizeRef = useRef(size); sizeRef.current = size;
  const [blocked, setBlocked] = useState(false);
  const current = useRef<Window | null>(null);
  const opening = useRef(false);
  const undress = useRef<(() => void) | null>(null);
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
        try { other = await capability.requestWindow(sizes ? sizes[sizeRef.current] : { width, height }); alwaysOnTop = true; }
        catch { /* A denied or unavailable capability can still use a normal window. */ }
      }
      const first = sizes ? sizes[sizeRef.current] : { width, height };
      if (!other) other = window.open('', `elt-popout-${sessionKey.replace(/[^A-Za-z0-9_-]/g, '-')}`, `popup=yes,width=${first.width},height=${first.height},left=120,top=80,resizable=yes,scrollbars=yes,toolbar=no,menubar=no,location=no,status=no`);
      if (!other) { setBlocked(true); return; }
      if (!mounted.current) { other.close(); return; }
      const doc = other.document;
      doc.head.replaceChildren();
      doc.body.replaceChildren();
      const meta = doc.createElement('meta'); meta.name = 'viewport'; meta.content = 'width=device-width, initial-scale=1'; doc.head.appendChild(meta);
      const base = doc.createElement('base'); base.href = document.baseURI; doc.head.appendChild(base);
      undress.current?.(); undress.current = dress(doc);
      emojiIn(doc);
      doc.title = title;
      doc.documentElement.lang = document.documentElement.lang || 'en-GB';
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
  }, [sessionKey, title, width, height, className, sizes]);
  /** Compact, standard or wide. The choice is remembered on this device for next time. */
  const resize = useCallback((next: PopoutSize) => {
    setSize(next);
    try { if (sizeKey) localStorage.setItem(`elt.popoutSize.${sizeKey}`, next); } catch { /* private browsing */ }
    const other = current.current;
    if (other && !other.closed && sizes) { try { other.resizeTo(sizes[next].width, sizes[next].height); } catch { /* the browser keeps its size */ } }
    // The layout follows the choice at once, even where the browser won’t resize the window; dragging it re-measures.
    if (other && !other.closed) other.document.body.dataset.size = next;
    setLayout(next);
  }, [sizeKey, sizes]);
  useEffect(() => {
    if (!popout) return;
    const other = popout.window;
    const closed = () => { if (current.current !== other) return; current.current = null; setPopout(null); };
    other.addEventListener('pagehide', closed);
    other.addEventListener('beforeunload', closed);
    const poll = window.setInterval(() => { if (other.closed) closed(); }, 750);
    const measure = () => { const next = popoutLayout(other.innerWidth, other.innerHeight); setLayout(next); other.document.body.dataset.size = next; };
    measure();
    other.addEventListener('resize', measure);
    return () => { other.removeEventListener('pagehide', closed); other.removeEventListener('beforeunload', closed); other.removeEventListener('resize', measure); window.clearInterval(poll); undress.current?.(); undress.current = null; };
  }, [popout]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; if (current.current && !current.current.closed) current.current.close(); }; }, []);
  return { popout, popOut, dock, blocked, size, layout, resize };
}
