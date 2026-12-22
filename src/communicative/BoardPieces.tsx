import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { BOARD_H, BOARD_W, boardSpots, ringSector, type ActivityItem, type BoardStyle } from './model';
import './board.css';
import './boardLive.css';
import { PlayerPiece, type Player } from './players';

// The pieces of a board game that make it feel real: pawns that hop from square to square, a die that
// tumbles in 3D and lands on its face, and boards drawn freely (a race track, a ring of bubbles,
// squares round the edge) with the game's question in the middle.

/** The drawn sign of a special square: go back, roll again, miss a turn, start, finish. */
export function BoardIcon({ special }: { special: NonNullable<ActivityItem['special']> }) {
  const p = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (special === 'back') return <svg {...p}><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></svg>;
  if (special === 'again') return <svg {...p}><path d="M20 11a8 8 0 1 0-2.3 6" /><path d="M20 4v7h-7" /></svg>;
  if (special === 'miss') return <svg {...p}><path d="M9 5v14M15 5v14" strokeWidth="3" /></svg>;
  if (special === 'finish') return <svg {...p}><path d="M5 21V4" /><path d="M5 5h13l-3 4 3 4H5" /></svg>;
  return <svg {...p}><path d="M5 12h13" /><path d="m12 6 6 6-6 6" /></svg>;
}

/**
 * The pieces on the board, above the squares: each learner's own picture in a token of their colour.
 * A piece lifts, hops from square to square and settles. Pieces on one square fan out so every face
 * shows, with the one playing in front; they stand in the square's top band, clear of its number.
 */
export function Pieces({ stage, people, positions, colours, activeId }: {
  stage: RefObject<HTMLElement | null>; people: Player[]; positions: Record<string, number>; colours: Record<string, number>; activeId?: string;
}) {
  // Where the pieces of a square stand: a band of the square kept for them (a board on a grid), or just inside
  // the path, towards the middle of the board (a board drawn freely). Never on the square's number or words.
  const [spots, setSpots] = useState<{ x: number; y: number; w: number; h: number; side: number; dir?: [number, number]; reach?: number; corner?: boolean }[]>([]);
  useEffect(() => {
    const host = stage.current; if (!host) return;
    const measure = () => {
      const base = host.getBoundingClientRect();
      setSpots([...host.querySelectorAll<HTMLElement>('[data-sq]')].sort((a, b) => Number(a.dataset.sq) - Number(b.dataset.sq)).map((el) => {
        const slot = el.querySelector<HTMLElement>('[data-counter-slot]') ?? el;
        const side = Math.min(el.offsetWidth, el.offsetHeight);
        const box = el.closest<HTMLElement>('.bp-spot'), board = box?.closest<HTMLElement>('.bp-free');
        if (box && board) {
          // From the square's middle towards the board's middle, as far as the square's inner edge.
          const b = box.getBoundingClientRect(), f = board.getBoundingClientRect();
          const cx = b.left + b.width / 2, cy = b.top + b.height / 2, vx = f.left + f.width / 2 - cx, vy = f.top + f.height / 2 - cy, len = Math.hypot(vx, vy) || 1;
          // Squares round the edge: straight in from a side, and along the diagonal from a corner.
          const u = -vx / (f.width / 2), v = -vy / (f.height / 2), edge = board.classList.contains('bp-border');
          const ex = edge && Math.abs(u) > 0.75 ? -Math.sign(u) : 0, ey = edge && Math.abs(v) > 0.7 ? -Math.sign(v) : 0, el2 = Math.hypot(ex, ey);
          const dir: [number, number] = el2 ? [ex / el2, ey / el2] : [vx / len, vy / len], corner = el2 > 1.1, turn = (parseFloat(box.style.getPropertyValue('--turn')) || 0) * Math.PI / 180;
          const reach = Math.abs(dir[0] * Math.cos(turn) + dir[1] * Math.sin(turn)) * box.offsetWidth / 2 + Math.abs(-dir[0] * Math.sin(turn) + dir[1] * Math.cos(turn)) * box.offsetHeight / 2;
          return { x: cx - base.left, y: cy - base.top, w: 0, h: 0, side, dir, reach, corner };
        }
        const r = slot.getBoundingClientRect();
        // Sizes without a turn or a lift (offset sizes ignore transforms).
        return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2, w: slot.offsetWidth, h: slot.offsetHeight, side };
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
  if (!spots.length) return null;
  const bySquare = new Map<number, string[]>();
  for (const p of people) { const at = Math.min(spots.length - 1, positions[p.id] ?? 0); bySquare.set(at, [...(bySquare.get(at) ?? []), p.id]); }
  return (
    <div className="bp-pawns" aria-hidden="true">
      {people.map((p) => {
        const at = Math.min(spots.length - 1, positions[p.id] ?? 0), spot = spots[at];
        // The one playing stands last in the fan, so it is in front.
        const here = [...(bySquare.get(at) ?? [p.id])].sort((a, b) => Number(a === activeId) - Number(b === activeId)), k = here.indexOf(p.id), n = here.length;
        // Large enough to know the face, never under 28 px, and never larger than the place kept for it.
        let size: number, dx: number, dy: number;
        if (spot.dir) {
          size = Math.round(Math.max(28, Math.min(36, spot.side * 0.5)));
          // Side by side along the path; a second row further in when there are many.
          const perRow = n > 3 ? Math.ceil(n / 2) : n, row = Math.floor(k / perRow), inRow = Math.min(perRow, n - row * perRow), col = k - row * perRow;
          const out = (spot.reach ?? 0) + size / 2 - 2 + row * size * 0.7 + (spot.corner ? (inRow - 1) * size * 0.31 : 0), along = (col - (inRow - 1) / 2) * size * 0.62;
          dx = spot.dir[0] * out - spot.dir[1] * along; dy = spot.dir[1] * out + spot.dir[0] * along;
        } else {
          size = Math.round(Math.max(28, Math.min(44, spot.h || spot.side * 0.42)));
          const step = n > 1 ? Math.max(8, Math.min(size * 0.78, (Math.max(spot.w, size) - size) / (n - 1))) : 0;
          dx = (k - (n - 1) / 2) * step; dy = 0;
        }
        const now = p.id === activeId;
        return (
          <span key={p.id} className="bp-at" style={{ left: spot.x + dx, top: spot.y + dy, zIndex: 2 + k + (now ? 50 : 0) }}>
            <span key={at} className="bp-hop"><PlayerPiece player={p} colour={colours[p.id]} size={size} token now={now} label={`${p.name}: square ${at + 1}`} /></span>
          </span>
        );
      })}
    </div>
  );
}

/**
 * The words on a board's squares: one size for the whole board, the largest at which every square's
 * words can be read in full, and never under 14 px. When they can't, the squares show their numbers
 * (`data-words="short"` on the board's stage) and the question is read on the card beside the board.
 */
export function useBoardWords(stage: RefObject<HTMLElement | null>, key: string) {
  useEffect(() => {
    const host = stage.current; if (!host || !key) return;
    let raf = 0;
    const fit = () => {
      raf = 0;
      const texts = [...host.querySelectorAll<HTMLElement>('[data-sq] .ca-sq-text:not(.sf-text)')];
      const plain = texts.filter(el => !el.closest('.back, .again, .miss'));
      let chosen = 0;
      host.dataset.words = 'full';
      for (const size of [17, 16, 15, 14]) {
        host.style.setProperty('--sqf', size + 'px');
        if (plain.every(el => el.clientHeight > 0 && el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1)) { chosen = size; break; }
      }
      if (!chosen) { host.dataset.words = 'short'; host.style.setProperty('--sqf', '14px'); }
      // A special square keeps its sign; its words stay only where they fit.
      for (const el of texts.filter(x => !plain.includes(x))) { el.hidden = false; el.hidden = !(el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1); }
      for (const el of host.querySelectorAll<HTMLElement>('.sf-word')) { const box = el.closest<HTMLElement>('.ca-sq'); if (!box) continue; box.dataset.tight = 'false'; box.dataset.tight = String(el.scrollWidth > el.clientWidth + 1); }
    };
    const ask = () => { if (!raf) raf = window.requestAnimationFrame(fit); };
    fit();
    const ro = new ResizeObserver(ask); ro.observe(host);
    void document.fonts?.ready.then(ask);
    const late = window.setTimeout(ask, 450);
    return () => { ro.disconnect(); window.clearTimeout(late); if (raf) window.cancelAnimationFrame(raf); };
  }, [stage, key]);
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
        <div key={n} className={`bp-spot ${spot.round ? 'round' : ''}`} style={{ left: pct(spot.x - spot.w / 2, BOARD_W), top: pct(spot.y - spot.h / 2, BOARD_H), width: pct(spot.w, BOARD_W), height: pct(spot.h, BOARD_H), transform: spot.angle ? `rotate(${spot.angle}deg)` : undefined, ['--turn' as string]: `${spot.angle + (upsideDown(spot.angle) ? 180 : 0)}deg` }}>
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
