import { flushSync } from 'react-dom';
import { glide } from '../lib/touch';

/** What a finger let go of goes on from where it was to where it belongs now, on the page as `put` leaves it. With a mouse it is
 *  there at once. `find`: what holds it afterwards, when that isn't the same element. `k`: the page may be drawn smaller. */
export function settle(el: HTMLElement, finger: boolean, was: DOMRect, put?: () => void, find: () => HTMLElement | null = () => el, k = 1) {
  if (!finger) return void put?.();
  if (put) flushSync(put);
  const now = find();
  if (!now?.isConnected) return;
  const is = now.getBoundingClientRect(), x = (was.left - is.left) / k, y = (was.top - is.top) / k;
  if (Math.hypot(x, y) > 1) glide(now, { from: { translate: `${x}px ${y}px` }, to: { translate: '0px 0px' }, speed: 0 });
}
