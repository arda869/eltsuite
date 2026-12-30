// A date in words. The browser takes a moment to get each way of saying one ready (a list of messages did it for every
// row), so each is made once and kept. `how` always names what it shows: a day, a time, or both.
const kept = new Map<string, Intl.DateTimeFormat>();
export function said(t: number | Date, how: Intl.DateTimeFormatOptions): string {
  const at = new Date(t);
  if (Number.isNaN(at.getTime())) return 'Invalid Date';
  // The clock may be on another time than when it was made: a journey, or the clocks changing.
  const key = `${how.timeZone ?? at.getTimezoneOffset()} ${JSON.stringify(how)}`;
  let f = kept.get(key);
  if (!f) kept.set(key, (f = new Intl.DateTimeFormat('en-GB', how)));
  return f.format(at);
}
