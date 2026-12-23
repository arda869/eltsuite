import './panel-motion.css';
import { useEffect, useRef, useState } from 'react';

// Remembered open/closed state for the side panels of a lesson screen.
export function usePanels(key: string, compactWidth = 0) {
  const read = (k: string) => {
    try {
      return localStorage.getItem(k) !== '0';
    } catch {
      return true;
    }
  };
  const [left, setLeft] = useState(() => read(key + '.left'));
  const [right, setRight] = useState(() => read(key + '.right'));
  const save = (k: string, v: boolean) => {
    try {
      localStorage.setItem(k, v ? '1' : '0');
    } catch {
      /* ignore */
    }
  };
  const [compact, setCompact] = useState(() => compactWidth > 0 && window.matchMedia(`(max-width: ${compactWidth}px)`).matches);
  const [compactLeft, setCompactLeft] = useState(false);
  const [compactRight, setCompactRight] = useState(false);
  useEffect(() => {
    if (!compactWidth) return;
    const media = window.matchMedia(`(max-width: ${compactWidth}px)`);
    const update = () => { setCompact(media.matches); setCompactLeft(false); setCompactRight(false); };
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [compactWidth]);
  // Panes slide only when they are opened or closed, never as the page opens (panel-motion.css).
  const [moving, setMoving] = useState(false);
  const still = useRef(0);
  useEffect(() => () => window.clearTimeout(still.current), []);
  const move = () => { setMoving(true); window.clearTimeout(still.current); still.current = window.setTimeout(() => setMoving(false), 320); };
  const shownLeft = compact ? compactLeft : left;
  const shownRight = compact ? compactRight : right;
  return {
    compact,
    left: shownLeft,
    right: shownRight,
    toggleLeft: () => (move(), compact) ? (setCompactRight(false), setCompactLeft(v => !v)) : setLeft((v) => (save(key + '.left', !v), !v)),
    toggleRight: () => (move(), compact) ? (setCompactLeft(false), setCompactRight(v => !v)) : setRight((v) => (save(key + '.right', !v), !v)),
    moving,
    /** Slide a pane that opens or closes for a reason of its own. */
    move,
    cls: (shownLeft ? '' : ' no-left') + (shownRight ? '' : ' no-right') + (compact ? ' compact-panels' : '') + (moving ? ' panels-moving' : ''),
  };
}

// An arrow pointing the way the panel will move: in to hide it, out to show it. It turns as the panel moves.
const CHEV = (dir: 'l' | 'r') => (
  <svg className={dir === 'r' ? 'is-turned' : ''} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15.5 5l-7 7 7 7" />
  </svg>
);

export function PanelToggle({ side, open, onClick, label }: { side: 'left' | 'right'; open: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" className={'panel-toggle ' + side + (open ? ' is-open' : '')} onClick={onClick} title={(open ? 'Hide ' : 'Show ') + label} aria-label={(open ? 'Hide ' : 'Show ') + label} aria-pressed={open}>
      {CHEV((side === 'left') === open ? 'l' : 'r')}
    </button>
  );
}
