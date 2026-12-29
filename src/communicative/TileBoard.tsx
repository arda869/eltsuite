import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ActivityConfig } from './model';
import type { ActivityAction, ActivityState } from './state';
import { shownEdges, tileFaces, tileGrid, touchingEdges } from './tiles';
import { carry, mayCarry } from '../lib/touch';
import './writing-puzzles.css';

type Props = { c: ActivityConfig; s: ActivityState; teacher: boolean; canAct: boolean; send: (action: ActivityAction) => void };
const SIDES = ['top', 'right', 'bottom', 'left'];
// A word that has turned to the right or the bottom of its tile is turned over, so no word reads upside down:
// top and bottom words read across, side words read upwards.
const upsideDown = (side: number, turns: number) => [1, 2].includes((side + turns) % 4);

// Four-sided tiles (board 22). Choose a tile, then choose another to swap them, or choose the same tile again to
// turn it. Tiles can be dragged too. Keyboard: arrow keys move between tiles, Enter chooses, swaps or turns, R turns
// the tile in focus. Escape, or a press anywhere away from the tiles, lets go.
export function Tiles({ c, s, teacher, canAct, send }: Props) {
  const { rows, cols } = tileGrid(c), faces = tileFaces(c, s), places = s.tilePlaces ?? [];
  const [picked, setPicked] = useState('');
  const [dragging, setDragging] = useState('');
  const grid = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!picked) return;
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setPicked(''); };
    const away = (e: PointerEvent) => { const el = e.target as Element | null; if (!el || !root.current?.contains(el) || !el.closest('.ft-tile, .ft-tools')) setPicked(''); };
    document.addEventListener('keydown', esc); document.addEventListener('pointerdown', away);
    return () => { document.removeEventListener('keydown', esc); document.removeEventListener('pointerdown', away); };
  }, [picked]);
  // Each turn spins the tile a quarter turn on, never back round the long way.
  const [spin, setSpin] = useState<Record<string, number>>(() => Object.fromEntries(places.map(id => [id, (s.tileTurns?.[id] ?? 0) * 90])));
  useEffect(() => setSpin(prev => Object.fromEntries(places.map(id => { const was = prev[id] ?? 0, now = s.tileTurns?.[id] ?? 0; return [id, was + (((now - Math.round(was / 90)) % 4) + 4) % 4 * 90]; }))), [JSON.stringify(s.tileTurns), places.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!places.includes(picked)) setPicked(''); }, [places.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const swap = (id: string, at: number) => { if (canAct && id && places[at] !== id) send({ type: 'moveTile', tileId: id, to: at }); setPicked(''); };
  const choose = (id: string, at: number) => { if (!canAct) return; if (!picked) setPicked(id); else if (picked === id) turn(id); else swap(picked, at); };
  const turn = (id: string) => { if (canAct && id) send({ type: 'turnTile', tileId: id }); };
  const swapNow = useRef(swap);
  swapNow.current = swap;
  const focusAt = (at: number) => grid.current?.querySelectorAll<HTMLButtonElement>('.ft-tile')[at]?.focus();
  const key = (e: KeyboardEvent, id: string, at: number) => {
    const r = Math.floor(at / cols), k = at % cols;
    const to = e.key === 'ArrowRight' ? (k < cols - 1 ? at + 1 : -1) : e.key === 'ArrowLeft' ? (k > 0 ? at - 1 : -1) : e.key === 'ArrowDown' ? (r < rows - 1 ? at + cols : -1) : e.key === 'ArrowUp' ? (r > 0 ? at - cols : -1) : -2;
    if (to >= 0) { e.preventDefault(); focusAt(to); }
    else if (to === -1) e.preventDefault();
    else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); turn(id); }
  };
  const checks = s.tileChecks ?? {}, checked = s.checked && Object.keys(checks).length > 0;
  const matching = Object.values(checks).filter(Boolean).length, edges = touchingEdges(rows, cols);
  const words = (id: string) => shownEdges(faces, s, id).map((w, n) => `${SIDES[n]} ${w || 'blank'}`).join(', ');
  return <div className="ft" ref={(el) => { root.current = el; mayCarry(el); }} style={{ ['--cols' as string]: cols, ['--rows' as string]: rows }}>
    <p className="hint">{picked ? 'Choose another tile to swap them, or choose this one again to turn it.' : 'Choose a tile, then choose another to swap them. Choose the same tile again to turn it.'}</p>
    <div className="ft-grid" ref={grid} role="grid" aria-label={`Tiles, ${rows} rows by ${cols} columns`}>
      {Array.from({ length: rows }, (_, r) => <div role="row" key={r} className="ft-row">{Array.from({ length: cols }, (_, k) => {
        const at = r * cols + k, id = places[at] ?? '', face = faces[id] ?? ['', '', '', ''];
        return <div role="gridcell" key={k} className="ft-cell"><button type="button" className={`ft-tile ${picked === id ? 'picked' : ''} ${dragging === id ? 'lift' : ''}`} draggable={canAct} disabled={!id}
          aria-label={`Row ${r + 1}, column ${k + 1}: ${words(id)}`} aria-pressed={picked === id}
          data-at={at} onPointerDown={e => canAct && !!id && carry(e, { hold: 200, onto: '.ft-tile', within: grid.current, start: () => setPicked(''), drop: to => to && swapNow.current(id, Number(to.dataset.at)) })}
          onClick={() => choose(id, at)} onKeyDown={e => key(e, id, at)}
          onDragStart={e => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; setDragging(id); }} onDragEnd={() => setDragging('')}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); swap(e.dataTransfer.getData('text/plain'), at); setDragging(''); }}>
          <span className="ft-face" style={{ transform: `rotate(${spin[id] ?? 0}deg)` }} aria-hidden="true">{face.map((word, side) => <span key={side} className={`ft-edge ft-e${side}`} data-fit-words=""><span className={`ft-word ${upsideDown(side, s.tileTurns?.[id] ?? 0) ? 'flip' : ''}`}>{word}</span></span>)}</span>
        </button></div>;
      })}</div>)}
      {checked && edges.map(e => { const [kind, at] = [e.key[0], e.key.slice(1).split('-').map(Number)]; const ok = checks[e.key];
        return <span key={e.key} className={`ft-mark ${ok ? 'ok' : 'no'}`} style={{ left: `${(kind === 'h' ? at[1] + 1 : at[1] + .5) / cols * 100}%`, top: `${(kind === 'h' ? at[0] + .5 : at[0] + 1) / rows * 100}%` }} aria-hidden="true">{ok ? '✓' : '×'}</span>; })}
    </div>
    <div className="ft-tools">
      <button type="button" className="btn ft-turn" disabled={!canAct || !picked} onClick={() => turn(picked)}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.4-5.7" /><path d="M20 4v5h-5" /></svg>Turn the tile</button>
      <button type="button" className="btn primary ft-check" disabled={!canAct} onClick={() => send({ type: 'check' })}>Check</button>
    </div>
    {checked && <p role="status">{s.correct ? 'Every touching edge makes a pair.' : `${matching} of ${edges.length} touching edges make a pair. Move or turn the tiles and try again.`}</p>}
    {teacher && s.phase === 'running' && <p className="hint">Learners in this room share one set of tiles. “Show the answer” puts every tile in the right place.</p>}
  </div>;
}
