// Brings something on a page into view. Only the pages move, never the screen round them.
export function toView(what: string) {
  const el = document.querySelector<HTMLElement>('.pdff ' + what), box = el?.closest<HTMLElement>('.pdff-page');
  if (!el || !box) return;
  const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
  // How far to go, along or down, for it to stand in the middle; nothing where it can be seen already.
  const go = (from: number, to: number, start: number, end: number) => (from < start + 24 || to > end - 24 ? (from + to - start - end) / 2 : 0);
  const top = go(r.top, r.bottom, b.top, b.bottom), left = go(r.left, r.right, b.left, b.right);
  if (top || left) box.scrollBy({ top, left, behavior: 'smooth' });
}
