import { useEffect, useRef, useState } from 'react';
import type * as Y from 'yjs';
import { duplicateTab, moveTab, placeTab, renameTab, type DocTab } from './tabs';
import { hintOf, pressed } from '../lib/shortcuts';
import { rowsWillMove } from '../lib/rowMotion';
import { showUndo } from '../components/UndoToast';
import { moreRef, openMore, type MenuItem } from '../components/ContextMenu';

export type NavHeading = { text: string; level: number; num?: string };

// The left sidebar of a document page, as in Google Docs: the document's tabs, and under the open
// tab its headings. Click a heading to go to it. Editors add, rename, move, copy and remove tabs. A tab moves by
// dragging it, with Alt and the arrow keys, or from its menu.
export function DocNav({ doc, tabs, current, onTab, onNew, naming, onNamed, onDelete, onWrite, heads, onHeading, canEdit, collapsed, onCollapse, bookmarks = [], onBookmark }: {
  bookmarks?: { id: string; label: string }[];
  onBookmark?: (id: string) => void;
  doc: Y.Doc;
  tabs: DocTab[];
  current: string;
  onTab: (id: string) => void;
  /** Makes a tab. `naming`: the one whose name opens to be typed over, until onNamed. */
  onNew: () => void;
  naming: string;
  onNamed: () => void;
  onDelete: (t: DocTab) => void;
  /** Named: writing goes on in the text. */
  onWrite: () => void;
  heads: NavHeading[];
  onHeading: (i: number) => void;
  canEdit: boolean;
  collapsed: boolean;
  onCollapse: (v: boolean) => void;
}) {
  const [renaming, setRenaming] = useState('');
  const input = useRef<HTMLInputElement>(null), dropped = useRef(false); // Escape: the old name stays
  useEffect(() => { if (renaming) { input.current?.focus(); input.current?.select(); } }, [renaming]);
  // A new tab has its name open, to type over.
  useEffect(() => { if (naming && tabs.some((t) => t.id === naming)) { setRenaming(naming); onNamed(); } }, [naming, tabs]); // eslint-disable-line react-hooks/exhaustive-deps
  const [dragged, setDragged] = useState(''), [over, setOver] = useState<{ id: string; after: boolean } | null>(null);
  const button = useRef(new Map<string, HTMLButtonElement>()), keep = useRef(''); // moved from the keyboard: it is still the one chosen
  useEffect(() => { if (keep.current) button.current.get(keep.current)?.focus(); keep.current = ''; }, [tabs]);
  if (collapsed) {
    return (
      <nav className="dn dn-collapsed" aria-label="Tabs and outline">
        <button type="button" className="dn-open" onClick={() => onCollapse(false)} aria-label="Show tabs and outline" data-tip="Show tabs and outline">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h11M4 18h13" /></svg>
        </button>
      </nav>
    );
  }
  const move = (t: DocTab, how: () => (() => void) | null, focus = false) => {
    rowsWillMove('.dn-tab');
    if (focus) keep.current = t.id;
    const back = how();
    if (back) showUndo(`Moved the tab “${t.title}”.`, () => { rowsWillMove('.dn-tab'); back(); });
    else keep.current = '';
  };
  const movable = canEdit && tabs.length > 1;
  const end = () => { setDragged(''); setOver(null); };
  // Before the tab the pointer is over, or after it, by the half of it the pointer is in.
  const before = (o: { id: string; after: boolean }) => (o.after ? tabs[tabs.findIndex((x) => x.id === o.id) + 1]?.id ?? null : o.id);
  const stays = (o: { id: string; after: boolean }) => { const b = before(o); return b === dragged || b === (tabs[tabs.findIndex((x) => x.id === dragged) + 1]?.id ?? null); };
  const menu = (t: DocTab): MenuItem[] => {
    const i = tabs.findIndex((x) => x.id === t.id);
    return [
      { label: 'Rename', icon: 'rename', onClick: () => setRenaming(t.id) },
      { label: 'Duplicate', icon: 'duplicate', onClick: () => onTab(duplicateTab(doc, t.id)) },
      { label: 'Move up', icon: 'moveUp', hint: hintOf('moveUp'), disabled: i <= 0, onClick: () => move(t, () => moveTab(doc, t.id, -1)) },
      { label: 'Move down', icon: 'moveDown', hint: hintOf('moveDown'), disabled: i >= tabs.length - 1, onClick: () => move(t, () => moveTab(doc, t.id, 1)) },
      'sep',
      { label: 'Delete', icon: 'trash', danger: true, disabled: tabs.length < 2, onClick: () => onDelete(t) },
    ];
  };
  return (
    <nav className="dn" aria-label="Tabs and outline">
      <div className="dn-top">
        <button type="button" className="dn-close" onClick={() => onCollapse(true)} aria-label="Hide tabs and outline" data-tip="Hide tabs and outline">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
      </div>
      <div className="dn-head">
        <span>Document tabs</span>
        {canEdit && (
          <button type="button" className="dn-add" aria-label="Add a tab" data-tip="Add a tab" onClick={onNew}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        )}
      </div>
      <ul className="dn-tabs" onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }}>
        {tabs.map((t) => (
          <li key={t.id} className={'dn-tab' + (t.id === current ? ' on' : '') + (dragged === t.id ? ' dragging' : '') + (dragged && over?.id === t.id && !stays(over) ? (over.after ? ' drop-after' : ' drop-before') : '')} data-menu-row
            onKeyDown={(e) => { const by = pressed(e.nativeEvent, 'moveUp') ? -1 : pressed(e.nativeEvent, 'moveDown') ? 1 : 0; if (!movable || !by || renaming === t.id) return; e.preventDefault(); move(t, () => moveTab(doc, t.id, by), true); }}
            onDragOver={(e) => { if (!dragged) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; const r = e.currentTarget.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2; if (over?.id !== t.id || over.after !== after) setOver({ id: t.id, after }); }}
            onDrop={(e) => { if (!dragged) return; e.preventDefault(); const it = tabs.find((x) => x.id === dragged); if (it && over) move(it, () => placeTab(doc, it.id, before(over))); end(); }}>
            {renaming === t.id ? (
              <input
                ref={input}
                className="dn-rename"
                defaultValue={t.title}
                aria-label="Tab name"
                maxLength={80}
                onBlur={(e) => { if (!dropped.current && e.target.value.trim() !== t.title) renameTab(doc, t.id, e.target.value); dropped.current = false; setRenaming(''); }}
                onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); onWrite(); } if (e.key === 'Escape') { e.preventDefault(); dropped.current = true; setRenaming(''); onWrite(); } }}
              />
            ) : (
              <button type="button" ref={(el) => { if (el) button.current.set(t.id, el); else button.current.delete(t.id); }} className="dn-tab-btn" aria-current={t.id === current ? 'page' : undefined}
                onClick={() => onTab(t.id)} onDoubleClick={() => canEdit && setRenaming(t.id)}
                draggable={movable} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-doc-tab', t.id); setDragged(t.id); }} onDragEnd={end}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><rect x="4.5" y="3.5" width="15" height="17" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>
                <span>{t.title}</span>
              </button>
            )}
            {canEdit && renaming !== t.id && (
              <button type="button" ref={moreRef(() => menu(t))} className="dn-more" aria-label={`More for ${t.title}`} onClick={(e) => openMore(e.currentTarget, menu(t))}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5.5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="18.5" r="1.6" /></svg>
              </button>
            )}
            {t.id === current && (
              heads.length ? (
                <ul className="dn-outline" aria-label={`Headings in ${t.title}`}>
                  {heads.map((h, i) => (
                    <li key={i}>
                      <button type="button" className={'dn-h l' + Math.min(3, h.level)} onClick={() => onHeading(i)}>{h.num && <span className="dn-num">{h.num}</span>}{h.text || 'Untitled heading'}</button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="dn-empty">No headings yet. Add one to this tab to see it here.</p>
              )
            )}
            {t.id === current && bookmarks.length > 0 && (
              <ul className="dn-outline dn-bms" aria-label="Bookmarks">
                {bookmarks.map((b) => (
                  <li key={b.id}><button type="button" className="dn-h dn-bm" onClick={() => onBookmark?.(b.id)}><svg width="10" height="12" viewBox="0 0 20 24" fill="currentColor" aria-hidden="true"><path d="M3 2h14v20l-7-5-7 5z" /></svg> {b.label || 'Bookmark'}</button></li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

// In a document inside a lesson (and for learners): the tabs as a row above the text, only when
// there is more than one.
export function DocTabStrip({ tabs, current, onTab }: { tabs: DocTab[]; current: string; onTab: (id: string) => void }) {
  if (tabs.length < 2) return null;
  return (
    <div className="dn-strip" role="tablist" aria-label="Document tabs">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === current} className={t.id === current ? 'on' : ''} onClick={() => onTab(t.id)}>
          {t.title}
        </button>
      ))}
    </div>
  );
}
