import { inWords } from '../../functions/emoji/teaching.js';
import { apart, picked, picksSent } from '../lib/tagPicks';
import { usePicks } from '../lib/usePicks';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { PersonFace } from '../components/avatars';
import { UiIcon } from '../components/UiIcon';
import { CodeKey } from '../components/CodeKey';
import { usePhone } from '../lib/useMedia';
import { moreRef, openMore, type MenuItem } from '../components/ContextMenu';
import { FloatBy } from '../components/FloatBy';
import { Emoji } from '../emoji/Emoji';
import { EmojiWindow } from '../emoji/EmojiPicker';
import { tell } from '../lib/ask';
import { when } from '../collab/Comments';
import { keepUnsent, oftenLike, unsentIn, wrote, type Note, type Place, type Said, type Who } from './model';

// A comment and its answers, the same in every place.

const FACES: [string, string][] = [['👍', 'I agree'], ['❤️', 'Love it'], ['😄', 'That made me smile'], ['🎉', 'Well done'], ['💡', 'Good idea'], ['👏', 'Bravo']];
export const Smile = ({ size = 18 }: { size?: number }) => <svg className="ui-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M8.6 14.2c1.8 2.3 5 2.3 6.8 0M9.2 9.8v.4M14.8 9.8v.4" strokeWidth="1.8" /></svg>;
const At = () => <svg className="ui-icon" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3.6" /><path d="M15.6 8.4v4.7c0 3.4 4.9 3 4.9-1.1a8.5 8.5 0 1 0-3.6 7" /></svg>;
/** The tick that is drawn as a comment is marked as done. */
export const Tick = ({ size = 18 }: { size?: number }) => <svg className="cx-tick" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} /></svg>;

// Names written with @ stand out.
function Words({ text, people }: { text: string; people: Who[] }) {
  const names = people.map((p) => p.name).filter(Boolean).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!names.length || !text.includes('@')) return <>{text}</>;
  return <>{text.split(new RegExp(`(@(?:${names.join('|')}))`)).map((x, i) => (i % 2 ? <b key={i} className="cx-at">{x}</b> : x))}</>;
}

/** Where a comment or an answer is written. Enter sends, Shift+Enter makes a new line. */
export function Write({ place, value, onChange, onSend, onLeave, label, sendLabel, auto, note, cancel, onEsc }: { place: Pick<Place, 'me' | 'people' | 'setTyping'>; value: string; onChange: (t: string) => void; onSend: (t: string) => void; onLeave: () => void; label: string; sendLabel: string; auto?: boolean; note: string; cancel?: boolean; /** Escape puts it away and keeps the words; without it, it does what Cancel does. */ onEsc?: () => void }) {
  const box = useRef<HTMLTextAreaElement>(null), face = useRef<HTMLButtonElement>(null), list = useId();
  const [emoji, setEmoji] = useState(false), [on, setOn] = useState(0), [shut, setShut] = useState(''), [caret, setCaret] = useState(0), [here, setHere] = useState(false);
  usePicks(value);
  useEffect(() => { if (auto) box.current?.focus({ preventScroll: true }); }, [auto]);
  useLayoutEffect(() => { const b = box.current; if (b) { b.style.height = 'auto'; b.style.height = Math.min(160, b.scrollHeight + 2) + 'px'; } }, [value]);
  useEffect(() => () => place.setTyping(null), []); // eslint-disable-line react-hooks/exhaustive-deps
  const naming = /(?:^|\s)@([\p{L}\p{N}]*(?: [\p{L}]*)?)$/u.exec(value.slice(0, caret));
  const who = naming && here && shut !== '@' ? place.people.filter((p) => p.id !== place.me.id && p.name.toLowerCase().split(' ').some((_, i, all) => all.slice(i).join(' ').startsWith(naming[1].toLowerCase()))).slice(0, 5) : [];
  const usual = !who.length && here && shut !== value ? oftenLike(place.me.id, value) : [];
  const n = who.length || usual.length, at = Math.min(on, n - 1);
  const put = (text: string, to = text.length) => { onChange(text); setCaret(to); setOn(0); requestAnimationFrame(() => { box.current?.focus({ preventScroll: true }); box.current?.setSelectionRange(to, to); }); };
  const name = (p: Who) => { picked(p.name, p.id); const from = caret - naming![1].length; put(value.slice(0, from) + p.name + ' ' + value.slice(caret), from + p.name.length + 1); };
  const insert = (emoji: string) => { const x = inWords(emoji); const b = box.current, i = b?.selectionStart ?? value.length, j = b?.selectionEnd ?? i; put(value.slice(0, i) + x + value.slice(j), i + x.length); };
  const take = (i: number) => (who.length ? name(who[i]) : put(usual[i]));
  const send = () => { const t = value.trim(); if (!t) return; wrote(place.me.id, t); place.setTyping(null); picksSent(t); onSend(t); };
  return (
    <div className="cx-write" onClick={(e) => e.stopPropagation()}>
      <div className="cx-box">
        <textarea ref={box} rows={1} value={value} aria-label={label} placeholder={label} enterKeyHint="send" aria-autocomplete="list" aria-controls={n ? list : undefined} aria-activedescendant={n && (who.length || on) ? `${list}-${at}` : undefined}
          onFocus={() => setHere(true)} onBlur={() => { setHere(false); place.setTyping(null); }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          onChange={(e) => { onChange(e.target.value); setCaret(e.target.selectionStart); setOn(0); setShut(''); place.setTyping(e.target.value.trim() ? note : null); }}
          onKeyDown={(e) => {
            if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return; // to the next comment
            e.stopPropagation();
            if (n && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setOn((at + (e.key === 'ArrowDown' ? 1 : n - 1)) % n); return; }
            if (n && e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); take(at); return; }
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (who.length || (usual.length && on > 0)) take(at); else send(); return; }
            if (e.key === 'Escape') { e.preventDefault(); if (n) setShut(who.length ? '@' : value); else (onEsc ?? onLeave)(); }
          }} />
        <span className="cx-tools">
          <button type="button" ref={face} className="cx-ib" aria-label="Add an emoji" data-tip="Emoji" onMouseDown={(e) => e.preventDefault()} onClick={() => setEmoji((v) => !v)}><Smile /></button>
          {place.people.length > 1 && <button type="button" className="cx-ib" aria-label="Name someone" data-tip="Name someone (@)" onMouseDown={(e) => e.preventDefault()} onClick={() => insert((!value || /\s$/.test(value) ? '' : ' ') + '@')}><At /></button>}
          <span className="cx-grow" />
          {cancel && <button type="button" className="cx-quiet" onMouseDown={(e) => e.preventDefault()} onClick={onLeave}>Cancel</button>}
          <button type="button" className="cx-send" aria-label={sendLabel} data-tip={`${sendLabel} (Enter)`} disabled={!value.trim()} onMouseDown={(e) => e.preventDefault()} onClick={send}><UiIcon name="send" size={18} /></button>
        </span>
      </div>
      {n > 0 && <ul className={'cx-offer' + (who.length ? '' : ' usual')} role="listbox" id={list} aria-label={who.length ? 'People' : 'Your saved comments'}>
        {!who.length && <li className="cx-offer-h" role="presentation">You often write</li>}
        {(who.length ? who : usual).map((x, i) => <li key={typeof x === 'string' ? x : x.id} id={`${list}-${i}`} role="option" aria-selected={i === at} className={i === at ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); take(i); }} onMouseEnter={() => setOn(i)}>
          {typeof x === 'string' ? <span>{x}</span> : <><PersonFace id={x.id} name={x.name} size={24} /><span>{x.name}</span>{apart(x, place.people, true) && <small className="cx-apart">{apart(x, place.people, true)}</small>}</>}
          {i === at && <kbd>Tab</kbd>}
        </li>)}
      </ul>}
      {emoji && <EmojiWindow anchor={face} onPick={insert} onClose={() => setEmoji(false)} />}
    </div>
  );
}

function React({ s, place, note, show }: { s: Said; place: Place; note: string; show: boolean }) {
  const all = Object.entries(s.re ?? {}), kinds = [...new Set(all.map(([, e]) => e))], mine = s.re?.[place.me.id];
  const name = (id: string) => (id === place.me.id ? 'You' : place.people.find((p) => p.id === id)?.name ?? 'Someone');
  const pick = (e: string) => place.react?.(note, s.key, mine === e ? null : e);
  if (!kinds.length && !show) return null;
  return (
    <span className="cx-re" onClick={(e) => e.stopPropagation()}>
      {kinds.map((k) => { const by = all.filter(([, e]) => e === k).map(([id]) => name(id)); return <button key={k} type="button" className={'cx-chip' + (mine === k ? ' on' : '')} aria-pressed={mine === k} disabled={!place.react} aria-label={`${k} ${by.join(', ')}`} data-tip={by.join(', ')} onClick={() => pick(k)}><Emoji char={k} size="16" />{by.length > 1 && by.length}</button>; })}
    </span>
  );
}
function ReactButton({ s, place, note }: { s: Said; place: Place; note: string }) {
  const [open, setOpen] = useState(false), [more, setMore] = useState(false), at = useRef<HTMLButtonElement>(null), row = useRef<HTMLSpanElement>(null), mine = s.re?.[place.me.id];
  useEffect(() => { if (!open) return; row.current?.querySelector('button')?.focus({ preventScroll: true }); const f = (e: Event) => { if (!at.current?.parentElement?.contains(e.target as Node)) setOpen(false); }; document.addEventListener('pointerdown', f); return () => document.removeEventListener('pointerdown', f); }, [open]);
  const pick = (e: string) => { place.react?.(note, s.key, mine === e ? null : e); setOpen(false); at.current?.focus({ preventScroll: true }); };
  return (
    <span className="cx-reb" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (open && e.key === 'Escape') { e.stopPropagation(); setOpen(false); at.current?.focus({ preventScroll: true }); } }}>
      <button type="button" ref={at} className="cx-ib" aria-label="React" aria-haspopup="true" aria-expanded={open} data-tip={open ? undefined : 'React'} onClick={() => setOpen((v) => !v)}><Smile /></button>
      {open && <FloatBy className="cx-faces" role="group" label="Reactions"><span ref={row} onKeyDown={(e) => { const b = [...(row.current?.querySelectorAll('button') ?? [])], i = b.indexOf(document.activeElement as HTMLButtonElement); if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); b[(i + (e.key === 'ArrowRight' ? 1 : b.length - 1)) % b.length]?.focus(); } }}>
        {FACES.map(([c, l]) => <button key={c} type="button" className={mine === c ? 'on' : ''} aria-label={l} data-tip={l} onClick={() => pick(c)}><Emoji char={c} size="20" /></button>)}
        <button type="button" aria-label="More emoji" data-tip="More" onClick={() => { setOpen(false); setMore(true); }}><UiIcon name="plus" size={16} /></button>
      </span></FloatBy>}
      {more && <EmojiWindow anchor={at} onPick={(c) => place.react?.(note, s.key, c)} onClose={() => setMore(false)} />}
    </span>
  );
}

function One({ s, place, note, open, first, acts }: { s: Said; place: Place; note: string; open: boolean; first: boolean; acts?: ReactNode }) {
  const [copied, setCopied] = useState(false), [editing, setEditing] = useState(false), [text, setText] = useState(s.text), [menu, setMenu] = useState(false);
  const copy = () => { const l = place.link!(note); void navigator.clipboard.writeText(l).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2500); }, () => void tell('We couldn’t copy the link. Allow clipboard access for this site and try again.')); };
  const items = (): MenuItem[] => [
    ...(first && place.link ? [{ label: 'Copy link to this comment', icon: 'link', onClick: copy }] : []),
    ...(place.edit && s.mayEdit ? [{ label: 'Edit', icon: 'edit', onClick: () => { setText(s.text); setEditing(true); } }] : []),
    ...(place.remove && s.mayDelete ? [{ label: 'Delete', icon: 'trash', danger: true, onClick: () => place.remove!(note, s.key) }] : []),
  ];
  const has = open && items().length > 0;
  return (
    <div className="cx-one" data-menu-row>
      <span className="cx-face"><PersonFace id={s.from ? undefined : s.id} name={s.name} size={first ? 32 : 24} /></span>
      <div className="cx-by"><b>{s.name}</b>{copied ? <time role="status">Link copied</time> : <time title={new Date(s.at).toLocaleString('en-GB')}>{when(s.at)}{s.edited ? ' · edited' : ''}</time>}</div>
      {open && !editing && <span className="cx-acts" onClick={(e) => e.stopPropagation()}>
        {place.react && <ReactButton s={s} place={place} note={note} />}
        {has && <button type="button" ref={moreRef(items)} className="cx-ib" aria-label="More options" aria-haspopup="menu" aria-expanded={menu} data-tip="More" onClick={(e) => { setMenu(true); openMore(e.currentTarget, items(), () => setMenu(false)); }}><UiIcon name="more" size={18} /></button>}
        {acts}
      </span>}
      {editing
        ? <Write place={place} note={note} auto value={text} onChange={setText} label="Change your comment" sendLabel="Save" cancel onLeave={() => setEditing(false)} onSend={(t) => { setEditing(false); if (t !== s.text) void place.edit?.(note, s.key, t).then((ok) => { if (!ok) { setText(t); setEditing(true); } }); }} />
        : <p className="cx-said"><Words text={s.text} people={place.people} />{s.from && <small>{s.from}</small>}</p>}
      {!editing && <React s={s} place={place} note={note} show={false} />}
    </div>
  );
}

/** One comment with its answers, and a place to write one. */
export function Talk({ n, place, finishing, onDone, close }: { n: Note; place: Place; finishing: boolean; onDone: () => void; close: ReactNode }) {
  const [text, setText] = useState(() => unsentIn(place, n.id)), [all, setAll] = useState(false), scroll = useRef<HTMLDivElement>(null);
  const [head, ...rest] = n.said, typing = place.typing[n.id] ?? [], hidden = !all && rest.length > 4 ? rest.length - 3 : 0;
  const many = rest.length, had = useRef(many);
  useEffect(() => { if (many > had.current) scroll.current?.scrollTo({ top: 1e6, behavior: 'smooth' }); had.current = many; }, [many]);
  const type = (t: string) => { keepUnsent(place, n.id, t); setText(t); };
  const leave = () => { place.setOpen(null); place.back(); };
  if (n.change) return (
    <div className="cx-talk is-change">
      <div className="cx-one">
        <span className="cx-face"><PersonFace id={head.id} name={head.name} size={32} /></span>
        <div className="cx-by"><b>{head.name}</b><time>{n.change.out && n.change.put ? 'Suggests a change' : n.change.put ? 'Suggests adding' : 'Suggests deleting'}</time></div>
        <span className="cx-acts">{close}</span>
        <Swap change={n.change} />
      </div>
      {place.accept && <div className="cx-yesno"><button type="button" className="cx-btn" onClick={() => place.accept!(n.id, false)}>Reject</button><button type="button" className="cx-btn main" onClick={() => place.accept!(n.id, true)}>Accept</button></div>}
    </div>
  );
  const done = !n.done && place.done && <button type="button" className={'cx-ib cx-done' + (finishing ? ' on' : '')} aria-label="Mark as done" data-tip={finishing ? undefined : 'Mark as done'} onClick={onDone}>{finishing ? <Tick /> : <UiIcon name="check" size={18} />}</button>;
  return (
    <div className="cx-talk">
      <div className="cx-scroll" ref={scroll}>
        <One s={head} place={place} note={n.id} open={!n.done} first acts={<>{done}{close}</>} />
        {hidden > 0 && <button type="button" className="cx-earlier" onClick={() => setAll(true)}>Show {hidden} earlier replies</button>}
        {rest.slice(hidden).map((s) => <One key={s.key} s={s} place={place} note={n.id} open={!n.done} first={false} />)}
      </div>
      {typing.length > 0 && <span className="cx-typing" role="status"><i /><i /><i /> {typing.length === 1 ? `${typing[0].name.split(' ')[0]} is writing` : `${typing.length} people are writing`}</span>}
      {place.extra?.(n.id)}
      {n.done && <div className="cx-was"><span><UiIcon name="check" size={16} /> Done</span>{place.reopen && <button type="button" className="cx-btn" onClick={() => place.reopen!(n.id)}>Open again</button>}</div>}
      {place.canReply && !n.done && <Write place={place} note={n.id} auto value={text} onChange={type} label="Reply" sendLabel="Send" onLeave={leave} onSend={(t) => { type(''); void place.reply(n.id, t).then((ok) => { if (!ok) { keepUnsent(place, n.id, t); setText((now) => now || t); } }); }} />}
    </div>
  );
}
/** A suggested change of words: what goes out, and what comes in its place. */
export const Swap = ({ change }: { change: { out: string; put: string } }) => <p className="cx-said cx-swap">{change.out && <del>{change.out}</del>}{change.out && change.put && <svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="to"><path d="M1 6h15M11.5 1.5 16 6l-4.5 4.5" /></svg>}{change.put && <ins>{change.put}</ins>}</p>;

/** The comment being written. Closing it keeps the words; Cancel lets them go. */
export function Draft({ place, close, quote }: { place: Place; close: ReactNode; quote?: boolean }) {
  const phone = usePhone();
  return (
    <div className="cx-talk is-new">
      <div className="cx-one cx-me"><span className="cx-face"><PersonFace id={place.me.id} name={place.me.name} size={32} /></span><div className="cx-by"><b>{place.me.name}</b></div><span className="cx-acts">{close}</span></div>
      {quote && place.draft?.quote && <p className="cx-quote">{place.draft.quote}</p>}
      {place.codes && <div className="cx-codes" role="group" aria-label="Correction codes">{place.codes.map((c) => <button key={c.code} type="button" className={c.code.length > 5 ? 'plain' : undefined} aria-label={c.meaning} data-tip={c.meaning} onMouseDown={(e) => e.preventDefault()} onClick={c.give}>{c.code}</button>)}</div>}
      {/* On a phone there is nothing to point with, so what they mean is behind the same words as a learner has. */}
      {phone && place.codes && <CodeKey codes={place.codes.filter((c) => c.code.length <= 5)} />}
      {place.extra?.('draft')}
      <Write place={place} note="draft" auto value={place.text} onChange={place.setText} label="Write a comment" sendLabel="Send" cancel onLeave={place.cancel} onEsc={place.shut} onSend={place.send} />
    </div>
  );
}
