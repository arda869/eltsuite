import { PCheck, PFold, PHint, PSelect } from '../editor/ElementPanel';
import { mazeSummary } from './MazeMaker';
import { isBlankMaze, mazeAdjacent, type ActivityConfig, type ActivitySettings } from './model';

// A language maze in the activity's tab. A maze is made, and made again, in Make a maze (MazeMaker.tsx), which the
// button beside this opens. One from before that has its grid and its way out set here.

/** An older maze: how wide it is, and its way out, square by square. */
function OlderMaze({ c, set }: { c: ActivityConfig; set: (patch: Partial<ActivitySettings>) => void }) {
  const cols = c.settings.mazeCols ?? 5, path = c.settings.mazePath ?? [];
  const press = (id: string) => set({ mazePath: path.includes(id) ? path.slice(0, path.indexOf(id) + 1) : [...path, id] });
  return <>
    <PSelect label="Squares in a row" value={cols} options={[2, 3, 4, 5, 6, 7, 8].map(n => [n, String(n)] as const)} set={mazeCols => set({ mazeCols, mazePath: [] })} />
    <PCheck on={!!c.settings.mazeDiagonal} set={mazeDiagonal => set({ mazeDiagonal, mazePath: [] })}>Allow diagonal steps</PCheck>
    <div className="el-field" role="group" aria-label="The way out"><span className="el-label" aria-hidden="true">The way out</span>
      <span className="ca-pane-way" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>{c.items.map((item, n) => {
        const step = path.indexOf(item.id);
        return <button type="button" key={item.id} className={step >= 0 ? 'on' : ''} aria-pressed={step >= 0} aria-label={`${item.title || 'Empty'}, square ${n + 1}${step >= 0 ? `, step ${step + 1}` : ''}`} data-tip={item.title || undefined}
          disabled={step < 0 && (path.length ? !mazeAdjacent(c, path.at(-1)!, item.id) : n !== 0)} onClick={() => press(item.id)}>{step >= 0 ? step + 1 : ''}</button>;
      })}</span></div>
    <PHint>Press the squares in order. The first is Start and the last is Finish. Press an earlier square to go back to it. Changing the width or the kind of step clears the way out.</PHint>
  </>;
}

export function MazeSettings({ c, set }: { c: ActivityConfig; set: (patch: Partial<ActivitySettings>) => void }) {
  if (isBlankMaze(c)) return <PHint>Choose the kind and size, type the way out and the wrong turns, then check the maze. On screen, learners use arrows. On paper, they draw a line.</PHint>;
  if (!c.settings.maze) return <OlderMaze c={c} set={set} />;
  const way = (c.settings.mazePath ?? []).map(id => c.items.find(i => i.id === id)?.title.trim() || '…');
  return <>
    <PHint>{mazeSummary(c)}</PHint>
    <PFold title="The way out" now={`${way.length} squares`} name="maze-way"><ol className="ca-pane-words">{way.map((w, n) => <li key={n}>{w}</li>)}</ol></PFold>
  </>;
}
