import { useState, type MouseEvent, type ReactNode } from 'react';
import { Window } from '../components/Window';
import { copyText } from '../lib/copyText';

export const MAIL = 'arda@eltsuite.com';
/** An email to us: its subject, and lines the person can fill in. */
export const mail = (subject: string, lines: string[] = []) => `mailto:${MAIL}?subject=${encodeURIComponent(subject)}${lines.length ? `&body=${encodeURIComponent(lines.join('\r\n'))}` : ''}`;

/**
 * A link that emails us. Many people read their email in the browser, where a link like this opens nothing,
 * so it opens a small window first: our address, a button that copies it, and one that opens an email app.
 */
export function EmailLink({ href, title, hint, className, children, ...rest }: { href: string; title: string; hint?: string; className?: string; children: ReactNode; 'aria-describedby'?: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const show = (e: MouseEvent) => {
    // With a key held, the browser does what it always does with a link.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setCopied(false); setOpen(true);
  };
  return <>
    <a {...rest} className={className} href={href} aria-haspopup="dialog" onClick={show}>{children}</a>
    {open && (
      <Window size="sm" title={title} onClose={() => setOpen(false)} actions={<>
        <button type="button" className="btn" onClick={async () => setCopied(await copyText(MAIL))}>{copied ? 'Address copied' : 'Copy the address'}</button>
        <a className="btn primary" href={href} data-autofocus="">Open my email app</a>
      </>}>
        {hint && <p>{hint}</p>}
        <p>Write to us at <strong style={{ userSelect: 'all' }}>{MAIL}</strong>.</p>
        <span className="sr-only" role="status">{copied ? 'Address copied' : ''}</span>
      </Window>
    )}
  </>;
}
