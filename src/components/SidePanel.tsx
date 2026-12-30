import { forwardRef, useEffect, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { useBackCloses, usePullDown } from '../lib/touch';
import { usePhone } from '../lib/useMedia';
import { SheetHead } from './phone/PhoneSheet';
import { WinCloseIcon } from './Window';
import '../editor/element-bar.css';
import '../editor/element-tab.css';

// The panel at the right of the page, for the settings of an element (src/editor/ElementBar.tsx) and of a header
// or footer (src/collab/RunningPane.tsx): one frame, one width, one height and one Close. On a narrow screen it is
// a sheet from the bottom. The page makes room for one the teacher asked for (`asked`), so it covers nothing.

let shown: { close: () => void } | null = null;
/** Only one panel is open at the right: while `on`, this one is, and the one before it closes. */
export function useOnePanel(on: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!on) return;
    const me = { close: () => latest.current() }, was = shown;
    shown = me;
    was?.close();
    return () => { if (shown === me) shown = null; };
  }, [on]);
}

export const SidePanel = forwardRef<HTMLDivElement, { title: string; label: string; asked: boolean; onClose: () => void; children: ReactNode } & Omit<HTMLAttributes<HTMLDivElement>, 'title'>>(function SidePanel({ title, label, asked, onClose, children, ...rest }, ref) {
  const phone = usePhone(), box = useRef<HTMLDivElement | null>(null);
  usePullDown(box, onClose, phone);
  useOnePanel(true, onClose);
  useBackCloses(asked, onClose);
  return (
    <div {...rest} ref={(el) => { box.current = el; if (typeof ref === 'function') ref(el); else if (ref) ref.current = el; }} className={'el-win el-sheet' + (asked ? ' is-asked' : '')} role="dialog" aria-label={label}>
      {phone ? <div className="el-win-top"><SheetHead title={title} onClose={onClose} /></div> : <div className="el-win-head">
        <span className="el-name">{title}</span>
        <button type="button" className="win-x" aria-label="Close" data-tip="Close" onClick={onClose}><WinCloseIcon /></button>
      </div>}
      {children}
    </div>
  );
});
