import { useLayoutEffect, useRef, type RefObject } from 'react';
import { byTouch, glide, useSwipe } from './touch';

// A page of something with a next and a before (a day, a task, a learner's work): it goes with the finger, and letting
// go far enough does what the arrows do. To the left is the next one.
type Page = { can: (to: 1 | -1) => boolean; go: (to: 1 | -1) => void; /** The new page comes in by itself. */ arrives?: boolean; /** What goes with the finger, when it isn't all of it: a selector of its own parts. */ moves?: string };
export function usePageSwipe(ref: RefObject<HTMLElement | null>, on: boolean, o: Page, again?: unknown) {
  const parts = () => { const el = ref.current; return !el ? [] : o.moves ? [...el.querySelectorAll<HTMLElement>(`:scope > :is(${o.moves})`)] : [el]; };
  const at = (d: number) => { for (const el of parts()) el.style.translate = d ? `${d}px 0` : ''; };
  useSwipe(ref as RefObject<HTMLElement>, on && byTouch(), {
    axis: 'x',
    can: (way) => o.can(way > 0 ? -1 : 1),
    move: at,
    end: (way, d) => {
      at(0);
      if (way) o.go(way > 0 ? -1 : 1);
      if (way && o.arrives) return;
      for (const el of parts()) glide(el, { from: way ? { translate: `${-way * 48}px 0`, opacity: 0.4 } : { translate: `${d}px 0` }, to: { translate: '0 0', ...(way ? { opacity: 1 } : {}) } });
    },
  }, again);
}

/** The same, put inside the page itself (the nearest `within`), so it is there for as long as the page is. A new page
    (`id`) starts at its top. */
export function PageSwipe({ within, id, on = true, ...page }: Page & { within: string; id: string; on?: boolean }) {
  const here = useRef<HTMLSpanElement>(null), box = useRef<HTMLElement | null>(null), was = useRef(id);
  useLayoutEffect(() => { box.current = here.current?.closest<HTMLElement>(within) ?? null; }, [within]);
  useLayoutEffect(() => {
    if (was.current === id) return;
    was.current = id;
    if (byTouch()) for (const el of [box.current, ...(box.current?.children ?? [])]) if (el) el.scrollTop = 0;
  }, [id]);
  usePageSwipe(box, on, page);
  return <span ref={here} hidden />;
}
