import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ActivityConfig } from './model';
import type { ActivityAction, ActivityState } from './state';
import { shownEdges, tileFaces, tileGrid, touchingEdges } from './tiles';
import './writing-puzzles.css';

type Props = { c: ActivityConfig; s: ActivityState; teacher: boolean; canAct: boolean; send: (action: ActivityAction) => void };
const SIDES = ['top', 'right', 'bottom', 'left'];

// Four-sided tiles (board 22). Tap a tile, then tap another to swap them. Turn the chosen tile. Keyboard: arrow
// keys move between tiles, Enter picks a tile up or swaps it, R turns it.
export function Tiles({ c, s, teacher, canAct, send }: Props) {
  const { rows, cols } = tileGrid(c), faces = tileFaces(c, s), places = s.tilePlaces ?? [];
  const [picked, setPicked] = useState('');
  const [dragging, setDragging] = useState('');
  const grid = useRef<HTMLDivElement>(null);
  // Each turn spins the tile a quarter turn on, never back round the long way.
  const [spin, setSpin] = useState<Record<string, number>>(() => Object.fromEntries(places.map(id => [id, (s.tileTurns?.[id] ?? 0) * 90])));
  useEffect(() => setSpin(prev => Object.fromEntries(places.map(id => { const was = prev[id] ?? 0, now = s.tileTurns?.[id] ?? 0; return [id, was + (((now - Math.round(was / 90)) % 4) + 4) % 4 * 90]; }))), [JSON.stringify(s.tileTurns), places.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!places.includes(picked)) setPicked(''); }, [places.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const swap = (id: string, at: number) => { if (canAct && id && places[at] !== id) send({ type: 'moveTile', tileId: id, to: at }); setPicked(''); };
  const choose = (id: string, at: number) => { if (!canAct) return; if (!picked) setPicked(id); else if (picked === id) setPicked(''); else swap(picked, at); };
  const turn = (id: string) => { if (canAct && id) send({ type: 'turnTile', tileId: id }); };
  const focusAt = (at: number) => grid.current?.querySelectorAll<HTMLButtonElement>('.tl-tile')[at]?.focus();
  const key = (e: KeyboardEvent, id: string, at: number) => {
    const r = Math.floor(at / cols), k = at % cols;
    const to = e.key === 'ArrowRight' ? (k < cols - 1 ? at + 1 : -1) : e.key === 'ArrowLeft' ? (k > 0 ? at - 1 : -1) : e.key === 'ArrowDown' ? (r < rows - 1 ? at + cols : -1) : e.key === 'ArrowUp' ? (r > 0 ? at - cols : -1) : -2;
    if (to >= 0) { e.preventDefault(); focusAt(to); }
    else if (to === -1) e.preventDefault();
    else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); turn(id); }
    else if (e.key === 'Escape') setPicked('');
  };
  const checks = s.tileChecks ?? {}, checked = s.checked && Object.keys(checks).length > 0;
  const matching = Object.values(checks).filter(Boolean).length, edges = touchingEdges(rows, cols);
  const words = (id: string) => shownEdges(faces, s, id).map((w, n) => `${SIDES[n]} ${w || 'blank'}`).join(', ');
  return <div className="tl">
    <p className="hint">{picked ? 'Now choose another tile to swap with, or turn this one.' : 'Choose a tile, then choose another to swap them. Turn a tile to change which word touches its neighbour.'}</p>
    <div className="tl-grid" ref={grid} style={{ ['--cols' as string]: cols, ['--rows' as string]: rows }} role="grid" aria-label={`Tiles, ${rows} rows by ${cols} columns`}>
      {Array.from({ length: rows }, (_, r) => <div role="row" key={r} className="tl-row">{Array.from({ length: cols }, (_, k) => {
        const at = r * cols + k, id = places[at] ?? '', face = faces[id] ?? ['', '', '', ''];
        return <div role="gridcell" key={k} className="tl-cell"><button type="button" className={`tl-tile ${picked === id ? 'picked' : ''} ${dragging === id ? 'lift' : ''}`} draggable={canAct} disabled={!id}
          aria-label={`Row ${r + 1}, column ${k + 1}: ${words(id)}`} aria-pressed={picked === id}
          onClick={() => choose(id, at)} onKeyDown={e => key(e, id, at)}
          onDragStart={e => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; setDragging(id); }} onDragEnd={() => setDragging('')}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); swap(e.dataTransfer.getData('text/plain'), at); setDragging(''); }}>
          <span className="tl-face" style={{ transform: `rotate(${spin[id] ?? 0}deg)` }} aria-hidden="true">{face.map((word, side) => <span key={side} className={`tl-edge s${side}`}>{word}</span>)}</span>
        </button>{picked === id && <button type="button" className="tl-turn" aria-label="Turn this tile" data-tip="Turn" disabled={!canAct} onClick={() => turn(id)}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.4-5.7" /><path d="M20 4v5h-5" /></svg></button>}</div>;
      })}</div>)}
      {checked && edges.map(e => { const [kind, at] = [e.key[0], e.key.slice(1).split('-').map(Number)]; const ok = checks[e.key];
        return <span key={e.key} className={`tl-mark ${ok ? 'ok' : 'no'}`} style={{ left: `${(kind === 'h' ? at[1] + 1 : at[1] + .5) / cols * 100}%`, top: `${(kind === 'h' ? at[0] + .5 : at[0] + 1) / rows * 100}%` }} aria-hidden="true">{ok ? '✓' : '×'}</span>; })}
    </div>
    <button type="button" className="btn primary ca-go" disabled={!canAct} onClick={() => send({ type: 'check' })}>Check the edges</button>
    {checked && <p role="status">{s.correct ? 'Every touching edge makes a pair.' : `${matching} of ${edges.length} touching edges make a pair. Move or turn the tiles and try again.`}</p>}
    {teacher && s.phase === 'running' && <p className="hint">Learners in this room share one set of tiles. “Show the answer” puts every tile in its place.</p>}
  </div>;
}
