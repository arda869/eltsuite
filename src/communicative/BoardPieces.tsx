import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { BOARD_H, BOARD_W, boardSpots, type BoardStyle } from './model';
import './board.css';
import { Avatar } from '../components/avatars';
import { useClassAvatars } from '../lib/avatars';
import type { Participant } from './model';

// The pieces of a board game that make it feel real: pawns that hop from square to square, a die that
// tumbles in 3D and lands on its face, and boards drawn freely (a race track, a ring of bubbles,
// squares round the edge) with the game's question in the middle.

/**
 * The pawns on the board, above the squares. Each glides to its square with a little hop, step by
 * step, and pawns on the same square stand side by side.
 */
export function Pawns({ stage, people, positions, colourOf, activeId }: {
  stage: RefObject<HTMLElement | null>; people: Participant[]; positions: Record<string, number>;
  colourOf: (n: number) => string; activeId?: string;
}) {
  const avatars = useClassAvatars();
  const [centres, setCentres] = useState<{ x: number; y: number; w: number; h: number }[]>([]);
  useLayoutEffect(() => {
    const host = stage.current; if (!host) return;
    const measure = () => {
      const base = host.getBoundingClientRect();
      // Each square's size without the lift of a square just landed on (offset sizes ignore transforms).
      setCentres([...host.querySelectorAll<HTMLElement>('[data-sq]')].sort((a, b) => Number(a.dataset.sq) - Number(b.dataset.sq)).map((el) => {
        const lane = el.querySelector('.bp-token-lane') ?? el;
        const r = lane.getBoundingClientRect();
        return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2, w: r.width, h: r.height };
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
        const size = Math.max(8, Math.min(24, c.h - 3, c.w - 4));
        const spread = here.length > 1 ? Math.min(size + 2, (c.w - size) / (here.length - 1)) : 0;
        const dx = (k - (here.length - 1) / 2) * spread;
        return (
          <span key={p.id} className="bp-at" style={{ left: c.x + dx, top: c.y + size / 2, zIndex: p.id === activeId ? 10000 : 2 + Math.round(c.y) + k }}>
            <span key={at} className="bp-hop"><span className="bp-profile" style={{borderColor: colourOf(i)}} title={p.name}><Avatar k={avatars.byLearner[p.learnerId ?? p.id]} name={p.name} size={size} /></span></span>
          </span>
        );
      })}
    </div>
  );
}

const FACE_TURN: Record<number, [number, number]> = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
const PIPS: Record<number, number[]> = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
/** A real die: a cube in 3D that tumbles over and over and lands showing the number rolled. */
export function Die3D({ face, rollKey, onRoll, disabled, label }: { face: number; rollKey: string; onRoll: () => void; disabled: boolean; label: string }) {
  const turns = useRef(0);
  const last = useRef(rollKey);
  if (last.current !== rollKey) { last.current = rollKey; turns.current += 1; }
  const [x, y] = FACE_TURN[face] ?? [0, 0];
  // Whole turns only, so the cube always lands with the rolled face to the front.
  const spinX = turns.current * 720;
  const spinY = turns.current * 1080;
  return (
    <button type="button" className="bp-die" disabled={disabled} onClick={onRoll} aria-label={label}>
      <span className="bp-tilt">
        <span className="bp-cube" style={{ transform: `rotateX(${x + spinX}deg) rotateY(${y + spinY}deg)` }}>
          <span className="bp-core" />
          {[1, 2, 3, 4, 5, 6].map((f) => <span key={f} className={`bp-face f${f}`}>{Array.from({ length: 9 }, (_, n) => <i key={n} className={PIPS[f].includes(n + 1) ? 'on' : ''} />)}</span>)}
        </span>
      </span>
      <span className="bp-die-shadow" />
    </button>
  );
}

// A tile on the far side of the track would read upside down: turn it round.
const upsideDown = (angle: number) => { const a = ((angle % 360) + 360) % 360; return a > 95 && a < 265; };

/** A board drawn freely: the track or ring under the squares, the squares, and the question in the middle. */
export function FreeBoard({ style, count, centre, renderSquare, picture }: { style: BoardStyle; count: number; centre?: string; picture?: ReactNode; renderSquare: (n: number, spot: { angle: number; round: boolean }) => ReactNode }) {
  const spots = boardSpots(count, style);
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div className={`bp-free bp-${style}`}>
      <svg className="bp-under" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} preserveAspectRatio="none" aria-hidden="true">
        {style === 'track' && <>
          <rect x="11" y="51" width="978" height="578" rx="289" className="bp-lane" />
          <rect x="129" y="169" width="742" height="342" rx="171" className="bp-infield" />
        </>}
        {style === 'circles' && <ellipse cx={BOARD_W / 2} cy={BOARD_H / 2} rx="400" ry="250" className="bp-ring" />}
        {style === 'border' && <rect x="0" y="0" width={BOARD_W} height={BOARD_H} rx="18" className="bp-edge" />}
      </svg>
      {(centre || picture) && <div className={`bp-centre ${style === 'circles' ? 'bubble' : ''}`}>{picture}{centre && <span>{centre}</span>}</div>}
      {spots.map((spot, n) => (
        <div key={n} className={`bp-spot ${spot.round ? 'round' : ''}`} style={{ left: pct(spot.x - spot.w / 2, BOARD_W), top: pct(spot.y - spot.h / 2, BOARD_H), width: pct(spot.w, BOARD_W), height: pct(spot.h, BOARD_H), transform: spot.angle ? `rotate(${spot.angle}deg)` : undefined }}>
          <div className="bp-upright" style={upsideDown(spot.angle) ? { transform: 'rotate(180deg)' } : undefined}>{renderSquare(n, spot)}</div>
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
