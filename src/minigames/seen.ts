/** Says when this can be seen, and when it can't: scrolled out of sight, or its tab is behind another. Nothing is drawn while nobody can see
 * it, so it warms nobody's laptop. */
export function whenSeen(el: Element, say: (seen: boolean) => void): () => void {
  let near = true;
  const tell = () => say(near && !document.hidden), watch = new IntersectionObserver((x) => { near = x[x.length - 1].isIntersecting; tell(); });
  watch.observe(el); document.addEventListener('visibilitychange', tell); tell();
  return () => { watch.disconnect(); document.removeEventListener('visibilitychange', tell); };
}
/** Milliseconds between two pictures at the least: a screen that shows 120 a second gets 60, which look the same and cost half. */
export const APART = 9;
