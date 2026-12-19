import type { ActivityItem } from './model';

// Start and Finish on a board (option A): Start has a dashed starting line and an arrow, Finish a
// chequered strip, with a big word and a small line under it. The same on screen and on paper
// (print.ts draws it in HTML, with the accent colour only).

/** The small line under Start and Finish when the teacher hasn't written one of their own. */
export const startFinishLine = (item: Pick<ActivityItem, 'special' | 'title'>) => {
  const own = (item.title ?? '').trim();
  if (own && !/^(start|finish)$/i.test(own)) return own;
  return item.special === 'start' ? 'Everyone starts here' : 'First here wins';
};

/** The dashed starting line and arrow, or the chequered strip, of a Start or Finish square. */
export function StartFinishArt({ special }: { special: 'start' | 'finish' }) {
  return special === 'start'
    ? <><span className="sf-line" aria-hidden="true" /><svg className="sf-arrow" width="40" height="20" viewBox="0 0 40 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 10h33M27 3l8 7-8 7" /></svg></>
    : <span className="sf-chequer" aria-hidden="true" />;
}

