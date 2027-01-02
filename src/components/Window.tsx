import { AiFoot, useWeekOn } from '../ai/week';
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ClipboardEvent as ReactClipboardEvent, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type HTMLAttributes, type ReactNode, type RefObject } from 'react';
import { tellSaid } from '../lib/faults';
import { useBackCloses, usePullDown } from '../lib/touch';
import { onPhone } from '../lib/useMedia';
import { createPortal } from 'react-dom';
import { UiIcon } from './UiIcon';
import { keepPlace } from './windowPlace';
import { Chevron } from './Chevron';
import { useLeaving } from '../lib/leaving';
import { makeWay } from './UndoToast';

// ELT Suite's windows (board 08). Every window is one of six patterns, built once here:
//   Picker window   – AddWindow.tsx: where it comes from on the left, what you choose on the right.
//   Steady dialog   – <SteadyDialog>: sections or steps on the left. Like every window whose page changes
//                     (`steady`), it keeps one size for as long as it is open (windowPlace.ts).
//   AI assistant    – <AssistWindow>: what to change on the left, the preview on the right, the cost
//                     before anything runs; nothing changes until the teacher applies.
//   People picker   – <PeoplePicker>: one search for colleagues, learners, classes, chats and email
//                     addresses; chosen people become chips; role and class beside each name.
//   Progress panel  – <ProgressMarkIcon> in a `.pg-*` grid: learners' real answers, marked only where
//                     they can be checked.
//   Toast           – showToast() / <Toast>: a small green message for 2.5 seconds that never
//                     takes focus.
// All of them share <Window>, a white page on a tint of the app's colour: the title and Close on the
// tint, the page, then the footer on the tint (a note on the left, the actions on the right). It also
// does Escape, Tab staying inside, focus going back where it was, and a sheet on a phone. Every window
// in ELT Suite is this one, the “are you sure?” boxes too (lib/ask.tsx). Styles: `.wn-*` and `.win-*`
// in windows.css; a window's own class sets only its size (`--wn-w`, `--wn-h`) and what is on its page.

const FIELDS = 'button:not(:disabled),input:not(:disabled):not([type="hidden"]),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';
/** The things in a window that Tab reaches, in order. */
export function fieldsIn(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>(FIELDS)).filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest('[inert],[aria-hidden="true"]'));
}
// What brings a phone's keyboard up.
const WRITES = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="file"], [type="button"], [type="submit"]), textarea, [contenteditable="true"]';
const open: HTMLElement[] = [];
/** How each open window closes. */
const closing = new WeakMap<Element, () => void>();
/** True inside a small chat window: a window opened from the chat leaves it open behind it (ChatDock.tsx). */
export const FromChat = createContext(false);

// Where focus last was outside a window: a menu that opened one may have gone by the time it closes.
let lastOutside: HTMLElement | null = null;
if (typeof document !== 'undefined') document.addEventListener('focusin', (e) => {
  const t = e.target;
  if (t instanceof HTMLElement && !t.closest('.wn-back, [role="menu"], .menu')) lastOutside = t;
}, true);

/** On a phone a window is as tall as what is in it. One that keeps its size on a computer (`steady`) may grow there, as its
 * page loads or a longer part opens, but never shrinks under the finger (--wn-held in windows.css). */
function useHeld(box: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const el = box.current;
    if (!on || !el?.classList.contains('steady') || typeof ResizeObserver !== 'function') return;
    let most = 0;
    const seen = new ResizeObserver(() => {
      if (!onPhone() || document.documentElement.hasAttribute('data-keyboard') || el.offsetHeight <= most) return;
      most = el.offsetHeight;
      el.style.setProperty('--wn-held', `${most}px`);
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [box, on]);
}

/**
 * What every window does with the keyboard: Escape closes it (unless something inside it, such as
 * an open list, used Escape first), Tab and Shift+Tab stay inside, the first field gets focus (or
 * `initial`; 'window' for the window itself), and focus goes back to where it was when the window closes. Returns the window's
 * onKeyDown.
 */
export function useWindowKeys(box: RefObject<HTMLElement | null>, onClose: () => void, { initial, enabled = true, back = onClose }: { initial?: string; enabled?: boolean; /** A window over another: a phone's Back goes to that one. */ back?: () => void } = {}) {
  const close = useRef(onClose);
  close.current = onClose;
  // What had focus before the window opened, read while it is first drawn (a field inside with
  // autoFocus takes focus before effects run).
  const before = useRef<HTMLElement | null>(null);
  // In a text editor, also where the cursor was: focus alone would put it back at the start.
  const caret = useRef<Range | null>(null);
  const shown = useRef(false);
  if (enabled && !shown.current) {
    const now = typeof document !== 'undefined' ? document.activeElement : null;
    before.current = now instanceof HTMLElement && now !== document.body && !box.current?.contains(now) ? now : lastOutside;
    const sel = before.current?.isContentEditable ? document.getSelection() : null;
    caret.current = sel?.rangeCount && before.current!.contains(sel.getRangeAt(0).startContainer) ? sel.getRangeAt(0).cloneRange() : null;
  }
  shown.current = enabled;
  useHeld(box, enabled);
  // A phone's Back closes the window, and a sheet goes down with the finger, as its Close does.
  useBackCloses(enabled, back);
  usePullDown(box, onClose, enabled);
  useEffect(() => {
    const el = box.current;
    if (!enabled || !el) return;
    // The window's own document: an editor can be popped out into a page of its own.
    const doc = el.ownerDocument;
    const previous = before.current, range = caret.current, behind = lastOutside;
    open.push(el);
    closing.set(el, () => close.current());
    if (onPhone()) makeWay();
    document.documentElement.toggleAttribute('data-sheet', true);
    const letGo = el.classList.contains('wn') ? keepPlace(el) : undefined;
    // On a phone what is in the window is seen before the keyboard covers half of it: a field waits to be pressed. A
    // question with only a field to fill in (askText) puts the cursor there itself.
    const quiet = onPhone() && el.classList.contains('wn');
    if (quiet && el.contains(doc.activeElement) && doc.activeElement?.matches(WRITES)) el.focus({ preventScroll: true });
    const enter = () => {
      if (quiet) {
        // What the window opens at, where that is something to read (a learner’s writing, for marking).
        const at = initial && initial !== 'window' ? el.querySelector<HTMLElement>(initial) : null;
        return (at && !at.matches(WRITES) ? at : el).focus({ preventScroll: true });
      }
      const first = (initial === 'window' ? el : initial ? el.querySelector<HTMLElement>(initial) : null) ?? el.querySelector<HTMLElement>('[data-autofocus]') ?? fieldsIn(el).find((f) => !f.closest('.win-acts')) ?? el;
      first.focus({ preventScroll: true });
    };
    const frame = window.requestAnimationFrame(() => { if (!el.contains(doc.activeElement)) enter(); });
    // What had focus may go as the page of the window loads: the window keeps it then.
    // Someone already typing has only lost it while their line is set up again: wait for that, never move them.
    let typing = false;
    const typed = () => { typing = true; };
    for (const what of ['keydown', 'input']) el.addEventListener(what, typed, true);
    const lost = () => (doc.activeElement === doc.body || doc.activeElement === el) && open.at(-1) === el;
    let settle = window.setTimeout(() => { if (!lost()) return; if (!typing) enter(); else settle = window.setTimeout(() => { if (lost()) enter(); }, 400); }, 400);
    // Escape and Tab while nothing in the window has focus (after a click on the scrim, or when a button went).
    const loose = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && !e.defaultPrevented && open.at(-1) === el && doc.activeElement === doc.body && !doc.querySelector('.pv')) {
        const items = fieldsIn(el);
        if (items.length) { e.preventDefault(); items[e.shiftKey ? items.length - 1 : 0].focus(); }
        return;
      }
      if (e.key !== 'Escape' || e.defaultPrevented || open.at(-1) !== el || el.contains(doc.activeElement)) return;
      // A PDF shown over the window has its own Escape.
      if (doc.querySelector('.pv')) return;
      if ((doc.activeElement as HTMLElement | null)?.closest?.('[role="listbox"],[role="menu"],.menu,[role="dialog"]:not(.wn)')) return;
      e.preventDefault();
      close.current();
    };
    doc.addEventListener('keydown', loose);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      for (const what of ['keydown', 'input']) el.removeEventListener(what, typed, true);
      letGo?.();
      doc.removeEventListener('keydown', loose);
      const at = open.indexOf(el);
      if (at >= 0) open.splice(at, 1);
      document.documentElement.toggleAttribute('data-sheet', open.length > 0);
      const now = doc.activeElement;
      const back = previous?.isConnected ? previous : behind?.isConnected ? behind : null;
      if (back && (!now || now === doc.body || el.contains(now) || !now.isConnected)) {
        back.focus({ preventScroll: true });
        const sel = doc.getSelection();
        if (range && sel && range.startContainer.isConnected && range.endContainer.isConnected && back.contains(range.startContainer)) { sel.removeAllRanges(); sel.addRange(range); }
      }
    };
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return (e: ReactKeyboardEvent<HTMLElement>) => {
    // From a window opened by this one: that one's own keys.
    if (!box.current?.contains(e.target as Node)) return;
    if (e.key === 'Escape') {
      if (e.defaultPrevented || e.nativeEvent.isComposing) return;
      // A window has just opened over this one and doesn't have focus yet: Escape closes that one.
      const top = open.at(-1);
      if (top && top !== box.current && top.getAttribute('aria-modal') === 'true' && top.isConnected && top.ownerDocument === box.current.ownerDocument) {
        e.preventDefault();
        e.stopPropagation();
        closing.get(top)?.();
        return;
      }
      // An open menu or picker inside the window closes first (they listen for Escape themselves).
      // The account sheet is itself a menu's rows, always there: that is no menu open inside it.
      if (box.current?.querySelector('.menu:not(.pho-sheet > .menu), .ks-menu, .hl-pop, .def-pop, .gap-pop')) return;
      e.preventDefault();
      e.stopPropagation();
      close.current();
      return;
    }
    if (e.key !== 'Tab' || !box.current) return;
    const items = fieldsIn(box.current);
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1], now = box.current.ownerDocument.activeElement;
    if (e.shiftKey && (now === first || now === box.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (now === last || !box.current.contains(now))) { e.preventDefault(); first.focus(); }
  };
}

// ------------------------------------------------------------------ the header and footer

// The one header every ELT Suite window uses, on the tint: the title, a small line above it only where
// it says something the title doesn't (the class, the lesson), any window buttons (minimise, pop out)
// and Close. No icons, and no app names: the window opens in the app and has its colour.
export function WinHead({ id, title, kicker, sub, onClose, closeDisabled, onPointerDown, up, children }: {
  id: string;
  title: ReactNode;
  kicker?: ReactNode;
  sub?: ReactNode;
  onClose?: () => void;
  closeDisabled?: boolean;
  /** For a window that can be dragged by its header (Calendar). */
  onPointerDown?: (e: ReactPointerEvent<HTMLElement>) => void;
  up?: () => void;
  children?: ReactNode;
}) {
  return (
    <header className={'win-head' + (onPointerDown ? ' can-drag' : '')} onPointerDown={onPointerDown}>
      <span className="pho-grab" aria-hidden="true" />
      {up && <button type="button" className="pho-x pho-up" aria-label="Back" onClick={up}><Chevron side size={22} /></button>}
      <span className="win-titles">
        {kicker && <span className="win-kicker">{kicker}</span>}
        <h2 id={id}>{title}</h2>
        {sub && <span className="win-sub">{sub}</span>}
      </span>
      <span className="win-acts">
        {children}
        {onClose && <button type="button" className="win-x" onClick={onClose} disabled={closeDisabled} aria-label="Close" data-tip="Close (Esc)"><WinCloseIcon /></button>}
      </span>
    </header>
  );
}

export function WinCloseIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;
}

export function WinMinimiseIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 12h12" /></svg>;
}

export function WinPopOutIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-8 8M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" /></svg>;
}

/** The footer of every window: a short note on the left (what is chosen, where it goes, what it
 * costs), the actions on the right, the main one last. */
export function WinFoot({ note, children, className = '' }: { note?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <AiFoot>{(week) => <footer className={'wn-foot ' + className}>
      {week}
      <span className="wn-note" role={typeof note === 'string' ? 'status' : undefined}>{note}</span>
      {children && <span className="wn-acts">{children}</span>}
    </footer>}</AiFoot>
  );
}

/** The actions, for a window whose page decides them (a form, then “Done”): written on the page, shown in
 * the window's footer. Outside a window they stay where they are. */
const FootSlot = createContext<HTMLElement | null | undefined>(undefined);
export function WinActions({ note, children }: { note?: ReactNode; children?: ReactNode }) {
  const slot = useContext(FootSlot);
  if (slot === undefined) return <div className="dialog-actions">{note}{children}</div>;
  return slot && createPortal(<WinFoot note={note}>{children}</WinFoot>, slot);
}

/** “2 credits · nothing changes until you apply”: what an AI window says before anything runs. With the weekly
 * allowance on, the foot's own line says how much it uses, and this says the rest. */
export function CreditNote({ credits, after = 'nothing changes until you apply' }: { credits: number; after?: string }) {
  return <>{useWeekOn() ? after[0].toUpperCase() + after.slice(1) : `${credits} ${credits === 1 ? 'credit' : 'credits'} · ${after}`}</>;
}

// ------------------------------------------------------------------ the window

export type WinSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type WindowProps = {
  /** What is shown was opened from a list in this window (on a phone): Back and an arrow at the top go up to that list. */
  up?: () => void;
  title: ReactNode;
  kicker?: ReactNode;
  sub?: ReactNode;
  /** The accessible name, when the title isn't plain words. */
  label?: string;
  onClose: () => void;
  closeDisabled?: boolean;
  /** Width: xs 420, sm 480, md 640, lg 820, xl 1000 px (all the screen on a phone). */
  size?: WinSize;
  /** A fixed height whatever is inside (picker windows, steady dialogs). */
  steady?: boolean;
  /** The note on the left of the footer. */
  note?: ReactNode;
  /** The buttons on the right of the footer. */
  actions?: ReactNode;
  /** A footer of its own, instead of note and actions. */
  footer?: ReactNode;
  /** More in the header, under the title (the files being moved, say). */
  head?: ReactNode;
  /** Window buttons beside Close (Minimise). */
  headActions?: ReactNode;
  /** Where focus starts (a selector); otherwise the first field. */
  initial?: string;
  /** Kept open but out of sight (a minimised AI window). */
  hidden?: boolean;
  /** A click outside closes it (true), or does nothing (false: windows holding unsaved work). */
  outsideCloses?: boolean;
  /** A click outside the window, for a window that does something other than close (it replaces
   * `outsideCloses`). */
  onOutsideClick?: (e: ReactMouseEvent<HTMLDivElement>) => void;
  /** The window is a form: Enter in a field submits. */
  onSubmit?: () => void;
  /** Something pasted anywhere in the window (a screenshot, say). */
  onPaste?: (e: ReactClipboardEvent<HTMLElement>) => void;
  /** Leave out the page (a window that is only its title and buttons). */
  bare?: boolean;
  /** 'alertdialog' for a message that must be answered. */
  role?: 'dialog' | 'alertdialog';
  /** Clicks in the window stay in it, for one opened from inside something that listens for them (a
   * card, a block in the lesson editor); 'keys': its keys too. */
  contained?: boolean | 'keys';
  /** Drag the window by its header. */
  onHeadPointerDown?: (e: ReactPointerEvent<HTMLElement>) => void;
  /** Anything else for the window's own element (style, data-*, drop handlers). */
  box?: HTMLAttributes<HTMLElement> & { ref?: (el: HTMLElement | null) => void; [data: `data-${string}`]: string | undefined };
  className?: string;
  /** A class for what is behind the window. */
  backClassName?: string;
  bodyClassName?: string;
  children?: ReactNode;
};

export function Window({ up, title, kicker, sub, label, onClose, closeDisabled, size = 'md', steady, note, actions, footer, head, headActions, initial, hidden, outsideCloses = true, onOutsideClick, onSubmit, onPaste, bare, role = 'dialog', contained, onHeadPointerDown, box: more, className = '', backClassName = '', bodyClassName = '', children }: WindowProps) {
  const box = useRef<HTMLElement | null>(null);
  const fromChat = useContext(FromChat);
  const back = useRef<HTMLDivElement>(null);
  useLeaving(back, !hidden);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const id = useId();
  const close = () => { if (!closeDisabled) onClose(); };
  const onKeyDown = useWindowKeys(box, close, { initial, enabled: !hidden, back: up });
  const { ref: boxRef, ...rest } = more ?? {};
  const props = {
    ...rest,
    ref: (el: HTMLElement | null) => { box.current = el; boxRef?.(el); },
    className: `wn wn-${size}${steady ? ' steady' : ''} ${className}`,
    role,
    // It takes focus itself while its page is loading.
    tabIndex: -1,
    'aria-modal': true,
    'aria-labelledby': label ? undefined : id + 't',
    'aria-label': label,
    onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => { rest.onKeyDown?.(e); onKeyDown(e); if (contained === 'keys') e.stopPropagation(); },
    ...(onPaste ? { onPaste } : {}),
  } as const;
  const inner = (
    <>
      <WinHead id={id + 't'} title={title} kicker={kicker} sub={sub} onClose={close} closeDisabled={closeDisabled} onPointerDown={onHeadPointerDown} up={up}>{headActions}</WinHead>
      {head && <div className="wn-head-more">{head}</div>}
      {!bare && <FootSlot.Provider value={slot}><div className={'wn-body ' + bodyClassName}>{children}</div></FootSlot.Provider>}
      {footer ?? ((note || actions) && <WinFoot note={note}>{actions}</WinFoot>)}
      <div className="wn-slot" ref={setSlot} />
    </>
  );
  // A press that starts on the backdrop, not a text selection that ends there.
  const frame = (
    <div ref={back} className={'wn-back' + (hidden ? ' wn-hidden' : '') + (fromChat ? ' from-chat' : '') + (backClassName ? ' ' + backClassName : '')} role="presentation" onMouseDown={(e) => { if (!onOutsideClick && outsideCloses && e.target === e.currentTarget) close(); }} onClick={(e) => { if (e.target === e.currentTarget) onOutsideClick?.(e); if (contained) e.stopPropagation(); }}>
      {onSubmit
        ? <form {...props} noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); if (contained) e.stopPropagation(); if (e.target === e.currentTarget) onSubmit(); }}>{inner}</form>
        : <section {...props}>{inner}</section>}
    </div>
  );
  return createPortal(frame, document.body);
}

// ------------------------------------------------------------------ the rail of sections or sources

export type WinPlace<K extends string> = { k: K; label: string; about?: string; icon?: string; disabled?: boolean; /** A hairline above it (a set apart group). */ sep?: boolean; /** Pressing it does this at once. The arrow keys only choose it. */ act?: () => void };

/** The list down the left of a picker window or a steady dialog: one line each saying what it holds.
 * Up and Down (and Home, End) move and choose; it is a vertical tab list. `slim`: icons over short
 * names in a narrow rail, for an editor's tools (the map editor). */
export function WinRail<K extends string>({ items, value, onChange, label, numbered, idFor, tabIdFor, slim }: { items: WinPlace<K>[]; value: K; onChange: (k: K) => void; label: string; numbered?: boolean; idFor?: (k: K) => string; tabIdFor?: (k: K) => string; slim?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  // A tab is named by its label alone; the line under it is its description.
  const aboutId = useId();
  const move = (to: number) => {
    const live = items.filter((i) => !i.disabled);
    // From the tab that has focus (or the one chosen).
    const focused = (document.activeElement as HTMLElement | null)?.closest?.('[role="tab"]');
    const tabs = Array.from(ref.current?.querySelectorAll('[role="tab"]') ?? []);
    const from = focused && tabs.includes(focused) ? items[tabs.indexOf(focused)]?.k : value;
    const at = live.findIndex((i) => i.k === from);
    const next = live[(to === Infinity ? live.length - 1 : to === -Infinity ? 0 : (at + to + live.length) % live.length)];
    if (!next) return;
    onChange(next.k);
    window.requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
  };
  return (
    <nav ref={ref} className={'wn-rail' + (slim ? ' wn-rail-slim' : '')} role="tablist" aria-orientation="vertical" aria-label={label} onKeyDown={(e) => {
      const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : e.key === 'Home' ? -Infinity : e.key === 'End' ? Infinity : 0;
      if (!step) return;
      e.preventDefault();
      move(step);
    }}>
      {items.map((s, i) => (
        <button key={s.k} type="button" role="tab" id={tabIdFor ? tabIdFor(s.k) : idFor ? idFor(s.k) + '-tab' : undefined} aria-controls={idFor ? idFor(s.k) : undefined} aria-selected={s.k === value} tabIndex={s.k === value ? 0 : -1} disabled={s.disabled} aria-label={s.about ? s.label : undefined} aria-describedby={s.about ? `${aboutId}-${i}` : undefined} className={'wn-ri' + (s.k === value ? ' on' : '') + (s.sep ? ' sep' : '')} onClick={() => (s.act ?? (() => onChange(s.k)))()}>
          {numbered ? <span className="wn-ri-n" aria-hidden="true">{i + 1}</span> : s.icon ? <span className="wn-ri-ic" aria-hidden="true"><UiIcon name={s.icon} size={slim ? 20 : 17} /></span> : null}
          <span className="wn-ri-t"><b>{s.label}</b>{s.about && <small id={`${aboutId}-${i}`}>{s.about}</small>}</span>
        </button>
      ))}
    </nav>
  );
}

// ------------------------------------------------------------------ steady dialog

export type WinSection<K extends string> = WinPlace<K> & { body: ReactNode };

/** Sections (or steps) on the left, one page at a time on the right. Every page is laid out in the
 * same place, so the window is as tall as its tallest page and never changes height as the teacher
 * moves between them; the pages not showing are out of reach of the keyboard and screen readers. */
export function SteadyDialog<K extends string>({ sections, section, onSection, railLabel = 'Sections', numbered, ...win }: Omit<WindowProps, 'children'> & { sections: WinSection<K>[]; section: K; onSection: (k: K) => void; railLabel?: string; numbered?: boolean }) {
  const id = useId();
  const pid = (k: K) => `${id}-${k}`;
  return (
    <Window size="lg" steady {...win} className={'wn-steady ' + (win.className ?? '')} bodyClassName={'wn-split ' + (win.bodyClassName ?? '')}>
      <WinRail items={sections} value={section} onChange={onSection} label={railLabel} numbered={numbered} idFor={pid} />
      <div className="wn-pages">
        {sections.map((s) => {
          const on = s.k === section;
          return (
            <div key={s.k} id={pid(s.k)} role="tabpanel" aria-labelledby={pid(s.k) + '-tab'} className={'wn-page' + (on ? ' on' : '')} {...(on ? {} : { inert: '', 'aria-hidden': true })}>
              {s.body}
            </div>
          );
        })}
      </div>
    </Window>
  );
}

// ------------------------------------------------------------------ AI assistant window

/** What to change on the left, a live preview on the right, the cost in the footer before anything
 * runs. Apply, Try again and Undo are the actions; nothing changes until the teacher applies. */
export function AssistWindow({ ask, see, seeLabel = 'Preview', credits, note, minimised, onMinimise, ...win }: Omit<WindowProps, 'children'> & { ask: ReactNode; see: ReactNode; seeLabel?: ReactNode; credits?: number; minimised?: boolean; onMinimise?: () => void }) {
  return (
    <Window
      size="xl"
      steady
      {...win}
      hidden={minimised || win.hidden}
      className={'wn-assist-win ' + (win.className ?? '')}
      bodyClassName={'wn-assist ' + (win.bodyClassName ?? '')}
      note={note ?? (credits !== undefined ? <CreditNote credits={credits} /> : undefined)}
      headActions={onMinimise && <button type="button" className="win-btn" onClick={onMinimise} aria-label="Minimise" data-tip="Minimise and carry on working"><WinMinimiseIcon /></button>}
    >
      <div className="wn-ask">{ask}</div>
      {/* The preview scrolls on its own, so it takes keyboard focus for when it holds nothing to focus. */}
      <section className="wn-see" tabIndex={0} aria-label={typeof seeLabel === 'string' ? seeLabel : 'Preview'} aria-live="polite">
        {seeLabel && <h3 className="wn-label">{seeLabel}</h3>}
        {see}
      </section>
    </Window>
  );
}

// ------------------------------------------------------------------ people

export type PersonOption = {
  key: string;
  name: string;
  /** Role and class: “Learner · B2 Mornings”, “Teacher · your organisation”. */
  sub?: string;
  /** On the right: a role, “Chat”. */
  meta?: ReactNode;
  face?: ReactNode;
  /** Shown under a heading of this name (a class, “Colleagues”). */
  group?: string;
  kind?: 'person' | 'class' | 'chat' | 'email';
  disabled?: boolean;
};

const FACE_COLOURS = ['#b5683c', '#3d7f7e', '#56709f', '#86628f', '#5c8155', '#9c7223'];
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const EMAIL = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[a-z]{2,}$/i;
export function initialsOf(name: string) {
  const words = name.replace(/[^\p{L}\p{N}\s@.-]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0].slice(0, 2)).toUpperCase();
}

/** A round face with initials on a colour that comes from the name (or an envelope for an email
 * address, a group for a class, a speech bubble for a chat). */
export function Avatar({ name, seed, kind, size = 28 }: { name: string; seed?: string; kind?: PersonOption['kind']; size?: number }) {
  const key = seed ?? name;
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const bg = kind === 'email' ? '#6f6a63' : FACE_COLOURS[h % FACE_COLOURS.length];
  return (
    <span className="wpp-av" style={{ background: bg, width: size, height: size, fontSize: Math.round(size * 0.38) }} aria-hidden="true">
      {kind === 'email' ? '@' : kind === 'chat' ? <UiIcon name="message" size={Math.round(size * 0.55)} /> : kind === 'class' ? <UiIcon name="groups" size={Math.round(size * 0.55)} /> : initialsOf(name)}
    </span>
  );
}

/** One person, class or chat in a list: the face, the name, the role and class under it, and
 * whatever goes on the right (a role, what they can do). */
export function PersonRow({ face, name, sub, right, kind, seed }: { face?: ReactNode; name: ReactNode; sub?: ReactNode; right?: ReactNode; kind?: PersonOption['kind']; seed?: string }) {
  return (
    <div className="wpp-row">
      <span className="wpp-face">{face ?? <Avatar name={typeof name === 'string' ? name : seed ?? '?'} seed={seed} kind={kind} />}</span>
      <span className="wpp-who"><b>{name}</b>{sub && <span>{sub}</span>}</span>
      {right && <span className="wpp-right">{right}</span>}
    </div>
  );
}

/**
 * One search for colleagues, learners, classes, chats and email addresses. Chosen people become
 * chips in the field; Backspace in an empty field takes the last one off. Up and Down move through
 * the list, Enter chooses. With `emails`, an email address can be typed, or a list of them pasted.
 *  - inline (default): the list is always under the field, with a tick by the people chosen.
 *  - popup: the list opens under the field when it is clicked or typed in (the Share window).
 *  - single: choosing one person is the whole job (no chips): a mention, a classmate.
 */
export function PeoplePicker({ options, picked = [], onPick, onUnpick, label = 'Search a name, class or email', placeholder = 'Search a name, class or email…', emails, emailOption, popup, single, loading, empty, autoFocus, field, max = popup ? 8 : 200, unfound, initialQuery = '', groupToggle, here = [] }: {
  options: PersonOption[];
  picked?: PersonOption[];
  onPick: (p: PersonOption) => void;
  onUnpick?: (key: string) => void;
  label?: string;
  placeholder?: string;
  emails?: boolean;
  /** How a typed email address is shown (“Not in ELT Suite yet. We’ll send an invitation.”). */
  emailOption?: (email: string) => PersonOption;
  popup?: boolean;
  single?: boolean;
  loading?: boolean;
  empty?: ReactNode;
  autoFocus?: boolean;
  /** A control at the end of the field (what they can do). */
  field?: ReactNode;
  max?: number;
  /** The names of those who have it already. They aren’t in `options`, and a search for one says so. */
  here?: string[];
  initialQuery?: string;
  /** What to say about a name that can't be added here, instead of “We couldn't find”. */
  unfound?: (q: string) => ReactNode;
  /** Everyone (or None) beside each group's heading: a whole class at once. */
  /** Everyone or None beside each group's name; `only` leaves some rows out where others are there (“All learners”). */
  groupToggle?: boolean | { only: (o: PersonOption) => boolean; label: string };
}) {
  const [q, setQ] = useState(initialQuery);
  const [hi, setHi] = useState(0);
  const [isOpen, setOpen] = useState(!popup);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const s = plain(q.trim());
  const has = s ? here.filter((n) => plain(n).includes(s)).slice(0, 2) : [];
  const chosen = new Set(picked.map((p) => p.key));
  const asEmail = (e: string): PersonOption => emailOption?.(e) ?? { key: 'email:' + e.toLowerCase(), name: e, sub: 'An email address', kind: 'email' };
  const found = useMemo(() => {
    const rows = options.filter((p) => (!popup || !chosen.has(p.key)) && (!s || plain(`${p.name} ${p.sub ?? ''} ${p.group ?? ''}`).includes(s)));
    const typed = emails && EMAIL.test(q.trim()) && !options.some((p) => plain(p.name) === s || p.key === 'email:' + s) ? [asEmail(q.trim())] : [];
    return [...rows.slice(0, max), ...typed];
  }, [options, s, popup, picked, emails, q, max]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setHi(0), [s]);
  const at = Math.min(hi, Math.max(0, found.length - 1));
  // Ready for the next name. On a phone only when it was being typed in: the cursor there brings the keyboard up.
  const typeOn = (typing: boolean) => { if (!onPhone() || typing) input.current?.focus(); };
  const choose = (p: PersonOption) => {
    if (p.disabled) return;
    const typing = document.activeElement === input.current;
    if (!single && chosen.has(p.key)) onUnpick?.(p.key);
    else onPick(p);
    setQ('');
    // A list over the window closes with each pick, so what the window does next is in sight. Typing or the arrows open it again.
    if (popup) setOpen(false);
    if (!single) typeOn(typing);
  };
  const addEmails = (text: string) => {
    const list = text.split(/[\s,;]+/).map((x) => x.replace(/^<|>$/g, '')).filter((x) => EMAIL.test(x));
    for (const e of list) {
      const known = options.find((p) => plain(p.sub ?? '').includes(plain(e)) || p.key === 'email:' + e.toLowerCase());
      if (!chosen.has(known?.key ?? 'email:' + e.toLowerCase())) onPick(known ?? asEmail(e));
    }
    return list.length;
  };
  const shown = !popup || (isOpen && (found.length > 0 || !!loading || !!s));
  const groups: { name: string; rows: PersonOption[] }[] = [];
  for (const p of found) {
    const g = p.group ?? '';
    const last = groups[groups.length - 1];
    if (last && last.name === g) last.rows.push(p);
    else groups.push({ name: g, rows: [p] });
  }
  const optionId = (p: PersonOption) => `${listId}-${p.key.replace(/[^\w-]/g, '_')}`;
  const list = (
    <div className={'wpp-list' + (popup ? ' wpp-pop' : '')} id={listId} role={found.length ? 'listbox' : undefined} aria-label={found.length ? label : undefined} aria-multiselectable={found.length && !single && !popup ? true : undefined}>
      {loading && !found.length && <p className="wpp-empty" role="status">One moment…</p>}
      {!loading && !found.length && <p className="wpp-empty">{s && has.length ? `${has.join(' and ')} already ${has.length > 1 ? 'have' : 'has'} access.` : s ? unfound?.(s) ?? <>We couldn’t find “{q.trim()}”.{emails ? ' Type a full email address to add someone new.' : ''}</> : empty ?? 'No one to choose yet.'}</p>}
      {groups.map((g, gi) => (
        <div key={g.name + gi} className="wpp-grp" role="group" aria-label={g.name || undefined}>
          {g.name && (
            <span className="wpp-grp-h">
              <span aria-hidden="true">{g.name}</span>
              {groupToggle && !single && !popup && g.rows.filter((r) => !r.disabled).length > 1 && (() => {
                const free = g.rows.filter((r) => !r.disabled), some = typeof groupToggle === 'object' ? free.filter(groupToggle.only) : free;
                const rows = some.length ? some : free, word = typeof groupToggle === 'object' && some.length && some.length < free.length ? groupToggle.label : 'Everyone';
                const all = rows.every((r) => chosen.has(r.key));
                return <button type="button" className="wpp-grp-all" onClick={() => rows.forEach((r) => (all ? onUnpick?.(r.key) : !chosen.has(r.key) && onPick(r)))} aria-label={`${all ? 'Choose no one in' : word === 'Everyone' ? 'Choose everyone in' : `${word} in`} ${g.name}`}>{all ? 'None' : word}</button>;
              })()}
            </span>
          )}
          {g.rows.map((p) => {
            const i = found.indexOf(p);
            const on = chosen.has(p.key);
            return (
              <div
                key={p.key}
                id={optionId(p)}
                role="option"
                aria-selected={single || popup ? i === at : on}
                aria-disabled={p.disabled || undefined}
                className={'wpp-opt' + (i === at ? ' hi' : '') + (on ? ' on' : '') + (p.disabled ? ' off' : '')}
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => setHi(i)}
                onClick={() => choose(p)}
              >
                <PersonRow face={p.face} name={p.name} sub={p.sub} kind={p.kind} seed={p.key} right={<>{p.meta}{!single && !popup && <span className="wpp-tick" aria-hidden="true">{on ? <UiIcon name="check" size={15} /> : null}</span>}</>} />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
  return (
    <div className={'wpp' + (popup ? ' wpp-popup' : '') + (single ? ' wpp-single' : '')}>
      <div className="wpp-field" onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); input.current?.focus(); } }}>
        <span className="wpp-search" aria-hidden="true"><UiIcon name="search" size={16} /></span>
        {!single && picked.map((p) => (
          <span key={p.key} className="wpp-chip">
            {p.face ? <span className="wpp-chip-face">{p.face}</span> : <Avatar name={p.name} seed={p.key} kind={p.kind} size={22} />}
            <span className="wpp-chip-name">{p.name}</span>
            {onUnpick && <button type="button" aria-label={`Remove ${p.name}`} onMouseDown={(e) => { if (onPhone()) e.preventDefault(); }} onClick={() => { const typing = document.activeElement === input.current; onUnpick(p.key); typeOn(typing); }}><WinCloseIcon /></button>}
          </span>
        ))}
        <input
          ref={input}
          value={q}
          autoFocus={autoFocus}
          data-autofocus={autoFocus ? '' : undefined}
          placeholder={picked.length && !single ? '' : placeholder}
          aria-label={label}
          role="combobox"
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={shown}
          aria-activedescendant={shown && found[at] ? optionId(found[at]) : undefined}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => { if (!popup) setOpen(true); }}
          onClick={() => setOpen(true)}
          // Back in the box before then (a second person, straight after Cancel): the list they have just opened stays.
          onBlur={() => { if (popup) window.setTimeout(() => { if (document.activeElement !== input.current) setOpen(false); }, 120); }}
          onPaste={(e: ReactClipboardEvent<HTMLInputElement>) => {
            if (!emails) return;
            const text = e.clipboardData.getData('text');
            if (/[\s,;]/.test(text.trim()) && addEmails(text)) { e.preventDefault(); setQ(''); }
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setOpen(true);
              if (found.length && shown) setHi((h) => (Math.min(h, found.length - 1) + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length);
            } else if (e.key === 'Enter') {
              if (shown && found[at]) { e.preventDefault(); choose(found[at]); }
              else if (emails && addEmails(q)) { e.preventDefault(); setQ(''); }
            } else if (e.key === 'Backspace' && !q && picked.length && onUnpick && !single) {
              onUnpick(picked[picked.length - 1].key);
            } else if (e.key === 'Escape') {
              if (popup && isOpen && (q || found.length)) { e.preventDefault(); e.stopPropagation(); setOpen(false); setQ(''); }
              else if (q) { e.preventDefault(); e.stopPropagation(); setQ(''); }
            }
          }}
        />
        {field && <span className="wpp-field-end">{field}</span>}
      </div>
      {shown && list}
    </div>
  );
}

// ------------------------------------------------------------------ progress

export type ProgressMark = 'right' | 'wrong' | 'open' | 'none' | 'part';
/** The marks a progress grid uses. Right and wrong only where the activity can check; open answers
 * are shown with no mark. */
export const MARK_LABEL: Record<ProgressMark, string> = { right: 'Right', wrong: 'Needs another look', open: 'Open answer, not marked', none: 'Not started', part: 'Partly right' };
export function ProgressMarkIcon({ mark }: { mark: ProgressMark }) {
  return <span className={'pg-mark pg-' + mark} aria-hidden="true">{mark === 'right' ? '✓' : mark === 'wrong' ? '×' : mark === 'part' ? '~' : mark === 'open' ? '–' : '·'}</span>;
}

// ------------------------------------------------------------------ toast

type ToastMsg = { id: number; text: string; note?: boolean };
let pushToast: ((t: ToastMsg) => void) | null = null;
let toastId = 1;
/** Long enough to read: 2.5 seconds, more for a longer message. */
const toastTime = (text: string) => Math.max(2500, text.length * 65);
/** A small green message at the bottom centre that goes by itself, for things that need no decision.
 * It never takes focus; screen readers hear it. */
/** Whether a notice shown now would be seen: its place on the page is there. */
export const canToast = () => !!pushToast;
/** note: nothing was done, and this says why, so there is no tick. */
export function showToast(text: string, note = false) {
  tellSaid(text);
  if (pushToast) pushToast({ id: toastId++, text, note });
  else console.info(text);
}

function ToastBody({ text, note }: { text: string; note?: boolean }) {
  return (
    <div className={'wn-toast' + (note ? ' is-note' : '')} style={{ ['--toast-time' as string]: `${toastTime(text)}ms` }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d={note ? 'M12 11.5V16M12 8v.1' : 'm8 12.5 2.6 2.5L16 9.5'} /></svg>
      <span>{text}</span>
    </div>
  );
}

/** Where showToast() messages appear; one in the app (main.tsx). The live region is always there,
 * so screen readers hear each message as it arrives. */
export function ToastHost() {
  const [t, setT] = useState<ToastMsg | null>(null);
  useEffect(() => {
    pushToast = setT;
    return () => { if (pushToast === setT) pushToast = null; };
  }, []);
  useEffect(() => {
    if (!t) return;
    const timer = window.setTimeout(() => setT(null), toastTime(t.text));
    return () => window.clearTimeout(timer);
  }, [t]);
  return createPortal(<div className="wn-toast-wrap" role="status" aria-live="polite">{t && <ToastBody key={t.id} text={t.text} note={t.note} />}</div>, document.body);
}

/** The toast as a component, for screens that show it from their own state. It goes to the app's
 * toast when there is one (and shows itself where there isn't, such as a separate window). */
export function Toast({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  const done = useRef(onDismiss);
  done.current = onDismiss;
  const [own] = useState(() => !pushToast);
  useEffect(() => {
    if (!own) showToast(message);
    const timer = window.setTimeout(() => done.current(), toastTime(message));
    return () => window.clearTimeout(timer);
  }, [message, own]);
  return own ? createPortal(<div className="wn-toast-wrap" role="status" aria-live="polite"><ToastBody text={message} /></div>, document.body) : null;
}
