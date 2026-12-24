import { useEffect, useState } from 'react';
import './undo-toast.css';

// One Undo notice for the whole app: after something is deleted, say what went and offer it back.
// It stays for 10 seconds (longer while the pointer or focus is on it). Ctrl/⌘ Z also undoes it, and the
// notice goes when the same thing was undone another way: `text` is for a change Ctrl/⌘ Z in the text undoes.
type Undo = { id: number; message: string; undo: () => Promise<unknown> | unknown; text?: boolean };
let push: ((u: Undo | null) => void) | null = null;
let clear: ((undo: Undo['undo']) => void) | null = null;
let next = 1;
export function showUndo(message: string, undo: Undo['undo'], text = false) {
  push?.({ id: next++, message, undo, text });
}
/** It was undone from a menu or the keyboard: this notice, if it is still up, has nothing left to offer. */
export const undone = (undo: Undo['undo']) => clear?.(undo);

export function UndoHost() {
  const [u, setU] = useState<Undo | null>(null);
  const [hold, setHold] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    push = (x) => (setU(x), setFailed(''), setBusy(false));
    clear = (undo) => setU((cur) => (cur?.undo === undo ? null : cur));
    return () => void (push = clear = null);
  }, []);
  useEffect(() => {
    if (!u || hold || busy) return;
    const t = window.setTimeout(() => setU(null), failed ? 8000 : 10000);
    return () => window.clearTimeout(t);
  }, [u, hold, busy, failed]);
  const run = async () => {
    if (!u || busy) return;
    setBusy(true);
    try {
      await u.undo();
      setU(null);
    } catch {
      setFailed('We couldn’t bring it back just now. Check your connection and try Undo again.');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!u) return;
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
        <div className="undo-toast" onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
          <span>{failed || u.message}</span>
          {(
            <button type="button" className="undo-toast-btn" onClick={() => void run()} disabled={busy} aria-keyshortcuts="Control+Z Meta+Z">
              {busy ? 'Undoing…' : 'Undo'}
            </button>
          )}
          <button type="button" className="undo-toast-x" aria-label="Close" onClick={() => setU(null)}>×</button>
        </div>
      )}
    </div>
  );
}
