import type { ActivityConfig } from '../model';
import type { ActivityAction, ActivityState } from '../state';
import { both, moverOf, sameWords, saidBy, SIDES, speakerOf, type SideId } from './game';
import { One } from './PlainBoards';
import { nextPoint } from './secret';
import { cellAt, sentenceAt } from './sentences';
import { fleetOf } from './ships';
import type { GridView, SeaView } from './three/view';
import './grid.css';
import './gridSettings.css';

/** The teacher's right-hand pane while a game on a grid is played live: both sides, with everything they have hidden. */
export function GridPane({ c, s, busy, send }: { c: ActivityConfig; s: ActivityState; busy: boolean; send: (action: ActivityAction) => void }) {
  const g = s.grid; if (!g || s.phase !== 'running' || !g.sides.a.who.length) return null;
  const w = sameWords(c), ships = c.kind === 'ships', rows = w.side.length, cols = w.top.length, mover = moverOf(g), kinds = fleetOf(c), W = 240, H = Math.round((W * rows) / Math.max(cols, rows * 0.72));
  const sea = (id: SideId): SeaView => ({ ships: g.ships!.fleet[id].map((k) => ({ id: k.id, cell: k.cell, down: k.down, long: kinds.find((x) => x.id === k.id)?.long ?? 2, sunk: g.ships!.sunk[id].includes(k.id) })), shots: g.ships!.shots[id], shut: w.not.filter((x) => { const [r, k] = cellAt(x); return r < rows && k < cols; }), air: g.ships!.pending && g.ships!.pending.by !== id ? g.ships!.pending.cell : null });
  const line = (id: SideId) => { const x = g.secret!, p = x.pictures[id]; return { cells: x.marks[id], guide: p?.cells ?? [], more: [], next: g.step === 'tell' && g.turn === id ? nextPoint(x, id) ?? null : null, wrong: g.turn === id ? x.wrong : null, done: x.done[id] }; };
  const view: GridView = { rows, cols, foot: !ships, big: 'mine', pick: null, turn: g.turn === 'a' ? 'mine' : 'theirs', news: null, ...(ships ? { seas: { mine: sea('a'), theirs: sea('b') } } : { lines: { mine: line('a'), theirs: line('b') } }) };
  const doing = (id: SideId) => { if (g.step === 'place') return (ships ? g.ships!.ready[id] : g.secret!.pictures[id]) ? '' : ships ? 'Placing ships' : 'Drawing'; if (mover !== id) return ''; return g.step === 'answer' ? 'Answering' : g.step === 'fire' ? 'Choosing and saying' : g.turn === id ? 'Saying a point' : 'Marking'; };
  const wins = both((id) => g.wins[id]);
  const help = g.step === 'place' ? (ships ? 'Place their ships' : 'Give them a picture') : g.step === 'answer' ? 'Answer for them' : g.step === 'fire' ? 'Skip this turn' : 'Mark it for them';
  return <section className="lr-after gg-pane" aria-label={ships ? 'Both seas' : 'Both pictures'}><h4>{ships ? 'Both seas' : 'Both pictures'}</h4>
    <ul>{SIDES.map((id) => { const side = g.sides[id], now = doing(id), speaker = s.people.find((p) => p.id === speakerOf(g, id)), pic = g.secret?.pictures[id], total = kinds.length, down = g.ships?.sunk[id].length ?? 0;
      return <li key={id} className={now ? 'now' : undefined}>
        <div className="gg-pane-who"><b>{side.name}</b>{side.computer && <small>{side.gone ? 'The computer plays for them' : 'Computer'}</small>}{now && <span>{now}</span>}</div>
        <p>{ships ? `${down} of ${total} ships sunk` : pic ? `${pic.name} · ${g.secret!.marks[id].length} of ${pic.cells.length} points` : 'No picture yet'}{side.who.length > 1 && speaker && g.step !== 'won' ? ` · ${speaker.name} speaks next` : ''}{wins[id] ? ` · ${wins[id]} won` : ''}</p>
        <svg viewBox={`-3 -3 ${W + 6} ${H + 6}`} role="img" aria-label={ships ? `The sea of ${side.name}: ${down} of ${total} ships sunk` : `The picture of ${side.name}: ${pic?.name ?? 'not ready'}`}><g className="gg-flat"><One v={view} w={id === 'a' ? 'mine' : 'theirs'} at={[{ x: 0, y: 0 }, { x: W, y: H }]} /></g></svg>
        {now && !side.computer && <button type="button" className="btn small-btn" disabled={busy} onClick={() => send({ type: 'gridHelp', n: g.n })}>{help}</button>}
      </li>; })}</ul>
    <Practice s={s} text={(cell) => sentenceAt(w, ...cellAt(cell))} />
  </section>;
}
/** The sentences that didn't come out right first time, across everyone in the game. */
function Practice({ s, text }: { s: ActivityState; text: (cell: string) => string }) {
  const all = new Map<string, { who: Set<string>; said: string[] }>();
  for (const p of s.people) for (const x of saidBy(s.grid, p.id).again) { const at = all.get(x.cell) ?? { who: new Set(), said: [] }; at.who.add(p.name.split(' ')[0]); at.said.push(...x.said); all.set(x.cell, at); }
  if (!all.size) return null;
  return <div className="gg-pane-again"><h4>To practise again</h4><ul>{[...all].slice(0, 12).map(([cell, x]) => <li key={cell}><b>{text(cell)}</b><small>{[...x.who].join(', ')}{x.said.length ? `: “${x.said[x.said.length - 1]}”` : ''}</small></li>)}</ul></div>;
}
