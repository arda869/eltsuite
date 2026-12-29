// The one line under the week's bars (components/WeekBars.tsx). From 80% it says which amount is nearly used, and at
// 100% which one is. Nothing is stopped today, so it never says that anything is.
export type Amount = { name: string; used: number | null; left?: string };
export function weekLine(list: Amount[], next: number | null, day = (t: number) => new Date(t).toLocaleDateString('en-GB', { weekday: 'long' })) {
  const names = (l: Amount[]) => l.map((a) => (a.name === 'AI' ? a.name : a.name[0].toLowerCase() + a.name.slice(1))).join(' and ');
  const gone = list.filter((a) => a.used !== null && a.used >= 1), most = list.filter((a) => a.used !== null && a.used >= 0.8 && a.used < 1);
  const say = [gone.length && `This week’s ${names(gone)} ${gone.length > 1 ? 'are' : 'is'} used.`, most.length && `Most of ${gone.length ? 'your' : 'this week’s'} ${names(most)} is used.`].filter(Boolean).join(' ') || 'This week.';
  return next ? `${say} Starts again on ${day(next)}.` : say;
}
/** A share of the week as a whole number: anything used is at least 1, and it is 100 only when all of it is used. */
export const percent = (used: number) => (used > 0 && used < 0.01 ? 1 : Math.min(100, Math.floor(used * 100 + 1e-6)));
/** What is left of the week's hours, never more than there is: “3.5 of 5 hours left this week”, and minutes under an hour. */
export function hoursLeft(used: number, most: number) {
  const minutes = Math.floor((most - used) * 60 + 1e-6);
  if (minutes >= 60) return `${Math.floor(minutes / 6) / 10} of ${most} hours left this week`;
  return minutes > 0 ? `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} left this week` : 'No hours left this week';
}
