import { useAccount } from '../lib/admin';
import { planOf } from '../lib/plans';
import { useMyVideoWeek } from '../lib/videoWeek';
import { percent, weekLine, type Amount } from '../lib/weekLine';
import './week-bars.css';

// How much of the week's amounts a teacher has used, as percentages: in the account menu and in Settings, Plan and
// usage. A plan with no amount for one of them has no bar for it, and with no amounts there is nothing.

/** The signed-in teacher's amounts. `on`: whether to ask our server for the figures now. */
export function useWeekAmounts(uid: string | undefined, on: boolean): { list: Amount[]; next: number | null } {
  const a = useAccount(uid);
  // An organisation's teachers have no plan of their own.
  const most = a && !a.org ? planOf(a.plan).videoHours : undefined;
  const week = useMyVideoWeek(uid, on && !!most);
  return {
    list: [
      // AI comes first here, from the ai-weekly branch: { name: 'AI', used }.
      ...(most ? [{ name: 'Video', used: week ? week.learnerHours / most : null }] : []),
    ],
    next: week?.next ?? null,
  };
}

/** One bar with its name and what is used: the week's amounts, and space in Settings. */
export function UsedBar({ name, words, pct }: { name: string; words: string; pct: number }) {
  return (
    <span className="wk-row">
      <span className="wk-top"><b>{name}</b> <span>{words}</span></span>
      <span className={'wk-bar' + (pct >= 100 ? ' is-full' : '')} aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
    </span>
  );
}
// Every line has its height before the figures come, so nothing moves when they do.
export function WeekBars({ list, next }: { list: Amount[]; next: number | null }) {
  return (
    <span className="wk">
      {list.map(({ name, used }) => <UsedBar key={name} name={name} words={used === null ? '…' : `${percent(used)}% used`} pct={used === null ? 0 : percent(used)} />)}
      <span className="wk-when">{weekLine(list, next)}</span>
    </span>
  );
}
