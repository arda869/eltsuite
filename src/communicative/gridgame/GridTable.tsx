import { keyed } from '../../minigames/together';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { MiniLook } from '../../minigames/model';
import { Sounds, type Sound } from '../../minigames/sound';
import { MINI_WHOLE } from '../../minigames/together';
import '../../minigames/minigames.css';
import '../../minigames/simple.css';
import type { Engine } from '../../minigames/three/open';
import { flatAt, gridLayout, isFew, turnsOver, type Box, type GridLayout } from './layout';
import { PlainBoards } from './PlainBoards';
import { cellAt, cellId } from './sentences';
import type { GridWorld } from './three/boards';
import { turnCell, turnView, type Corners, type GridView, type Which } from './three/view';
import './grid.css';
import './grid-plan.css';

// A game on a grid on the page: the 3D picture, and what is read and pressed over it. Every square is a real button
// over its place in the picture, so a keyboard, a screen reader and a finger all play the same game. On a phone the
// squares are small, so a finger can slide: the headings of the square under it light up, and it is chosen when the
// finger lifts. Where 3D can't be drawn, or a learner asks for it, the same game is drawn plainly.
export type GridPress = { /** A finger, the mouse or a key goes down on a square, slides, and lifts. */ down?: (cell: string) => void; move?: (cell: string) => void; up?: (cell: string, moved: boolean) => void; key?: (cell: string, key: string) => boolean };
type Props = {
  game: 'ships' | 'secretPicture'; look: MiniLook; side: string[]; top: string[]; view: GridView; plain: boolean; setPlain: (on: boolean) => void;
  names: Record<Which, string>; swap: () => void; label: (cell: string) => string; can: boolean; /** This person is playing, not only watching. */ playing: boolean; press: GridPress; pressed: string | null; /** Headings to light up: the square being talked about. */ lit: string | null;
  plate: ReactNode; bubble: ReactNode; acts: ReactNode; cover?: ReactNode; clock?: string; sound: boolean; setSound: (on: boolean) => void; /** Whose turn it is, and the line at the top as words. */ turn?: string; says?: string; heard?: boolean; onWarm: () => void; onFail: () => void; play?: { current: ((s: Sound) => void) | null };
};
const Icon = ({ d }: { d: string }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const LOUD = 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', MUTE = 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5', BIG = 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', SMALL = 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5';
const at = (b: Box): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h });
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const flat = (l: GridLayout, v: GridView): Corners => { const one = (b: Box) => Array.from({ length: (v.rows + 1) * (v.cols + 1) }, (_, i) => flatAt(b, v.rows, v.cols, Math.floor(i / (v.cols + 1)), i % (v.cols + 1))); return v.big === 'mine' ? { mine: one(l.big), theirs: one(l.small) } : { theirs: one(l.big), mine: one(l.small) }; };

/** The other way round: the game's own squares go in and come out, and only the picture has changed. */
const TURNED_KEYS: Record<string, string> = { ArrowUp: 'ArrowLeft', ArrowLeft: 'ArrowUp', ArrowDown: 'ArrowRight', ArrowRight: 'ArrowDown' };
const turnedOver = (p: Props): Props => ({
  ...p, side: p.top, top: p.side, view: turnView(p.view), label: (id) => p.label(turnCell(id)), pressed: p.pressed && turnCell(p.pressed), lit: p.lit && turnCell(p.lit),
  press: { ...(p.press.down ? { down: (id: string) => p.press.down!(turnCell(id)) } : {}), ...(p.press.move ? { move: (id: string) => p.press.move!(turnCell(id)) } : {}), ...(p.press.up ? { up: (id: string, moved: boolean) => p.press.up!(turnCell(id), moved) } : {}), ...(p.press.key ? { key: (id: string, k: string) => p.press.key!(turnCell(id), TURNED_KEYS[k] ?? k) } : {}) },
});

export default function GridTable(given: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 }), over = given.game === 'ships' && turnsOver(given.side, given.top), p = useMemo(() => (over ? turnedOver(given) : given), [over, given]), inGame = (id: string) => (over ? turnCell(id) : id);
  const { view, side, top } = p, { rows, cols, foot, big } = view, root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), engine = useRef<Engine<GridWorld> | null>(null);
  const [ready, setReady] = useState(false), [spots, setSpots] = useState<Corners | null>(null), [full, setFull] = useState(false), now = useRef(p); now.current = p;
  const sounds = useRef<Sounds | null>(null); sounds.current ??= new Sounds(p.sound); sounds.current.on = p.sound;
  useEffect(() => () => sounds.current?.close(), []);
  if (p.play) p.play.current = (s) => sounds.current?.play(s);
  useLayoutEffect(() => {
    const el = root.current!, measure = () => { const w = el.clientWidth, h = el.clientHeight; if (w && h) setSize((s) => (s.w === w && s.h === h ? s : { w, h })); };
    measure(); const ro = new ResizeObserver(measure); ro.observe(el); return () => ro.disconnect();
  }, []);
  // The note and the buttons have the room they need: the small board beside them gives way, and never comes back while the screen stays the same.
  const acts = useRef<HTMLDivElement>(null), [need, setNeed] = useState({ of: '', h: 0 }), bare = !!view.even && foot && size.w > size.h;
  const words = side.join('|') + '#' + top.join('|'), l = useMemo(() => gridLayout(Math.max(size.w, 260), Math.max(size.h, 250), rows, cols, bare ? [] : side, bare ? [] : top, foot, view.even, need.of === `${size.w}|${size.h}` ? need.h : 0), [size, rows, cols, words, foot, view.even, need]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = acts.current; if (!el || !size.w) return; const all = [...el.children].filter((x) => (x as HTMLElement).offsetHeight), h = Math.ceil(all.reduce((n, x) => n + (x as HTMLElement).offsetHeight, 0) + (all.length - 1) * (parseFloat(getComputedStyle(el).rowGap) || 0)), of = `${size.w}|${size.h}`;
    if (h > l.acts.h + 1 && (need.of !== of || h > need.h)) setNeed({ of, h });
  });
  const box = (x: GridLayout) => ({ w: x.w, h: x.h, frame: { x: 0, y: 0, w: x.w, h: x.h } }), room = useRef(l); room.current = l;
  const sized = size.w > 0, draw = sized && !p.plain;
  useEffect(() => {
    if (!draw) { setReady(false); setSpots(null); return; }
    let on = true; setReady(false);
    const api = { calm: calm(), sound: (s: Sound) => sounds.current?.play(s), placed: (x: Corners) => setSpots(x) }, { game } = now.current;
    void (p.look === 'simple' ? import('../paper/boards').then((m) => m.openPaperGrid(canvas.current!, game, api, box(room.current))) : import('./three/open').then((m) => m.openGrid(canvas.current!, game, p.look as 'young', api, box(room.current), () => now.current.onFail()))).then((e) => {
      if (!on) { e.dispose(); return; }
      engine.current = e; e.world.show(now.current.view); e.world.lay(room.current); e.run(true); setReady(true);
      if (import.meta.env.DEV) Object.assign(window, { gridEngine: e });
    }).catch(() => { if (on) now.current.onFail(); });
    return () => { on = false; engine.current?.dispose(); engine.current = null; };
  }, [draw, p.look, p.game]);
  // Before the page is painted, so the squares to press are never where the board was a moment ago.
  useLayoutEffect(() => { const e = engine.current; if (!e) return; e.world.lay(l); e.resize(box(l)); }, [l]);
  const told = JSON.stringify(view); useEffect(() => { const e = engine.current; if (!e) return; e.world.show(now.current.view); e.world.lay(room.current); }, [told, over]); // eslint-disable-line react-hooks/exhaustive-deps
  const setWhole = (on: boolean) => {
    const r = root.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null; if (!r) return;
    try { if (on) { r.setAttribute('popover', 'manual'); r.showPopover?.(); } else { r.hidePopover?.(); r.removeAttribute('popover'); } } catch { /* it covers the page without it */ }
    setFull(on);
  };
  // On a phone a game fills the screen when it starts, as every minigame does. The button at the top leaves it.
  const filled = useRef(false);
  useEffect(() => { if (!sized || !p.playing || filled.current) return; filled.current = true; if (Math.min(window.innerWidth, window.innerHeight) < 500) setWhole(true); }, [sized, p.playing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!full) return; document.dispatchEvent(new Event(MINI_WHOLE)); return () => { window.setTimeout(() => document.dispatchEvent(new Event(MINI_WHOLE))); }; }, [full]);

  const shown = p.plain || !spots ? flat(l, view) : spots, grid = shown[big], small = shown[big === 'mine' ? 'theirs' : 'mine'];
  /** What a square covers on the screen. */
  const rowOf = (r: number) => (foot ? rows - 1 - r : r), where = (id: string): Box => { const [r, c] = cellAt(id), i = rowOf(r) * (cols + 1) + c, q = [grid[i], grid[i + 1], grid[i + cols + 1], grid[i + cols + 2]]; if (q.some((x) => !x)) return { x: 0, y: 0, w: 0, h: 0 }; const x = (q[0].x + q[2].x) / 2, y = q[0].y, w = (q[1].x + q[3].x) / 2 - x; return { x, y, w, h: q[2].y - y }; };
  const bounds = (q: { x: number; y: number }[]): Box => { const x = q.map((a) => a.x), y = q.map((a) => a.y), x0 = Math.min(...x), y0 = Math.min(...y); return { x: x0, y: y0, w: Math.max(...x) - x0, h: Math.max(...y) - y0 }; };
  const cells = useMemo(() => Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => cellId(foot ? rows - 1 - r : r, c))), [rows, cols, foot]);

  // Pressing: one pointer, over the whole board. The buttons answer the keyboard.
  const hold = useRef<{ id: number; from: string; now: string } | null>(null), [aim, setAim] = useState<string | null>(null), [focus, setFocus] = useState('');
  const under = (e: PointerEvent) => { const r = root.current!.getBoundingClientRect(), k = r.width / Math.max(1, root.current!.offsetWidth), x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k; let best = '', near = 1e9; for (const id of cells.flat()) { const b = where(id), d = Math.max(Math.abs(x - b.x - b.w / 2) / b.w, Math.abs(y - b.y - b.h / 2) / b.h); if (d < near) { near = d; best = id; } } return near < 1.2 ? best : ''; };
  const down = (e: PointerEvent<HTMLDivElement>) => { if (!p.can || e.button || hold.current) return; const c = under(e); if (!c) return; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* it is fine without */ } hold.current = { id: e.pointerId, from: c, now: c }; setAim(c); p.press.down?.(c); };
  const move = (e: PointerEvent<HTMLDivElement>) => { const h = hold.current; if (!h || h.id !== e.pointerId) return; const c = under(e); if (!c || c === h.now) return; h.now = c; setAim(c); p.press.move?.(c); };
  const up = (e: PointerEvent<HTMLDivElement>, off = false) => { const h = hold.current; if (!h || h.id !== e.pointerId) return; hold.current = null; setAim(null); if (!off) { setFocus(h.now); p.press.up?.(h.now, h.now !== h.from); } };
  const key = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (p.press.key?.(id, e.key)) { e.preventDefault(); e.stopPropagation(); keyed(e.currentTarget, e.key.startsWith('Arrow') ? { moved: true } : null); return; }
    const [r, c] = cellAt(id), go = { ArrowUp: [foot ? 1 : -1, 0], ArrowDown: [foot ? -1 : 1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; if (!go) return;
    e.preventDefault(); const next = cellId(Math.max(0, Math.min(rows - 1, r + go[0])), Math.max(0, Math.min(cols - 1, c + go[1]))); setFocus(next); root.current?.querySelector<HTMLButtonElement>(`[data-cell="${inGame(next)}"]`)?.focus();
  };
  const lit = aim ?? p.lit, [lr, lc] = lit ? cellAt(lit) : [-1, -1], tab = focus || cells[0]?.[0] || '';
  const head = (kind: 'side' | 'top', i: number): CSSProperties => {
    if (kind === 'side') { const a = grid[rowOf(i) * (cols + 1)], b = grid[(rowOf(i) + 1) * (cols + 1)]; return { left: Math.min(a.x, b.x) - l.side.w - 4, top: a.y, width: l.side.w, height: b.y - a.y }; }
    const h = l.heads[i], a = grid[foot ? rows * (cols + 1) : 0]; return { left: h.x, top: foot ? a.y + 5 + h.level * l.level : a.y - 5 - (h.level + 1) * l.level, width: h.w, height: l.level - 2, ['--to' as string]: `${h.level * l.level + 5}px`, ['--in' as string]: `${l.big.x + (i + 0.5) * l.big.cell - h.x}px` };
  };
  const short = (all: string[]) => isFew(all, foot), px = (n: number) => `${n}px`, sizes = { '--fs': px(l.sideFs), '--short': px(l.few), '--u': px(l.u), '--ctl': px(l.ctl), '--small': px(l.bar), '--k': l.bar / 15, '--sm': px(Math.max(l.small.w, 104)), '--smh': px(l.small.h) } as CSSProperties;
  return <div className={`mini gg${l.how === 'wide' && l.w > l.h * 1.55 ? ' is-roomy' : ''} is-${l.how}${full ? ' is-full' : ''}${p.plain ? ' is-plain' : ''}`} style={sizes} data-levels={l.levels} data-look={p.look} data-game={p.game} data-ready={ready || p.plain || undefined} data-size={`${l.w} ${l.h}`} data-big={big} data-even={view.even || undefined} ref={root} tabIndex={-1} onPointerDownCapture={() => { sounds.current?.warm(); p.onWarm(); }} onKeyDown={(e) => { if (e.key === 'Escape' && full) { e.stopPropagation(); setWhole(false); } }}>
    <div className="mini-back" aria-hidden="true" />
    {!p.plain && <canvas key={p.look} ref={canvas} className="mini-canvas" aria-hidden="true" />}
    {p.plain && sized && <PlainBoards view={view} corners={shown} />}
    {(ready || p.plain) && sized && <>
      <div className="gg-tools" style={at(l.tools)}>
        <button type="button" className="mini-pill mini-round" aria-label={p.sound ? 'Turn sound off' : 'Turn sound on'} title={p.sound ? 'Turn sound off' : 'Turn sound on'} onClick={() => p.setSound(!p.sound)}><Icon d={p.sound ? LOUD : MUTE} /></button>
        <button type="button" className="mini-pill mini-round" aria-label={full ? 'Leave full screen' : 'Full screen'} title={full ? 'Leave full screen' : 'Full screen'} onClick={() => setWhole(!full)}><Icon d={full ? SMALL : BIG} /></button>
      </div>
      {foot && (view.even || l.how !== 'wide') ? <span className="gg-owner is-over" aria-hidden="true" style={{ left: l.big.x + l.big.w / 2, top: l.big.y - 8 }}>{p.names[big]}</span> : <OwnerTag name={p.names[big]} b={(() => { const b = bounds(grid); return { ...b, x: Math.min(b.x, ...l.heads.filter((h) => h.level === l.levels - 1).map((h) => h.x + (h.w - h.need) / 2)) }; })()} foot={foot} down={(l.levels - 1) * l.level} most={l.bar * 14 / 15} />}
      <div className="gg-plate" style={at(l.plate)}><div className="mini-plate" role="status" style={{ fontSize: l.plateFs(p.says ?? '', p.heard) }}>{p.plate}</div></div>
      <div className="gg-turn" style={at(l.turn)}>{p.turn && <span className="mini-pill mini-turn">{p.turn}</span>}{p.clock && <span className="mini-pill">{p.clock}</span>}</div>
      {!bare && <><div className={`gg-side${short(side) ? ' is-short' : ''}`} aria-hidden="true">{side.map((x, i) => <span key={i} data-on={i === lr || undefined} style={head('side', i)}><b>{x}</b></span>)}</div>
      <div className={`gg-top${short(top) ? ' is-short' : ''}`} style={{ '--short': px(l.topType), '--fs': px(l.topFs) } as CSSProperties} aria-hidden="true">{top.map((x, i) => <span key={i} data-on={i === lc || undefined} style={head('top', i)}><b>{x}</b></span>)}</div></>}
      {lit && <><i className="gg-beam" style={{ ...at(bounds([grid[rowOf(lr) * (cols + 1)], grid[(rowOf(lr) + 1) * (cols + 1) + cols]])) }} /><i className="gg-beam" style={{ ...at(bounds([grid[lc], grid[rows * (cols + 1) + lc + 1]])) }} /></>}
      <div className="gg-grid" role="grid" aria-label={p.names[big]} aria-rowcount={rows} aria-colcount={cols} data-can={p.can || undefined} style={at(bounds(grid))} onPointerDown={down} onPointerMove={move} onPointerUp={(e) => up(e)} onPointerCancel={(e) => up(e, true)}>
        {cells.map((row, r) => <div role="row" key={r}>{row.map((id) => { const b = where(id), o = bounds(grid); return <button type="button" role="gridcell" key={id} data-cell={inGame(id)} tabIndex={id === tab ? 0 : -1} aria-selected={p.pressed === id} aria-disabled={!p.can || undefined} aria-label={p.label(id)} style={{ left: b.x - o.x, top: b.y - o.y, width: b.w, height: b.h }} onKeyDown={(e) => key(e, id)} onFocus={() => setFocus(id)} onClick={(e) => { if (e.detail === 0 && p.can) { p.press.down?.(id); p.press.up?.(id, false); } }} />; })}</div>)}
      </div>
      <button type="button" className="gg-swap" style={at((() => { const b = bounds(small); return { x: b.x - 6, y: b.y - 6, w: b.w + 12, h: b.h + 12 }; })())} aria-label={`Look at ${p.names[big === 'mine' ? 'theirs' : 'mine'].replace(/^(My|Their) /, (x) => x.toLowerCase())}`} onClick={() => { sounds.current?.play('tap'); p.swap(); }}><span>{p.names[big === 'mine' ? 'theirs' : 'mine']}</span></button>
      <div ref={acts} className="gg-acts" style={at(l.acts)}>{p.bubble}{p.acts}</div>
      <button type="button" className="gg-plain" onClick={() => p.setPlain(!p.plain)}>{p.plain ? 'Show the picture version' : 'Show the plain version'}</button>
      {p.cover}
    </>}
    {!ready && !p.plain && <div className="mini-cover" role="status"><div className="mini-wait">One moment…</div></div>}
  </div>;
}

/** Whose board the large one is, in the corner between the two lines of headings. */
function OwnerTag({ name, b, foot, down, most }: { name: string; b: Box; foot: boolean; /** How far the headings stand out past the first level. */ down: number; most: number }) {
  const room = b.x - 10, long = Math.max(...name.split(' ').map((x) => x.length));
  return <span className={`gg-owner${foot ? ' is-foot' : ''}`} aria-hidden="true" style={{ left: b.x - 5, top: foot ? b.y + b.h + 8 + down : b.y - 8 - down, maxWidth: room > 200 ? 'none' : room, fontSize: Math.max(14, Math.min(down || room > 200 ? Math.max(14, room * 0.07) : Math.max(14, most), (room - 13) / (long * 0.6))) }}>{name}</span>;
}
