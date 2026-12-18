import { useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { UiIcon } from './UiIcon';
import { WinFoot, WinHead, WinRail, useWindowKeys } from './Window';
import './add-window.css';

// The picker window (board 08): one window for choosing things to add or a place to put them, across
// ELT Suite: pictures, recordings, videos, PDFs, tasks, resources, folders and lessons. The header runs
// across the top; where it comes from is down the left (My Files first, then Upload, then the other
// places), each with one line saying what it holds; what you choose fills the right; the footer says
// what is chosen and holds the settings and the main button, which names what happens and how many
// (“Add 3 pictures”). One fixed size whatever the source. Drop files anywhere on it to upload.

export type AddSource<K extends string> = { k: K; label: string; icon: string; about?: string; disabled?: boolean };

export function AddWindow<K extends string>({ title, kicker, heading, sources, source, onSource, onClose, children, options, status, onDropFiles, wide, head, railLabel = 'Where from', closeDisabled }: {
  title: string;
  /** The small words above the title (default: the title). */
  kicker?: ReactNode;
  /** A longer title, when the window is about one thing (“Copy “Unit 4” to the library”). */
  heading?: ReactNode;
  sources: AddSource<K>[];
  source: K;
  onSource: (k: K) => void;
  onClose: () => void;
  children: ReactNode;
  // Settings for what is added (size, label…) and the buttons, along the bottom.
  options?: ReactNode;
  status?: ReactNode;
  onDropFiles?: (files: File[]) => void;
  wide?: boolean;
  /** More in the header, under the title (the files being moved). */
  head?: ReactNode;
  railLabel?: string;
  closeDisabled?: boolean;
}) {
  const [over, setOver] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = () => { if (!closeDisabled) onClose(); };
  const onKeyDown = useWindowKeys(box, close, { initial: '.wn-ri.on' });
  const here = sources.find((s) => s.k === source);
  return createPortal(
    <div className="wn-back aw-back" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={box}
        className={'wn steady aw' + (wide ? ' wide' : '') + (over ? ' over' : '')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id + 't'}
        onKeyDown={(e) => { onKeyDown(e); if (e.key !== 'Tab') e.stopPropagation(); }}
        onDragOver={onDropFiles ? (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } } : undefined}
        onDragLeave={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) setOver(false); }}
        onDrop={onDropFiles ? (e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setOver(false); onDropFiles(Array.from(e.dataTransfer.files)); } : undefined}
        onPaste={onDropFiles ? (e) => { if (e.clipboardData.files.length) { e.preventDefault(); onDropFiles(Array.from(e.clipboardData.files)); } } : undefined}
      >
        <WinHead id={id + 't'} title={heading ?? title} kicker={kicker ?? title} onClose={close} closeDisabled={closeDisabled} />
        {head && <div className="wn-head-more">{head}</div>}
        <div className="wn-body wn-split">
          <div className="aw-rail">
            <WinRail items={sources} value={source} onChange={onSource} label={railLabel} idFor={(k) => `${id}-${k}`} />
            {onDropFiles && <p className="aw-hint">You can drop or paste files anywhere on this window.</p>}
          </div>
          <section className="aw-main" role="tabpanel" id={`${id}-${source}`} aria-labelledby={`${id}-${source}-tab`}>
            <div className="aw-body">{children}</div>
          </section>
        </div>
        {(options || status) && (
          <WinFoot className="aw-foot" note={status ?? (here?.about && !options ? here.about : undefined)}>
            {options && <div className="aw-opts">{options}</div>}
          </WinFoot>
        )}
        {over && <div className="aw-drop" aria-hidden="true"><UiIcon name="upload" size={28} /><b>Drop to upload</b></div>}
      </div>
    </div>,
    document.body,
  );
}
