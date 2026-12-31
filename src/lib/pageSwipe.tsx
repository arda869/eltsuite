import { useLayoutEffect, useRef, type RefObject } from 'react';
import { byTouch, caught, glide, useSwipe } from './touch';

// A page of something with a next and a before (a day, a task, a learner's work): it goes with the finger, and letting
// go far enough does what the arrows do. To the left is the next one.
type Page = { can: (to: 1 | -1) => boolean; go: (to: 1 | -1) => void; /** The new page comes in by itself. */ arrives?: boolean; /** What goes with the finger, when it isn't all of it: a selector of its own parts. */ moves?: string };
const partsOf = (el: HTMLElement, moves?: string) => (moves ? [...el.querySelectorAll<HTMLElement>(`:scope > :is(${moves})`)] : [el]);
/** A new page comes in from the side it was on: 1 the next one, -1 the one before. */
const arrive = (el: HTMLElement, to: number, speed?: number) => glide(el, { from: { translate: `${to * 48}px 0`, opacity: 0.4 }, to: { translate: '0 0', opacity: 1 }, speed });
export function usePageSwipe(ref: RefObject<HTMLElement | null>, on: boolean, o: Page, again?: unknown) {
  const parts = () => (ref.current ? partsOf(ref.current, o.moves) : []);
  const at = (d: number) => { for (const el of parts()) el.style.translate = d ? `${d}px 0` : ''; };
  useSwipe(ref as RefObject<HTMLElement>, on && byTouch(), {
    axis: 'x',
    can: (way) => o.can(way > 0 ? -1 : 1),
    hold: () => { const was = parts().map((el) => caught(el, 'x')).find(Boolean) ?? null; if (was) at(was.at); return was; },
    move: at,
    end: (way, d, speed) => {
      at(0);
      if (way) o.go(way > 0 ? -1 : 1);
      if (way && o.arrives) return;
      for (const el of parts()) if (way) arrive(el, -way, speed); else if (d) glide(el, { from: { translate: `${d}px 0` }, to: { translate: '0 0' }, speed });
    },
  }, again);
}

// The page just left: its place may be made again for the next one, in the same moment.
let left: { within: string; id: string; n: number; swiped: boolean; at: number } | null = null;

/** The same, put inside the page itself (the nearest `within`), so it is there for as long as the page is. A new page
    (`id`) starts at its top. */
export function PageSwipe({ within, id, n = 0, on = true, ...page }: Page & { within: string; id: string; /** Its place in the row. */ n?: number; on?: boolean }) {
  const here = useRef<HTMLSpanElement>(null), box = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => { box.current = here.current?.closest<HTMLElement>(within) ?? null; }, [within]);
  const swiped = useRef(false);
  useLayoutEffect(() => {
    const el = box.current, was = left;
    if (el && was && was.within === within && was.id !== id && performance.now() - was.at < 200) {
      // A button's next one comes in as a finger's does; a finger has brought its own in already.
      const by = Math.sign(n - was.n);
      if (by && !was.swiped) for (const part of partsOf(el, page.moves)) arrive(part, by);
      if (byTouch()) for (const part of [el, ...el.children]) part.scrollTop = 0;
    }
    return () => { left = { within, id, n, swiped: swiped.current, at: performance.now() }; swiped.current = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  usePageSwipe(box, on, { ...page, go: (to) => { swiped.current = true; page.go(to); } });
  return <span ref={here} hidden />;
}
