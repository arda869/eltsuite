import { useRef } from 'react';
import { showToast } from '../components/Window';
import { writeClipboard } from '../lib/clip';
import { CommandIcon } from '../components/CommandIcons';
import { copiedNotice, linkTip, thingHtml, type Thing } from './thing';
import './things.css';

/** The second way out of every window that asks for a class and a lesson: copy now, and paste where it should go. It is at the
 *  left of the window's foot, with the tip that a link does the same. */
export function CopyLater({ thing, disabled, onCopied, error }: { thing: Thing; disabled?: boolean; /** Closes the window. */ onCopied: () => void; /** What went wrong in the window, or what it still needs. */ error?: string }) {
  const failed = useRef<HTMLSpanElement>(null);
  const copy = async () => {
    if (await writeClipboard(thingHtml(thing), thing.name)) { onCopied(); showToast(copiedNotice(thing.kind)); }
    else if (failed.current) failed.current.textContent = 'Your browser blocked copying. Allow clipboard access for this site, then try again.';
  };
  const tip = linkTip(thing.kind);
  return (
    <span className="tg-later">
      <button type="button" className="btn ghost" disabled={disabled} onClick={() => void copy()}><CommandIcon label="Copy" icon="copy" />Copy to paste later</button>
      {tip && <small>{tip}</small>}
      {error && <span className="tg-err" role="alert">{error}</span>}
      <span className="tg-err" role="alert" ref={failed} />
    </span>
  );
}
