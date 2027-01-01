import { useEffect, useRef, useState } from 'react';
import { useLeaving } from '../lib/leaving';
import { rowsWillMove } from '../lib/rowMotion';
import { usePhone } from '../lib/useMedia';
import './undo-toast.css';

// One Undo notice for the whole app: after something is deleted, say what went and offer it back.
// It stays for 10 seconds (longer while the pointer or focus is on it). Ctrl/⌘ Z also undoes it, and the
// notice goes when the same thing was undone another way: `text` is for a change Ctrl/⌘ Z in the text undoes.
type Undo = { id: number; message: string; undo: () => Promise<unknown> | unknown; text?: boolean; /** Not an Undo: the button's own words (“Open it”). */ act?: string; /** A second thing to do, before it. */ also?: Also };
type Also = { act: string; run: () => void };
let push: ((u: Undo | null) => void) | null = null;
let clear: ((undo: Undo['undo']) => void) | null = null;
let leave: (() => void) | null = null;
let way: (() => void) | null = null;
let next = 1;
export function showUndo(message: string, undo: Undo['undo'], text = false, also?: Also) {
  push?.({ id: next++, message, undo, text, also });
}
/** Something was done, with one thing to do next: “Added to B1 Evening.” and “Open it”. */
export function showDone(message: string, act: string, run: () => void, also?: Also) {
  push?.({ id: next++, message, undo: run, act, also });
}
/** It was undone from a menu or the keyboard: this notice, if it is still up, has nothing left to offer. */
export const undone = (undo: Undo['undo']) => clear?.(undo);
/** The text it was about isn't open any more (another task opened): its Undo would change something out of sight. */
export const leaveUndo = () => leave?.();

/** A phone: something opened from below, and the notice would stand over it. */
export const makeWay = () => way?.();

/** What it said was done couldn't be done after all. */
export const dismissUndo = () => push?.(null);

export function UndoHost() {
  const [u, setU] = useState<Undo | null>(null);
  const [hold, setHold] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useLeaving(box, !!u, true);
  useEffect(() => {
    // One that turned out not to be so goes at once: nobody should still be reading it.
    push = (x) => (x || box.current?.setAttribute('data-at-once', ''), setU(x), setFailed(''), setBusy(false));
    clear = (undo) => setU((cur) => (cur?.undo === undo ? null : cur));
    leave = () => setU((cur) => (cur?.text ? null : cur));
    way = () => setU(null);
    return () => void (push = clear = leave = way = null);
  }, []);
  useEffect(() => {
    if (!u || hold || busy) return;
    const t = window.setTimeout(() => setU(null), failed ? 8000 : 10000);
    return () => window.clearTimeout(t);
  }, [u, hold, busy, failed]);
  // On a phone the row it is about comes out from under it (undo-toast.css gives the end of the page the room).
  const phone = usePhone(), row = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!phone) return;
    const down = (e: Event) => { const at = e.target as Element, el = at.closest<HTMLElement>('[data-sel], [data-row], .cw-row, li'); if (el || !at.closest('.ctx-sheet, .ctx-scrim, .pho-over, .undo-toast-wrap, .row-swipe')) row.current = el; };
    window.addEventListener('pointerdown', down, true);
    return () => window.removeEventListener('pointerdown', down, true);
  }, [phone]);
  useEffect(() => {
    if (!u || !phone) return;
    document.documentElement.setAttribute('data-said', '');
    const t = window.setTimeout(() => {
      const r = row.current?.isConnected && row.current.getBoundingClientRect(), top = box.current?.getBoundingClientRect().top;
      if (!r || top === undefined || r.bottom <= top - 8 || r.top > innerHeight) return;
      let page = row.current!.parentElement; while (page && !(page.scrollHeight > page.clientHeight && /auto|scroll/.test(getComputedStyle(page).overflowY))) page = page.parentElement;
      (page ?? document.scrollingElement)?.scrollBy({ top: r.bottom - top + 8, behavior: 'smooth' });
    }, 350);
    return () => { window.clearTimeout(t); document.documentElement.removeAttribute('data-said'); };
  }, [u, phone]);
  const run = async () => {
    if (!u || busy) return;
    setBusy(true);
    if (!u.act) rowsWillMove('[data-sel], .cw-row');
    try {
      await u.undo();
      setU(null);
    } catch {
      setFailed('We couldn’t undo the change. Check your connection and try Undo again.');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!u || u.act) return;
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, [contenteditable="true"], .ProseMirror')) return void (u.text && t.closest('.ProseMirror') && setU(null));
      e.preventDefault();
      void run();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <div className="undo-toast-wrap" role="status" aria-live="polite">
      {u && (
        <div ref={box} className={'undo-toast' + (u.also ? ' has-two' : '')} onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
          <span className="undo-toast-says">{failed || u.message}</span>
          {u.also && <button type="button" className="undo-toast-btn" onClick={() => { const { run } = u.also!; setU(null); run(); }} disabled={busy}>{u.also.act}</button>}
          {(
            <button type="button" className="undo-toast-btn" onClick={() => void run()} disabled={busy} aria-keyshortcuts={u.act ? undefined : 'Control+Z Meta+Z'}>
              {u.act ?? (busy ? 'Undoing…' : 'Undo')}
            </button>
          )}
          <button type="button" className="undo-toast-x" aria-label="Close" onClick={() => setU(null)}>×</button>
        </div>
      )}
    </div>
  );
}
