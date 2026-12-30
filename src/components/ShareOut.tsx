import { useRef, useState } from 'react';
import { copyText } from '../lib/copyText';
import { onPhone, usePhone } from '../lib/useMedia';
import { UiIcon } from './UiIcon';
import { showToast } from './Window';

/** The phone's own share sheet, for a link: one button, the same words, beside Copy link. Nothing on a computer, or where the browser has no sheet. */
export function ShareOut({ link, title, className = 'btn', role, onSaid, label = 'Share in another app…' }: { /** Where sharing is the main thing to do. */ label?: string; link: string | (() => Promise<string>); title: string; className?: string; /** A row in a menu. */ role?: 'menuitem'; /** Where the window says what went wrong. Without it, a notice does. */ onSaid?: (words: string) => void }) {
  const phone = usePhone(), [busy, setBusy] = useState(false), made = useRef('');
  if (!phone || typeof navigator === 'undefined' || typeof navigator.share !== 'function') return null;
  const say = onSaid ?? showToast;
  const go = async () => {
    onSaid?.('');
    setBusy(true);
    let url = '';
    try {
      url = typeof link === 'string' ? link : (made.current ||= await link());
      if (url) await navigator.share({ title, url });
    } catch (e) {
      const why = (e as Error).name;
      // Closing the sheet is an answer. A phone opens the sheet only just after a press, and making the link can take longer.
      if (why === 'AbortError') return;
      if (why === 'NotAllowedError' && typeof link !== 'string') say(`The link is ready. Choose “${label}” again.`);
      else if (!url) say('We couldn’t get the link. Check your connection and try again.');
      else if (await copyText(url)) say('We couldn’t share the link, so we copied it. You can paste it in a message.');
    } finally { setBusy(false); }
  };
  return <button type="button" role={role} className={className} disabled={busy} onClick={() => void go()}><UiIcon name="share" size={16} /> {label}</button>;
}

/** The same, as a row of a menu, for a link that is already made. */
export const shareRows = (link: string, title: string) => (onPhone() && typeof navigator.share === 'function' ? [{ label: 'Share in another app…', icon: 'share', onClick: () => void navigator.share({ title, url: link }).catch(async (e: Error) => {
  if (e.name !== 'AbortError' && await copyText(link)) showToast('We couldn’t share the link, so we copied it. You can paste it in a message.');
}) }] : []);
