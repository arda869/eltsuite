import { PHONE, hasTabs } from '../lib/useMedia';
import { usePullDown, byTouch } from '../lib/touch';
import { pasteThingFrom } from '../things/listen';
import {captureFieldSelection,editFieldClipboard} from '../lib/fieldClipboard';
import { copyText } from '../lib/copyText';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { isMac, keyLabel, keyHint } from '../lib/keys';
import { comboFrom } from '../lib/shortcutTable';
import { wasWord } from '../lib/shortcuts';
import { tell } from '../lib/ask';
import { useMenuKeys } from './menuKeys';
import { useScrollEnds } from '../lib/scrollEnd';
import { useLongPress } from './longPress';
import { buzz } from '../lib/buzz';
import { Chevron } from './Chevron';
import { createPortal } from 'react-dom';
import { UiIcon } from './UiIcon';
import { makeWay } from './UndoToast';
import { noTapThrough, sheetsOpen } from '../lib/leaving';
import { SheetHead, SheetMore } from './phone/PhoneSheet';
import { sheetName } from './sheetName';
import { menuSize, placeAtPointer } from './placeMenu';

import { ClipRow } from './ClipRow';
import { CLIP_ORDER, splitClip } from '../lib/clipCount';
import { clipUsed } from '../lib/clipUses';
import { SpellingRows, spellingAt, type SpellingOffer } from '../spelling/offer';
import './lessonMode.css';
// Right-click menus, the same everywhere: openMenu(event, items) from any onContextMenu.
// <MenuHost/> is mounted once, next to the dialogs.

// icon: a name in UiIcon; drawn: an icon of its own, in its place. checked: a setting that is on (or off) now,
// or one of a set of choices. next: a second list opens in its place (openNext). tone: the icon sits on a tile in this kind's colour (lessonMode.css).
export type MenuItem = { label: string; icon?: string; drawn?: ReactNode; /** At the end of its row, and heard after its name. */ about?: ReactNode; /** A long list: on a computer a second column starts at this group. */ column?: boolean; checked?: boolean; tone?: string; onClick: () => void; danger?: boolean; disabled?: boolean; hint?: string; /** The hint is why it can’t be chosen now, or where it can be used: a phone shows it too, under the name. */ why?: boolean; group?: string; next?: boolean; letter?: string; /** One of the buttons a row shows when a finger moves it to the left (components/phone/RowSwipe): its short word. */ swipe?: string } | 'sep'; // letter: its key in a list that G or N opens (openLetters). group: a small heading above this item, for the ones that belong together
type Open = { x: number; y: number; items: MenuItem[]; kbd?: boolean; anchorTop?: number; sheet?: boolean; spelling?: SpellingOffer | null; onClose?: () => void; title?: string; /** What the sheet is about: its name on a phone. */ of?: string; /** The page it opens in: the lesson pane can be in a window of its own (LivePopout.ts). */ page?: Document; /** A second list on a phone: what Back opens again. */ back?: () => void } | null;
// On phones a menu is a sheet like every other (phone/PhoneSheet.tsx): its name and Close at the top, and big rows.
const phoneSheet = () => typeof window !== 'undefined' && window.matchMedia(PHONE).matches;

let setter: ((o: Open) => void) | null = null;

// A row's ••• and a right-click on the row are one menu. The button keeps its list here (moreRef), the row says
// data-menu-row, and the page-wide menu below shows the button's own list where the pointer is.
const MORE = new WeakMap<Element, (button: HTMLElement) => MenuItem[]>();
export const moreRef = (items: (button: HTMLElement) => MenuItem[]) => (el: HTMLElement | null) => { if (el) { el.dataset.more = ''; MORE.set(el, items); } };
export function rowMenu(t: HTMLElement): { button: HTMLElement; items: MenuItem[] } | null {
  const row = t.closest<HTMLElement>('[data-menu-row]');
  const button = row && [...row.querySelectorAll<HTMLButtonElement>('[data-more]')].find((b) => b.closest('[data-menu-row]') === row && !b.disabled);
  return button ? { button, items: MORE.get(button)!(button) } : null;
}
// A second list (“Copy…”) of a menu opened with the right button comes where the first one was.
let pointed: { button: HTMLElement; x: number; y: number } | null = null;

/** A second list of a menu, in its place. On a phone, Back and the arrow at its top open the first one again. */
export function openSecond(el: HTMLElement, items: MenuItem[], onClose?: () => void) {
  const before = last;
  openMenuAt(el, items, onClose, phoneSheet() && before.items.length ? () => setter?.(before) : undefined);
}

// Pressing the ••• itself.
export function openMore(el: HTMLElement, items: MenuItem[], onClose?: () => void) { pointed = null; openMenuAt(el, items, onClose); }

// What “Print” in the page-wide menu does here. A page that is itself something to print gives its own way;
// one with nothing to print (teaching live, a learner's lesson) gives null and has no such row.
const PRINTS: { run: (() => void) | null }[] = [];
export function usePagePrint(run: (() => void) | null, on = true) {
  const own = useRef<{ run: (() => void) | null }>({ run });
  own.current.run = run;
  useEffect(() => {
    if (!on) return;
    const mine = own.current;
    PRINTS.push(mine);
    return () => void PRINTS.splice(PRINTS.indexOf(mine), 1);
  }, [on]);
}
/** What Ctrl+P does here: the page's own way to print, or nothing, and then the browser prints. */
export const pagePrint = () => PRINTS.find((p) => p.run)?.run ?? null;

/** The list that G or N opens, near the top of the page: a letter chooses at once, and the arrows and Enter as in every menu. */
export function openLetters(title: string, items: Exclude<MenuItem, 'sep'>[]) {
  setter?.({ x: Math.max(10, window.innerWidth / 2 - 130), y: Math.round(window.innerHeight * 0.16), anchorTop: 0, items, kbd: true, sheet: phoneSheet(), title });
}

// The second list of a menu (“New ›”): it comes where the first one was.
let last: NonNullable<Open> = { x: 0, y: 0, items: [] };
// The row just chosen, while it does its work: a list it opens in this one's place has its name.
let chose = '';
const nameOf = (el: Element | null) => (phoneSheet() ? chose || sheetName(el) : undefined);
export const openNext = (items: MenuItem[]) => { const { x, y, anchorTop, page } = last, before = last; setter?.({ x, y, anchorTop, page, items, sheet: phoneSheet(), of: chose, back: () => setter?.(before) }); };

// spelling: the words offered for a word underlined in red (spellingAt), above the rest.
const pageOf = (t: EventTarget | null) => (t as Node | null)?.ownerDocument ?? undefined;
export function openMenu(e: React.MouseEvent | MouseEvent, items: MenuItem[], spelling: SpellingOffer | null = null) {
  const list = items.filter((it, i, a) => it !== 'sep' || (i > 0 && i < a.length - 1 && a[i - 1] !== 'sep'));
  if (!list.length || !setter) return;
  e.preventDefault();
  e.stopPropagation();
  pointed = null;
  if (e.type === 'contextmenu') buzz('tick'); // held with a finger: a computer has nothing that vibrates
  setter({ x: e.clientX, y: e.clientY, items: list, spelling, sheet: phoneSheet(), of: nameOf(e.target as Element), page: pageOf(e.target) });
}

// For a button that opens the same menu (the "…" on a card): opens under the button. onClose runs
// when it closes, so the button can turn its chevron back. back: this is a second list, and a phone's Back goes to the first.
export function openMenuAt(el: HTMLElement, items: MenuItem[], onClose?: () => void, back?: () => void) {
  if (pointed?.button === el) { const { x, y } = pointed; return void setter?.({ x, y, items, sheet: phoneSheet(), of: nameOf(el), onClose, back }); }
  const r = el.getBoundingClientRect();
  // Opened from the keyboard (the button has focus): the first item gets it.
  setter?.({ x: r.left, y: r.bottom + 4, anchorTop: r.top, items, kbd: el.ownerDocument.activeElement === el && !phoneSheet(), sheet: phoneSheet(), of: nameOf(el), onClose, back, page: el.ownerDocument });
}

// A long menu on a phone ends inside a row: a row that is cut says that there is more.
function cutARow(menu: HTMLElement) {
  menu.style.maxHeight = '';
  if (menu.scrollHeight - menu.clientHeight < 1) return;
  const end = menu.clientHeight, row = [...menu.querySelectorAll<HTMLElement>('.ctx-item')].filter((r) => r.offsetTop + r.offsetHeight * .7 <= end).at(-1);
  if (row) menu.style.maxHeight = `${menu.offsetHeight - (end - row.offsetTop - row.offsetHeight * .7)}px`;
}

// The words selected on the page, when the click is on them (or the menu key was pressed): never words elsewhere.
function selectedAt(e: MouseEvent): string {
  const s = window.getSelection(), text = s?.toString() ?? '';
  if (!text || !s!.rangeCount) return '';
  if ((e as PointerEvent).pointerType === '') return text;
  return [...s!.getRangeAt(0).getClientRects()].some((r) => e.clientX >= r.left - 4 && e.clientX <= r.right + 4 && e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4) ? text : '';
}

export function MenuHost() {
  const [open, setOpen] = useState<Open>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useMenuKeys(ref, open, () => setOpen(null), !!open?.kbd, () => (open?.back ? open.back() : setOpen(null)));
  usePullDown(ref, () => setOpen(null), !!open?.sheet);
  useLongPress();
  useScrollEnds();
  useEffect(() => { if (open?.sheet) makeWay(); }, [open]);
  // A second quick tap on a row isn't for what the sheet covered.
  const sheet = !!open?.sheet;
  useEffect(() => { if (!sheet) return; const below = sheetsOpen(); return () => noTapThrough(below); }, [sheet]);
  useEffect(() => {
    const done = open?.onClose;
    return done ? () => done() : undefined;
  }, [open]);
  useLayoutEffect(() => {
    setter = setOpen;
    // Never the browser's menu: anywhere the app has no menu of its own, this one.
    const fallback = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      const t = e.target as HTMLElement;
      const field = t.closest('input, textarea, [contenteditable=true], .ProseMirror') as HTMLElement | null;
      const link = t.closest('a[href]') as HTMLAnchorElement | null;
      const spelling = field ? spellingAt(e) : null;
      const saved=field?captureFieldSelection(field):null;
      // A phone has its own menu for the words in a box: cut, paste and the rest, beside the words.
      if (field?.matches('input, textarea') && !spelling && byTouch()) return;
      const text = saved?.text ?? selectedAt(e);
      const row = field ? null : rowMenu(t);
      pointed = row ? { button: row.button, x: e.clientX, y: e.clientY } : null;
      const items: MenuItem[] = [];
      const copy = (v: string) => void copyText(v).catch(() => {});
      if (field) {
        items.push(
          { label: 'Cut', icon: 'cut', hint: keyHint('Mod+X'), disabled: !text||!!(field as HTMLInputElement).readOnly||!!(field as HTMLInputElement).disabled, onClick: () => void editFieldClipboard(field,'cut',saved!) },
          { label: 'Copy', icon: 'copyall', hint: keyHint('Mod+C'), disabled: !text, onClick: () => void editFieldClipboard(field,'copy',saved!) },
          { label: 'Paste', icon: 'paste', hint: keyHint('Mod+V'), onClick: () => void pasteThingFrom(field).catch(() => false).then((taken) => taken || (navigator.clipboard?.readText ? navigator.clipboard.readText() : Promise.reject()).then((v) => (field.focus(), document.execCommand('insertText', false, v)))).catch(() => (field.focus(), void tell(`Your browser doesn’t let menus paste. Press ${keyLabel('Mod+V')} instead.`))) },
          'sep',
          { label: 'Select all', icon: 'selectAll', hint: keyHint('Mod+A'), onClick: () => (field.focus(), document.execCommand('selectAll')) },
        );
      } else if (text) items.push({ label: 'Copy', icon: 'copyall', hint: keyHint('Mod+C'), onClick: () => copy(text) });
      // Held with a finger, a row's menu is the row's: a browser has its own way to open a link elsewhere.
      // Words held with a finger are for the phone itself: it selects them, and has its own Copy and Paste.
      if (phoneSheet() && byTouch() && !row && !link && !spelling) return;
      if (link && !(row && byTouch())) items.push(...(items.length ? (['sep'] as MenuItem[]) : []), ...(hasTabs() ? [{ label: 'Open in a new tab', icon: 'open', onClick: () => window.open(link.href, '_blank', 'noopener') } as MenuItem] : []), { label: 'Copy the link', icon: 'link', onClick: () => copy(link.href) });
      if (row) items.push(...(items.length ? (['sep'] as MenuItem[]) : []), ...row.items);
      const print = PRINTS.find((p) => p.run) ?? PRINTS[0];
      if (!items.length)
        items.push(
          ...(document.querySelector('.sp-launch, .sp-pill') ? [{ label: 'Search ELT Suite', icon: 'search', hint: keyHint('Mod+K'), onClick: () => window.dispatchEvent(new CustomEvent('elt-open-search', { detail: '' })) } as MenuItem, 'sep' as MenuItem] : []),
          ...(!print ? [{ label: 'Print this page', icon: 'print', hint: keyHint('Mod+P'), onClick: () => window.print() } as MenuItem] : print.run ? [{ label: 'Print…', icon: 'print', onClick: print.run } as MenuItem] : []),
          'sep',
          { label: 'Copy the link to this page', icon: 'link', onClick: () => copy(window.location.href) },
        );
      while (items[0] === 'sep') items.shift();
      e.preventDefault();
      buzz('tick');
      setOpen({ x: e.clientX, y: e.clientY, items, spelling, sheet: phoneSheet(), of: nameOf(row?.button ?? t) });
    };
    document.addEventListener('contextmenu', fallback);
    return () => (document.removeEventListener('contextmenu', fallback), void (setter = null));
  }, []);
  useLayoutEffect(() => {
    if (!open || !ref.current) return setPos(null);
    const view = open.page?.defaultView ?? window;
    if (open.sheet) { cutARow(ref.current); return setPos({ left: 0, top: 0 }); }
    const r = menuSize(ref.current);
    // Right-click: 4 px from the pointer, flipping only at the window's edge.
    if (open.anchorTop === undefined) return setPos(placeAtPointer(open, r, { w: view.innerWidth, h: view.innerHeight }));
    // Leave a little room for subpixel rounding on short phone viewports.
    const inset = 10;
    const below = view.innerHeight - open.y - inset;
    const above = (open.anchorTop ?? open.y) - inset;
    const top = r.height > below && above > below ? (open.anchorTop ?? open.y) - r.height - 4 : open.y;
    setPos({ left: Math.max(inset, Math.min(open.x, view.document.documentElement.clientWidth - r.width - inset)), top: Math.max(inset, Math.min(top, view.innerHeight - r.height - inset)) });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const view = open.page?.defaultView ?? window;
    const close = (e: Event) => {
      if (e.type === 'keydown' && (e as KeyboardEvent).key !== 'Escape') return;
      if ((e.type === 'mousedown' || e.type === 'pointerdown' || e.type === 'touchmove' || e.type === 'wheel') && ref.current?.contains(e.target as Node)) return;
      if (e.type === 'resize' && open.sheet) return;
      setOpen(null);
    };
    view.addEventListener('mousedown', close, true);
    view.addEventListener('pointerdown', close, true);
    view.addEventListener('keydown', close);
    view.addEventListener('blur', close);
    view.addEventListener('resize', close);
    view.addEventListener('wheel', close, true);
    view.addEventListener('touchmove', close, true);
    return () => {
      view.removeEventListener('mousedown', close, true);
      view.removeEventListener('pointerdown', close, true);
      view.removeEventListener('keydown', close);
      view.removeEventListener('blur', close);
      view.removeEventListener('resize', close);
      view.removeEventListener('wheel', close, true);
      view.removeEventListener('touchmove', close, true);
    };
  }, [open]);
  // In a list that shows letters, a letter chooses. It is read before the menu's own keys, where one jumps to a row.
  // Somebody who began to write with the cursor nowhere goes on: two letters in a row, or one that isn't in the list, are a
  // word. Then the list goes and nothing is made, so a letter is followed a moment later.
  useEffect(() => {
    if (!open?.title) return;
    let soon = 0;
    const word = (e: KeyboardEvent) => { window.clearTimeout(soon); e.stopImmediatePropagation(); wasWord(e); setOpen(null); };
    const key = (e: KeyboardEvent) => {
      const combo = comboFrom(e, isMac), it = open.items.find((x) => x !== 'sep' && !!x.letter && x.letter === combo);
      if (!combo || e.repeat) return;
      if (soon) { if (combo === 'Space' || e.key === ' ') e.preventDefault(); return word(e); }
      if (it && it !== 'sep' && !it.disabled) { e.preventDefault(); e.stopImmediatePropagation(); soon = window.setTimeout(() => { setOpen(null); it.onClick(); }, 250); }
      else if (/^(Shift\+)?[^+]$/.test(combo)) word(e);
    };
    window.addEventListener('keydown', key, true);
    return () => { window.clearTimeout(soon); window.removeEventListener('keydown', key, true); };
  }, [open]);
  if (!open) return null;
  // A right-click menu, not the list of a button.
  const byPointer = open.anchorTop === undefined;
  const { clip, rest } = byPointer ? splitClip(open.items) : { clip: [], rest: open.items };
  // A list where nothing has an icon keeps no empty place for one.
  const pics = rest.some((x) => x !== 'sep' && !!(x.icon || x.drawn || x.about || x.why));
  const rows = <>
      {clip.length > 0 && <ClipRow cells={clip.map((c) => ({ label: c.label, hint: c.hint, disabled: c.disabled, run: () => { setOpen(null); c.onClick(); } }))} />}
      {open.spelling && <SpellingRows offer={open.spelling} close={() => setOpen(null)} />}
      {open.title && !open.sheet && <span className="ctx-group" role="presentation">{open.title}</span>}
      {rest.map((it, i) =>
        it === 'sep' ? (
          <span key={i} className="ctx-sep" role="separator" />
        ) : (
          <Fragment key={i}>
          {it.group && <span className={'ctx-group' + (it.column ? ' ctx-col' : '')} role="presentation">{it.group}</span>}
          <button
            type="button"
            role={it.checked === undefined ? 'menuitem' : 'menuitemradio'}
            aria-checked={it.checked}
            className={'ctx-item' + (it.danger ? ' danger' : '')}
            disabled={it.disabled}
            aria-label={it.hint || it.about ? it.label : undefined}
            aria-description={it.why ? it.hint : undefined}
            aria-describedby={it.about ? `ctx-about-${i}` : undefined}
            aria-keyshortcuts={it.letter ?? it.hint?.replace(/Ctrl/g, 'Control')}
            aria-haspopup={it.next ? 'menu' : undefined}
            onClick={() => {
              last = open;
              setOpen(null);
              if (byPointer && CLIP_ORDER.includes(it.label)) clipUsed();
              chose = it.label.replace(/…$/, '');
              try { it.onClick(); } finally { chose = ''; }
            }}
          >
            {pics && <span className="ctx-ic" data-tone={it.tone}>{it.drawn ?? (it.icon ? <UiIcon name={it.icon} size={open.sheet ? 22 : it.tone ? 18 : 15} /> : null)}</span>}
            <span className="ctx-l">{it.label}</span>
            {it.about && <span className="ctx-about" id={`ctx-about-${i}`}>{it.about}</span>}
            {it.hint && <span className={'ctx-hint' + (it.why ? ' is-why' : '')}>{it.hint}</span>}
            {it.letter && <kbd className="ctx-letter">{it.letter}</kbd>}
            {it.next && <Chevron side size={12} />}
            {it.checked && (!it.drawn || it.tone) && <span className="ctx-tick"><UiIcon name="check" size={16} /></span>}
          </button>
          </Fragment>
        ),
      )}
  </>;
  if (!open.sheet) return createPortal(<div ref={ref} className={'ctx-menu' + (open.title ? ' ctx-letters' : '') + (rest.some((it) => it !== 'sep' && it.column) ? ' ctx-two' : '')} role="menu" aria-label={open.title} style={pos ?? { left: open.x, top: open.y, visibility: 'hidden' }} onContextMenu={(e) => e.preventDefault()}>{rows}</div>, open.page?.body ?? document.body);
  const name = open.title || open.of || 'More';
  return createPortal(
    <>
      <div className="ctx-scrim" aria-hidden="true" />
      <div ref={ref} className="ctx-menu ctx-sheet pho-sheet" onContextMenu={(e) => e.preventDefault()}>
        <SheetHead title={name} onClose={() => setOpen(null)} back={open.back} />
        <div role="menu" aria-label={name} className="ctx-rows">{rows}</div>
        <SheetMore />
      </div>
    </>,
    open.page?.body ?? document.body,
  );
}
