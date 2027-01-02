import { calledName, madeUpName, shortName } from '../lib/shortNames';
import { createContext, useContext, useState, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { Chevron } from '../components/Chevron';
import { Avatar } from '../components/avatars';
import { useClassAvatars } from '../lib/avatars';
import { zoomOf } from '../lib/zoom';
import { TEAM_COLOURS } from './playTeams';
import './players.css';
import './fitKinds.css';

// The parts every communicative activity shares, so a learner looks the same everywhere in a lesson:
// their piece (their profile picture in their own colour), the row of players, the card in the
// middle of the activity, the one main action, and the room an activity has to fit in.

export type Player = { id: string; name: string; learnerId?: string; /** A whole team: its letter (playTeams.ts). */ letter?: string; /** The teacher, playing with one learner (playPartner.ts). */ teacher?: boolean };
export const PLAYER_COLOURS = 8;
const keyOf = (p: Player) => p.learnerId ?? p.id;
const hash = (s: string) => { let h = 7; for (let n = 0; n < s.length; n++) h = (h * 31 + s.charCodeAt(n)) >>> 0; return h; };
export const firstName = (name: string) => madeUpName.test(name) ? name : name.trim().split(/\s+/)[0] || name;
/** What a player is called in the game: a learner's first name, a team's whole name, and a teacher as the class calls them (“Ms Kaya”). */
export const callName = (p: Player, everyone: readonly string[] = []) => (p.letter ? p.name : p.teacher ? calledName(p.name, []) : shortName(p.name, everyone));
/** Everyone in the task, where more than one game is on the screen: two learners called Ali are in two pairs. */
export const EveryoneNames = createContext<readonly string[]>([]);
/** How a name is said in this game: two learners with the same first name have the letter of their surname too (Ali D.). */
export function useCalled(people: readonly { name: string }[]) {
  const all = useContext(EveryoneNames), here = [...all, ...people.map(p => p.name)];
  return { player: (p: Player) => callName(p, here), name: (name: string) => shortName(name, here) };
}
/** The letters on a small piece: a learner's initials, a team's letter. */
export const pieceLetters = (p: Player) => p.letter ?? p.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('');

/**
 * Each player's colour number. A learner keeps their own colour from one activity to the next; two
 * learners in one room who would share a colour are told apart (the later one, by id, takes the next
 * free colour). The order people play in never changes it.
 */
export function playerColours(people: Player[]): Record<string, number> {
  const out: Record<string, number> = {}, taken = new Set<number>();
  for (const p of [...people].sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0))) {
    if (p.letter) { out[p.id] = TEAM_COLOURS[p.letter] ?? 0; continue; }
    let n = hash(keyOf(p)) % PLAYER_COLOURS;
    if (taken.size < PLAYER_COLOURS) while (taken.has(n)) n = (n + 1) % PLAYER_COLOURS;
    taken.add(n); out[p.id] = n;
  }
  return out;
}
export const playerColour = (n: number | undefined) => `var(--pp-${((n ?? 0) % PLAYER_COLOURS) + 1})`;

/**
 * A learner's piece: their profile picture set in a token with a rim in their own colour. `token` is
 * the playing piece that stands on a board (a raised rim, a base, a shadow); without it, it is the
 * same picture and colour lying flat, for rows and lists. With no picture chosen it shows their
 * initial in white on their colour.
 */
export function PlayerPiece({ player, colour, size = 32, token = false, now = false, className = '', label }: { player: Player; colour: number | undefined; size?: number; token?: boolean; now?: boolean; className?: string; label?: string }) {
  const avatars = useClassAvatars();
  const key = avatars.byLearner[keyOf(player)];
  const rim = token ? Math.max(3, Math.round(size * 0.1)) : size <= 32 ? 2 : 3;
  return <span className={`plp ${token ? 'token' : 'flat'} ${now ? 'now' : ''} ${className}`} style={{ ['--pc' as string]: playerColour(colour), ['--ps' as string]: `${size}px`, ['--pr' as string]: `${rim}px` } as CSSProperties} title={label ?? player.name}>
    <span className="plp-face">{key ? <Avatar k={key} name={player.name} size={size - rim * 2} /> : <b className="plp-initial" aria-hidden="true">{player.letter ?? (firstName(player.name)[0] ?? '?').toUpperCase()}</b>}</span>
  </span>;
}

/**
 * The players, in one row: the one playing now is larger, ringed in the class colour, with their name
 * under it (“You” for the person looking); the others are small and quiet.
 */
export function PlayersRow({ people, colours, activeId, selfId, max = 7, label = 'Players' }: { people: Player[]; colours: Record<string, number>; activeId?: string; selfId?: string; max?: number; label?: string }) {
  const active = people.find(p => p.id === activeId);
  const others = people.filter(p => p.id !== activeId), shown = others.length > max ? others.slice(0, max - 1) : others;
  const called = useCalled(people), name = (p: Player) => (p.id === selfId ? 'You' : called.player(p));
  return <ul className="pl-row" aria-label={label}>
    {active && <li className="pl-now"><PlayerPiece player={active} colour={colours[active.id]} size={44} /><b>{name(active)}</b><span className="sr-only"> is playing now</span></li>}
    {shown.map(p => <li key={p.id}><PlayerPiece player={p} colour={colours[p.id]} size={28} label={p.id === selfId ? `${p.name} (you)` : p.name} /><span className="sr-only">{name(p)}</span></li>)}
    {shown.length < others.length && <li className="pl-more" title={others.slice(shown.length).map(p => p.name).join(', ')}>+{others.length - shown.length}</li>}
  </ul>;
}

/**
 * The card in the middle of an activity: the question, prompt or card the learner is on, in large
 * type. `changeKey` changes when what it shows changes, and the card comes in softly.
 */
/** How much larger full screen draws the task, or 1. Words may be that much smaller in the page and still be 14 px to read. */
const drawnLarger = (el: Element) => (el.closest('[data-big]') ? Math.max(1, zoomOf(el)) : 1);

/** Whether a prompt card's words are all inside the card, with its padding under them. */
export function promptFits(words: HTMLElement) {
  const card = words.parentElement!;
  return words.offsetTop + words.scrollHeight <= card.clientHeight - (parseFloat(getComputedStyle(card).paddingBottom) || 0) + 1;
}

export function PromptCard({ kicker, number, numberLabel, icon, changeKey, children, quiet = false, guide = false }: { kicker?: ReactNode; number?: ReactNode; numberLabel?: string; icon?: ReactNode; changeKey?: string | number; children: ReactNode; quiet?: boolean; /** What to do now, in a calm size: the activity itself is the large thing. */ guide?: boolean }) {
  const text = useRef<HTMLDivElement>(null);
  // The words are as large as the card allows, and never smaller than a learner can read (14 px).
  useLayoutEffect(() => {
    const el = text.current; if (!el) return;
    // What to do is a card as tall as its words, up to the room there is: it is the card that would be too small.
    const least = 14 / drawnLarger(el), sizes = (guide ? [18, 16, 15, 14, 13, 12, 11, 10] : [26, 23, 20, 18, 16, 15, 14, 13, 12, 11, 10]).filter((size) => size >= least);
    const fit = () => { for (const size of sizes) { el.style.fontSize = size + 'px'; if ((guide ? promptFits(el) : el.scrollHeight <= el.clientHeight + 1) && el.scrollWidth <= el.clientWidth + 1) break; } };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el); if (guide && el.parentElement?.parentElement) ro.observe(el.parentElement.parentElement);
    return () => ro.disconnect();
  });
  return <div className={`prc-card ${quiet ? 'quiet' : ''} ${guide ? 'prc-guide' : ''}`} key={changeKey}>
    {(kicker || number !== undefined) && <span className="prc-kicker">{number !== undefined && <b className="prc-num">{numberLabel && <span className="sr-only">{numberLabel} </span>}{number}</b>}{kicker}</span>}
    {icon && <span className="prc-icon" aria-hidden="true">{icon}</span>}
    <div className="prc-text" ref={text}>{children}</div>
  </div>;
}

/** The one main thing to do now (a die to roll, a button), with its short label; or who is doing it. */
export function MainAction({ children, label, rest }: { children?: ReactNode; label?: ReactNode; rest?: ReactNode }) {
  return <div className="mact">{children}{label && <span className="mact-label">{label}</span>}{rest && <p className="mact-rest" role="status">{rest}</p>}</div>;
}

/** A phone: the same width at which every activity goes to one column. */
export function usePhone() {
  const q = '(max-width: 759px)', [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => { const m = window.matchMedia(q), look = () => setPhone(m.matches); look(); m.addEventListener('change', look); return () => m.removeEventListener('change', look); }, []);
  return phone;
}

/**
 * On a phone, a strip (whose turn it is, and what to do now) stays at the foot of the screen while the
 * activity scrolls (.as-strip and .ct-ask, players.css). It sits above Previous and Next where that row
 * stays in view too: --foot-b is the height of the row.
 */
export function usePinned(ref: RefObject<HTMLElement | null>, on = true) {
  useLayoutEffect(() => {
    const el = ref.current; if (!el || !on) return;
    const foot = el.closest('.task-frame')?.querySelector<HTMLElement>('.frame-foot');
    const measure = () => {
      let up = el.parentElement;
      while (up && up !== document.body && !/(auto|scroll)/.test(getComputedStyle(up).overflowY)) up = up.parentElement;
      const stays = !!foot && !!up?.contains(foot) && getComputedStyle(foot).position === 'sticky';
      el.style.setProperty('--foot-b', stays ? `${foot.getBoundingClientRect().height / ((foot as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1)}px` : 'env(safe-area-inset-bottom, 0px)');
    };
    measure();
    const ro = new ResizeObserver(measure); if (foot) ro.observe(foot);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); el.style.removeProperty('--foot-b'); };
  }, [ref, on]);
}

/** The slim strip of a board game on a phone: whose turn it is, and the die. */
function TurnStrip({ who, name, colour, self, said, action, carry }: { carry?: ReactNode; who?: Player; /** What they are called in this game. */ name?: string; colour?: number; self: boolean; /** The action says who it is for (“Roll for Team B”), so the strip doesn’t say it again. */ said?: boolean; action: ReactNode }) {
  const strip = useRef<HTMLDivElement>(null);
  usePinned(strip);
  // Rolling brings the whole board into view, so the learner sees where their counter lands.
  const show = (e: { target: EventTarget }) => {
    const el = strip.current, board = el?.closest('.ca-board-wrap')?.querySelector('.bg-board');
    if (!el || !board || !(e.target as Element).closest('button:not(:disabled)')) return;
    const b = board.getBoundingClientRect();
    if (b.top >= 56 && b.bottom <= el.getBoundingClientRect().top + 1) return;
    board.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  return <div className="as-strip" ref={strip} role="group" aria-label="Whose turn it is" onClickCapture={show}>
    {who && <><PlayerPiece player={who} colour={colour} size={36} />{!said && <b className="as-strip-turn">{self ? 'Your turn' : `${name ?? callName(who)}’s turn`}</b>}</>}
    {action}{carry}
  </div>;
}

/** The composed side of an activity: players, the card, the main action, on one calm surface. */
export function ActivitySide({ players, card, action, label = 'Your game', turn, brief, begun, said, carry }: { /** Carrying on without somebody who has gone (PlayOn.tsx), always where it can be seen. */ carry?: ReactNode; /** On that line: whose turn it is. */ said?: ReactNode; /** On a phone, one line of players with what to do folded under it. */ brief?: boolean; /** Play has begun. */ begun?: boolean; players?: ReactNode; card?: ReactNode; action?: ReactNode; label?: string;
  /** On a phone, the action leaves the side for a strip that stays in view, with the player whose turn it is. */ turn?: { who?: Player; name?: string; colour?: number; self: boolean; said?: boolean } }) {
  const phone = usePhone();
  // On a phone what to do folds away once play has begun, so the cards come near the top. A tap shows it again.
  const [shut, setShut] = useState<boolean | null>(null), folded = shut ?? !!begun;
  if (turn && phone) return <aside className="as-side as-pinned" aria-label={label}><div className="as-rest">{players}<div className="as-card">{card}</div></div><TurnStrip {...turn} action={action} carry={carry} /></aside>;
  if (phone && brief) return <aside className="as-side as-brief" aria-label={label}>
    <div className={'as-line' + (said ? ' has-said' : '')}>{players}{said && <span className="as-said">{said}</span>}<button type="button" className="as-what" aria-expanded={!folded} onClick={() => setShut(!folded)}>What to do<Chevron open={!folded} /></button></div>
    {!folded && <div className="as-card">{card}</div>}{action}{carry}
  </aside>;
  return <aside className="as-side" aria-label={label}>{players}<div className="as-card">{card}</div>{action}{carry}</aside>;
}

/**
 * The room an activity has: the height from its top to the foot of the frame it sits in, less what
 * comes after it. Set as --ca-fit on the element, so every kind lays itself out to fit without
 * scrolling. On a phone, where nothing bounds the height, and beside another activity, it is left alone and
 * the page scrolls.
 */
export function useFitFrame(ref: RefObject<HTMLElement | null>, on = true) {
  useEffect(() => {
    const el = ref.current; if (!el || !on) return;
    const view = el.ownerDocument.defaultView ?? window;
    let frame: HTMLElement | null = null;
    for (let up = el.parentElement; up && up !== el.ownerDocument.documentElement; up = up.parentElement) {
      // The look in the lesson editor has a frame of its own, also while nothing in it needs scrolling.
      if (up.classList.contains('ca-typing-frame') || /(auto|scroll)/.test(view.getComputedStyle(up).overflowY)) { frame = up; break; }
    }
    // The frame gives the activity its room: less padding under it while it fits (players.css).
    frame?.classList.add('ca-fit-frame');
    const px = (v: string) => parseFloat(v) || 0;
    let last = -1, raf = 0;
    const measure = () => {
      raf = 0;
      // Two activities in one task: neither has the room to itself, so both keep their own height and the task scrolls.
      const shared = !!frame && [...frame.querySelectorAll<HTMLElement>('.ca')].some((x) => x !== el && !el.contains(x) && !x.contains(el) && x.offsetParent);
      if (!frame || shared || !frame.contains(el) || view.innerWidth < 760) { if (last !== 0) { last = 0; el.style.removeProperty('--ca-fit'); el.removeAttribute('data-fit'); } return; }
      // What follows the activity inside the frame: later blocks, and the padding of everything around it.
      let after = 0;
      for (let node: HTMLElement = el; node !== frame; node = node.parentElement!) {
        const parent: HTMLElement | null = node.parentElement; if (!parent) return; const ps = view.getComputedStyle(parent);
        after += px(ps.paddingBottom) + px(ps.borderBottomWidth) + px(view.getComputedStyle(node).marginBottom);
        for (let next = node.nextElementSibling as HTMLElement | null; next; next = next.nextElementSibling as HTMLElement | null) {
          const ns = view.getComputedStyle(next);
          if (ns.position === 'absolute' || ns.position === 'fixed' || ns.display === 'none') continue;
          after += next.offsetHeight + px(ns.marginTop) + px(ns.marginBottom);
        }
        if (parent === frame) break;
      }
      // On the screen the task may be drawn larger (its text size, full screen); every other size here is before that.
      const top = (el.getBoundingClientRect().top - frame.getBoundingClientRect().top) / zoomOf(frame) + frame.scrollTop - frame.clientTop;
      const room = Math.floor(frame.clientHeight - top - after);
      const fit = Math.max(260, room);
      if (fit !== last) { last = fit; el.style.setProperty('--ca-fit', fit + 'px'); el.setAttribute('data-fit', room < 260 ? 'tight' : 'on'); }
    };
    const ask = () => { if (!raf) raf = view.requestAnimationFrame(measure); };
    measure();
    const ro = new ResizeObserver(ask);
    if (frame) { ro.observe(frame); for (let up = el.parentElement; up && up !== frame; up = up.parentElement) ro.observe(up); for (const child of frame.children) ro.observe(child); }
    view.addEventListener('resize', ask);
    void el.ownerDocument.fonts?.ready.then(ask);
    const late = view.setTimeout(ask, 400);
    return () => { ro.disconnect(); view.removeEventListener('resize', ask); view.clearTimeout(late); if (raf) view.cancelAnimationFrame(raf); el.style.removeProperty('--ca-fit'); el.removeAttribute('data-fit'); frame?.classList.remove('ca-fit-frame'); };
  }, [ref, on]);
}

/**
 * The room an activity's main part has, and its content made to fit it without scrolling. Type is never
 * under 14 px on the screen. Content a little too tall is drawn a little smaller (never past the 14 px
 * floor); content that still does not fit is shown a page at a time, with the page's number and arrows.
 * Off (a phone, a preview with no frame) it only keeps the 14 px floor and the page scrolls as usual.
 */
/** The least height a picture that gives way to the words is drawn at. */
export const LEAST_PICTURE = 120;
export function FitBox({ on = true, className = '', children }: { on?: boolean; className?: string; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(1), [page, setPage] = useState(0), [live, setLive] = useState(false);
  const step = useRef(0);
  useLayoutEffect(() => {
    const o = outer.current, i = inner.current; if (!o || !i) return;
    const doc = o.ownerDocument, view = doc.defaultView ?? window;
    let raf = 0, seen = '';
    const larger = drawnLarger(o);
    const floor = (z: number, type = 14) => {
      for (const el of i.querySelectorAll<HTMLElement>('[data-min-type]')) { el.style.fontSize = ''; el.removeAttribute('data-min-type'); }
      const min = type / z, walker = doc.createTreeWalker(i, 4 /* text */), done = new Set<Element>(), small: HTMLElement[] = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement; if (!el || done.has(el) || !n.textContent?.trim()) continue; done.add(el);
        if (el.closest('svg, .sr-only, [hidden], [data-own-type]')) continue;
        if (parseFloat(view.getComputedStyle(el).fontSize) < min - 0.05) small.push(el);
      }
      for (const el of small) { el.style.fontSize = Math.ceil(min * 10) / 10 + 'px'; el.setAttribute('data-min-type', ''); }
      // Words that must stay whole in a small place (a domino's half): where one runs past its place, that place's
      // words are drawn smaller until it fits, down to 9 px. A word is never broken.
      for (const el of i.querySelectorAll<HTMLElement>('[data-fit-words]')) {
        const inside = [el, ...el.querySelectorAll<HTMLElement>('[data-min-type]')];
        let size = Math.max(...inside.map((x) => parseFloat(view.getComputedStyle(x).fontSize) || 0));
        const least = 9 / z;
        while (size > least && (el.scrollWidth > el.clientWidth + 0.5 || el.scrollHeight > el.clientHeight + 0.5)) {
          size = Math.max(least, size - 1);
          for (const x of inside) { x.style.fontSize = size + 'px'; x.setAttribute('data-min-type', ''); }
        }
      }
    };
    const clear = () => { i.style.zoom = ''; i.style.height = ''; i.style.columnWidth = ''; i.style.columnGap = ''; i.style.columnFill = ''; i.style.removeProperty('--pic-tall'); };
    const sign = () => `${o.clientHeight}:${o.clientWidth}:${Math.round(i.getBoundingClientRect().height)}:${i.childElementCount}:${i.textContent?.length ?? 0}`;
    const fit = () => {
      raf = 0;
      clear();
      // Only where the activity has a room of its own (useFitFrame): not on a phone, not in a preview with no frame.
      const fits = on && view.innerWidth >= 760 && !!o.closest('[data-fit]');
      setLive(fits);
      if (!fits) { floor(1); setPages(1); seen = sign(); return; }
      if (!o.parentElement?.classList.contains('fb-on')) { o.parentElement?.classList.add('fb-on'); }
      // The room is measured without the page buttons: what fits whole is judged against all of it, so a view that
      // was once paged does not stay paged for want of the 44 px its own buttons take.
      const pager = o.parentElement?.querySelector<HTMLElement>(':scope > .fb-pager')?.offsetHeight ?? 0;
      const H = o.clientHeight + pager, W = o.clientWidth; if (!H || !W) return;
      floor(1);
      // Drawn smaller as a whole (the lesson editor, in a short room): measured in its own pixels.
      const k = (o.offsetHeight && o.getBoundingClientRect().height / o.offsetHeight) || 1;
      const tall = () => i.getBoundingClientRect().height / k;
      let z = 1, n = 1;
      // A picture beside words gives way first (a cue card): as tall as leaves room for them, never too small to see.
      if (tall() > H + 1 && i.querySelector('[data-gives-way]')) {
        const most = Math.max(...[...i.querySelectorAll<HTMLElement>('[data-gives-way]')].map(p => p.offsetHeight));
        for (let h = Math.min(most, H); ; h -= 12) { i.style.setProperty('--pic-tall', Math.max(LEAST_PICTURE, h) + 'px'); if (tall() <= H + 1 || h <= LEAST_PICTURE) break; }
      }
      if (tall() > H + 1) {
        z = Math.max(0.875, Math.min(1, H / tall())); i.style.zoom = String(z); floor(z);
        if (tall() > H + 1 && z > 0.875) { z = 0.875; i.style.zoom = String(z); floor(z); }
      }
      if (tall() > H + 1) {
        // Pages: the content flows into columns as wide and as tall as the room, and one shows at a time.
        const gap = 32, foot = 44;
        const paged = (zz: number) => {
          z = zz; i.style.zoom = String(z); floor(z);
          i.style.height = (H - foot) / z + 'px'; i.style.columnWidth = W / z + 'px'; i.style.columnGap = gap + 'px'; i.style.columnFill = 'auto';
          const range = doc.createRange(); range.selectNodeContents(i);
          const right = (Math.max(...[...range.getClientRects()].map(r => r.right), 0) - o.getBoundingClientRect().left) / k + o.scrollLeft;
          step.current = W + gap * z; n = Math.max(1, Math.ceil((right - 2) / step.current));
        };
        // A little too tall (a bingo card, a table of dominoes): drawn smaller, down to seven tenths, all of it shows
        // at once. Only what is longer than that (a long list) shows a page at a time, at the larger size.
        let whole = false;
        for (const zz of [0.8, 0.75, 0.7]) { i.style.zoom = String(zz); floor(zz); if (tall() <= H + 1) { z = zz; whole = true; break; } }
        // Full screen draws all of it larger, so there it can be made smaller still before it takes pages.
        for (let zz = 0.65; !whole && larger > 1 && zz * larger >= 0.7; zz -= 0.05) { i.style.zoom = String(zz); floor(zz, 14 / larger); if (tall() <= H + 1) { z = zz; whole = true; } }
        if (!whole) paged(0.875);
      }
      setPages(n); seen = sign();
    };
    const ask = (force?: boolean) => { if (!force && sign() === seen) return; if (!raf) raf = view.requestAnimationFrame(fit); };
    fit();
    const ro = new ResizeObserver(() => ask()); ro.observe(o); ro.observe(i);
    const mo = new MutationObserver(() => ask(true)); mo.observe(i, { childList: true, subtree: true, characterData: true });
    const host = o.closest('.ca'); if (host) mo.observe(host, { attributes: true, attributeFilter: ['data-fit'] });
    void doc.fonts?.ready.then(() => ask(true));
    return () => { ro.disconnect(); mo.disconnect(); if (raf) view.cancelAnimationFrame(raf); };
  }, [on]);
  const shown = Math.min(page, pages - 1);
  useLayoutEffect(() => { const o = outer.current; if (o) o.scrollLeft = pages > 1 ? shown * step.current : 0; }, [shown, pages]);
  // Tabbing to something on another page brings that page in: keep the page number true.
  useEffect(() => { const o = outer.current; if (!o || pages < 2) return; const sync = () => { const w = step.current || 1, x = o.scrollLeft; if (Math.abs(x - shown * w) < 1) return; /* Whole pages only: a part-way scroll goes on to the page it was heading for. */ const at = Math.max(0, Math.min(pages - 1, x > shown * w ? Math.ceil(x / w - 0.02) : Math.floor(x / w + 0.02))); o.scrollLeft = at * w; if (at !== shown) setPage(at); }; o.addEventListener('scroll', sync); return () => o.removeEventListener('scroll', sync); }, [pages, shown]);
  const arrow = (d: string) => <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  return <div className={`fb ${live ? 'fb-on' : ''} ${pages > 1 ? 'fb-paged' : ''} ${className}`}>
    <div className="fb-view" ref={outer}><div className="fb-inner" ref={inner}>{children}</div></div>
    {pages > 1 && <div className="fb-pager" role="group" aria-label="Pages">
      <button type="button" aria-label="Previous page" disabled={shown === 0} onClick={() => setPage(shown - 1)}>{arrow('M10 3 5 8l5 5')}</button>
      <span aria-live="polite">{shown + 1} of {pages}</span>
      <button type="button" aria-label="Next page" disabled={shown >= pages - 1} onClick={() => setPage(shown + 1)}>{arrow('m6 3 5 5-5 5')}</button>
    </div>}
  </div>;
}
