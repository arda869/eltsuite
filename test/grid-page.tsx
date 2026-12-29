import { createRoot } from 'react-dom/client';
import '../src/styles.css';
import '../src/cohesion.css';
import { useState } from 'react';
import { GridStage } from '../src/communicative/gridgame/GridStage';
import { randomFleet, fleetOf, shipCells } from '../src/communicative/gridgame/ships';
import { newCommunicativeActivity } from '../src/communicative/newActivity';
import { configForLearner, initialActivity, stateForLearner, transition, type ActivityAction, type ActivityState } from '../src/communicative/state';
import { configFromNode, type ActivityConfig } from '../src/communicative/model';
import { GRID_SETS, setCards, setSettings } from '../src/communicative/gridgame/sentences';
import { chance } from '../src/minigames/soundRules';
import { MiniStyle } from '../src/minigames/together';

// One game on a grid on a page of its own, for pictures and quick checks: what one of two people sees. Both people's
// moves are made here (window.gridDo).
// at=end: the last board, with both seen. said=1: what the partner said last is shown.
// ?kind=ships|secretPicture &look=young|adult &me=Mia (or teacher) &at=place|middle &turn=Leo &squares=6 &people=1 &set=times
const q = new URLSearchParams(location.search), kind = q.get('kind') === 'secretPicture' ? 'secretPicture' : 'ships', node = newCommunicativeActivity(kind);
let n = 0; const random = () => chance(`${q.get('seed') ?? 'sea'}:${n++}`);
const config: ActivityConfig = configFromNode(node); const set = GRID_SETS.find((x) => x.id === q.get('set')); if (set) { config.items = setCards(set).map((x, i) => ({ ...config.items[0], ...x, id: `s${i}` })); config.settings = { ...config.settings, ...setSettings(set) } as ActivityConfig['settings']; } config.settings = { ...config.settings, sound: false, ...(q.get('squares') ? { gridSquares: Number(q.get('squares')) } : {}), ...(q.get('ask') ? { gridForm: 'ask' } : {}) } as ActivityConfig['settings'];
const people = ['Mia Chan', 'Leo Wong'].slice(0, Number(q.get('people') ?? 2)).map((name) => ({ id: name.split(' ')[0], name }));
function start(): ActivityState {
  let s = initialActivity(config, people); s = transition(config, s, { type: 'start' }, { id: 't', teacher: true }, Date.now(), random);
  const g = s.grid!; if (q.get('at') === 'place') { if (g.secret) { g.step = 'place'; g.secret.pictures = { a: null, b: null }; } return s; }
  g.turn = q.get('turn') === 'Leo' ? 'b' : 'a';
  if (g.ships) {
    g.ships.fleet = { a: randomFleet(config, random)!, b: randomFleet(config, random)! }; g.ships.ready = { a: true, b: true }; g.step = 'fire';
    for (const side of ['a', 'b'] as const) { // A few turns have gone by: one ship found and sunk, one more hit, and some misses.
      const kinds = fleetOf(config), all = g.ships.fleet[side].map((x) => ({ id: x.id, cells: shipCells(x, kinds.find((k) => k.id === x.id)!.long) })), sunk = all[all.length - 1], hit = all[side === 'a' ? 0 : 1], full = all.flatMap((x) => x.cells), rows = config.settings.gridSquares ?? 6;
      for (const x of sunk.cells) g.ships.shots[side][x] = 'hit'; g.ships.sunk[side] = [sunk.id]; g.ships.shots[side][hit.cells[1]] = 'hit';
      for (let i = 0; Object.values(g.ships.shots[side]).filter((x) => x === 'miss').length < 5 && i < 60; i++) { const at = `${Math.floor(random() * rows)}:${Math.floor(random() * rows)}`; if (!full.includes(at)) g.ships.shots[side][at] = 'miss'; }
    }
    g.n = 14;
  } else if (g.secret) for (const side of ['a', 'b'] as const) g.secret.marks[side] = g.secret.pictures[side]!.cells.slice(0, side === 'a' ? 6 : 8);
  if (q.get('at') === 'end') { g.step = 'won'; g.winner = 'a'; return { ...s, phase: 'revealed' }; }
  return s;
}
function Page() {
  const [s, set] = useState(start), me = q.get('me') ?? 'Mia', teacher = me === 'teacher';
  const act = (a: ActivityAction, who: string) => set((was) => transition(config, was, a, { id: who, teacher: who === 'teacher' }, Date.now()));
  Object.assign(window, { gridDo: act, gridState: s });
  const c = teacher ? config : configForLearner(config, s, me), mine = teacher ? s : stateForLearner(config, s, me);
  return <MiniStyle.Provider value={(q.get('look') as 'young') ?? 'young'}><div className="ca" style={{ height: '100dvh', padding: 0, margin: 0, border: 0, ['--accent' as string]: '#2f6f8f', ['--accent-text' as string]: '#1f5570' }}>
    <GridStage c={c} s={mine} selfId={me} teacher={teacher} canAct send={(a) => act(a, me)} classId="" drive={!teacher} /></div></MiniStyle.Provider>;
}
document.documentElement.style.scrollbarGutter = 'auto'; document.body.style.cssText = 'margin:0;overflow:hidden';
createRoot(document.getElementById('root')!).render(<Page />);
