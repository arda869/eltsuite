// How a recording's length is shown and said, and how often it is written down while it is made.
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** “42 seconds”, “2 minutes 5 seconds”, for a sentence. */
export const spoken = (s: number) => {
  const m = Math.floor(s / 60), r = Math.floor(s % 60), n = (k: number, w: string) => `${k} ${w}${k === 1 ? '' : 's'}`;
  return [m ? n(m, 'minute') : '', r || !m ? n(r, 'second') : ''].filter(Boolean).join(' ');
};
/** How often the take so far is written: a longer one is more to write each time. */
export const everyMs = (bytes: number) => (bytes < 4e6 ? 2000 : bytes < 16e6 ? 6000 : 15_000);
