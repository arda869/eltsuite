import { useRef, useState } from 'react';
import { usePhone } from '../lib/useMedia';
import { UiIcon } from './UiIcon';

/** The phone's own share sheet, for a link: one button, the same words, beside Copy link. Nothing on a computer, or where the browser has no sheet. */
export function ShareOut({ link, title, className = 'btn', role, onSaid }: { link: string | (() => Promise<string>); title: string; className?: string; /** A row in a menu. */ role?: 'menuitem'; /** Where the window says what went wrong. */ onSaid?: (words: string) => void }) {
  const phone = usePhone(), [busy, setBusy] = useState(false), made = useRef('');
  if (!phone || typeof navigator === 'undefined' || typeof navigator.share !== 'function') return null;
  const go = async () => {
    onSaid?.('');
    setBusy(true);
    try {
      const url = typeof link === 'string' ? link : (made.current ||= await link());
      if (url) await navigator.share({ title, url });
    } catch (e) {
      const why = (e as Error).name;
      // Closing the sheet is an answer. A phone opens the sheet only just after a press, and making the link can take longer.
      if (why === 'NotAllowedError') onSaid?.('The link is ready. Choose “Share in another app…” again.');
      else if (why !== 'AbortError') onSaid?.('We couldn’t share the link. Copy the link and send it yourself.');
    } finally { setBusy(false); }
  };
  return <button type="button" role={role} className={className} disabled={busy} onClick={() => void go()}><UiIcon name="share" size={16} /> Share in another app…</button>;
}
