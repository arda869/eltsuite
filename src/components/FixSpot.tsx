import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import type { JSONContent } from '@tiptap/react';

// On a phone, a teacher looking at a lesson taps words to correct them (FixWords.tsx). This is the button of one such
// line, for the keyboard and a screen reader; it shows nothing until it is reached. A finger taps the words themselves.
// Nobody else has the context, so nobody else has the buttons.
export type Fixing = { open: string; /** Reached with a finger: no ring around it afterwards. */ quiet: boolean; words: Map<string, string>; press: (at: string) => void };
export const FixContext = createContext<Fixing | null>(null);

/** The words a button is for: the line it is in, or the choice in front of it. */
export const lineAt = (spot: Element) => (spot.classList.contains('for-choice') ? spot.previousElementSibling?.querySelector(':scope > span:last-child') : spot.parentElement) ?? spot;
export function wordsBox(spot: Element): DOMRect {
  const r = document.createRange(), el = lineAt(spot);
  if (el === spot.parentElement) { r.setStart(el, 0); r.setEndBefore(spot); } else r.selectNodeContents(el);
  return r.getBoundingClientRect();
}

export function FixSpot({ node, field, choice }: { node?: JSONContent | string; field?: string; choice?: boolean }) {
  const fix = useContext(FixContext), ref = useRef<HTMLButtonElement>(null);
  const place = typeof node === 'string' ? node : (node?.attrs?.fix as string | undefined), at = place && field ? `${place}|${field}` : place;
  const words = at ? fix?.words.get(at) : undefined, on = !!at && fix?.open === at;
  // It stands on its words, however the text is scaled.
  const stand = () => {
    const el = ref.current, box = el?.offsetParent;
    if (!el || !(box instanceof HTMLElement)) return;
    const w = wordsBox(el), b = box.getBoundingClientRect(), k = b.width / (box.offsetWidth || 1) || 1;
    Object.assign(el.style, { inset: 'auto', left: `${(w.left - b.left) / k - box.clientLeft - 6}px`, top: `${(w.top - b.top) / k - box.clientTop - 1}px`, width: `${w.width / k + 12}px`, height: `${w.height / k + 2}px` });
  };
  useLayoutEffect(() => { if (on) stand(); }, [on]);
  if (!fix || !at || !words) return null;
  return <button ref={ref} type="button" className={'fix-spot' + (choice ? ' for-choice' : '') + (on ? ' on' : '') + (fix.quiet ? ' quiet' : '')} data-fix={at} aria-label={`Correct “${words}”`} aria-haspopup="dialog" onFocus={stand} onClick={(e) => { e.stopPropagation(); e.preventDefault(); fix.press(at); }} />;
}
