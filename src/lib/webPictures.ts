import { COMMONS, type PicSource } from '../editor/PictureSearch';
import type { Found, WebPic } from './commons';
import { STOCK } from './stock';

// Find a picture (the picture window): one search of Wikimedia Commons and, when one has a key, the stock libraries.
// Their pictures are shown in one list, taking turns, so the best of each are at the top. When one of them can't be
// reached, the other's pictures still show, with a line that says so.

const WAIT = 5000; // ms the second one has once the first has answered

/** One from each in turn, then what is left of the longer list. */
export const inTurn = <T,>(lists: T[][]): T[] => Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => (i < l.length ? [l[i]] : []))).flat();

/** Asks every source. A source that fails, or keeps the others waiting, is left out and named in `notes`; if all fail, so does this. */
export async function askAll(asks: { ask: () => Promise<Found>; failed: (e: unknown) => string }[], wait = WAIT): Promise<{ found: (Found | null)[]; notes: string[] }> {
  let late = () => {};
  const over = new Promise<never>((_, no) => { late = () => no(Error('slow')); });
  over.catch(() => {});
  let timer: ReturnType<typeof setTimeout> | undefined;
  const all = await Promise.allSettled(asks.map(({ ask }) => Promise.race([ask().then((f) => { timer ??= setTimeout(late, wait); return f; }), over])));
  clearTimeout(timer);
  if (all.length && all.every((r) => r.status === 'rejected')) throw (all[0] as PromiseRejectedResult).reason;
  return {
    found: all.map((r) => (r.status === 'fulfilled' ? r.value : null)),
    notes: all.flatMap((r, i) => (r.status === 'rejected' ? [asks[i].failed(r.reason)] : [])),
  };
}

export function webPictures(stockOn: boolean): PicSource {
  const sources = stockOn ? [STOCK, COMMONS] : [COMMONS];
  let going = sources; // the ones with more to show, for Show more
  return {
    label: 'Search for pictures',
    shortest: 2,
    async search(q, page, kind) {
      if (page === 1) going = sources;
      const asked = going, { found, notes } = await askAll(asked.map((s) => ({ ask: () => s.search(q, page, kind), failed: s.failed })));
      going = asked.filter((_, i) => found[i]?.more);
      return { pics: inTurn(found.map((f) => f?.pics ?? [])), more: going.length > 0, notes };
    },
    get: (p: WebPic) => (p.copy ? STOCK : COMMONS).get(p),
    homes: { ...COMMONS.homes, ...STOCK.homes },
    none: (q) => `No pictures for “${q}”. Try another word.`,
    failed: (e) => (stockOn ? 'We couldn’t search for pictures. Check your connection and try again.' : COMMONS.failed(e)),
    notAdded: (e) => STOCK.notAdded(e),
  };
}
