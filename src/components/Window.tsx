import { useEffect, useId, useMemo, useRef, useState, type ClipboardEvent as ReactClipboardEvent, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { UiIcon } from './UiIcon';

// ELT Suite's windows (board 08). Every window is one of six patterns, built once here:
//   Picker window   – AddWindow.tsx: where it comes from on the left, what you choose on the right.
//   Steady dialog   – <SteadyDialog>: sections or steps on the left; its height is set by its tallest
//                     page, so moving between them never resizes it; the footer stays put.
//   AI assistant    – <AssistWindow>: what to change on the left, the preview on the right, the cost
//                     before anything runs; nothing changes until the teacher applies.
//   People picker   – <PeoplePicker>: one search for colleagues, learners, classes, chats and email
//                     addresses; chosen people become chips; role and class beside each name.
//   Progress panel  – <ProgressMarkIcon> in a `.pg-*` grid: learners' real answers, marked only where
//                     they can be checked.
//   Toast           – showToast() / <Toast>: a small green message for 2.5 seconds that never
//                     takes focus.
// All of them share <Window>: the header (kicker, title, Close), the footer (a note on the left, the
// actions on the right), Escape, Tab staying inside, focus going back where it was, and a sheet on
// a phone. Styles: `.wn-*` and `.win-*` in windows.css.

const FIELDS = 'button:not(:disabled),input:not(:disabled):not([type="hidden"]),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';
/** The things in a window that Tab reaches, in order. */
export function fieldsIn(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>(FIELDS)).filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest('[inert],[aria-hidden="true"]'));
}
const open: HTMLElement[] = [];

/**
 * What every window does with the keyboard: Escape closes it (unless something inside it, such as
 * an open list, used Escape first), Tab and Shift+Tab stay inside, the first field gets focus (or
 * `initial`), and focus goes back to where it was when the window closes. Returns the window's
 * onKeyDown.
 */
export function useWindowKeys(box: RefObject<HTMLElement | null>, onClose: () => void, { initial, enabled = true }: { initial?: string; enabled?: boolean } = {}) {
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
    before.current = now instanceof HTMLElement && now !== document.body && !box.current?.contains(now) ? now : null;
    const sel = before.current?.isContentEditable ? document.getSelection() : null;
    caret.current = sel?.rangeCount && before.current!.contains(sel.getRangeAt(0).startContainer) ? sel.getRangeAt(0).cloneRange() : null;
  }
  shown.current = enabled;
  useEffect(() => {
    const el = box.current;
    if (!enabled || !el) return;
    const previous = before.current, range = caret.current;
    open.push(el);
    const frame = window.requestAnimationFrame(() => {
      if (el.contains(document.activeElement)) return;
      const first = (initial ? el.querySelector<HTMLElement>(initial) : null) ?? el.querySelector<HTMLElement>('[data-autofocus]') ?? fieldsIn(el).find((f) => !f.closest('.win-acts')) ?? el;
      first.focus({ preventScroll: true });
    });
    // Escape while the page behind has focus (after a click on the scrim, say).
    const loose = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || open.at(-1) !== el || el.contains(document.activeElement)) return;
      if ((document.activeElement as HTMLElement | null)?.closest?.('[role="listbox"],[role="menu"],.menu')) return;
      e.preventDefault();
      close.current();
    };
    document.addEventListener('keydown', loose);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', loose);
      const at = open.indexOf(el);
      if (at >= 0) open.splice(at, 1);
      const now = document.activeElement;
      if (previous?.isConnected && (!now || now === document.body || el.contains(now) || !now.isConnected)) {
        previous.focus({ preventScroll: true });
        const sel = document.getSelection();
        if (range && sel && range.startContainer.isConnected && range.endContainer.isConnected && previous.contains(range.startContainer)) { sel.removeAllRanges(); sel.addRange(range); }
      }
    };
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') {
      if (e.defaultPrevented || e.nativeEvent.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      close.current();
      return;
    }
    if (e.key !== 'Tab' || !box.current) return;
    const items = fieldsIn(box.current);
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1], now = document.activeElement;
    if (e.shiftKey && (now === first || now === box.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (now === last || !box.current.contains(now))) { e.preventDefault(); first.focus(); }
  };
}

// ------------------------------------------------------------------ the header and footer

// The one header every ELT Suite window uses: the app's icon on its colour (when it has one), a
// small kicker saying what the window is for, the title, any window buttons (minimise, pop out)
// and Close.
export function WinHead({ id, title, kicker, icon, color, sub, onClose, closeDisabled, children }: {
  id: string;
  title: ReactNode;
  kicker?: ReactNode;
  icon?: ReactNode;
  color?: string;
  sub?: ReactNode;
  onClose?: () => void;
  closeDisabled?: boolean;
  children?: ReactNode;
}) {
  return (
    <header className="win-head">
      {icon && <span className="win-icon" style={color ? { ['--app' as string]: color } : undefined} aria-hidden="true">{icon}</span>}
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
    <footer className={'wn-foot ' + className}>
      <span className="wn-note" role={typeof note === 'string' ? 'status' : undefined}>{note}</span>
      {children && <span className="wn-acts">{children}</span>}
    </footer>
  );
}

/** “2 credits · nothing changes until you apply”: what an AI window says before anything runs. */
export function creditNote(credits: number, after = 'nothing changes until you apply') {
  return `${credits} ${credits === 1 ? 'credit' : 'credits'} · ${after}`;
}

// ------------------------------------------------------------------ the window

export type WinSize = 'sm' | 'md' | 'lg' | 'xl';
export type WindowProps = {
  title: ReactNode;
  kicker?: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  color?: string;
  /** The accessible name, when the title isn't plain words. */
  label?: string;
  onClose: () => void;
  closeDisabled?: boolean;
  /** Width: sm 480, md 640, lg 820, xl 1000 px (all the screen on a phone). */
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
  /** Leave out the body (a window that is only its title and buttons). */
  bare?: boolean;
  className?: string;
  bodyClassName?: string;
  children?: ReactNode;
};

export function Window({ title, kicker, sub, icon, color, label, onClose, closeDisabled, size = 'md', steady, note, actions, footer, head, headActions, initial, hidden, outsideCloses = true, onOutsideClick, onSubmit, onPaste, bare, className = '', bodyClassName = '', children }: WindowProps) {
  const box = useRef<HTMLElement | null>(null);
  const id = useId();
  const close = () => { if (!closeDisabled) onClose(); };
  const onKeyDown = useWindowKeys(box, close, { initial, enabled: !hidden });
  const props = {
    ref: (el: HTMLElement | null) => { box.current = el; },
    className: `wn wn-${size}${steady ? ' steady' : ''} ${className}`,
    role: 'dialog',
    'aria-modal': true,
    'aria-labelledby': label ? undefined : id + 't',
    'aria-label': label,
    onKeyDown,
    onPaste,
  } as const;
  const inner = (
    <>
      <WinHead id={id + 't'} title={title} kicker={kicker} sub={sub} icon={icon} color={color} onClose={close} closeDisabled={closeDisabled}>{headActions}</WinHead>
      {head && <div className="wn-head-more">{head}</div>}
      {!bare && <div className={'wn-body ' + bodyClassName}>{children}</div>}
      {footer ?? ((note || actions) && <WinFoot note={note}>{actions}</WinFoot>)}
    </>
  );
  return createPortal(
    <div className={'wn-back' + (hidden ? ' wn-hidden' : '')} role="presentation" onMouseDown={(e) => { if (!onOutsideClick && outsideCloses && e.target === e.currentTarget) close(); }} onClick={onOutsideClick && ((e) => { if (e.target === e.currentTarget) onOutsideClick(e); })}>
      {onSubmit
        ? <form {...props} noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}>{inner}</form>
        : <section {...props}>{inner}</section>}
    </div>,
    document.body,
  );
}

// ------------------------------------------------------------------ the rail of sections or sources

export type WinPlace<K extends string> = { k: K; label: string; about?: string; icon?: string; disabled?: boolean; /** A hairline above it (a set apart group). */ sep?: boolean };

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
        <button key={s.k} type="button" role="tab" id={tabIdFor ? tabIdFor(s.k) : idFor ? idFor(s.k) + '-tab' : undefined} aria-controls={idFor ? idFor(s.k) : undefined} aria-selected={s.k === value} tabIndex={s.k === value ? 0 : -1} disabled={s.disabled} aria-label={s.about ? s.label : undefined} aria-describedby={s.about ? `${aboutId}-${i}` : undefined} className={'wn-ri' + (s.k === value ? ' on' : '') + (s.sep ? ' sep' : '')} onClick={() => onChange(s.k)}>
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
    <Window size="lg" {...win} className={'wn-steady ' + (win.className ?? '')} bodyClassName={'wn-split ' + (win.bodyClassName ?? '')}>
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
      note={note ?? (credits !== undefined ? creditNote(credits) : undefined)}
      headActions={onMinimise && <button type="button" className="win-btn" onClick={onMinimise} aria-label="Minimise" data-tip="Minimise: keep it running in the corner while you work"><WinMinimiseIcon /></button>}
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
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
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
export function PeoplePicker({ options, picked = [], onPick, onUnpick, label = 'Search a name, class or email', placeholder = 'Search a name, class or email…', emails, emailOption, popup, single, loading, empty, autoFocus, field, max = popup ? 8 : 200, initialQuery = '', groupToggle }: {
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
  initialQuery?: string;
  /** Everyone (or None) beside each group's heading: a whole class at once. */
  groupToggle?: boolean;
}) {
  const [q, setQ] = useState(initialQuery);
  const [hi, setHi] = useState(0);
  const [isOpen, setOpen] = useState(!popup);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const s = plain(q.trim());
  const chosen = new Set(picked.map((p) => p.key));
  const asEmail = (e: string): PersonOption => emailOption?.(e) ?? { key: 'email:' + e.toLowerCase(), name: e, sub: 'An email address', kind: 'email' };
  const found = useMemo(() => {
    const rows = options.filter((p) => (!popup || !chosen.has(p.key)) && (!s || plain(`${p.name} ${p.sub ?? ''} ${p.group ?? ''}`).includes(s)));
    const typed = emails && EMAIL.test(q.trim()) && !options.some((p) => plain(p.name) === s || p.key === 'email:' + s) ? [asEmail(q.trim())] : [];
    return [...rows.slice(0, max), ...typed];
  }, [options, s, popup, picked, emails, q, max]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setHi(0), [s]);
  const at = Math.min(hi, Math.max(0, found.length - 1));
  const choose = (p: PersonOption) => {
    if (p.disabled) return;
    if (!single && chosen.has(p.key)) onUnpick?.(p.key);
    else onPick(p);
    setQ('');
    if (!single) input.current?.focus();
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
      {!loading && !found.length && <p className="wpp-empty">{s ? <>No one found for “{q.trim()}”.{emails ? ' Type a whole email address to add someone new.' : ''}</> : empty ?? 'No one to choose yet.'}</p>}
      {groups.map((g, gi) => (
        <div key={g.name + gi} className="wpp-grp" role="group" aria-label={g.name || undefined}>
          {g.name && (
            <span className="wpp-grp-h">
              <span aria-hidden="true">{g.name}</span>
              {groupToggle && !single && !popup && g.rows.filter((r) => !r.disabled).length > 1 && (() => {
                const rows = g.rows.filter((r) => !r.disabled);
                const all = rows.every((r) => chosen.has(r.key));
                return <button type="button" className="wpp-grp-all" onClick={() => rows.forEach((r) => (all ? onUnpick?.(r.key) : !chosen.has(r.key) && onPick(r)))} aria-label={`${all ? 'Choose no one in' : 'Choose everyone in'} ${g.name}`}>{all ? 'None' : 'Everyone'}</button>;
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
            {onUnpick && <button type="button" aria-label={`Remove ${p.name}`} onClick={() => { onUnpick(p.key); input.current?.focus(); }}><WinCloseIcon /></button>}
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
          onBlur={() => { if (popup) window.setTimeout(() => setOpen(false), 120); }}
          onPaste={(e: ReactClipboardEvent<HTMLInputElement>) => {
            if (!emails) return;
            const text = e.clipboardData.getData('text');
            if (/[\s,;]/.test(text.trim()) && addEmails(text)) { e.preventDefault(); setQ(''); }
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setOpen(true);
              if (found.length) setHi((h) => (Math.min(h, found.length - 1) + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length);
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

type ToastMsg = { id: number; text: string };
let pushToast: ((t: ToastMsg) => void) | null = null;
let toastId = 1;
/** A small green message at the bottom centre for 2.5 seconds, for things that need no decision.
 * It never takes focus; screen readers hear it. */
export function showToast(text: string) {
  if (pushToast) pushToast({ id: toastId++, text });
  else console.info(text);
}

function ToastBody({ text }: { text: string }) {
  return (
    <div className="wn-toast">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.6 2.5L16 9.5" /></svg>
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
    const timer = window.setTimeout(() => setT(null), 2500);
    return () => window.clearTimeout(timer);
  }, [t]);
  return createPortal(<div className="wn-toast-wrap" role="status" aria-live="polite">{t && <ToastBody key={t.id} text={t.text} />}</div>, document.body);
}

/** The toast as a component, for screens that show it from their own state. It goes to the app's
 * toast when there is one (and shows itself where there isn't, such as a separate window). */
export function Toast({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  const done = useRef(onDismiss);
  done.current = onDismiss;
  const [own] = useState(() => !pushToast);
  useEffect(() => {
    if (!own) showToast(message);
    const timer = window.setTimeout(() => done.current(), 2500);
    return () => window.clearTimeout(timer);
  }, [message, own]);
  return own ? createPortal(<div className="wn-toast-wrap" role="status" aria-live="polite"><ToastBody text={message} /></div>, document.body) : null;
}
