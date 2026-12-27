import { T } from '../lib/motion';
import './comments.css';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PersonFace } from '../components/avatars';
import { UiIcon } from '../components/UiIcon';
import { showUndo } from '../components/UndoToast';
import { typingIn } from '../lib/keys';
import { hintOf, tipOf } from '../lib/shortcuts';
import { usePhone } from '../lib/useMedia';
import { Draft, Talk, Tick } from './Talk';
import { askedComment, level, paperOf, type Box, type Ground, type Note, type Place } from './model';
import { keepIn, putBy, type Side } from './placing';

// The comments of a place, drawn over its page: a small face at the page's edge for each, and the open conversation by
// its words. Nothing here is part of the page: opening, writing or answering a comment never moves or resizes a line of
// it. On a phone the conversation opens at the foot of the screen, above the keyboard.

type Seen = { at: Record<string, Box[]>; ground: Ground; y: number };
type Props = {
  place: Place; /** What the comments are over. */ host: HTMLElement;
  /** The page scrolls inside this: the faces stand over everything and follow it. Without it they are in the page. */ scroller?: HTMLElement | null;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const round = (b: Box): Box => ({ left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom) });
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** What a press there never closes: the conversation itself, and what opens from it. */
const OURS = '.cx-layer, .cx-list, .em-pop, [role=menu], .menu-sheet, .undo-toast-wrap, .tip, .ask-back, [role=alertdialog], .mk-codes';

// Under the bars that stay at the top of the window.
const BARS = '.topbar, .dp-bar, .cd-bar, .cd-pagebar, .pds-bar, .live-bar, .lx-bar';
const underBars = () => [...document.querySelectorAll<HTMLElement>(BARS)].reduce((y, el) => { const r = el.getBoundingClientRect(); return r.height && r.height < 220 && r.top < 140 && r.bottom > y && /sticky|fixed/.test(getComputedStyle(el).position + getComputedStyle(el.parentElement ?? el).position) ? r.bottom : y; }, 0);
const viewOf = (scroller?: HTMLElement | null): Box => {
  const w = document.documentElement.clientWidth, h = window.innerHeight;
  if (!scroller || scroller === document.documentElement) return { left: 0, top: underBars(), right: w, bottom: h };
  const r = scroller.getBoundingClientRect();
  return { left: Math.max(0, r.left), top: Math.max(0, r.top), right: Math.min(w, r.right), bottom: Math.min(h, r.bottom) };
};
/** The row of a comment in the list: where its conversation opens when its words aren't on the screen. */
const rowOf = (id: string): Box[] => { const el = [...document.querySelectorAll<HTMLElement>(`[data-comment-row="${CSS.escape(id)}"]`)].find((x) => x.getBoundingClientRect().width > 0); return el ? [el.getBoundingClientRect()] : []; };

export function OnPage({ place, host, scroller }: Props) {
  const phone = usePhone(), [seen, setSeen] = useState<Seen | null>(null), [hover, setHover] = useState<string | null>(null), [fin, setFin] = useState<string | null>(null);
  // A comment being written that was put away for now: its number.
  const [aside, setAside] = useState(0);
  const now = useRef({ place, seen }); now.current.place = place;
  // Where everything is. Looked at again after each change of the page, and compared, so nothing is drawn twice.
  const look = useCallback(() => {
    const { place } = now.current, o = scroller ? { left: 0, top: 0 } : host.getBoundingClientRect(), at: Record<string, Box[]> = {};
    const move = (b: Box) => round({ left: b.left - o.left, right: b.right - o.left, top: b.top - o.top, bottom: b.bottom - o.top });
    for (const id of [...place.notes.filter((n) => !n.done).map((n) => n.id), ...(place.draft ? ['draft'] : [])]) { const l = place.linesOf(id); if (l.length) at[id] = l.map(move); }
    if (place.chosen) at.chosen = [move(place.chosen)];
    const g = place.ground(), next: Seen = { at, ground: { sheet: move(g.sheet), text: move(g.text), limit: Math.round(g.limit - o.left) }, y: Math.round(scroller ? 0 : o.top + window.scrollY) };
    if (!same(next, now.current.seen)) { now.current.seen = next; setSeen(next); }
  }, [host, scroller]);
  useLayoutEffect(look);
  useEffect(() => {
    let f = 0;
    const again = () => { cancelAnimationFrame(f); f = requestAnimationFrame(look); }, ro = new ResizeObserver(again);
    ro.observe(host); if (scroller) { ro.observe(scroller); document.addEventListener('scroll', again, true); }
    window.addEventListener('resize', again);
    const t = window.setInterval(look, 900); // pictures that arrive late, a pane that slid
    return () => { cancelAnimationFrame(f); ro.disconnect(); document.removeEventListener('scroll', again, true); window.removeEventListener('resize', again); window.clearInterval(t); };
  }, [look, host, scroller]);

  const writing = !!place.draft && aside !== place.draft.n, front = writing ? 'draft' : place.open;
  /** Put away: what is written stays, and its face stays at the edge of the page. */
  const shut = (back = true) => {
    const { place } = now.current;
    if (place.draft && aside !== place.draft.n) { if (place.text.trim()) setAside(place.draft.n); else place.cancel(); } else place.setOpen(null);
    if (back) place.back();
  };
  const shutNow = useRef(shut); shutNow.current = shut;
  // A press anywhere else closes it.
  useEffect(() => {
    if (!front) return;
    const f = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest?.(OURS)) shutNow.current(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.em-pop, [role=menu]')) { e.preventDefault(); shutNow.current(); } };
    document.addEventListener('pointerdown', f, true); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('pointerdown', f, true); document.removeEventListener('keydown', k); };
  }, [!!front]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opened from the list, a link or the keyboard: its words come into sight.
  const linesOf = (id: string) => { const l = place.linesOf(id); return l.length ? l : rowOf(id); };
  useEffect(() => {
    if (!front || phone) return;
    let tries = 0, t = 0;
    const show = () => {
      const l = now.current.place.linesOf(front); if (!l.length) { if (++tries < 30) t = window.setTimeout(show, 120); return; }
      const v = viewOf(scroller), top = l[0].top, end = l[l.length - 1].bottom;
      if (top < v.top + 8 || Math.min(end, top + (v.bottom - v.top) / 2) > v.bottom - 8) (scroller && scroller !== document.documentElement ? scroller : window).scrollBy({ top: top - v.top - (v.bottom - v.top) * .38, behavior: calm() ? 'auto' : 'smooth' });
    };
    show();
    return () => window.clearTimeout(t);
  }, [front]); // eslint-disable-line react-hooks/exhaustive-deps
  // An address with ?comment= opens it, once.
  const [asked, setAsked] = useState(askedComment);
  useEffect(() => { const f = () => setAsked(askedComment()); window.addEventListener('popstate', f); return () => window.removeEventListener('popstate', f); }, []);
  useEffect(() => { if (!asked || !place.notes.some((n) => n.id === asked)) return; setAsked(null); place.setOpen(asked); }); // eslint-disable-line react-hooks/exhaustive-deps

  const order = seen ? place.notes.filter((n) => seen.at[n.id]).sort((a, b) => seen.at[a.id][0].top - seen.at[b.id][0].top || seen.at[a.id][0].left - seen.at[b.id][0].left) : [];
  const finish = (n: Note) => {
    if (fin) return;
    setFin(n.id);
    window.setTimeout(() => { const { place } = now.current; place.done?.(n.id); place.setOpen(null); setFin(null); if (place.reopen) showUndo('Marked as done.', () => now.current.place.reopen?.(n.id)); place.back(); }, calm() ? 250 : T.move + T.show);
  };
  const keys = (e: React.KeyboardEvent) => {
    if (!e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && order.length && !writing && !typingIn(e.target) && !(e.target as HTMLElement).closest('[role=menu]')) { e.preventDefault(); const i = order.findIndex((n) => n.id === (place.open ?? hover)); place.setOpen(order[(i + (e.key === 'ArrowDown' ? 1 : order.length - 1) + order.length) % order.length].id); }
  };
  if (!seen) return null;
  const { at, ground: g } = seen, waiting = place.draft && !writing && at.draft ? place.draft : null;
  const said = (n: Note) => `${n.change ? 'Suggestion' : 'Comment'} by ${n.said[0].name}${n.quote ? ` on “${n.quote.slice(0, 60)}”` : ''}`;
  const colour = (c: string) => ({ ['--cn' as string]: c });
  const inWindow = host.closest('.wn-back') ? ' in-window' : '';

  // Small faces by the page's edge, one for each comment, level with its words.
  // They stand clear of the words: by the edge, or over it where the margin is narrow. Where there is no room for that, and on a
  // phone, the face is as large as the margin lets it be; what is pressed is 30 px.
  const margin = g.limit - g.text.right, slim = phone || margin < 34, s = slim ? 30 : 28, left = slim ? g.limit - s : Math.min(Math.max(g.sheet.right - s - 8, Math.min(g.text.right + 4, g.sheet.right - 8)), g.limit - s - 2), small = Math.max(10, Math.min(20, margin - 4)), off = Math.max(2, (Math.min(margin, 28) - small) / 2);
  const inPhone = slim ? { ['--in' as string]: off + 'px' } : {};
  const y = level([...order.map((n) => n.id), ...(waiting ? ['draft'] : [])].map((id) => ({ id, want: (at[id][0].top + at[id][0].bottom) / 2 - s / 2, h: s })), place.open, phone ? 0 : 6);
  const faces = <>{order.map((n) => { const last = n.said.length, busy = place.typing[n.id]?.length; return (
    <button key={n.id} type="button" className={'cx-dot' + (front === n.id ? ' on' : '') + (n.change ? ' change' : '') + (fin === n.id ? ' fin' : '')} style={{ left, top: 0, width: s, height: s, transform: `translateY(${y[n.id]}px)`, ...colour(n.colour), ...inPhone }} data-note={n.id} aria-haspopup="dialog" aria-label={`${said(n)}${last > 1 ? `, ${last - 1} ${last === 2 ? 'reply' : 'replies'}` : ''}`} aria-expanded={front === n.id} data-tip={front === n.id ? undefined : n.change ? `${n.said[0].name} suggests a change` : `${n.said[0].name}: ${n.said[0].text.slice(0, 80)}`}
      onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(n.id)} onBlur={() => setHover(null)} onClick={() => (front === n.id ? shut() : place.setOpen(n.id))}>
      {fin === n.id ? <Tick size={slim ? small : 16} /> : <PersonFace id={n.said[0].from ? undefined : n.said[0].id} name={n.said[0].name} size={slim ? small : s - 4} />}
      {busy ? <span className="cx-dot-n busy"><i /><i /><i /></span> : last > 1 && <span className="cx-dot-n">{last}</span>}
    </button>); })}
    {waiting && <button type="button" className="cx-dot waiting" style={{ left, top: 0, width: s, height: s, transform: `translateY(${y.draft}px)`, ...colour(paperOf(place.me.id)), ...inPhone }} aria-label="Your comment, not sent yet" data-tip="Your comment, not sent yet" onClick={() => { place.setOpen(null); setAside(0); }}><UiIcon name="edit" size={slim ? small : 16} /></button>}
  </>;
  const add = place.chosen && !writing && at.chosen && <button type="button" className="cx-add" style={{ left: phone ? g.limit - 48 : Math.min(g.sheet.right - 42, g.limit - 44), top: (at.chosen[0].top + at.chosen[0].bottom) / 2 - 18 }} aria-label="Add a comment" aria-keyshortcuts={place.beginKey ? hintOf(place.beginKey) : undefined} data-tip={place.beginKey ? tipOf('Add a comment', place.beginKey) : 'Add a comment'} onMouseDown={(e) => e.preventDefault()} onClick={place.begin}><AddIcon /></button>;

  // The open conversation.
  const opened = !writing ? place.notes.find((n) => n.id === place.open) ?? null : null;
  const label = opened ? said(opened) : 'New comment', shutBtn = <button type="button" className="cx-ib" aria-label="Close" data-tip={phone ? undefined : 'Close (Esc)'} onClick={() => shut()}><UiIcon name="close" size={18} /></button>;
  const inside = writing ? <Draft key={place.draft!.n} place={{ ...place, shut: () => shut() }} quote={phone || !at.draft} close={shutBtn} /> : opened && <>{(phone || !at[opened.id]) && opened.quote && <p className="cx-quote">{opened.quote}</p>}<Talk key={opened.id} n={opened} place={place} finishing={fin === opened.id} onDone={() => finish(opened)} close={shutBtn} /></>;
  const tint = opened ? colour(opened.colour) : colour(paperOf(place.me.id));
  const pop = inside && createPortal(phone
    ? <Foot key={front} inWindow={inWindow} host={host} at={() => place.linesOf(front!)} onKeys={keys} style={tint} label={label}>{inside}</Foot>
    : <Pop key={front} className={(opened?.change ? ' change' : '') + (opened && fin === opened.id ? ' fin' : '')} inWindow={inWindow} lines={() => linesOf(front!)} ground={() => place.ground()} view={() => viewOf(scroller)} style={tint} label={label} onKeys={keys}>{inside}</Pop>, document.body);

  // The words of an open comment, or the one pointed at, are lit.
  const strong = [front, hover].filter(Boolean) as string[], view = scroller ? viewOf(scroller) : null;
  const cut = view ? { clipPath: `inset(${view.top}px 0 ${-view.bottom}px 0)` } : undefined;
  const lights = place.light && [...order.map((n) => n.id), ...(at.draft ? ['draft'] : [])].flatMap((id) => at[id].map((b, i) => <i key={id + i} className={'cx-lit' + (strong.includes(id) || id === 'draft' ? ' on' : '')} style={{ left: b.left, top: b.top, width: b.right - b.left, height: b.bottom - b.top }} />));
  return <>{createPortal(<>
    {lights && <div className={'cx-lits' + inWindow} style={cut}>{lights}</div>}
    <div className={'cx-layer' + (slim ? ' slim' : '') + (scroller ? ' fixed' : '') + inWindow} contentEditable={false} suppressContentEditableWarning style={cut ?? { width: g.limit }}>
      {strong.length > 0 && <style>{strong.map((id) => `.cm-mark[data-comment="${CSS.escape(id)}"]`).join(',') + '{background:color-mix(in srgb, var(--accent) 34%, transparent)!important;box-shadow:0 2px 0 var(--accent)}'}</style>}
      {faces}
      {add}
    </div>
  </>, scroller ? document.body : host)}{pop}</>;
}
export const AddIcon = ({ size = 20 }: { size?: number }) => <svg className="ui-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5.5 5h13A1.5 1.5 0 0 1 20 6.5V15a1.5 1.5 0 0 1-1.5 1.5H12L8 20v-3.5H5.5A1.5 1.5 0 0 1 4 15V6.5A1.5 1.5 0 0 1 5.5 5zM12 8v5.5M9.25 10.75h5.5" /></svg>;

// The conversation by its words (placing.ts). It follows them as the page moves, and somebody can move it: by its top,
// or with the arrow keys on its handle. Then it stays where they put it.
function Pop({ lines, ground, view, inWindow, className, style, label, onKeys, children }: { lines: () => Box[]; ground: () => Ground; view: () => Box; inWindow: string; className: string; style: CSSProperties; label: string; onKeys: (e: React.KeyboardEvent) => void; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null), side = useRef<Side | null>(null), own = useRef<{ x: number; y: number } | null>(null), last = useRef<Box[]>([]), none = useRef(0), [moved, setMoved] = useState(false);
  const fns = useRef({ lines, ground, view }); fns.current = { lines, ground, view };
  const put = useCallback(() => {
    const e = el.current; if (!e) return;
    const g = fns.current.ground(), page = fns.current.view(), v: Box = { left: 8, right: document.documentElement.clientWidth - 8, ...g.view, top: Math.max(8, (g.view?.top ?? page.top) + 8), bottom: Math.min(window.innerHeight - 8, (g.view?.bottom ?? 1e5)) };
    if (own.current) { const p = keepIn(own.current.x, own.current.y, e.offsetWidth, e.offsetHeight, { left: 8, top: 8, right: document.documentElement.clientWidth - 8, bottom: window.innerHeight - 8 }); Object.assign(e.style, { left: p.left + 'px', top: p.top + 'px', bottom: '' }); return; }
    const l = fns.current.lines(); if (l.length) last.current = l; // its words went (it was marked as done): it stays where it was
    if (!last.current.length) {
      // Neither its words nor its row are on the screen (a link to a comment about the whole file): it stands at the side.
      if (++none.current > 3) { Object.assign(e.style, { left: v.right - 344 + 'px', width: '344px', top: v.top + 'px', bottom: '', opacity: '' }); e.dataset.side = 'over'; }
      return;
    }
    // As tall as it wants to be: what scrolls inside it counts whole, up to what it may take.
    const inner = e.querySelector<HTMLElement>('.cx-scroll'), wants = Math.min(e.offsetHeight + (inner ? inner.scrollHeight - inner.clientHeight : 0), 520), onRow = last.current[0].left >= g.sheet.right || last.current[0].right <= g.sheet.left;
    const p = putBy(last.current, onRow ? last.current[0] : g.text, onRow ? { ...v, left: 8, right: document.documentElement.clientWidth - 8 } : v, wants, side.current);
    side.current = p.side; e.dataset.side = p.side;
    Object.assign(e.style, { left: p.left + 'px', width: p.width + 'px', top: p.top === undefined ? '' : p.top + 'px', bottom: p.bottom === undefined ? '' : window.innerHeight - p.bottom + 'px', opacity: '' });
    if (inner) inner.style.maxHeight = Math.max(90, Math.round(Math.min(p.room, 520)) - (e.offsetHeight - inner.offsetHeight)) + 'px';
    e.style.setProperty('--nib', p.nib + 'px');
  }, []);
  useLayoutEffect(put);
  useEffect(() => {
    let f = 0; const again = () => { cancelAnimationFrame(f); f = requestAnimationFrame(put); }, ro = new ResizeObserver(again);
    ro.observe(el.current!); document.addEventListener('scroll', put, true); window.addEventListener('resize', again); const t = window.setInterval(put, 400);
    // Somebody who can only read has nothing to write in: the conversation itself is where they are.
    if (!el.current!.contains(document.activeElement)) el.current!.focus({ preventScroll: true });
    return () => { cancelAnimationFrame(f); ro.disconnect(); document.removeEventListener('scroll', put, true); window.removeEventListener('resize', again); window.clearInterval(t); };
  }, [put]);
  const to = (x: number, y: number) => { own.current = { x, y }; setMoved(true); put(); };
  const drag = (e: React.PointerEvent) => {
    if (e.button || (e.target as HTMLElement).closest('button:not(.cx-grip), textarea, input, a, .cx-said, .cx-re, .cx-write, .cx-codes')) return;
    const r = el.current!.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; let on = false;
    const move = (m: PointerEvent) => { if (!on && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 4) return; on = true; m.preventDefault(); el.current?.classList.add('moving'); to(m.clientX - dx, m.clientY - dy); };
    const end = () => { el.current?.classList.remove('moving'); if (own.current) { const r = el.current!.getBoundingClientRect(); own.current = { x: r.left, y: r.top }; } window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  };
  const nudge = (e: React.KeyboardEvent) => {
    const d = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key]; if (!d || e.altKey) return;
    e.preventDefault(); e.stopPropagation(); const r = el.current!.getBoundingClientRect(); to(r.left + d[0], r.top + d[1]);
    const n = el.current!.getBoundingClientRect(); own.current = { x: n.left, y: n.top };
  };
  return (
    <div ref={el} className={'cx-layer cx-card cx-pop open' + (moved ? ' moved' : '') + className + inWindow} role="dialog" aria-label={label} tabIndex={-1} style={{ ...style, opacity: 0 }} onKeyDown={onKeys} onPointerDown={drag}>
      <button type="button" className="cx-grip" aria-label="Move this conversation with the arrow keys" data-tip="Drag to move" onKeyDown={nudge} />
      {children}
    </div>
  );
}

// On a phone: at the foot of the screen, over the keyboard, with the words it is about in sight above it.
function Foot({ host, inWindow, children, at, onKeys, style, label }: { host: HTMLElement; inWindow: string; children: ReactNode; at: () => Box[]; onKeys: (e: React.KeyboardEvent) => void; style: CSSProperties; label: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = window.setTimeout(() => {
      const top = el.current?.getBoundingClientRect().top ?? 0, l = at(), first = l[0], last = l[l.length - 1], v = underBars(); let up: HTMLElement | null = host;
      while (up && !(/auto|scroll/.test(getComputedStyle(up).overflowY) && up.scrollHeight > up.clientHeight + 4)) up = up.parentElement;
      const by = !last ? 0 : last.bottom > top - 24 ? last.bottom - top + 48 : first.top < v + 8 ? first.top - v - 24 : 0;
      if (by) (up ?? window).scrollBy({ top: by, behavior: calm() ? 'auto' : 'smooth' });
    }, 260);
    if (!el.current!.contains(document.activeElement)) el.current!.focus({ preventScroll: true });
    return () => window.clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className={'cx-layer cx-foot' + inWindow} ref={el} role="dialog" aria-label={label} tabIndex={-1} onKeyDown={onKeys} style={style}><div className="cx-card open">{children}</div></div>;
}
