import './comments.css';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PersonFace } from '../components/avatars';
import { UiIcon } from '../components/UiIcon';
import { showUndo } from '../components/UndoToast';
import { usePhone } from '../lib/useMedia';
import { Draft, Talk, Tick } from './Talk';
import { level, paperOf, type Box, type Ground, type Note, type Place, type Way } from './model';

// The comments of a place, drawn over its page. Nothing here is part of the page: opening, writing or answering a
// comment never moves or resizes a line of it. Three ways: beside the words, on the words, and notes tucked under
// the sheet. On a phone every way opens at the foot of the screen, above the keyboard.

const W = { beside: 288, words: 344, notes: 296 }, GAP = 8, TAB = 34;
type Seen = { at: Record<string, Box[]>; ground: Ground; x: number; y: number };
type Props = {
  place: Place; way: Way; /** What scrolls with the page: the comments are laid in it. */ host: HTMLElement;
  /** The page scrolls inside this: the comments stand over everything and follow it. */ scroller?: HTMLElement | null;
  /** Beside: the side the comments stand in, when it is open, and where it starts under its heading. */ lane?: { left: number; width: number; top: number } | null;
  /** Notes: all of them are pulled out. */ out?: boolean;
  onUndo?: (id: string) => void;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const round = (b: Box): Box => ({ left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom) });

export function OnPage({ place, way, host, scroller, lane, out, onUndo }: Props) {
  const phone = usePhone(), [seen, setSeen] = useState<Seen | null>(null), [high, setHigh] = useState<Record<string, number>>({}), [hover, setHover] = useState<string | null>(null), [fin, setFin] = useState<string | null>(null);
  const held = useRef<{ key: string; y: number } | null>(null), now = useRef({ place, seen }); now.current.place = place;
  // Where everything is. Looked at again after each change of the page, and compared, so nothing is drawn twice.
  const look = useCallback(() => {
    const { place } = now.current, o = scroller ? { left: 0, top: 0 } : host.getBoundingClientRect(), at: Record<string, Box[]> = {};
    const move = (b: Box) => round({ left: b.left - o.left, right: b.right - o.left, top: b.top - o.top, bottom: b.bottom - o.top });
    for (const id of [...place.notes.map((n) => n.id), ...(place.draft ? ['draft'] : [])]) { const l = place.linesOf(id); if (l.length) at[id] = l.map(move); }
    if (place.chosen) at.chosen = [move(place.chosen)];
    const g = place.ground(), next: Seen = { at, ground: { sheet: move(g.sheet), text: move(g.text), limit: Math.round(g.limit - o.left), free: g.free }, x: Math.round(o.left), y: Math.round(scroller ? 0 : o.top + window.scrollY) };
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
  // How tall each card is, so the others make room for it.
  const sizes = useRef(new Map<string, HTMLElement>()), ro = useRef<ResizeObserver>();
  const known = useRef<Record<string, number>>({}), refs = useRef(new Map<string, (el: HTMLElement | null) => void>());
  const measure = useCallback(() => { const next = Object.fromEntries([...sizes.current].map(([id, el]) => [id, el.offsetHeight] as const).sort((a, b) => (a[0] < b[0] ? -1 : 1))); if (!same(known.current, next)) { known.current = next; setHigh(next); } }, []);
  useEffect(() => { ro.current = new ResizeObserver(measure); sizes.current.forEach((el) => ro.current!.observe(el)); return () => ro.current?.disconnect(); }, [measure]);
  const card = (id: string) => {
    if (!refs.current.has(id)) refs.current.set(id, (el) => { const was = sizes.current.get(id); if (was) ro.current?.unobserve(was); if (el) { sizes.current.set(id, el); ro.current?.observe(el); } else sizes.current.delete(id); });
    return refs.current.get(id)!;
  };
  useLayoutEffect(measure);

  // A press anywhere else puts an open comment away. Words being written stay.
  useEffect(() => {
    if (!place.open && !place.draft) return;
    const f = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest?.('.cx-layer, .em-pop, [role=menu], .menu-sheet, .undo-toast-wrap, .tip')) return;
      const { place } = now.current;
      if (place.open) place.setOpen(null); else if (!place.text.trim()) place.cancel();
    };
    document.addEventListener('pointerdown', f, true);
    return () => document.removeEventListener('pointerdown', f, true);
  }, [!!place.open, !!place.draft]); // eslint-disable-line react-hooks/exhaustive-deps

  const order = seen ? place.notes.filter((n) => seen.at[n.id]).sort((a, b) => seen.at[a.id][0].top - seen.at[b.id][0].top || seen.at[a.id][0].left - seen.at[b.id][0].left) : [];
  const finish = (n: Note) => {
    if (fin) return;
    setFin(n.id);
    const quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => { place.done?.(n.id); place.setOpen(null); setFin(null); if (onUndo) showUndo('Marked as done.', () => onUndo(n.id)); place.back(); }, quick ? 250 : 720);
  };
  const keys = (e: React.KeyboardEvent) => {
    const id = place.draft ? null : place.open;
    if (e.key === 'Escape' && id) { e.preventDefault(); e.stopPropagation(); place.setOpen(null); place.back(); }
    if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && order.length) { e.preventDefault(); const i = order.findIndex((n) => n.id === (id ?? hover)); place.setOpen(order[(i + (e.key === 'ArrowDown' ? 1 : order.length - 1) + order.length) % order.length].id); }
  };
  if (!seen) return null;
  const { at, ground: g } = seen, draft = place.draft && at.draft ? 'draft' : null, front = draft ?? place.open;
  const said = (n: Note) => `${n.change ? 'Suggestion' : 'Comment'} by ${n.said[0].name}${n.quote ? ` on “${n.quote.slice(0, 60)}”` : ''}`;
  const talk = (n: Note, open: boolean, close?: ReactNode) => <Talk n={n} place={place} open={open} finishing={fin === n.id} onDone={() => finish(n)} close={close} />;
  const shutBtn = <button type="button" className="cx-ib" aria-label="Close" data-tip="Close (Esc)" onClick={(e) => { e.stopPropagation(); place.setOpen(null); place.back(); }}><UiIcon name="close" size={18} /></button>;
  const colour = (c: string) => ({ ['--cn' as string]: c });
  const cls = (n: Note | null, open: boolean, more = '') => 'cx-card' + (open ? ' open' : '') + (n && fin === n.id ? ' fin' : '') + (n?.change ? ' change' : '') + more;
  const add = place.chosen && !draft && at.chosen && <button type="button" className="cx-add" style={{ left: phone ? g.limit - 48 : Math.min(g.sheet.right - 42, g.limit - 44), top: (at.chosen[0].top + at.chosen[0].bottom) / 2 - 18 }} aria-label="Add a comment (Ctrl+Alt+M)" data-tip="Add a comment · Ctrl+Alt+M" onMouseDown={(e) => e.preventDefault()} onClick={place.begin}><svg className="ui-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5.5 5h13A1.5 1.5 0 0 1 20 6.5V15a1.5 1.5 0 0 1-1.5 1.5H12L8 20v-3.5H5.5A1.5 1.5 0 0 1 4 15V6.5A1.5 1.5 0 0 1 5.5 5zM12 8v5.5M9.25 10.75h5.5" /></svg></button>;
  const lit = way !== 'notes' ? [] : [...order.map((n) => ({ id: n.id, c: n.colour })), ...(draft ? [{ id: 'draft', c: paperOf(place.me.id) }] : [])];
  const view = scroller?.getBoundingClientRect();
  // Where the open card goes: level with its words. If it would lie over them it goes under them, or above them when
  // there is no room; and all of it is in sight. Once there it scrolls with the page.
  const wanted = (id: string, up: number, tall: number, from = Infinity) => {
    const b = at[id], first = b[0], last = b[b.length - 1], level = first.top - up;
    if (id !== front) return level;
    const covers = b.some((l) => l.right > from), see = view ? [view.top + 8, view.bottom - 12] : [window.scrollY - seen.y + 116, window.scrollY - seen.y + window.innerHeight - 12], key = [id, tall, first.top, from].join();
    if (!view && held.current?.key === key) return held.current.y;
    let y = covers ? last.bottom + 8 : level;
    if (y + tall > see[1]) y = covers && first.top - 8 - tall > see[0] ? first.top - 8 - tall : Math.max(see[0], see[1] - tall);
    if (first.top > see[1] || last.bottom < see[0]) y = covers ? last.bottom + 8 : level;
    if (!view) held.current = { key, y };
    return y;
  };
  let body: ReactNode = null;

  // Small faces by the page's edge, one for each comment, level with its words.
  const faces = () => {
    const s = phone ? 18 : 28, y = level(order.map((n) => ({ id: n.id, want: (at[n.id][0].top + at[n.id][0].bottom) / 2 - s / 2, h: s })), place.open, 6), left = phone ? g.limit - s : Math.min(g.sheet.right - s - 8, g.limit - s - 8);
    return order.map((n) => { const last = n.said.length, busy = place.typing[n.id]?.length; return (
      <button key={'f' + n.id} type="button" className={'cx-dot' + (place.open === n.id ? ' on' : '') + (n.change ? ' change' : '') + (fin === n.id ? ' fin' : '')} style={{ left, top: 0, width: s, height: s, transform: `translateY(${y[n.id]}px)`, ...colour(n.colour) }} data-note={n.id} aria-label={`${said(n)}${last > 1 ? `, ${last - 1} ${last === 2 ? 'reply' : 'replies'}` : ''}`} aria-expanded={place.open === n.id} data-tip={place.open === n.id ? undefined : n.change ? `${n.said[0].name} suggests a change` : `${n.said[0].name}: ${n.said[0].text.slice(0, 80)}`}
        onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(n.id)} onBlur={() => setHover(null)} onClick={() => (place.open === n.id ? (place.setOpen(null), place.back()) : place.setOpen(n.id))}>
        {fin === n.id ? <Tick size={16} /> : <PersonFace id={n.said[0].from ? undefined : n.said[0].id} name={n.said[0].name} size={phone ? 16 : s - 4} />}
        {busy ? <span className="cx-dot-n busy"><i /><i /><i /></span> : last > 1 && <span className="cx-dot-n">{last}</span>}
      </button>); });
  };
  const opened = order.find((n) => n.id === place.open) ?? null;

  if (phone) {
    const tabs = way === 'notes' ? (() => { const y = level(order.map((n) => ({ id: n.id, want: at[n.id][0].top, h: 28 })), null, 4); return order.map((n) => <button key={n.id} type="button" className={'cx-slip' + (n.change ? ' change' : '') + (place.open === n.id ? ' on' : '')} style={{ left: g.limit - 14, transform: `translateY(${y[n.id]}px)`, ...colour(n.colour) }} data-note={n.id} aria-label={said(n)} aria-expanded={place.open === n.id} onClick={() => place.setOpen(place.open === n.id ? null : n.id)} />); })() : faces();
    body = <>{tabs}{(draft || opened) && createPortal(<Foot host={host} at={() => place.linesOf(front!)} onKeys={keys} way={way} colour={opened?.colour ?? paperOf(place.me.id)} label={opened ? said(opened) : 'New comment'}>{draft ? <Draft place={place} quote close={<button type="button" className="cx-ib" aria-label="Close" onClick={place.cancel}><UiIcon name="close" size={18} /></button>} /> : <>{opened!.quote && <p className="cx-quote">{opened!.quote}</p>}{talk(opened!, true, shutBtn)}</>}</Foot>, document.body)}</>;
  } else if (way === 'words') {
    const lines = front ? at[front] : null;
    body = <>{faces()}{lines && <Pop key={front} lines={lines} g={g} off={seen.y} fixed={!!scroller} h={high[front!] ?? 0}>{(style, up) => <article ref={card(front!)} className={cls(opened, true, up ? ' up' : '')} style={{ ...style, width: W.words, ...(opened ? colour(opened.colour) : {}) }} aria-label={opened ? said(opened) : 'New comment'} onKeyDown={keys}>{draft ? <Draft place={place} /> : opened && talk(opened, true, shutBtn)}</article>}</Pop>}</>;
  } else if (way === 'beside') {
    // Beside the words, wherever there is a side: its own, the pane's, or the blank edge of a wide page.
    const room = g.limit - g.text.right - 28, side = lane ? { left: lane.left - seen.x, width: lane.width } : g.free > 20 && room >= W.beside ? { left: Math.max(g.text.right + 28, Math.min(g.sheet.right + 16, g.limit - W.beside - 12)), width: W.beside } : null;
    const list = side ? order : opened ? [opened] : [], left = side?.left ?? g.limit - W.beside - 12, width = side?.width ?? W.beside;
    const y = level([...list.map((n) => ({ id: n.id, top: at[n.id][0].top, want: wanted(n.id, 10, high[n.id] ?? 90, left), h: high[n.id] ?? 90 })), ...(draft ? [{ id: 'draft', top: at.draft[0].top + .5, want: wanted('draft', 10, high.draft ?? 130, left), h: high.draft ?? 130 }] : [])], front, GAP);
    const to = front ?? hover, l = to && at[to] && y[to] !== undefined ? at[to].reduce((a, b) => (b.top < a.bottom - 4 ? { ...a, right: Math.max(a.right, b.right) } : a)) : null;
    const from = l && Math.min(l.right, left - 24);
    body = <>
      {!side && faces()}
      {l && <svg className={'cx-line' + (front === to ? ' on' : '')} style={{ left: 0, top: 0 }} width={Math.max(1, left)} height={1} aria-hidden="true"><path d={`M${from} ${l.bottom} H${Math.min(left - 16, Math.max(from! + 1, g.text.right + 6))} C${left - 6} ${l.bottom} ${left - 14} ${y[to!] + 26} ${left} ${y[to!] + 26}`} /></svg>}
      {list.map((n) => <article key={n.id} ref={card(n.id)} data-note={n.id} className={cls(n, place.open === n.id, hover === n.id ? ' hov' : '')} style={{ left, width, transform: `translateY(${y[n.id]}px)`, ...colour(n.colour) }} tabIndex={place.open === n.id ? -1 : 0} aria-label={said(n)} onKeyDown={(e) => { keys(e); if (e.key === 'Enter' && e.target === e.currentTarget) place.setOpen(n.id); }} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onClick={() => place.open !== n.id && place.setOpen(n.id)}>{talk(n, place.open === n.id)}</article>)}
      {draft && <article ref={card('draft')} className="cx-card open new" style={{ left, width, transform: `translateY(${y.draft}px)` }} aria-label="New comment"><Draft place={place} /></article>}
    </>;
  } else {
    // Notes under the sheet: the edge of each shows, in the colour of the person who wrote it.
    const edge = g.sheet.right, spare = g.limit - g.sheet.right - 8, wide = spare >= 248 ? Math.min(W.notes, spare) : W.notes, under = g.limit - edge >= 12, peek = under ? Math.min(40, Math.max(18, g.free)) : 36;
    const rest = Math.min(under ? edge : g.limit, g.limit - wide - 8), shutAt = under ? edge + peek - wide : g.limit - peek;
    const isOut = (id: string) => id === front || (!!out && !draft) || fin === id;
    const y = level([...order.map((n) => ({ id: n.id, top: at[n.id][0].top, want: wanted(n.id, isOut(n.id) ? 12 : 4, high[n.id] ?? 120, rest), h: isOut(n.id) ? high[n.id] ?? 120 : TAB })), ...(draft ? [{ id: 'draft', top: at.draft[0].top + .5, want: wanted('draft', 12, high.draft ?? 150, rest), h: high.draft ?? 150 }] : [])], front, 6);
    const place3 = (id: string): CSSProperties => { const o = isOut(id), h = !o && hover === id, x = fin === id ? (under ? edge - wide - 4 : g.limit) : o ? rest : h ? (under ? Math.min(edge, g.limit - wide - 8) - (wide - 232) : g.limit - 232) : shutAt; return { width: wide, transform: `translate(${x}px, ${y[id]}px)`, clipPath: `inset(-40px -90px -90px ${under ? Math.max(0, edge - x) : -40}px)` }; };
    const strip = (n: Note) => <button type="button" className="cx-strip" aria-label={`${said(n)}${n.said.length > 1 ? `, ${n.said.length - 1} replies` : ''}`} onFocus={() => setHover(n.id)} onBlur={() => setHover(null)} onClick={() => place.setOpen(n.id)}>
      <span className="cx-strip-in"><PersonFace id={n.said[0].from ? undefined : n.said[0].id} name={n.said[0].name} size={22} /><span>{n.change ? <>{n.change.out && <del>{n.change.out}</del>} {n.change.put && <ins>{n.change.put}</ins>}</> : n.said[0].text}</span></span>
      <span className="cx-tab" style={{ width: peek }}>{place.typing[n.id]?.length ? <span className="cx-typing"><i /><i /><i /></span> : n.change ? <UiIcon name="edit" size={peek >= 34 ? 18 : 14} /> : <PersonFace id={n.said[0].from ? undefined : n.said[0].id} name={n.said[0].name} size={peek >= 34 ? 26 : 18} />}</span>
    </button>;
    body = <>
      {order.map((n) => { const o = isOut(n.id), open = place.open === n.id && !draft; return <article key={n.id} ref={card(n.id)} data-note={n.id} className={cls(n, open, (o ? ' out' : '') + (under ? ' under' : ' over') + (o && rest === edge ? ' tucked' : ''))} style={{ ...place3(n.id), ...colour(n.colour) }} aria-label={said(n)} onKeyDown={keys} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onClick={() => o && !open && place.setOpen(n.id)}>{o ? talk(n, open, open ? <button type="button" className="cx-ib" aria-label="Put it back" data-tip="Put it back (Esc)" onClick={(e) => { e.stopPropagation(); place.setOpen(null); place.back(); }}><svg className="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 4.5v15M20 12H9M13 7.5 8.5 12l4.5 4.5" /></svg></button> : undefined) : strip(n)}</article>; })}
      {draft && <article ref={card('draft')} className={'cx-card open out new' + (under ? ' under' : ' over') + (rest === edge ? ' tucked' : '')} style={{ ...place3('draft'), ['--from' as string]: `${shutAt}px`, ...colour(paperOf(place.me.id)) }} aria-label="New comment"><Draft place={place} /></article>}
    </>;
  }
  // The words of an open comment, or the one pointed at, are lit; a note's words have its colour.
  const strong = [place.open, hover].filter(Boolean) as string[];
  const mark = (id: string) => `[data-comment="${CSS.escape(id)}"]`;
  const lights = place.light && [...order.map((n) => n.id), ...(draft ? ['draft'] : [])].flatMap((id) => at[id].map((b, i) => <i key={id + i} className={'cx-lit' + (strong.includes(id) || id === 'draft' ? ' on' : '')} style={{ left: b.left, top: b.top, width: b.right - b.left, height: b.bottom - b.top, ...colour(way === 'notes' ? order.find((n) => n.id === id)?.colour ?? paperOf(place.me.id) : 'var(--accent)') }} onClick={() => id !== 'draft' && place.setOpen(id)} />));
  return createPortal(<>
    {lights && <div className={'cx-lits' + (host.closest('.wn-back') ? ' in-window' : '')} style={view ? { clipPath: `inset(${view.top}px 0 ${-view.bottom}px 0)` } : undefined}>{lights}</div>}
    <div className={`cx-layer way-${way}` + (phone ? ' phone' : '') + (scroller ? ' fixed' : '') + (host.closest('.wn-back') ? ' in-window' : '')} contentEditable={false} suppressContentEditableWarning style={view ? { clipPath: `inset(${view.top}px 0 ${-view.bottom}px 0)` } : { width: g.limit }}>
      <style>{lit.map(({ id, c }) => `.cm-mark${mark(id)}{background:color-mix(in srgb, ${c} 20%, transparent);border-color:color-mix(in srgb, ${c} 70%, transparent)}`).join('') + strong.map((id) => { const c = way === 'notes' ? order.find((n) => n.id === id)?.colour ?? 'var(--accent)' : 'var(--accent)'; return `.cm-mark${mark(id)}{background:color-mix(in srgb, ${c} 34%, transparent)!important;box-shadow:0 2px 0 ${c}}`; }).join('')}</style>
      {lane && way === 'beside' ? <Clip top={lane.top}>{body}</Clip> : body}
      {add}
    </div>
  </>,
    scroller ? document.body : host,
  );
}

// Cards in the side pass under its heading as the page moves.
function Clip({ top, children }: { top: number; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const cut = () => { if (el.current) el.current.style.clipPath = `inset(${top - el.current.getBoundingClientRect().top}px -400px -40000px -4000px)`; };
    cut(); window.addEventListener('scroll', cut, { passive: true }); window.addEventListener('resize', cut);
    return () => { window.removeEventListener('scroll', cut); window.removeEventListener('resize', cut); };
  });
  return <div className="cx-clip" ref={el}>{children}</div>;
}

// On the words: under their last line, or above the first when there is more room there. It stays on the side it opened on.
function Pop({ lines, g, off, fixed, h, children }: { lines: Box[]; g: Ground; off: number; fixed: boolean; h: number; children: (style: CSSProperties, up: boolean) => ReactNode }) {
  const [up, setUp] = useState<boolean | null>(null), a = lines[0], z = lines[lines.length - 1];
  useLayoutEffect(() => {
    if (up !== null || !h) return;
    const top = fixed ? 0 : off - window.scrollY, below = window.innerHeight - (z.bottom + top) - 12, above = a.top + top - 160;
    setUp(below < h + 60 && above > below);
  }, [h]); // eslint-disable-line react-hooks/exhaustive-deps
  const y0 = fixed ? 0 : off - window.scrollY, room = up ? a.top + y0 - 130 : window.innerHeight - (z.bottom + y0) - 18;
  const l = up ? a : z, right = Math.min(g.sheet.right, g.limit) - 12, left = Math.max(g.sheet.left + 8, Math.min(l.left - 16, right - W.words));
  return <>{children({ left, top: up ? a.top - 10 - h : z.bottom + 10, opacity: up === null ? 0 : undefined, ['--room' as string]: `${Math.max(120, Math.round(room - 98))}px`, ['--nib' as string]: `${Math.max(18, Math.min(W.words - 30, Math.min(l.right, l.left + 60) - left - 12))}px` }, !!up)}</>;
}

// On a phone: at the foot of the screen, over the keyboard, with the words it is about in sight above it.
function Foot({ host, children, at, onKeys, way, colour, label }: { host: HTMLElement; children: ReactNode; at: () => Box[]; onKeys: (e: React.KeyboardEvent) => void; way: Way; colour?: string; label: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = window.setTimeout(() => { const top = el.current?.getBoundingClientRect().top ?? 0, l = at().at(-1); let up: HTMLElement | null = host; while (up && !(/auto|scroll/.test(getComputedStyle(up).overflowY) && up.scrollHeight > up.clientHeight + 4)) up = up.parentElement; if (l && l.bottom > top - 24) (up ?? window).scrollBy({ top: l.bottom - top + 48, behavior: 'smooth' }); }, 260);
    return () => window.clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className={`cx-layer cx-foot way-${way}`} ref={el} role="dialog" aria-label={label} onKeyDown={onKeys} style={colour ? { ['--cn' as string]: colour } : undefined}><div className="cx-card open out">{children}</div></div>;
}
