import type { Editor } from '@tiptap/react';
import { createPortal } from 'react-dom';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { Glyph } from '../components/CommandIcons';
import { usePopPos } from '../editor/usePopPos';
import { autoFocusOk } from '../lib/keys';
import { useDismiss } from '../lib/useDismiss';
import { bookNow, emojiBook, emojiTone, offered, recentEmoji, setEmojiTone, usedEmoji } from './book';
import type { Emoji as Entry } from './data';
import { Emoji } from './Emoji';
import { inWords, TEACHING } from '../../functions/emoji/teaching.js';
import { insertEmoji } from './EmojiText';
import { toned } from './parse';
import { usePhone } from '../lib/useMedia';
import { PhoneSheet } from '../components/phone';
import './emoji.css';

// The emoji picker: find one by name, or look through the groups. It is the same in every toolbar and for reactions.
// Only the rows in sight are drawn, so the whole list opens at once.
// In a phone's sheet (`big`) each has a finger's room, and as many stand beside each other as fit.
const CAP = 28, CELL = 46;
const FACE: Record<string, string> = { 'Recently used': '🕒', Teaching: TEACHING.find((e) => e.id === 'teaching-my-hand-is-up')!.char, Faces: '🙂', People: '👋', 'Animals and nature': '🌿', 'Food and drink': '🍎', 'Travel and places': '🚗', Activities: '⚽', Things: '💡', Signs: '✅', Flags: '🚩' };
const TONES = ['No skin tone', 'Light', 'Medium light', 'Medium', 'Medium dark', 'Dark'];
type Row = { top: number; cap?: string; items: Entry[]; from: number };

export function EmojiPicker({ onPick, big }: { onPick: (emoji: string) => void; /** In a phone's sheet. */ big?: boolean }) {
  const COLS = big ? Math.max(6, Math.floor((Math.min(640, window.innerWidth) - 32) / CELL)) : 9, ROW = big ? 48 : 36, HIGH = big ? Math.max(3 * ROW, Math.min(8 * ROW, window.innerHeight - 340)) : 252;
  const [data, setData] = useState(bookNow), [failed, setFailed] = useState(false), [q, setQ] = useState(''), [tone, setTone] = useState(emojiTone), [at, setAt] = useState(0), [top, setTop] = useState(0);
  const [recent] = useState(recentEmoji), list = useRef<HTMLDivElement>(null), box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!data) emojiBook().then((d) => setData(d), () => setFailed(true)); }, [data]);
  // Once the window is in its place: until then it is hidden, and can't take the focus.
  useEffect(() => { if (big || !autoFocusOk) return; const f = requestAnimationFrame(() => box.current?.focus({ preventScroll: true })); return () => cancelAnimationFrame(f); }, []);
  const { rows, all, high, groups } = useMemo(() => {
    const rows: Row[] = [], all: Entry[] = [], groups: { name: string; top: number }[] = [];
    let y = 0;
    const add = (name: string, items: Entry[]) => {
      if (!items.length) return;
      if (name) { groups.push({ name, top: y }); rows.push({ top: y, cap: name, items: [], from: all.length }); y += CAP; }
      for (let i = 0; i < items.length; i += COLS) { rows.push({ top: y, items: items.slice(i, i + COLS), from: all.length + i }); y += ROW; }
      all.push(...items);
    };
    if (data && q.trim()) add('', data.searchEmoji(data.book, q).filter(offered));
    else if (data) {
      add('Recently used', recent.flatMap((c) => data.book.char.get(c) ?? []).filter(offered));
      data.book.groups.forEach((name, g) => add(name, data.book.all.filter((e) => e.group === g && offered(e))));
    }
    return { rows, all, high: y, groups };
  }, [data, q, recent, COLS, ROW]);
  const show = (y: number) => { if (list.current) { list.current.scrollTop = y; setTop(list.current.scrollTop); } };
  useLayoutEffect(() => { setAt(0); show(0); }, [q]);
  const inTone = (e: Entry) => (e.tones ? toned(e.char, tone) : e.char), now = all[at];
  const choose = (e: Entry) => { usedEmoji(e.char); onPick(inTone(e)); };
  const go = (n: number) => {
    const next = Math.max(0, Math.min(all.length - 1, n)), row = rows.find((r) => next >= r.from && next < r.from + r.items.length), el = list.current;
    setAt(next);
    if (!row || !el) return;
    if (row.top - CAP < el.scrollTop) show(row.top - CAP); else if (row.top + ROW > el.scrollTop + HIGH) show(row.top + ROW - HIGH);
  };
  // Up and down keep to the same place in the row, also from one group to the next.
  const upDown = (by: number) => {
    const lines = rows.filter((r) => r.items.length), i = lines.findIndex((r) => at >= r.from && at < r.from + r.items.length), to = lines[Math.max(0, Math.min(lines.length - 1, i + by))];
    if (to) go(to === lines[i] ? at : to.from + Math.min(at - lines[i].from, to.items.length - 1));
  };
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    const b = e.currentTarget, end = b.selectionStart === b.value.length && b.selectionEnd === b.value.length;
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown') upDown(1);
    else if (e.key === 'ArrowUp') upDown(-1);
    else if (e.key === 'PageDown') upDown(6);
    else if (e.key === 'PageUp') upDown(-6);
    else if (e.key === 'ArrowRight' && end) go(at + 1);
    else if (e.key === 'ArrowLeft' && (at > 0 || !b.value)) go(at - 1);
    else if (e.key === 'Enter') { if (now) choose(now); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const tall = q.trim() || !data ? HIGH + (big ? 52 : 38) : HIGH; // as tall without the row of groups
  const group = [...groups].reverse().find((g) => g.top <= top + 4)?.name, seen = rows.filter((r) => r.top + ROW > top - ROW && r.top < top + HIGH + ROW);
  return (
    <span className={'em-pick' + (big ? ' is-big' : '')} style={big ? { ['--em-cols' as string]: COLS } : undefined} onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}>
      <input ref={box} type="search" role="combobox" aria-expanded={!!all.length} aria-controls="em-list" aria-activedescendant={now ? 'em-' + at : undefined} aria-label="Find an emoji" placeholder="Find an emoji" autoComplete="off" spellCheck={false} data-spelling-ui="" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={keys} />
      {!q.trim() && data && (
        <span className="em-groups" role="group" aria-label="Groups">
          {groups.map((g) => (
            <button key={g.name} type="button" className={g.name === group ? 'on' : ''} aria-label={g.name} data-tip={g.name} aria-current={g.name === group || undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => { show(g.top); setAt(rows.find((r) => r.cap === g.name)?.from ?? 0); }}>
              <Emoji char={FACE[g.name]} size="18" />
            </button>
          ))}
        </span>
      )}
      {!all.length ? <span className="em-none" role="status" style={{ height: tall }}>{failed ? 'We couldn’t load the emoji. Check your connection and try again.' : !data ? 'One moment…' : 'No emoji with that name. Try another word.'}</span> : (
      <span ref={list} className="em-list" id="em-list" role="listbox" aria-label="Emoji" style={{ display: 'block', height: tall }} onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
        <span className="em-in" role="presentation" style={{ height: high }}>
          {seen.map((r) => r.cap ? <span key={r.cap} className="em-cap" role="presentation" style={{ top: r.top }}>{r.cap}</span> : (
            <span key={r.top} className="em-row" role="presentation" style={{ top: r.top }}>
              {r.items.map((e, i) => (
                <span key={e.char} id={'em-' + (r.from + i)} role="option" aria-selected={r.from + i === at} aria-label={e.name} className={'em-cell' + (r.from + i === at ? ' at' : '')}
                  onMouseDown={(ev) => ev.preventDefault()} onMouseMove={() => r.from + i !== at && setAt(r.from + i)} onClick={() => choose(e)}>
                  <Emoji char={inTone(e)} size={big ? '30' : '25'} />
                </span>
              ))}
            </span>
          ))}
        </span>
      </span>
      )}
      <span className="em-foot">
        <span className="em-name">{now?.name ?? ''}</span>
        <span className="em-tones" role="radiogroup" aria-label="Skin tone">
          {TONES.map((name, t) => (
            <button key={name} type="button" className="em-tone" role="radio" aria-checked={t === tone} aria-label={name} data-tip={name} onMouseDown={(e) => e.preventDefault()} onClick={() => { setEmojiTone(t); setTone(t); }}>
              <Emoji char={toned('✋', t)} size="18" />
            </button>
          ))}
        </span>
      </span>
    </span>
  );
}

/** The same picker beside a button that is in something small or scrolling: it stands over the page. On a phone it is a
    sheet, and with `stay` several can be picked there, one after another. */
export function EmojiWindow(props: { anchor: RefObject<HTMLElement>; onPick: (emoji: string) => void; onClose: () => void; stay?: boolean }) {
  return usePhone() ? <EmojiSheet {...props} /> : <EmojiFloat {...props} />;
}
function EmojiSheet({ anchor, onPick, onClose, stay }: Parameters<typeof EmojiWindow>[0]) {
  const [look] = useState(() => { const at = anchor.current && getComputedStyle(anchor.current), out: Record<string, string> = {}; for (const k of ['--accent', '--accent-text', '--app-deep']) { const v = at?.getPropertyValue(k); if (v) out[k] = v; } return out; });
  return <PhoneSheet title="Emoji" className="em-sheet" style={look} onClose={onClose} clear={stay}><EmojiPicker big onPick={(emoji) => { onPick(emoji); if (!stay) onClose(); }} /></PhoneSheet>;
}
function EmojiFloat({ anchor, onPick, onClose }: Parameters<typeof EmojiWindow>[0]) {
  const shut = () => { onClose(); anchor.current?.focus({ preventScroll: true }); };
  const pop = useDismiss<HTMLDivElement>(true, () => (pop.current?.contains(pop.current.ownerDocument.activeElement) ? shut() : onClose())), style = usePopPos(anchor, true, 340, 6, pop);
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  // Out here it keeps the colour of the app its button is in.
  const [accent] = useState(() => (anchor.current ? getComputedStyle(anchor.current).getPropertyValue('--accent') : ''));
  return createPortal(
    <div className="hl-pop em-pop" role="dialog" aria-label="Emoji" ref={pop} style={{ ...style, zIndex: 1480 /* over the small chat windows and any window its button is in */, ...(accent ? { ['--accent' as string]: accent } : {}) }} onClick={stop} onPointerDown={stop} onTouchStart={stop} onTouchMove={stop} onTouchEnd={stop}>
      <EmojiPicker onPick={(emoji) => { onPick(emoji); shut(); }} />
    </div>,
    anchor.current?.ownerDocument.body ?? document.body,
  );
}

/** The field in an item's settings that has the cursor, when it isn't this editor: a small editor of its own, or a plain box. */
function typingIn(editor: Editor) {
  const at = document.activeElement;
  if (!(at instanceof HTMLElement) || !at.closest('.el-win')) return null;
  if (at instanceof HTMLTextAreaElement || (at instanceof HTMLInputElement && ['text', 'search'].includes(at.type))) return at.readOnly || at.disabled ? null : at;
  const own = (at as HTMLElement & { editor?: Editor }).editor;
  return own && own !== editor && !own.isDestroyed ? own : null;
}
/** The toolbar's button: opens the picker and puts the emoji at the cursor. */
export function EmojiTool({ editor }: { editor: Editor }) {
  const phone = usePhone(), button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false), pop = useRef<HTMLSpanElement>(null), ref = useDismiss<HTMLSpanElement>(open && !phone, () => setOpen(false)), style = usePopPos(ref, open, 340, 6, pop);
  // A field beside the text (in the settings) has the cursor: the emoji goes there, not into the text.
  const into = useRef<Editor | HTMLInputElement | HTMLTextAreaElement | null>(null);
  const put = (emoji: string, quiet = false) => {
    const at = into.current;
    if (at instanceof HTMLInputElement || at instanceof HTMLTextAreaElement) { at.focus(); if (!document.execCommand('insertText', false, inWords(emoji))) { at.setRangeText(inWords(emoji), at.selectionStart ?? at.value.length, at.selectionEnd ?? at.value.length, 'end'); at.dispatchEvent(new InputEvent('input', { bubbles: true })); } }
    else insertEmoji(at && !at.isDestroyed ? at : editor, emoji, quiet);
  };
  return (
    <span className="hl-tool" ref={ref}>
      <button ref={button} type="button" className="tool" data-tip="Emoji" aria-label="Emoji" aria-haspopup="dialog" aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => { if (!open) into.current = typingIn(editor) ?? editor; setOpen((o) => !o); }}>
        <Glyph icon="emoji" />
      </button>
      {open && phone && <EmojiWindow anchor={button} stay onPick={(emoji) => put(emoji, true)} onClose={() => setOpen(false)} />}
      {open && !phone && <span className="hl-pop em-pop" role="dialog" aria-label="Emoji" ref={pop} style={style}><EmojiPicker onPick={(emoji) => { put(emoji); setOpen(false); }} /></span>}
    </span>
  );
}
