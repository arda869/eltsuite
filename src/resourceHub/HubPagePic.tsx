import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { collectionLevelColour } from '../lib/collectionHeader';
import type { HubActivity, HubCollection } from './catalog';
import { useSmallPages } from './hubPages';

/** An activity's own first printed page: the top of it on a card (`card`), two pages slightly fanned for
 *  Pick of the week (`fan`), or a small whole page in a list (`thumb`). Drawn only once it is on screen. */
export function HubPagePic({ activity, collection, look }: { activity: HubActivity; collection?: HubCollection; look: 'card' | 'fan' | 'thumb' }) {
  const box = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const watch = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { setSeen(true); watch.disconnect(); } }, { rootMargin: '200px' });
    watch.observe(el);
    return () => watch.disconnect();
  }, [seen]);
  const pictures = useSmallPages(activity, collection, seen);
  const first = pictures?.pages[0];
  const second = pictures?.pages[1];
  const page = (src: string | undefined, className: string) => <span className={'hb-paper ' + className}>{src ? <img src={src} alt="" draggable={false} /> : <i className="hb-paper-blank" />}</span>;
  return <span ref={box} className={`hb-pic is-${look}${pictures === undefined ? ' is-loading' : ''}`} aria-hidden="true" style={{ '--lv': collectionLevelColour(activity.level) } as CSSProperties}>
    {look === 'fan' ? <>{page(second, 'back')}{page(first, 'front')}</> : page(first, 'front')}
  </span>;
}
