import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { Avatar } from '../components/avatars';
import { useClassAvatars } from '../lib/avatars';
import './players.css';

// The parts every communicative activity shares, so a learner looks the same everywhere in a lesson:
// their piece (their profile picture in their own colour), the row of players, the card in the
// middle of the activity, the one main action, and the room an activity has to fit in.

export type Player = { id: string; name: string; learnerId?: string };
export const PLAYER_COLOURS = 8;
const keyOf = (p: Player) => p.learnerId ?? p.id;
const hash = (s: string) => { let h = 7; for (let n = 0; n < s.length; n++) h = (h * 31 + s.charCodeAt(n)) >>> 0; return h; };
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/**
 * Each player's colour number. A learner keeps their own colour from one activity to the next; two
 * learners in one room who would share a colour are told apart (the later one, by id, takes the next
 * free colour). The order people play in never changes it.
 */
export function playerColours(people: Player[]): Record<string, number> {
  const out: Record<string, number> = {}, taken = new Set<number>();
  for (const p of [...people].sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0))) {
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
    <span className="plp-face">{key ? <Avatar k={key} name={player.name} size={size - rim * 2} /> : <b className="plp-initial" aria-hidden="true">{(firstName(player.name)[0] ?? '?').toUpperCase()}</b>}</span>
  </span>;
}

/**
 * The players, in one row: the one playing now is larger, ringed in the class colour, with their name
 * under it (“You” for the person looking); the others are small and quiet.
 */
export function PlayersRow({ people, colours, activeId, selfId, max = 7, label = 'Players' }: { people: Player[]; colours: Record<string, number>; activeId?: string; selfId?: string; max?: number; label?: string }) {
  const active = people.find(p => p.id === activeId);
  const others = people.filter(p => p.id !== activeId), shown = others.length > max ? others.slice(0, max - 1) : others;
  const name = (p: Player) => (p.id === selfId ? 'You' : firstName(p.name));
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
export function PromptCard({ kicker, number, numberLabel, icon, changeKey, children, quiet = false }: { kicker?: ReactNode; number?: ReactNode; numberLabel?: string; icon?: ReactNode; changeKey?: string | number; children: ReactNode; quiet?: boolean }) {
  const text = useRef<HTMLDivElement>(null);
  // The words are as large as the card allows, and never smaller than a learner can read (14 px).
  useLayoutEffect(() => {
    const el = text.current; if (!el) return;
    const fit = () => { for (const size of [26, 23, 20, 18, 16, 15, 14]) { el.style.fontSize = size + 'px'; if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) break; } };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  });
  return <div className={`prc-card ${quiet ? 'quiet' : ''}`} key={changeKey}>
    {(kicker || number !== undefined) && <span className="prc-kicker">{number !== undefined && <b className="prc-num">{numberLabel && <span className="sr-only">{numberLabel} </span>}{number}</b>}{kicker}</span>}
    {icon && <span className="prc-icon" aria-hidden="true">{icon}</span>}
    <div className="prc-text" ref={text}>{children}</div>
  </div>;
}

/** The one main thing to do now (a die to roll, a button), with its short label; or who is doing it. */
export function MainAction({ children, label, rest }: { children?: ReactNode; label?: ReactNode; rest?: ReactNode }) {
  return <div className="mact">{children}{label && <span className="mact-label">{label}</span>}{rest && <p className="mact-rest" role="status">{rest}</p>}</div>;
}

/** The composed side of an activity: players, the card, the main action, on one calm surface. */
export function ActivitySide({ players, card, action, label = 'Your game' }: { players?: ReactNode; card?: ReactNode; action?: ReactNode; label?: string }) {
  return <aside className="as-side" aria-label={label}>{players}<div className="as-card">{card}</div>{action}</aside>;
}

/**
 * The room an activity has: the height from its top to the foot of the frame it sits in, less what
 * comes after it. Set as --ca-fit on the element, so every kind lays itself out to fit without
 * scrolling. On a phone, and where nothing bounds the height, it is left alone and the page scrolls.
 */
export function useFitFrame(ref: RefObject<HTMLElement | null>, on = true) {
  useEffect(() => {
    const el = ref.current; if (!el || !on) return;
    const view = el.ownerDocument.defaultView ?? window;
    let frame: HTMLElement | null = null;
    for (let up = el.parentElement; up && up !== el.ownerDocument.documentElement; up = up.parentElement) {
      if (/(auto|scroll)/.test(view.getComputedStyle(up).overflowY)) { frame = up; break; }
    }
    // The frame gives the activity its room: less padding under it while it fits (players.css).
    frame?.classList.add('ca-fit-frame');
    const px = (v: string) => parseFloat(v) || 0;
    let last = -1, raf = 0;
    const measure = () => {
      raf = 0;
      if (!frame || !frame.contains(el) || view.innerWidth < 760) { if (last !== 0) { last = 0; el.style.removeProperty('--ca-fit'); el.removeAttribute('data-fit'); } return; }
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
      const top = el.getBoundingClientRect().top - frame.getBoundingClientRect().top + frame.scrollTop - frame.clientTop;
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
