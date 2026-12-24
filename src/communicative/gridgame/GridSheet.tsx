import type { ActivityConfig } from '../model';
import { GRID, gridHeadings, gridWords } from './game';
import { cellId, sentenceAt } from './sentences';
import './gridSettings.css';

/** The whole grid laid out with its sentences: how it rests in the lesson, where its headings are typed on. */
export function GridSheet({ c }: { c: ActivityConfig }) {
  const w = gridWords(c), all = gridHeadings(c), ships = c.kind === 'ships', least = ships ? c.settings.gridSquares ?? 6 : GRID.min;
  const rows = Math.max(least, w.side.length), cols = Math.max(least, w.top.length), short = w.pattern === 'own' && rows * cols > 64;
  return <div className="gg-sheet-wrap"><table className="gg-sheet-t"><thead><tr><td />{Array.from({ length: cols }, (_, k) => <th key={k} scope="col" data-typed-box><span data-typed={`${k}:match`}>{all.top[k]}</span></th>)}</tr></thead>
    <tbody>{Array.from({ length: rows }, (_, i) => { const r = ships ? i : rows - 1 - i; return <tr key={r}><th scope="row" data-typed-box><span data-typed={`${r}:title`}>{all.side[r]}</span></th>{Array.from({ length: cols }, (_, k) => { const off = w.not.includes(cellId(r, k)); return <td key={k} className={off ? 'off' : undefined}>{off || short ? '' : sentenceAt(w, r, k)}</td>; })}</tr>; })}</tbody></table></div>;
}
