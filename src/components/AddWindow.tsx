import { useContext, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { UiIcon } from './UiIcon';
import { FromChat, WinCloseIcon, WinFoot, WinHead, WinRail, useWindowKeys } from './Window';
import './add-window.css';
import '../editor/add-things.css';

// The picker window (board 08): one window for choosing things to add or a place to put them, across
// ELT Suite: pictures, recordings, videos, PDFs, tasks, resources, folders and lessons. The header runs
// across the top; where it comes from is down the left (My Files first, then Upload, then the other
// places), each with one line saying what it holds; what you choose fills the right; the footer says
// what is chosen and holds the settings and the main button, which names what happens and how many
// (“Add 3 pictures”). One fixed size whatever the source. Drop files anywhere on it to upload.

export type AddSource<K extends string> = { k: K; label: string; icon: string; about?: string; disabled?: boolean; sep?: boolean; /** Pressing it does this at once. The arrow keys only show its page. */ act?: () => void };

export function AddWindow<K extends string>({ title, kicker, heading, sources, source, onSource, onClose, children, options, status, onDropFiles, wide, head, railLabel = 'Source', closeDisabled, size, search, sub, railFoot, initial, onKey, className = '' }: {
  title: string;
  /** The small words above the title. */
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
  /** 'large': the Add window, which holds the most (up to 1248 × 720). */
  size?: 'large';
  /** A search bar across the top of what you choose from, beside the title. */
  search?: ReactNode;
  /** The line under the title. */
  sub?: ReactNode;
  /** Under the rail. */
  railFoot?: ReactNode;
  /** What gets focus first (default: the chosen place in the rail). */
  initial?: string;
  /** Keys first seen by the window's own content; preventDefault keeps them from closing it. */
  onKey?: (e: ReactKeyboardEvent<HTMLElement>) => void;
  className?: string;
}) {
  const [over, setOver] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const fromChat = useContext(FromChat);
  const id = useId();
  const close = () => { if (!closeDisabled) onClose(); };
  const onKeyDown = useWindowKeys(box, close, { initial: initial ?? (search ? '[data-autofocus]' : '.wn-ri.on') });
  const here = sources.find((s) => s.k === source);
  return createPortal(
    <div className={'wn-back aw-back' + (fromChat ? ' from-chat' : '')} role="presentation" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={box}
        className={'wn steady aw' + (wide ? ' wide' : '') + (size === 'large' ? ' aw-large' : '') + (search ? ' aw-has-search' : '') + (over ? ' over' : '') + (className ? ' ' + className : '')}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby={id + 't'}
        onKeyDown={(e) => { onKey?.(e); onKeyDown(e); if (e.key !== 'Tab') e.stopPropagation(); }}
        onDragOver={onDropFiles ? (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } } : undefined}
        onDragLeave={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) setOver(false); }}
        onDrop={onDropFiles ? (e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setOver(false); onDropFiles(Array.from(e.dataTransfer.files)); } : undefined}
        onPaste={onDropFiles ? (e) => { if (e.clipboardData.files.length) { e.preventDefault(); onDropFiles(Array.from(e.clipboardData.files)); } } : undefined}
      >
        {search ? (
          <header className="aw-search-head">
            <span className="pho-grab" aria-hidden="true" />
            <span className="win-titles">
              <h2 id={id + 't'}>{heading ?? title}</h2>
              {sub && <span className="win-sub">{sub}</span>}
            </span>
            <div className="aw-search">{search}</div>
            <span className="win-acts">
              <button type="button" className="win-x" onClick={close} disabled={closeDisabled} aria-label="Close" data-tip="Close (Esc)"><WinCloseIcon /></button>
            </span>
          </header>
        ) : (
          <WinHead id={id + 't'} title={heading ?? title} kicker={kicker} sub={sub} onClose={close} closeDisabled={closeDisabled} />
        )}
        {head && <div className="wn-head-more">{head}</div>}
        <div className="wn-body wn-split">
          <div className="aw-rail">
            <WinRail items={sources} value={source} onChange={onSource} label={railLabel} idFor={(k) => `${id}-${k}`} />
            {onDropFiles && <p className="aw-hint">You can drop or paste files anywhere on this window.</p>}
            {railFoot}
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
