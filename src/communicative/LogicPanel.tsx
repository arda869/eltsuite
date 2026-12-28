import { PCheck, PFold, PHint, PRow, PRows, PSelect } from '../editor/ElementPanel';
import type { ActivityConfig, ActivitySettings } from './model';

// A logic grid in the activity's tab: its rows and columns, and the right match for each row. The names are typed
// on the grid too.

const MOST = 8, LEAST = 2;

export function LogicSettings({ c, set }: { c: ActivityConfig; set: (patch: Partial<ActivitySettings>) => void }) {
  const rows = c.settings.logicRows ?? [], cols = c.settings.logicColumns ?? [], key = c.settings.logicSolution ?? [], hasKey = key.length > 0;
  /** The first column no row has yet, for a new row. */
  const free = () => Math.max(0, cols.findIndex((_, n) => !key.includes(n)));
  const names = (label: string, name: string, list: string[], put: (next: string[]) => void, add: () => void, remove: (n: number) => void) => (
    <PRows label={label} add={`Add a ${name}`} full={list.length >= MOST} onAdd={add}>
      {list.map((x, n) => <PRow key={n} n={n + 1} name={name} fixed={list.length <= LEAST} onRemove={() => remove(n)}>
        <input value={x} aria-label={`${name === 'row' ? 'Row' : 'Column'} ${n + 1}`} onChange={e => put(list.map((y, k) => (k === n ? e.target.value : y)))} />
      </PRow>)}
    </PRows>);
  return <>
    {names('Down the side', 'row', rows, logicRows => set({ logicRows }), () => set({ logicRows: [...rows, ''], ...(hasKey ? { logicSolution: [...key, free()] } : {}) }),
      n => set({ logicRows: rows.filter((_, k) => k !== n), ...(hasKey ? { logicSolution: key.filter((_, k) => k !== n) } : {}) }))}
    {/* A column that is someone's right match takes the answer key with it: another match would be a guess. */}
    {names('Across the top', 'column', cols, logicColumns => set({ logicColumns }), () => set({ logicColumns: [...cols, ''] }),
      n => set({ logicColumns: cols.filter((_, k) => k !== n), ...(hasKey ? { logicSolution: key.includes(n) ? [] : key.map(k => (k > n ? k - 1 : k)) } : {}) }))}
    <PFold title="Answer key" now={hasKey ? 'Included' : 'None'} name="logic-key">
      <PCheck on={hasKey} set={on => set({ logicSolution: on ? rows.map(() => 0) : [] })}>Include an answer key</PCheck>
      {hasKey && rows.map((row, n) => <PSelect key={n} label={row.trim() || `Row ${n + 1}`} value={key[n] ?? 0} options={cols.map((col, k) => [k, col.trim() || `Column ${k + 1}`] as const)} set={v => set({ logicSolution: rows.map((_, k) => (k === n ? v : key[k] ?? 0)) })} />)}
      <PHint>{hasKey ? 'Learners can check their grid. If you delete a column with a right match, the key is deleted too.' : 'Without a key, learners send you their grid and you talk about it together.'}</PHint>
    </PFold>
  </>;
}
