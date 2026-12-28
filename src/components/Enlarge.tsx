import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePhone } from '../lib/useMedia';
import { PictureViewer } from './PictureViewer';
import { UiIcon } from './UiIcon';
import './enlarge.css';

// Something drawn for a page and too small to read on a phone (a chart, a map, a timeline, a printed page): a press on
// it opens it in the shared viewer (PictureViewer), where it can be pinched, tapped twice, or made larger with the
// buttons. On a computer and on paper nothing changes.

/** What is pressed, with “View larger” in its corner. */
export function EnlargeButton({ name, onClick, children }: { name: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="enlarge" aria-haspopup="dialog" aria-label={`View larger: ${name}`} onClick={onClick}>
      {children}
      <span className="pic-enlarge-cue" aria-hidden="true"><UiIcon name="zoomIn" size={17} /></span>
    </button>
  );
}

export function Enlarge({ name, view, below, children }: { name: string; /** The same thing, for the viewer. */ view: ReactNode; /** A press on the picture does something else: a button of its own under it. */ below?: boolean; children?: ReactNode }) {
  const phone = usePhone(), [open, setOpen] = useState(false);
  if (!phone) return <>{children}</>;
  return <>
    {below
      ? <button type="button" className="btn enlarge-below" aria-haspopup="dialog" onClick={() => setOpen(true)}><UiIcon name="zoomIn" size={16} /> View larger</button>
      : <EnlargeButton name={name} onClick={() => setOpen(true)}>{children}</EnlargeButton>}
    {open && createPortal(<PictureViewer name={name} label={`${name}, larger`} start={2} middle onClose={() => setOpen(false)}>{view}</PictureViewer>, document.body)}
  </>;
}
