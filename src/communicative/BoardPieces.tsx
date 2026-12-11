import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { BOARD_H, BOARD_W, boardSpots, ringSector, type ActivityItem, type BoardStyle } from './model';
import './board.css';
import { Avatar } from '../components/avatars';
import { useClassAvatars } from '../lib/avatars';

// The pieces of a board game that make it feel real: pawns that hop from square to square, a die that
// tumbles in 3D and lands on its face, and boards drawn freely (a race track, a ring of bubbles,
// squares round the edge) with the game's question in the middle.

/** A pawn in the player's colour, with their initials on it. */
export function Pawn({ colour, initials, now = false, size = 34 }: { colour: string; initials: string; now?: boolean; size?: number }) {
  return (
    <span className={`bp-pawn ${now ? 'now' : ''}`} style={{ ['--c' as string]: colour, width: size, height: size * 1.3, fontSize: Math.max(8, size * .3) } as CSSProperties}>
      <svg viewBox="0 0 40 52" aria-hidden="true">
        <ellipse cx="20" cy="47.5" rx="15" ry="4" fill="rgba(20,14,8,.28)" />
        <path d="M7 46c0-5.5 3.6-7.7 7-9.3-2.6-2.6-3.8-5.6-3.8-8.7a9.8 9.8 0 0 1 19.6 0c0 3.1-1.2 6.1-3.8 8.7 3.4 1.6 7 3.8 7 9.3z" fill="var(--c)" />
        <circle cx="20" cy="15" r="9" fill="var(--c)" />
        <path d="M7 46c0-5.5 3.6-7.7 7-9.3-2.6-2.6-3.8-5.6-3.8-8.7a9.8 9.8 0 0 1 19.6 0c0 3.1-1.2 6.1-3.8 8.7 3.4 1.6 7 3.8 7 9.3z" fill="url(#bp-sheen)" />
        <circle cx="20" cy="15" r="9" fill="url(#bp-sheen-head)" />
        <defs>
          <linearGradient id="bp-sheen" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#fff" stopOpacity=".28" /><stop offset=".45" stopColor="#fff" stopOpacity=".06" /><stop offset="1" stopColor="#000" stopOpacity=".22" /></linearGradient>
          <radialGradient id="bp-sheen-head" cx=".35" cy=".3" r=".75"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".5" stopColor="#fff" stopOpacity=".05" /><stop offset="1" stopColor="#000" stopOpacity=".2" /></radialGradient>
        </defs>
      </svg>
      <b>{initials}</b>
    </span>
  );
}

/**
 * The pawns on the board, above the squares. Each glides to its square with a little hop, step by
 * step, and pawns on the same square stand side by side.
 */
export function Pawns({ stage, people, positions, colourOf, initialsOf, activeId }: {
  stage: RefObject<HTMLElement | null>; people: { id: string; name: string; learnerId?: string }[]; positions: Record<string, number>;
  colourOf: (n: number) => string; initialsOf: (name: string) => string; activeId?: string;
}) {
  const avatars = useClassAvatars();
  const [centres, setCentres] = useState<{ x: number; y: number; w: number; h: number }[]>([]);
  useEffect(() => {
    const host = stage.current; if (!host) return;
    const measure = () => {
      const base = host.getBoundingClientRect();
      // Each square's size without the lift of a square just landed on (offset sizes ignore transforms).
      setCentres([...host.querySelectorAll<HTMLElement>('[data-sq]')].sort((a, b) => Number(a.dataset.sq) - Number(b.dataset.sq)).map((el) => {
        const slot = el.querySelector<HTMLElement>('[data-counter-slot]') ?? el;
        const r = slot.getBoundingClientRect();
        const w = r.width;
        const h = r.height;
        return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2, w, h };
      }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    host.querySelectorAll('[data-sq]').forEach((el) => ro.observe(el));
    // Fonts and pictures change the squares after the first paint; measure again when they arrive.
    void document.fonts?.ready.then(measure);
    const late = window.setTimeout(measure, 400);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.clearTimeout(late); window.removeEventListener('resize', measure); };
  }, [stage]);
  if (!centres.length) return null;
  const bySquare = new Map<number, string[]>();
  for (const p of people) { const at = positions[p.id] ?? 0; bySquare.set(at, [...(bySquare.get(at) ?? []), p.id]); }
  return (
    <div className="bp-pawns" aria-hidden="true">
      {people.map((p, i) => {
        const at = Math.min(centres.length - 1, positions[p.id] ?? 0), c = centres[at];
        const here = bySquare.get(positions[p.id] ?? 0) ?? [p.id], k = here.indexOf(p.id);
        // The pawn stands at the foot of its square, so the words on the square stay readable.
        if (k > 2) return null;
        const size = 22, shown = Math.min(3, here.length), spread = Math.min(18, Math.max(8, (c.w - size) / Math.max(1, shown - 1)));
        const dx = (k - (shown - 1) / 2) * spread;
        return (
          <span key={p.id} className="bp-at" style={{ left: c.x + dx, top: c.y + size / 2, zIndex: 2 + Math.round(c.y) + k }}>
            <span key={at} className={`bp-hop bp-avatar ${p.id === activeId ? 'now' : ''}`} style={{ borderColor: colourOf(i) }} title={`${p.name}: square ${at + 1}`}><Avatar k={avatars.byLearner[p.learnerId ?? p.id]} name={p.name || initialsOf(p.name)} size={size} />{k === 2 && here.length > 3 && <small>+{here.length - 3}</small>}</span>
          </span>
        );
      })}
    </div>
  );
}

const FACE_TURN: Record<number, [number, number]> = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
const PIPS: Record<number, number[]> = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
/** A real die, thrown onto a felt tray: it comes in from the side, bounces twice as it tumbles, and
 *  settles showing the number rolled. Each throw starts the toss again; with reduced motion it just lands. */
export function Die3D({ face, rollKey, onRoll, disabled, label }: { face: number; rollKey: string; onRoll: () => void; disabled: boolean; label: string }) {
  const turns = useRef(0);
  const last = useRef(rollKey);
  if (last.current !== rollKey) { last.current = rollKey; turns.current += 1; }
  const [x, y] = FACE_TURN[face] ?? [0, 0];
  // Whole turns only, so the cube always lands with the rolled face to the front.
  const spinX = turns.current * 360;
  const spinY = turns.current * 720;
  return (
    <button type="button" className="bp-die" disabled={disabled} onClick={onRoll} aria-label={label}>
      <span className="bp-tray" aria-hidden="true" />
      <span key={turns.current} className={'bp-toss' + (turns.current ? ' go' : '')}>
        <span className="bp-die-shadow" />
        <span className="bp-tilt">
          <span className="bp-cube" style={{ transform: `rotateX(${x + spinX}deg) rotateY(${y + spinY}deg)` }}>
            <span className="bp-core" />
            {[1, 2, 3, 4, 5, 6].map((f) => <span key={f} className={`bp-face f${f}`}>{Array.from({ length: 9 }, (_, n) => <i key={n} className={PIPS[f].includes(n + 1) ? 'on' : ''} />)}</span>)}
          </span>
        </span>
      </span>
    </button>
  );
}

// A tile on the far side of the track would read upside down: turn it round.
const upsideDown = (angle: number) => { const a = ((angle % 360) + 360) % 360; return a > 95 && a < 265; };

/** A board drawn freely: the track or ring under the squares, the squares, and the question in the middle. */
export function FreeBoard({ style, count, centre, renderSquare, picture, items }: { items?: ActivityItem[]; style: BoardStyle; count: number; centre?: string; picture?: ReactNode; renderSquare: (n: number, spot: { angle: number; round: boolean }) => ReactNode }) {
  const spots = boardSpots(count, style);
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div className={`bp-free bp-${style}`}>
      <svg className="bp-under" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} preserveAspectRatio="none" aria-hidden="true">
        {style === 'track' && <>
          <rect x="11" y="51" width="978" height="578" rx="289" className="bp-lane" />
          <rect x="129" y="169" width="742" height="342" rx="171" className="bp-infield" />
        </>}
        {style === 'ring' && spots.map((_, n) => <path key={n} d={ringSector(n, count)} className={`bp-sector ${items?.[n]?.special ?? ''}`} />)}
        {style === 'ring' && <path className="bp-direction" d="M415 12Q480 -2 550 12m-13-10 13 10-16 5" />}
        {style === 'circles' && <ellipse cx={BOARD_W / 2} cy={BOARD_H / 2} rx="400" ry="250" className="bp-ring" />}
        {style === 'border' && <rect x="0" y="0" width={BOARD_W} height={BOARD_H} rx="18" className="bp-edge" />}
      </svg>
      {style === 'border' && <svg className="bp-arrows" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} aria-hidden="true">{spots.slice(0, -1).map((spot, n) => { const next = spots[n + 1], angle = Math.atan2(next.y - spot.y, next.x - spot.x) * 180 / Math.PI; return <path key={n} d="M-6-4 1 0-6 4M-10 0H1" transform={`translate(${(spot.x + next.x) / 2} ${(spot.y + next.y) / 2}) rotate(${angle})`} />; })}</svg>}
      {(centre || picture) && <div className={`bp-centre ${style === 'circles' ? 'bubble' : ''}`}>{picture}{centre && <span>{centre}</span>}</div>}
      {spots.map((spot, n) => (
        <div key={n} className={`bp-spot ${spot.round ? 'round' : ''}`} style={{ left: pct(spot.x - spot.w / 2, BOARD_W), top: pct(spot.y - spot.h / 2, BOARD_H), width: pct(spot.w, BOARD_W), height: pct(spot.h, BOARD_H), transform: spot.angle ? `rotate(${spot.angle}deg)` : undefined }}>
          <div className={`bp-upright ${upsideDown(spot.angle) ? 'flipped' : ''}`} style={upsideDown(spot.angle) ? { transform: 'rotate(180deg)' } : undefined}>{renderSquare(n, spot)}</div>
        </div>
      ))}
    </div>
  );
}

/** The square the token lands on rises and glows for a moment. */
export function useLanded(position: number | undefined) {
  const [landed, setLanded] = useState(-1);
  useEffect(() => { if (position === undefined) return; setLanded(position); const t = window.setTimeout(() => setLanded(-1), 1400); return () => window.clearTimeout(t); }, [position]);
  return landed;
}
