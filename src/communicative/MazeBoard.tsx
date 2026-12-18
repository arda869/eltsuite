import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { isBlankMaze, mazeFinish, mazeGrid, mazeStart, type ActivityConfig, type ActivityItem, type MazeWay } from './model';
import { SOUND_TURNS, TURN_WORDS, headingOf, turnOf, type MazeSound } from './maze';
import type { ActivityAction, ActivityState } from './state';
import './maze.css';

// The squares of a maze, walls and all: used by learners, by the teacher's view and by the maze maker.
// The frame draws the outside; each square draws its top and left side, so a wall between two squares is one line.
export type SquareLook = { className?: string; content?: ReactNode; extra?: ReactNode; label?: string; onClick?: () => void; pressed?: boolean };
export function MazeSquares({ rows, cols, cells, walled, isOpen, look, label, className = '', style }: {
  rows: number; cols: number; cells: (string | null)[]; walled: boolean; isOpen: (a: number, b: number) => boolean;
  look: (square: number) => SquareLook; label: string; className?: string; style?: CSSProperties;
}) {
  const wall = (a: number, b: number) => walled && !(cells[a] === null && cells[b] === null) && !isOpen(a, b);
  return <div className={`ca-mz-grid ${walled ? 'walled' : 'open-grid'} ${className}`} style={{ '--mz-cols': cols, '--mz-rows': rows, ...style } as CSSProperties} role="group" aria-label={label}>
    {cells.map((id, i) => {
      const x = i % cols, y = Math.floor(i / cols), l = look(i);
      const sides = [y > 0 ? wall(i, i - cols) ? 'w-t' : 'o-t' : '', x > 0 ? wall(i, i - 1) ? 'w-l' : 'o-l' : ''].filter(Boolean).join(' ');
      const cls = `ca-mz-sq ${sides} ${id === null ? 'closed' : ''} ${l.className ?? ''}`;
      return l.onClick
        ? <button key={i} type="button" data-square={i} className={cls} aria-label={l.label} aria-pressed={l.pressed} onClick={l.onClick}>{l.content}{l.extra}</button>
        : <div key={i} data-square={i} className={cls} aria-label={l.label} role={l.label ? 'img' : undefined}>{l.content}{l.extra}</div>;
    })}
  </div>;
}

/** An arrow drawn to point up; turned with CSS for the other ways. */
export function MazeArrow() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 19V5m0 0-6 6m6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
const wayName = ({ dx, dy }: Pick<MazeWay, 'dx' | 'dy'>) => [dy < 0 ? 'up' : dy > 0 ? 'down' : '', dx < 0 ? 'left' : dx > 0 ? 'right' : ''].filter(Boolean).join(' and ');
const angle = ({ dx, dy }: Pick<MazeWay, 'dx' | 'dy'>) => Math.round(Math.atan2(dx, -dy) * 180 / Math.PI);
const keyWays: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] };

type Props = { c: ActivityConfig; s: ActivityState; person: string; teacher: boolean; canAct: boolean; send: (a: ActivityAction) => void; body: (i: ActivityItem) => ReactNode };

// A learner stands on a square and chooses a way with the arrows on its open sides (or the arrow keys,
// then Enter). A wrong turn shakes and greys out; they stay where they are and try again.
export function LanguageMaze(props: Props) {
  // A maze added but not made yet: say so, instead of a lone Start square.
  if (isBlankMaze(props.c)) return <div className="ca-maze-wrap ca-mz"><p className="hint ca-mz-none">{props.teacher ? 'No maze yet. In Editing, choose “Make the maze”.' : 'This maze isn’t ready yet.'}</p></div>;
  return <MazePlay {...props} />;
}
function MazePlay({ c, s, person, teacher, canAct, send, body }: Props) {
  const grid = mazeGrid(c), m = c.settings.maze, sounds = m?.kind === 'sounds';
  const revealed = s.phase === 'revealed';
  const path = revealed ? c.settings.mazePath ?? [] : s.paths?.[person] ?? [];
  const result = s.responseChecks?.[person];
  const start = mazeStart(c), finish = mazeFinish(c), item = (id: string | null) => c.items.find(i => i.id === id);
  const word = (id: string | null) => { const it = item(id); return it?.title?.trim() || 'this square'; };
  const done = path.at(-1) === finish || !!s.completed?.includes(person);
  const atId = path.at(-1) ?? start, at = grid.cells.indexOf(atId), previous = path.length >= 2 ? path[path.length - 2] : null;
  const steps = path.map(id => grid.cells.indexOf(id));
  // Which way the learner faces: the way of their last step, or the maze's way at Start.
  const facing = steps.length >= 2 ? headingOf(steps[steps.length - 2], steps[steps.length - 1], grid.cols) : m?.heading ?? 0;
  const live = !teacher && canAct && !done && !revealed && at >= 0;
  const ways = live ? grid.ways(at).filter(w => !path.includes(grid.cells[w.to]!) || grid.cells[w.to] === previous) : [];
  const wrap = useRef<HTMLDivElement>(null);
  const [peek, setPeek] = useState(-1);
  const [nudge, setNudge] = useState('');
  useEffect(() => { setNudge(''); setPeek(-1); }, [path.length, result?.message]);
  const describe = (w: MazeWay) => {
    const to = grid.cells[w.to], back = to === previous;
    if (back) return `Go back, to ‘${word(to)}’`;
    if (sounds) { const t = turnOf(facing, headingOf(at, w.to, grid.cols)); return `${t === 0 ? 'Go straight on' : t === -1 ? 'Turn left' : t === 1 ? 'Turn right' : 'Turn round'}, to ‘${word(to)}’`; }
    return `Go ${wayName(w)}, to ‘${word(to)}’`;
  };
  // What the learner can do next, in words: “go right, down or back”, “turn left, go straight on or turn right”.
  const choice = (w: MazeWay) => grid.cells[w.to] === previous ? 'go back' : sounds ? ['go straight on', 'turn right', 'turn round', 'turn left'][(headingOf(at, w.to, grid.cols) - facing + 4) % 4] : `go ${wayName(w)}`;
  const options = ways.map(choice).map((o, n, all) => n && all[0].startsWith('go ') && o.startsWith('go ') ? o.slice(3) : o);
  const list = options.length > 1 ? `${options.slice(0, -1).join(', ')} or ${options.at(-1)}` : options[0];
  const go = (w: MazeWay) => {
    const to = grid.cells[w.to]; if (!to || !live) return;
    if (result?.fields[to] === false && to !== previous) { setNudge('You tried that way. Try another way.'); return; }
    const hadFocus = !!wrap.current?.contains(document.activeElement);
    send({ type: 'mazeStep', itemId: to });
    if (hadFocus) requestAnimationFrame(() => wrap.current?.focus());
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const want = keyWays[e.key]; if (!want || !live) return;
    e.preventDefault();
    const way = ways.find(w => w.dx === want[0] && w.dy === want[1]);
    const arrow = way && wrap.current?.querySelector<HTMLButtonElement>(`[data-way="${way.dx},${way.dy}"]`);
    // On a narrow screen the arrows give way to buttons under the maze: the key then goes straight there.
    if (way) { if (arrow?.offsetParent) arrow.focus(); else go(way); }
    else setNudge(`${grid.walled ? 'There is a wall that way' : 'You can’t go that way'}.${list ? ` You can ${list}.` : ''}`);
  };
  const look = (i: number) => {
    const id = grid.cells[i];
    if (id === null) return { content: null };
    const n = steps.indexOf(i), here = i === at && !revealed, isStart = id === start, isEnd = id === finish;
    const next = n >= 0 && n < steps.length - 1 ? steps[n + 1] : -1;
    const link = next >= 0 ? { dx: next % grid.cols - i % grid.cols, dy: Math.floor(next / grid.cols) - Math.floor(i / grid.cols) } : null;
    const tried = result?.fields[id] === false && !path.includes(id);
    return {
      className: `${n >= 0 ? 'on' : ''} ${here ? 'here' : ''} ${tried ? 'tried' : ''} ${peek === i ? 'peek' : ''} ${isEnd && done ? 'won' : ''}`,
      content: <>{(isStart || isEnd) && <small className="ca-mz-end">{isStart ? 'Start' : 'Finish'}</small>}<span className="ca-mz-word">{body(item(id)!)}</span>{n >= 0 && <span className="ca-mz-step" aria-hidden="true">{n + 1}</span>}{link && <i className="ca-mz-link" style={{ '--a': `${angle(link)}deg`, '--x': link.dx, '--y': link.dy } as CSSProperties} aria-hidden="true" />}{here && sounds && !done && <i className="ca-mz-facing" style={{ '--a': `${facing * 90}deg` } as CSSProperties} aria-hidden="true" />}</>,
      extra: here && ways.length ? <>{ways.map(w => {
        const to = grid.cells[w.to]!, back = to === previous, wrong = result?.fields[to] === false && !back;
        return <button key={`${w.dx},${w.dy}`} type="button" data-way={`${w.dx},${w.dy}`} className={`ca-mz-way ${back ? 'back' : ''} ${wrong ? 'tried' : ''}`} style={{ '--a': `${angle(w)}deg`, '--x': w.dx, '--y': w.dy } as CSSProperties} aria-label={describe(w) + (wrong ? ' (not that way)' : '')} aria-disabled={wrong || undefined} onClick={() => go(w)} onMouseEnter={() => setPeek(w.to)} onMouseLeave={() => setPeek(-1)} onFocus={() => setPeek(w.to)} onBlur={() => setPeek(-1)}><MazeArrow /></button>;
      })}</> : null,
    };
  };
  const status = nudge || result?.message || (done ? 'You reached Finish.' : teacher ? `${path.length} ${path.length === 1 ? 'step' : 'steps'} taken` : at >= 0 ? `You are on ‘${word(atId)}’.${live && list ? ` You can ${list}.` : ''}` : '');
  const ruleChips = sounds ? <div className="ca-mz-rules" aria-label="Linking sounds">{(Object.keys(SOUND_TURNS) as MazeSound[]).map(sound => <span key={sound}><b>{sound}</b>{TURN_WORDS[SOUND_TURNS[sound]]}</span>)}</div> : null;
  return <div className="ca-maze-wrap ca-mz">
    <p className="hint">{sounds ? 'Say each phrase. The sound that links the words shows the way.' : grid.walled ? 'Start at Start. Choose a way with the arrows. Go through the gaps in the walls.' : `Start at Start. Choose a way with the arrows${c.settings.mazeDiagonal ? ', including diagonals' : ''}.`}</p>
    {sounds && live && <p className="ca-mz-say">Say <b>‘{word(atId)}’</b>. Which sound links the words?</p>}
    <div ref={wrap} className="ca-mz-board" style={{ '--mz-cols': grid.cols } as CSSProperties} tabIndex={live ? 0 : -1} onKeyDown={onKey} aria-label={live ? `Language maze. You are on ‘${word(atId)}’. Use the arrow keys to choose a way, then press Enter.` : 'Language maze'}>
      <MazeSquares rows={grid.rows} cols={grid.cols} cells={grid.cells} walled={grid.walled} isOpen={(a, b) => grid.ways(a).some(w => w.to === b)} look={look} label="Squares of the maze" />
    </div>
    {ruleChips}
    {ways.length > 0 && <div className="ca-mz-ways" role="group" aria-label="Ways you can go">{ways.map(w => { const to = grid.cells[w.to]!, back = to === previous, wrong = result?.fields[to] === false && !back; return <button key={`${w.dx},${w.dy}`} type="button" className={`btn ${back ? 'back' : ''} ${wrong ? 'tried' : ''}`} aria-disabled={wrong || undefined} onClick={() => go(w)}><i style={{ '--a': `${angle(w)}deg` } as CSSProperties}><MazeArrow /></i>{describe(w)}</button>; })}</div>}
    <div className="ca-response-footer"><span role="status" className={result?.correct === null && result.message ? 'ca-mz-wrong' : done ? 'ca-mz-done' : ''}>{status}</span>{!teacher && <button className="btn small-btn" type="button" disabled={!canAct || !path.length} onClick={() => send({ type: 'mazeRestart' })}>Start again</button>}</div>
  </div>;
}

/** The teacher's picture of a made maze: the way out tinted and numbered, Start and Finish named. */
export function MazePicture({ c, className = '' }: { c: ActivityConfig; className?: string }) {
  const grid = mazeGrid(c), route = (c.settings.mazePath ?? []).map(id => grid.cells.indexOf(id));
  const title = (id: string) => c.items.find(i => i.id === id)?.title || '…';
  return <MazeSquares rows={grid.rows} cols={grid.cols} cells={grid.cells} walled={grid.walled} isOpen={(a, b) => grid.ways(a).some(w => w.to === b)} className={className} label="The maze, with the way out" look={i => {
    const id = grid.cells[i], n = route.indexOf(i);
    if (id === null) return {};
    return { className: n >= 0 ? 'on' : '', content: <>{n === 0 && <small className="ca-mz-end">Start</small>}{n === route.length - 1 && n > 0 && <small className="ca-mz-end">Finish</small>}<span className="ca-mz-word">{title(id)}</span>{n >= 0 && <span className="ca-mz-step" aria-hidden="true">{n + 1}</span>}</> };
  }} />;
}
