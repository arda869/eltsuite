// The name of an open file, lesson, recording or video, renamed where it shows. One field for every bar.
// Clicking it picks the whole name, so typing replaces it; a second click puts the cursor in it. Enter or
// leaving keeps the new name, Escape brings the old one back, and an empty name becomes the old one again.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { tell } from '../lib/ask';
import { nameFailed } from '../lib/fileNames';
import { byTouch } from '../lib/touch';
import './file-name.css';

type Field = HTMLInputElement | HTMLTextAreaElement;

export function FileName({ value, label, onSave, onType, suggest, next, className = 'dp-title', least = 6, placeholder, maxLength = 160, disabled, wraps }: {
  value: string;
  label: string;
  /** Keeps the new name. Left out where every letter typed is already kept (`onType`). */
  onSave?: (name: string) => Promise<unknown> | void;
  /** Hears every letter, for a page that shows the name elsewhere too. */
  onType?: (name: string) => void;
  /** A name to offer when it is clicked, for a file that has none of its own yet. Leaving keeps it; Escape doesn’t. */
  suggest?: () => string;
  /** Where writing goes on after Enter: a selector for the page’s first field. */
  next?: string;
  className?: string;
  /** The least width, in letters. */
  least?: number;
  placeholder?: string;
  maxLength?: number;
  disabled?: boolean;
  /** A large title on a page: a long name goes on to another line. */
  wraps?: boolean;
}) {
  // What is typed, or a new name on its way to being kept; null shows `value`.
  const [draft, setDraft] = useState<string | null>(null);
  const editing = useRef(false);
  const fresh = useRef(false); // the click that opens it, which picks the whole name
  const was = useRef(value);
  const now = useRef({ draft, onSave, onType });
  now.current = { draft, onSave, onType };
  // The kept name has arrived, or someone else renamed it.
  useEffect(() => { if (!editing.current) setDraft(null); }, [value]);
  // Leaving the page while typing keeps the name. A page that hears every letter does this itself.
  useEffect(() => () => {
    const { draft: d, onSave: save, onType: hears } = now.current;
    const name = tidy(d ?? '');
    if (editing.current && !hears && name && name !== was.current) void Promise.resolve(save?.(name)).catch((e) => void tell(nameFailed(e)));
  }, []);

  // A page that hears every letter has it all in `value`, also when it gives the file another name itself.
  const shown = onSave ? draft ?? value : value;
  const type = (name: string) => { now.current.draft = name; setDraft(name); onType?.(name); };
  const finish = (el: Field) => {
    editing.current = false;
    el.scrollLeft = 0;
    const typed = onSave ? now.current.draft ?? value : value;
    const name = tidy(typed) || was.current;
    if (name !== typed) onType?.(name);
    if (name === was.current || !onSave) return setDraft(null);
    setDraft(name);
    Promise.resolve(onSave(name)).catch((e) => {
      if (!editing.current) setDraft(null);
      onType?.(was.current);
      void tell(nameFailed(e));
    });
  };
  const box = useRef<Field>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!wraps || !el) return;
    const fit = () => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
    fit(); void document.fonts?.ready.then(fit);
    const o = new ResizeObserver(fit); if (el.parentElement) o.observe(el.parentElement);
    return () => o.disconnect();
  }, [wraps, shown]);
  // One field either way: only its element differs.
  const Box = (wraps ? 'textarea' : 'input') as 'input';
  return (
    <Box
      ref={box as RefObject<HTMLInputElement>}
      {...(wraps ? { rows: 1 } : { size: Math.max(least, shown.length + 2) })}
      className={'file-name ' + className}
      value={shown}
      aria-label={label}
      placeholder={placeholder}
      maxLength={maxLength}
      disabled={disabled}
      spellCheck={false}
      autoComplete="off"
      onPointerDown={(e) => { fresh.current = document.activeElement !== e.currentTarget; }}
      onFocus={(e) => {
        editing.current = true; was.current = value;
        const el = e.currentTarget, offer = suggest?.() || value;
        type(offer);
        // The words offered are picked once they are in the box.
        if (offer !== value) requestAnimationFrame(() => document.activeElement === el && choose(el)); else choose(el);
      }}
      onMouseUp={(e) => {
        const el = e.currentTarget;
        // Dragging over part of the name keeps that part picked.
        if (fresh.current && !byTouch() && el.selectionStart === el.selectionEnd) el.select();
        fresh.current = false;
      }}
      onChange={(e) => type(wraps ? e.target.value.replace(/\n/g, ' ') : e.target.value)}
      onBlur={(e) => finish(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); if (next) window.setTimeout(() => writeOn(next), 0); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); type(was.current); e.currentTarget.blur(); }
      }}
    />
  );
}
// Named: the cursor goes on to the page, so the next words are written there.
function writeOn(next: string) {
  const el = [...document.querySelectorAll<HTMLElement>(next)].find((x) => x.getClientRects().length > 0);
  if (!el || (document.activeElement && document.activeElement !== document.body)) return;
  el.focus();
  if (el instanceof HTMLInputElement) el.setSelectionRange(el.value.length, el.value.length);
}
/** The whole name, to type over. With a finger, the end of it: a chosen name brings up the phone's own menu over the page. */
const choose = (el: Field) => (byTouch() ? el.setSelectionRange(el.value.length, el.value.length) : el.select());
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
