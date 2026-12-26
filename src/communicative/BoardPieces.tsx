import { useRef } from 'react';
import type { ActivityItem } from './model';
import { SPECIAL_ICONS } from './boardPlan';
import { SquareIcon } from './BoardDrawing';

// The die of a board game, which tumbles in 3D and lands on its face, and the drawn sign of a special square
// for the card beside the board. The board itself is BoardDrawing.tsx.

/** The drawn sign of a special square: go back, roll again and miss a turn as on the board, and start and finish. */
export function BoardIcon({ special }: { special: NonNullable<ActivityItem['special']> }) {
  if (SPECIAL_ICONS[special]) return <SquareIcon special={special} />;
  const p = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (special === 'finish') return <svg {...p}><path d="M5 21V4" /><path d="M5 5h13l-3 4 3 4H5" /></svg>;
  return <svg {...p}><path d="M5 12h13" /><path d="m12 6 6 6-6 6" /></svg>;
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
    <button type="button" className="bp-die" aria-keyshortcuts="Space" disabled={disabled} onClick={onRoll} aria-label={label}>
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
