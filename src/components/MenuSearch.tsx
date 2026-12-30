import { byTouch } from '../lib/touch';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { flatCommands, type DocumentMenuItem, type DocumentMenuCommand } from './DocumentMenuBar';

type Menu = { label: string; items: DocumentMenuItem[] };
type Hit = { path: string; item: DocumentMenuCommand };

// Every command in the menus, by name: type a few letters, then Enter. Opened from its row in the menus.
export function MenuSearch({ menus, onClose }: { menus: Menu[]; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  const listId = useId();
  const all = useMemo<Hit[]>(() => flatCommands(menus), [menus]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  // A command's name first, then where it is and the other words for it (`keys`).
  const score = ({ item }: Hit) => (words.every((w) => item.label.toLowerCase().includes(w)) ? 0 : 1) + Number(!!item.disabled) * 2;
  const hits = words.length ? all.filter(({ path, item }) => words.every((w) => `${item.label} ${path} ${(item.keys ?? []).join(' ')}`.toLowerCase().includes(w))).sort((a, b) => score(a) - score(b)).slice(0, 12) : [];
  useEffect(() => { ref.current?.showModal?.(); }, []);
  useEffect(() => setAt(0), [q]);
  const run = (h?: Hit) => {
    if (!h || h.item.disabled) return;
    onClose();
    window.setTimeout(() => h.item.run(), 0);
  };
  return (
    <dialog ref={ref} className="ms-dialog" aria-label="Search the menus" onCancel={(e) => (e.preventDefault(), onClose())} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="ms-box">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></svg>
        <input
          autoFocus
          className="ms-input"
          role="combobox"
          aria-expanded={hits.length > 0}
          aria-controls={listId}
          aria-activedescendant={hits[at] ? `${listId}-${at}` : undefined}
          placeholder="Search the menus, such as “margins” or “bold”"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setAt((n) => Math.min(hits.length - 1, n + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((n) => Math.max(0, n - 1)); }
            else if (e.key === 'Enter') { e.preventDefault(); run(hits[at]); }
          }}
        />
      </div>
      <ul id={listId} className="ms-list" role="listbox" aria-label="Menu commands">
        {hits.map((h, i) => (
          <li key={h.path + h.item.label} id={`${listId}-${i}`} role="option" aria-selected={i === at} aria-disabled={h.item.disabled || undefined} className={'ms-hit' + (i === at ? ' on' : '') + (h.item.disabled ? ' off' : '')} onMouseEnter={() => setAt(i)} onMouseDown={(e) => (e.preventDefault(), run(h))}>
            <span className="ms-label">{h.item.label}</span>
            <span className="ms-path">{h.path}</span>
            {h.item.hint && <kbd className="ms-kbd">{h.item.hint}</kbd>}
          </li>
        ))}
      </ul>
      {words.length > 0 && !hits.length && <p className="ms-empty">Nothing in the menus matches “{q}”. Try another word.</p>}
      {!words.length && <p className="ms-empty">Type what you want to do.{byTouch() ? '' : ' Enter chooses the first match.'}</p>}
    </dialog>
  );
}
