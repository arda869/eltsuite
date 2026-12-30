import { keyLabel } from '../lib/keys';
import { PlusIcon } from './Timeline';
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { SFX } from '../lib/mix';
import { findEffects, usedLately } from '../lib/effectSearch';
import type { MySfx } from '../lib/sfxAudio';

// The sounds a teacher can add, in one list for every editor: type to find one, the arrows to move, Enter to add it
// at the playhead and Shift Enter to hear it. more: another group of sounds, and chips: a row under the search box.
export type EffectItem = { k: string; label: string; dur: number };
type Group = { name: string; items: EffectItem[] };
const LATELY = 'll.sfxLately';
export const lately = (): string[] => { try { const v = JSON.parse(localStorage.getItem(LATELY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
const BUILT_IN: Group[] = [...new Set(SFX.map((s) => s.group))].map((name) => ({ name, items: SFX.filter((s) => s.group === name) }));
const length = (s: number) => (s < 1 ? `${s.toFixed(1)} s` : `${Math.round(s)} s`);

/** Every sound there is, in its groups, or the ones that match what was typed. The phone's list has the same. */
export function effectGroups(q: string, mine: MySfx[], more: Group[], recent: string[]): Group[] {
  const own = (everyone: boolean) => mine.filter((s) => !!s.everyone === everyone).map((s) => ({ k: 'u:' + s.id, label: s.label, dur: s.dur }));
  const all = [{ name: 'Your sounds', items: own(false) }, { name: 'More sounds', items: own(true) }, ...more, ...BUILT_IN];
  const each = all.flatMap((g) => g.items);
  if (q.trim()) return [{ name: 'Found', items: findEffects(each, q) }].filter((g) => g.items.length);
  const used = recent.flatMap((k) => each.find((x) => x.k === k) ?? []);
  return [{ name: 'Used lately', items: used }, ...all].filter((g) => g.items.length);
}
/** It goes in Used lately. */
export const justUsed = (k: string) => { try { localStorage.setItem(LATELY, JSON.stringify(usedLately(lately(), k))); } catch { /* fine */ } };
export function EffectMenu({ onAdd, onHear, mine = [], more = [], chips }: { onAdd: (k: string) => void; onHear: (k: string) => void; mine?: MySfx[]; more?: Group[]; chips?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const [place, setPlace] = useState<CSSProperties>({ left: 0 });
  const opener = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null);
  const id = useId();
  // On the side of the button with more room, never over the bars at the top nor outside the window. Its list scrolls.
  const put = () => {
    const r = opener.current!.getBoundingClientRect(), left = Math.max(8, Math.min(r.left, window.innerWidth - 488)), end = window.innerHeight - 8;
    const start = Math.max(0, opener.current!.closest('.sx')?.querySelector('.daw-transport')?.getBoundingClientRect().bottom ?? 0) + 8;
    const above = r.top - 6 - start, below = end - r.bottom - 6, room = Math.max(above, below);
    // In a very low window neither side is enough for the list, so it takes the whole height under the bars.
    if (room < 240) setPlace({ left, top: start, maxHeight: end - start });
    else setPlace(above > below ? { left, bottom: window.innerHeight - r.top + 6, maxHeight: Math.min(440, room) } : { left, top: r.bottom + 6, maxHeight: Math.min(440, room) });
  };
  const show = () => {
    put();
    setQ('');
    setAt(0);
    setRecent(lately());
    setOpen(true);
  };
  const close = (back = true) => { setOpen(false); if (back) opener.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    field.current?.focus();
    const away = (e: MouseEvent) => !opener.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', away);
    window.addEventListener('resize', put);
    return () => { document.removeEventListener('mousedown', away); window.removeEventListener('resize', put); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo<Group[]>(() => effectGroups(q, mine, more, recent), [q, mine, more, recent]);
  const rows = groups.flatMap((g) => g.items.map((x) => ({ x, key: g.name + '|' + x.k })));
  const now = rows[Math.min(at, rows.length - 1)];
  const rowId = (key: string) => `${id}-${key.replace(/[^a-z0-9]/gi, '_')}`;
  useEffect(() => { if (open && now) document.getElementById(rowId(now.key))?.scrollIntoView({ block: 'nearest' }); }, [at, q, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = (k: string) => {
    justUsed(k);
    onAdd(k);
    close();
  };
  const key = (e: KeyboardEvent) => {
    const go = (n: number) => { e.preventDefault(); setAt((Math.min(at, rows.length - 1) + n + rows.length) % Math.max(1, rows.length)); };
    if (e.key === 'ArrowDown') go(1);
    else if (e.key === 'ArrowUp') go(-1);
    else if (e.key === 'Enter' && now) { e.preventDefault(); if (e.shiftKey) onHear(now.x.k); else add(now.x.k); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') { e.preventDefault(); close(); }
    else return;
    e.stopPropagation();
  };
  return (
    <span className="sx-sfxmenu" onClick={(e) => e.stopPropagation()}>
      <button ref={opener} type="button" className="sx-addto" aria-label="Add a sound effect" data-tip="Add a sound effect" onClick={() => (open ? close() : show())} aria-haspopup="listbox" aria-expanded={open}><PlusIcon /></button>
      {open && createPortal(
        <div ref={pop} className="sx-sfxpop" style={place} onMouseDown={(e) => { e.stopPropagation(); if (e.target !== field.current) e.preventDefault(); }}>
          <input ref={field} className="sx-sfxfind" type="text" value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={key} placeholder="Search the sounds" role="combobox" aria-label="Search the sounds" aria-expanded={rows.length > 0} aria-controls={id} aria-autocomplete="list" aria-activedescendant={now ? rowId(now.key) : undefined} autoComplete="off" />
          {chips}
          {rows.length > 0 ? (
            // The play buttons can’t sit inside the options, so the list names its groups and options instead of holding them.
            <div className={'sx-sfxlist' + (q.trim() ? ' found' : '')} tabIndex={0} aria-label="Sound effects" role="region">
              <div id={id} role="listbox" aria-label="Sound effects">
                {groups.map((g) => <div key={g.name} role="group" aria-label={g.name} aria-owns={g.items.map((x) => rowId(g.name + '|' + x.k)).join(' ')} />)}
              </div>
              {groups.map((g) => (
                <div key={g.name} className="sx-sfxg">
                  <span className="sx-sfxh">{g.name}</span>
                  {g.items.map((x) => {
                    const k = g.name + '|' + x.k, on = now?.key === k;
                    return (
                      <div key={k} className={'sx-sfxrow' + (on ? ' on' : '')} onMouseMove={() => !on && setAt(rows.findIndex((r) => r.key === k))}>
                        <button type="button" tabIndex={-1} className="sx-hear" onClick={() => onHear(x.k)} aria-label={`Hear ${x.label}`}>
                          <svg width="10" height="10" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor" /></svg>
                        </button>
                        <div id={rowId(k)} role="option" aria-selected={on} className="sx-pick" onClick={() => add(x.k)}>
                          {x.label}
                          <span className="hint">{length(x.dur)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : <p className="sx-sfxnone" role="status">No sounds match “{q.trim()}”. Try another word, or choose Add, then Sounds from this device.</p>}
          <p className="sx-sfxkeys" aria-hidden="true"><kbd>↑ ↓</kbd> Move <kbd>Enter</kbd> Add at the playhead <kbd>{keyLabel('Shift+Enter')}</kbd> Hear it</p>
        </div>,
        document.body,
      )}
    </span>
  );
}
