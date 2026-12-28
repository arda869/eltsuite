import { useState } from 'react';
import { copyText } from '../../lib/copyText';

/** A link and the button that copies it: in the calendar's window and on a session's card. */
export function LinkRow({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  if (!url) return <span className="hint">The link will be ready in a moment.</span>;
  return (
    <span className="ttb-linkrow">
      <span className="ttb-guest-link">{url.replace(/^https?:\/\//, '')}</span>
      <button type="button" className="btn small-btn" onClick={() => (void copyText(url), setCopied(true), window.setTimeout(() => setCopied(false), 1500))}>{copied ? 'Copied' : 'Copy the link'}</button>
    </span>
  );
}
