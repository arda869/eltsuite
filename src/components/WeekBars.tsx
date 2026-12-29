import { startsAt, useAiUsed } from '../ai/week';
import { useAccount } from '../lib/admin';
import { planOf } from '../lib/plans';
import { useMyVideoWeek } from '../lib/videoWeek';
import { hoursLeft, percent, weekLine, type Amount } from '../lib/weekLine';
import './week-bars.css';

// How much of the week's amounts a teacher has used, as percentages: in the account menu and in Settings, Plan and
// usage. A plan with no amount for one of them has no bar for it, and with no amounts there is nothing.

/** The signed-in teacher's amounts. `on`: whether to ask our server for the figures now. */
export function useWeekAmounts(uid: string | undefined, on: boolean): { list: Amount[]; next: number | null } {
  const a = useAccount(uid);
  // An organisation's teachers have no plan of their own.
  const most = a && !a.org ? planOf(a.plan).videoHours : undefined;
  const week = useMyVideoWeek(uid, on && !!most), ai = useAiUsed(); // null while the weekly allowance of AI is off
  return {
    list: [
      ...(uid && ai !== null ? [{ name: 'AI', used: ai / 100 }] : []),
      ...(most ? [{ name: 'Group video', used: week ? week.used / most : null, left: week ? hoursLeft(week.used, most) : '…' }] : []),
    ],
    next: week?.next ?? (ai !== null ? startsAt() : null),
  };
}

/** One bar with its name and what is used: the week's amounts, and space in Settings. */
export function UsedBar({ name, words, pct, left }: { name: string; words: string; pct: number; left?: string }) {
  return (
    <span className="wk-row">
      <span className="wk-top"><b>{name}</b> <span>{words}</span></span>
      <span className={'wk-bar' + (pct >= 100 ? ' is-full' : '')} aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
      {left && <span className="wk-left">{left}</span>}
    </span>
  );
}
// Every line has its height before the figures come, so nothing moves when they do.
export function WeekBars({ list, next }: { list: Amount[]; next: number | null }) {
  return (
    <span className="wk">
      {list.map(({ name, used, left }) => <UsedBar key={name} name={name} left={left} words={used === null ? '…' : `${percent(used)}% used`} pct={used === null ? 0 : percent(used)} />)}
      <span className="wk-when">{weekLine(list, next)}</span>
    </span>
  );
}
