import type { ActivityItem } from './model';
import { ownWords, roadPaths } from './boardPlan';
import './boardShapes.css';

// Start and Finish. On a board (the board game, counters on a board) they are double rings, as on paper. In the list
// of squares in the editor they are cards: a dashed starting line and an arrow, or a chequered strip.

/** The small line under Start and Finish when the teacher hasn't written one of their own. */
export const startFinishLine = (item: Pick<ActivityItem, 'special' | 'title'>) => {
  const own = (item.title ?? '').trim();
  if (own && !/^(start|finish)$/i.test(own)) return own;
  return item.special === 'start' ? 'Everyone starts here' : 'The first player here wins';
};

/** The dashed starting line and arrow, or the chequered strip, of a Start or Finish square. */
export function StartFinishArt({ special }: { special: 'start' | 'finish' }) {
  return special === 'start'
    ? <><span className="sf-line" aria-hidden="true" /><svg className="sf-arrow" width="40" height="20" viewBox="0 0 40 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 10h33M27 3l8 7-8 7" /></svg></>
    : <span className="sf-chequer" aria-hidden="true" />;
}

/** Start or Finish on a counters board, as on the board game: a double ring with the word and the teacher's own line. */
export function CounterEnd({ item, special }: { item: Pick<ActivityItem, 'special' | 'title'>; special: 'start' | 'finish' }) {
  return <span className="ct-text sf-text pa-ring"><b className="sf-word">{special === 'start' ? 'Start' : 'Finish'}</b>{ownWords(item) && <small className="sf-small">{ownWords(item)}</small>}</span>;
}

type Point = { x: number; y: number };
/** The road between the spaces of a counters board, as on paper: under the spaces, which are always solid. */
export function CounterRoad({ lines }: { lines: [Point, Point][] }) {
  return <g dangerouslySetInnerHTML={{ __html: roadPaths(lines.map(([p, q]) => `M${p.x} ${p.y}L${q.x} ${q.y}`).join('')) }} />;
}
