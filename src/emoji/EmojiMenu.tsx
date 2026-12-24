import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useHeldHeight } from '../components/heldHeight';
import { composing } from '../lib/keys';
import { asking, dismiss, onAsking, pick } from './ask';
import { bookNow, emojiBook, inMyTone, offered } from './book';
import { Emoji } from './Emoji';

// The short name that was being typed, or its first. A long one would push the name out.
const shortOf = (short: string[], typed: string) => { const s = short.find((x) => x.startsWith(typed.toLowerCase())) ?? short[0] ?? ''; return s && s.length < 14 ? `:${s}:` : ''; };

// The list by the caret after a colon and two letters: one for the whole app.
function EmojiMenu() {
  const [, tick] = useReducer((n: number) => n + 1, 0), [index, setIndex] = useState(0), [book, setBook] = useState(bookNow);
  const mouse = useRef(false), list = useRef<HTMLDivElement>(null), first = useRef({ at: '', n: 0 });
  useEffect(() => onAsking(() => { setIndex(0); tick(); }), []);
  const a = asking(), items = useMemo(() => (a && book ? book.searchEmoji(book.book, a.name, 24).filter(offered).slice(0, 8) : []), [a, book]);
  const open = !!a && items.length > 0, key = open ? 'c' + a.from : '';
  useEffect(() => { if (a && !book) void emojiBook().then((b) => setBook(b), () => {}); }, [a, book]);
  useHeldHeight(list, key);
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => {
      if (composing(e) || !a.place.field.contains(e.target as Node) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowDown') setIndex((i) => (i + 1) % items.length);
      else if (e.key === 'ArrowUp') setIndex((i) => (i - 1 + items.length) % items.length);
      else if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') pick(items[index] ?? items[0]);
      else if (e.key === 'Escape') dismiss();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', on, true);
    // It stays by its colon when the page moves under it.
    window.addEventListener('scroll', tick, true);
    window.addEventListener('resize', tick);
    return () => { window.removeEventListener('keydown', on, true); window.removeEventListener('scroll', tick, true); window.removeEventListener('resize', tick); };
  });
  // The field says which one is chosen to a screen reader.
  useEffect(() => {
    const el = a?.place.field;
    if (!open || !el) return;
    el.setAttribute('aria-activedescendant', 'emoji-o-' + index);
    el.setAttribute('aria-controls', 'emoji-list');
    return () => { el.removeAttribute('aria-activedescendant'); el.removeAttribute('aria-controls'); };
  }, [a, open, index]);
  if (!open) { first.current.at = ''; return null; }
  if (first.current.at !== key) first.current = { at: key, n: items.length };
  // Under the colon, or over it when there is no room.
  const c = a.place.at(a.from), h = 42 + first.current.n * (window.innerWidth <= 820 ? 44 : 36), under = c.bottom + 6 + h <= window.innerHeight - 8;
  return (
    <div ref={list} className="mention-menu emoji-menu" id="emoji-list" role="listbox" aria-label="Emoji" onMouseMove={() => (mouse.current = true)}
      style={{ position: 'fixed', ...(under ? { top: c.bottom + 6 } : { bottom: Math.min(window.innerHeight - c.top + 6, Math.max(8, window.innerHeight - h - 8)) }), left: Math.max(8, Math.min(c.left, window.innerWidth - 288)) }}>
      <span className="slash-group" aria-hidden="true">Emoji</span>
      {items.map((e, i) => (
        <div key={e.char} id={'emoji-o-' + i} role="option" aria-selected={i === index} aria-label={e.name} className={'mention-item' + (i === index ? ' on' : '')}
          onMouseDown={(ev) => { ev.preventDefault(); pick(e); }} onMouseMove={() => mouse.current && i !== index && setIndex(i)}>
          <Emoji char={inMyTone(e)} size="22" />
          <span>{e.name}</span>
          <small aria-hidden="true">{shortOf(e.short, a.name)}</small>
        </div>
      ))}
    </div>
  );
}
export function mountEmojiMenu() {
  const host = document.createElement('div');
  document.body.append(host);
  createRoot(host).render(<EmojiMenu />);
}
