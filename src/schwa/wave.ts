import { lessMotion } from '../lib/motion';
import { Schwa, type Moving } from './engine.js';
import { follow } from './gaze';
import { endLive, setLive } from './live';
import { schwa } from './store';

// The pointer rests on Schwa asleep in the bar: it wakes and waves, watches the pointer, and goes back to sleep when it
// leaves. The moving one stands exactly where the still picture is, and is gone again once it sleeps.

const AGAIN = 20_000, WAVED = 1150;
let me: Moving | null = null, box: HTMLElement | null = null, eyes: { stop: () => void } | null = null, last = -AGAIN, began = 0, whole = false;

function gone() {
  eyes?.stop(); me?.end();
  if (box) { delete box.parentElement?.dataset.live; box.remove(); }
  me = box = eyes = null; setLive(null);
}
export function wake(spot: HTMLElement) {
  const still = spot.querySelector<SVGSVGElement>('.sw-still');
  if (schwa().now.mode !== 'doze' || !spot.isConnected || !still) return;
  const less = lessMotion(spot), now = performance.now();
  if (me && box?.parentElement !== spot) endLive();
  if (!me) {
    // The still picture's own place and size, from the browser.
    const m = still.getScreenCTM()!, at = spot.getBoundingClientRect();
    box = spot.appendChild(Object.assign(document.createElement('span'), { className: 'sw-live' }));
    me = Schwa(box, { x: m.e - at.left, y: m.f - at.top, size: m.a * 262, shade: 0, less, asleep: gone });
    spot.dataset.live = '';
    setLive({ pose: me.pose, end: gone });
  }
  whole = !less && now - last > AGAIN; began = now;
  me.to(whole ? 'greet' : 'peek');
  eyes?.stop(); eyes = less ? null : follow(me, () => [], { still: 2500 });
}
export function doze() {
  eyes?.stop(); eyes = null;
  if (!me) return;
  const seen = whole && performance.now() - began > WAVED;
  if (whole && performance.now() - began > 500) last = began;
  whole = false;
  me.to(seen ? 'yawn' : 'nod');
}
