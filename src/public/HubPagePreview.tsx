import { useEffect, useRef, useState, type ReactNode } from 'react';
import { publicPageOf, type PublicHubCard } from '../resourceHub/hubPublicShelf';

export const cardMeta = (c: PublicHubCard) => [c.level, c.aim || c.focus, `${c.minutes} minutes`, c.interaction].filter(Boolean);

// One drawing at a time, and each page once a visit.
const made = new Map<string, Promise<string | null>>();
let queue: Promise<unknown> = Promise.resolve();
function pageOf(card: PublicHubCard): Promise<string | null> {
  const key = `${card.id}:${card.publishedAt}`;
  let found = made.get(key);
  if (!found) {
    found = publicPageOf(card).then(saved => {
      if (saved || !card.preview) return saved;
      // Not saved yet: the same page, drawn here from what the shelf holds.
      const next = queue.then(async () => (await import('../resourceHub/publicPages')).drawPublicPage(card));
      queue = next.catch(() => {});
      return next;
    }).catch(() => null);
    made.set(key, found);
  }
  return found;
}

/** The first printed page of an activity, as learners get it: `card` shows the top of it, `big` the whole page.
 *  `meanwhile` shows until it is here. Its space is kept, so nothing on the page moves. */
export function HubPagePreview({ card, big = false, meanwhile }: { card: PublicHubCard; big?: boolean; meanwhile?: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const [page, setPage] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const load = () => void pageOf(card).then(src => { if (live) setPage(src); });
    if (typeof IntersectionObserver === 'undefined') { load(); return () => { live = false; }; }
    const watch = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { watch.disconnect(); load(); } }, { rootMargin: '200px' });
    watch.observe(box.current!);
    return () => { live = false; watch.disconnect(); };
  }, [card.id, card.publishedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={box} className={'ph-page' + (big ? ' big' : '') + (page === undefined ? ' is-loading' : '')} aria-hidden={big ? undefined : true}>
    {page ? <img src={page} alt={big ? `The first page of ${card.title}, as it prints` : ''} draggable={false} /> : meanwhile ?? <span className="ph-blank" />}
  </span>;
}
