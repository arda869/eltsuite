// The one line under the week's bars (components/WeekBars.tsx). From 80% it says which amount is nearly used, and at
// 100% which one is. Nothing is stopped today, so it never says that anything is.
export type Amount = { name: string; used: number | null };
export function weekLine(list: Amount[], next: number | null, day = (t: number) => new Date(t).toLocaleDateString('en-GB', { weekday: 'long' })) {
  const names = (l: Amount[]) => l.map((a) => a.name.replace(/^V/, 'v')).join(' and ');
  const gone = list.filter((a) => a.used !== null && a.used >= 1), most = list.filter((a) => a.used !== null && a.used >= 0.8 && a.used < 1);
  const say = [gone.length && `This week’s ${names(gone)} ${gone.length > 1 ? 'are' : 'is'} used.`, most.length && `Most of ${gone.length ? 'your' : 'this week’s'} ${names(most)} is used.`].filter(Boolean).join(' ') || 'This week.';
  return next ? `${say} Starts again on ${day(next)}.` : say;
}
/** A share of the week as a whole number: anything used is at least 1, and it is 100 only when all of it is used. */
export const percent = (used: number) => (used > 0 && used < 0.01 ? 1 : Math.min(100, Math.floor(used * 100)));
