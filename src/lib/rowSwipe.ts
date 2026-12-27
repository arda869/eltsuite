import { useRef, type RefObject } from 'react';
import { byTouch, glide, useSwipe } from './touch';
import './row-swipe.css';

// A row of a list goes to the left under a finger, and what that does shows in the room it leaves (its words are
// data-swipe-does, drawn by row-swipe.css). Let go early, it goes back. The row's ••• has the same thing in it.

/** `does`: the words, as in the row's menu; without it the row stays still. */
export function useRowSwipe(ref: RefObject<HTMLElement | null>, does: string | undefined, run: () => void) {
  const from = useRef(0);
  const at = (d: number) => {
    const el = ref.current!;
    from.current = Math.min(0, d);
    el.style.translate = d < 0 ? `${d}px 0` : '';
    if (d < 0) el.dataset.swipeDoes = does; else delete el.dataset.swipeDoes;
  };
  useSwipe(ref as RefObject<HTMLElement>, !!does && byTouch(), {
    axis: 'x',
    can: (way) => way < 0,
    move: at,
    end: (way) => {
      const el = ref.current!, d = from.current;
      el.style.translate = '';
      glide(el, { from: { translate: `${d}px 0` }, to: { translate: '0 0' } }, () => { delete el.dataset.swipeDoes; });
      if (way < 0) run();
    },
  });
}
