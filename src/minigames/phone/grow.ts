import { E, T, lessMotion } from '../../lib/motion';

// From a picture on the page to the whole screen, as an app opens on a phone: it keeps its proportions all the way, and the part
// of it that the picture shows opens to all of it. Quick, and nothing at all with less motion.

type Box = { left: number; top: number; width: number; height: number };
/** Where the whole screen starts from to lie exactly over this box: how much smaller, how far, and what of it is cut off. */
export function overBox(box: Box, W: number, H: number) {
  const k = Math.max(box.width / W, box.height / H, 0.05), across = Math.max(0, (W - box.width / k) / 2), down = Math.max(0, (H - box.height / k) / 2);
  return { k, x: box.left + box.width / 2 - (W * k) / 2, y: box.top + box.height / 2 - (H * k) / 2, across, down };
}
const frames = (box: Box, W: number, H: number): Keyframe[] => { const { k, x, y, across, down } = overBox(box, W, H), n = (v: number) => Math.round(v * 100) / 100; return [
  { transformOrigin: '0 0', transform: `translate(${n(x)}px, ${n(y)}px) scale(${n(k * 100) / 100})`, clipPath: `inset(${n(down)}px ${n(across)}px round ${n(16 / k)}px)` },
  { transformOrigin: '0 0', transform: 'none', clipPath: 'inset(0px 0px round 0px)' },
]; };
const seen = (b: Box) => b.width > 20 && b.height > 20 && b.top < window.innerHeight && b.top + b.height > 0;

export function growFrom(el: HTMLElement, box: Box) {
  if (!el.animate || lessMotion(el) || !seen(box)) return;
  el.animate(frames(box, window.innerWidth, window.innerHeight), { duration: T.pane, easing: E.out });
}
/** Back to its place. Done when it is there. */
export async function shrinkTo(el: HTMLElement, box: Box) {
  if (!el.animate || lessMotion(el) || !seen(box)) return;
  const a = el.animate(frames(box, window.innerWidth, window.innerHeight).reverse(), { duration: T.move, easing: E.move, fill: 'forwards' });
  // A page that isn't drawn never ends it.
  await Promise.race([a.finished.catch(() => {}), new Promise((r) => window.setTimeout(r, T.move + 200))]);
  return () => a.cancel();
}
