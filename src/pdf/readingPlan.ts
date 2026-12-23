// Which scanned page to read next. The page on the screen first, then those after and before it, one
// at a time. A very long scan is read where the teacher is, until they ask for all of it.
export const LONG = 40; // pages not read yet
const AHEAD = 4, BEHIND = 1;
export function nextToRead(unread: number[], cur: number, taken: number[], whole: boolean): number | null {
  const near = whole || unread.length <= LONG ? unread : unread.filter((n) => n >= cur - BEHIND && n <= cur + AHEAD);
  const far = (n: number) => (n >= cur ? n - cur : (cur - n) * 1.5);
  return near.filter((n) => !taken.includes(n)).sort((a, b) => far(a) - far(b))[0] ?? null;
}
