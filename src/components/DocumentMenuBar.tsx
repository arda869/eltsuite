import { KindTile } from './LessonModeSwitch';
import { KIND_LABEL, type KindKey } from '../lib/itemKind';
import { UiIcon } from './UiIcon';
import { CommandIcon, commandKey, hasCommandIcon } from './CommandIcons';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useDismiss } from '../lib/useDismiss';
import { useMenuKeys } from './menuKeys';
import { MenuSearch } from './MenuSearch';
import { openMenuAt, type MenuItem } from './ContextMenu';
import { openShortcuts } from './Shortcuts';
import { command } from '../lib/editorCommands';
import { comboOf, hintOf, type ShortcutId } from '../lib/shortcuts';
import { keysOf } from '../lib/shortcutTable';
import { isMac } from '../lib/keys';
import type { Editor } from '@tiptap/core';
import { holdSelection } from '../editor/holdSelection';
import '../collab/narrow.css';
// One list of commands drives the menus, their keyboard shortcuts and Search the menus:
// `keys` are other words that find a command, and `shortcut` names one (lib/shortcutTable.ts) that the menu bar
// itself runs the command on, checking `disabled` at that moment, as clicking it would.
// note: a line under the label that says what the row does.
// drawn: an icon of the row's own, in place of a named one.
// tone: the row's icon sits on its own colour and stays there, so a setting that is on is ticked on the right.
export type DocumentMenuCommand = { label: string; run: () => void; disabled?: boolean; checked?: boolean; hint?: string; icon?: string; drawn?: ReactNode; tone?: string; danger?: boolean; keys?: string[]; shortcut?: ShortcutId; note?: string };
// A sub-menu: opens to the side on hover, click or →, and closes with ← or Escape.
// panel: what the sub-menu shows in place of its rows, where there is room for it (the table size picker).
export type DocumentSubmenu = { label: string; icon?: string; items: DocumentMenuItem[]; disabled?: boolean; panel?: (close: () => void) => ReactNode };
export type DocumentMenuItem = DocumentMenuCommand | DocumentSubmenu | 'sep';
export const isSubmenu = (item: DocumentMenuItem): item is DocumentSubmenu => item !== 'sep' && 'items' in item;
// Every command in a menu, sub-menus opened out, with where it sits ("Format › Text").
export function flatCommands(menus: { label: string; items: DocumentMenuItem[] }[]): { path: string; item: DocumentMenuCommand }[] {
  const out: { path: string; item: DocumentMenuCommand }[] = [];
  const walk = (items: DocumentMenuItem[], path: string) => { for (const item of items) { if (item === 'sep') continue; if (isSubmenu(item)) walk(item.items, `${path} › ${item.label}`); else out.push({ path, item }); } };
  for (const m of menus) walk(m.items, m.label);
  return out;
}
const Chevron = () => <svg className="ctx-sub-chev" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>;
// One icon for each row: a tick for a setting that is on, else the command's own drawn icon.
export function ItemIcon({ item }: { item: DocumentMenuCommand | DocumentSubmenu }) {
  const checked = 'checked' in item ? item.checked : undefined;
  if ('drawn' in item && item.drawn) return <>{item.drawn}</>;
  if ('tone' in item && item.tone && item.icon) return item.tone in KIND_LABEL ? <KindTile kind={item.tone as KindKey} size="sm" /> : <UiIcon name={item.icon} size={18} />;
  if (checked !== undefined) return <CommandIcon label={item.label} checked={checked} />;
  if (item.icon && hasCommandIcon(item.icon)) return <CommandIcon label={item.label} icon={item.icon} />;
  if (commandKnown(item.label)) return <CommandIcon label={item.label} />;
  return item.icon ? <UiIcon name={item.icon} size={16} /> : null;
}
// Commands with an icon of their own in CommandIcons; anything else keeps the icon it asks for.
const commandKnown = (label: string) => !!commandKey(label) && CommandIcon({ label }) !== null;
// A command's shortcut as people read it: its own hint, or the shortcut the menu bar runs.
// Rows that come and go can leave a separator at an end or two together: one line, only between rows.
const tidy = (items: DocumentMenuItem[]) => items.filter((i, n, all) => i !== 'sep' || (n > 0 && n < all.length - 1 && all[n - 1] !== 'sep' && all.slice(n + 1).some((x) => x !== 'sep')));
const withHints = (items: DocumentMenuItem[]): DocumentMenuItem[] => tidy(items).map((i) => (i === 'sep' ? i : isSubmenu(i) ? { ...i, items: withHints(i.items) } : i.shortcut && !i.hint ? { ...i, hint: hintOf(i.shortcut) } : i));
const MENU_ICONS: Record<string, string> = { File: 'pageSetup', Edit: 'cut', View: 'pages', Insert: 'insert', Format: 'text', Language: 'ipa', Tools: 'wordCount', Table: 'table' };
/** Rows as a sheet, a level at a time with the way back, from the button that opens them. */
export const openRows = (el: HTMLElement, items: DocumentMenuItem[], back?: { label: string; go: () => void }) => openMenuAt(el, [
  ...(back ? [{ label: back.label, icon: 'back', onClick: back.go } as MenuItem, 'sep' as const] : []),
  ...items.map((item) => row(el, item, () => openRows(el, items, back))),
], undefined, back?.go);
const row = (el: HTMLElement, item: DocumentMenuItem, again: () => void): MenuItem => item === 'sep' ? 'sep' : isSubmenu(item)
  ? { label: item.label, drawn: <ItemIcon item={item} />, disabled: item.disabled, onClick: () => openRows(el, tidy(item.items), { label: 'Back', go: again }) }
  : { label: item.label, ...(item.tone ? { icon: item.icon, tone: item.tone } : { drawn: <ItemIcon item={item} /> }), checked: item.checked, danger: item.danger, disabled: item.disabled, onClick: item.run };
export function DocumentMenuBar({ menus: raw, editor, className = '', label = 'Document menus', oneButton = false, first = [], short }: { /** On a phone: the rows used most, by the start of their names. They come first; every menu is under More. */ short?: string[]; oneButton?: boolean; /** On a phone: what its bar has no room for, above the menus. */ first?: DocumentMenuItem[]; menus: { label: string; items: DocumentMenuItem[] }[]; editor?: Editor | null; className?: string; label?: string }) {
  // At the end of Tools (View or Edit where there is no Tools): search every command by name, and the keyboard shortcuts.
  const [search, setSearch] = useState(false);
  const home = ['Tools', 'View', 'Edit'].find((l) => raw.some((m) => m.label === l)) ?? raw.at(-1)?.label;
  const menus = raw.map((m) => ({ ...m, items: withHints(m.label !== home ? m.items : [...m.items, 'sep',
    command('searchMenus', () => setSearch(true)),
    ...(oneButton ? [] : [command('keyboardShortcuts', () => openShortcuts())]),
  ]) }));
  const live = useRef(menus);
  live.current = menus;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const combo = e.defaultPrevented ? '' : comboOf(e);
      if (!combo) return;
      // The commands' own shortcuts, from the same list as the menus.
      for (const { item } of flatCommands(live.current)) {
        if (!item.shortcut || !keysOf(item.shortcut, isMac).includes(combo)) continue;
        e.preventDefault();
        if (!item.disabled) item.run();
        return;
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const [active, setActive] = useState<number | null>(null);
  const [sub, setSub] = useState<SubAt | null>(null);
  useEffect(() => setSub(null), [active]);
  const root = useDismiss<HTMLDivElement>(active !== null, () => setActive(null));
  const [headerHeight,setHeaderHeight]=useState<number|null>(null);
  useLayoutEffect(()=>{
    const menuBar=root.current;
    const header=menuBar?.closest('.dp')?.querySelector('.dp-bar');
    const documentShell=menuBar?.closest<HTMLElement>('.cd')??menuBar?.closest('.dp')?.querySelector<HTMLElement>('.cd')??null;
    if(!menuBar||!header||!documentShell)return;
    // In the top bar itself (under the document's name): the toolbar sits right under the bar.
    const inBar=header.contains(menuBar);
    const measure=()=>{
      const height=header.getBoundingClientRect().height;
      if(!inBar)setHeaderHeight(height);
      documentShell.style.setProperty('--cd-menu-bottom',`${inBar?height:height+menuBar.offsetHeight}px`);
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(header);
    observer.observe(menuBar);
    window.addEventListener('resize',measure);
    return()=>{observer.disconnect();window.removeEventListener('resize',measure);documentShell.style.removeProperty('--cd-menu-bottom');};
  },[]);
  const menu = useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const id = useId();
  useMenuKeys(menu, active === null ? null : active + 1, () => setActive(null), true);
  useLayoutEffect(() => {
    const popup = menu.current;
    const anchor = popup?.parentElement;
    const trigger = anchor?.querySelector<HTMLElement>('.document-menu-trigger');
    if (!popup || !anchor || !trigger || active === null) return;
    const button = trigger.getBoundingClientRect();
    const parent = anchor.getBoundingClientRect();
    const width = popup.offsetWidth;
    const below = window.innerHeight - button.bottom - 12;
    const above = button.top - 12;
    const up = below < 140 && above > below;
    const maxHeight = Math.max(80, up ? above : below);
    setMenuPosition({
      left: Math.max(8, Math.min(button.left, window.innerWidth - width - 8)) - parent.left,
      top: up ? -Math.min(popup.scrollHeight, maxHeight) - 4 : button.height + 4,
      maxHeight,
    });
  }, [active]);
  // While a menu is open, the text it will act on stays highlighted.
  const open = active !== null;
  useEffect(() => (open && editor ? holdSelection(editor) : undefined), [open, editor]);
  // On a phone: one Menu button. Each menu opens in the action sheet, a level at a time, with the way back.
  if (oneButton) {
    const all = (el: HTMLElement) => openMenuAt(el, [
      ...tidy(first).map((item) => row(el, item, () => all(el))), ...(first.length ? ['sep' as const] : []),
      ...menus.map((m): MenuItem => ({ label: m.label, onClick: () => openRows(el, m.items, { label: 'All menus', go: () => all(el) }) })),
    ]);
    // The short menu: search, the rows used most, then every menu.
    const flat = menus.flatMap((m) => m.items), few = (el: HTMLElement) => openMenuAt(el, [
      row(el, command('searchMenus', () => setSearch(true)), () => few(el)), 'sep' as const,
      ...tidy([...first, 'sep', ...short!.flatMap((s) => flat.find((i) => i !== 'sep' && i.label.startsWith(s)) ?? [])]).map((item) => row(el, item, () => few(el))),
      'sep' as const, { label: 'More', icon: 'more', onClick: () => more(el) },
    ]);
    const more = (el: HTMLElement) => openMenuAt(el, [
      { label: 'Back', icon: 'back', onClick: () => few(el) }, 'sep' as const,
      ...menus.map((m): MenuItem => ({ label: m.label, drawn: <CommandIcon label={m.label} icon={MENU_ICONS[m.label] ?? 'text'} />, onClick: () => openRows(el, m.items, { label: 'All menus', go: () => more(el) }) })),
    ], undefined, () => few(el));
    return <div className={'document-menubar is-one' + (className ? ' ' + className : '')} ref={root}>
      <button type="button" className="btn document-menu-one" aria-label="Menu" aria-haspopup="menu" onMouseDown={(e) => e.preventDefault()} onClick={(e) => {
        // The keyboard on the screen would cover the sheet. The place in the text is kept.
        editor?.commands.blur();
        (short ? few : all)(e.currentTarget);
      }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.2" /></svg><span>Menu</span></button>
      {search && <MenuSearch menus={menus} onClose={() => setSearch(false)} />}
    </div>;
  }
  const next = (i: number) => (i + menus.length) % menus.length;
  return <div className={'document-menubar' + (className ? ' ' + className : '')} style={headerHeight === null ? undefined : { top: headerHeight }} role="menubar" aria-label={label} ref={root} onKeyDown={(e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const buttons = [...root.current!.querySelectorAll<HTMLButtonElement>('.document-menu-trigger')];
      const from = active ?? buttons.indexOf(document.activeElement as HTMLButtonElement);
      const i = next(from + (e.key === 'ArrowRight' ? 1 : -1));
      buttons[i]?.focus();
      if (active !== null) setActive(i);
    }
  }}>
    {menus.map((m, i) => <span className="document-menu" key={m.label}>
      <button type="button" className={'document-menu-trigger' + (active === i ? ' on' : '')} role="menuitem" aria-haspopup="menu" aria-expanded={active === i} aria-controls={active === i ? id : undefined} onMouseDown={(e) => e.preventDefault()} onMouseMove={(e) => { if (active !== null && active !== i && (e.movementX || e.movementY)) setActive(i); }} onClick={() => setActive(active === i ? null : i)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i); } }}>{m.label}</button>
      {active === i && <div className="ctx-menu document-menu-popup" role="menu" aria-label={m.label} id={id} ref={menu} style={menuPosition ?? { visibility: 'hidden' }} onPointerMove={(e) => {
        const item = (e.target as Element).closest<HTMLButtonElement>('.ctx-item');
        if (item && !item.disabled) item.focus({ preventScroll: true });
        // Moving onto another row closes an open sub-menu that isn't this row's.
        if (item && sub && item !== sub.from && !item.dataset.sub) setSub(null);
        else if (item?.disabled) menu.current?.focus({ preventScroll: true });
      }}>
        <MenuRows items={m.items} close={() => setActive(null)} sub={sub} setSub={setSub} />
      </div>}
      {active === i && sub && <Flyout key={sub.key} at={sub} close={() => setActive(null)} back={() => { sub.from.focus({ preventScroll: true }); setSub(null); }} />}
    </span>)}
    {search && <MenuSearch menus={menus} onClose={() => setSearch(false)} />}
  </div>;
}

export type SubAt = { key: string; items: DocumentMenuItem[]; from: HTMLButtonElement; label: string; panel?: DocumentSubmenu['panel'] };

// The rows of a menu or sub-menu. A sub-menu row opens its flyout on hover, click, → or Enter.
export function MenuRows({ items, close, sub, setSub }: { items: DocumentMenuItem[]; close: () => void; sub: SubAt | null; setSub: (s: SubAt | null) => void }) {
  const hover = useRef<number>();
  useEffect(() => () => window.clearTimeout(hover.current), []);
  return <>{items.map((item, j) => {
    if (item === 'sep') return <span key={j} className="ctx-sep" role="separator" />;
    if (isSubmenu(item)) {
      const key = item.label + j;
      const open = (from: HTMLButtonElement) => setSub({ key, items: item.items, from, label: item.label, panel: item.panel });
      return <button key={j} type="button" role="menuitem" aria-haspopup="menu" aria-expanded={sub?.key === key} data-sub="1" className={'ctx-item ctx-sub' + (sub?.key === key ? ' open' : '')} disabled={item.disabled}
        onMouseDown={(e) => e.preventDefault()} onClick={(e) => open(e.currentTarget)}
        onPointerEnter={(e) => { const el = e.currentTarget; window.clearTimeout(hover.current); hover.current = window.setTimeout(() => open(el), 120); }}
        onPointerLeave={() => window.clearTimeout(hover.current)}
        onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); open(e.currentTarget); } }}>
        <span className="ctx-ic"><ItemIcon item={item} /></span><span className="ctx-l">{item.label}</span><Chevron />
      </button>;
    }
    return <button key={j} type="button" role={item.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.checked} aria-label={item.hint ? item.label : undefined} aria-keyshortcuts={item.hint ? item.hint.replace(/Ctrl/g, 'Control') : undefined} className={'ctx-item' + (item.danger ? ' danger' : '')} disabled={item.disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); item.run(); }}><span className="ctx-ic" data-tone={item.tone}><ItemIcon item={item} /></span><span className="ctx-l">{item.label}{item.note && <small className="ctx-note">{item.note}</small>}</span>{item.hint && <span className="ctx-hint">{item.hint}</span>}{item.tone && item.checked && <span className="ctx-tick"><UiIcon name="check" size={16} /></span>}</button>;
  })}</>;
}

// A sub-menu beside its row: to the right, or to the left when there's no room.
export function Flyout({ at, close, back }: { at: SubAt; close: () => void; back: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const [inner, setInner] = useState<SubAt | null>(null);
  // Fixed to the window, so it works the same beside a menu bar's menu or a right-click menu.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const row = at.from.getBoundingClientRect(), w = el.offsetWidth, h = el.scrollHeight;
    // Clear of the whole menu it opens from, not just the row, so neither covers the other.
    const menu = (at.from.closest('[role="menu"]') ?? at.from).getBoundingClientRect();
    const edge = document.documentElement.clientWidth - 8;
    const right = menu.right + 4 + w <= edge;
    const left = right ? menu.right + 4 : menu.left - 4 - w >= 8 ? menu.left - 4 - w : Math.max(8, edge - w);
    const maxHeight = window.innerHeight - 16;
    const top = Math.max(8, Math.min(row.top - 4, window.innerHeight - 8 - Math.min(h, maxHeight)));
    setPos({ left, top, maxHeight });
  }, [at]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const t = window.setTimeout(() => {
      // Opened from the keyboard: the first row takes focus. From the mouse: the row keeps it.
      if (document.activeElement === at.from || el.contains(document.activeElement)) el.querySelector<HTMLElement>('.ctx-item:not([disabled])')?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(t);
  }, [at]);
  return <>
    <div ref={ref} className="ctx-menu document-menu-popup document-submenu" role="menu" aria-label={at.label} tabIndex={-1} style={{ position: 'fixed', ...(pos ?? { visibility: 'hidden', left: 0, top: 0 }) }}
      onPointerMove={(e) => { const item = (e.target as Element).closest<HTMLButtonElement>('.ctx-item'); if (item && !item.disabled) item.focus({ preventScroll: true }); if (item && inner && item !== inner.from && !item.dataset.sub) setInner(null); }}
      onKeyDown={(e) => {
        const rows = [...ref.current!.querySelectorAll<HTMLElement>(':scope > .ctx-item:not([disabled])')];
        const i = rows.indexOf(document.activeElement as HTMLElement);
        const go = (n: number) => { e.preventDefault(); e.stopPropagation(); rows[(n + rows.length) % rows.length]?.focus(); };
        if (e.key === 'ArrowDown') go(i + 1);
        else if (e.key === 'ArrowUp') go(i - 1);
        else if (e.key === 'Home') go(0);
        else if (e.key === 'End') go(-1);
        else if (e.key === 'ArrowLeft' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(); }
        else if (e.key === 'Tab') { e.preventDefault(); close(); }
      }}>
      {at.panel ? at.panel(close) : <MenuRows items={at.items} close={close} sub={inner} setSub={setInner} />}
    </div>
    {inner && <Flyout key={inner.key} at={inner} close={close} back={() => { inner.from.focus({ preventScroll: true }); setInner(null); }} />}
  </>;
}
