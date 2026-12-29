// Several people's pages in one browser. Headless Chrome shows them all as if each were in front, so a machine without a graphics card draws
// every one of their 3D games at once. Here the pages do what tabs do: the one in front is seen, and the others are told they are behind it.

/** Puts this page behind another tab, or in front again, as the browser tells it. */
export const behind = (p, on) => p.evaluate((on) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
}, on);
/** From now on bringToFront on one of these pages puts the others behind it. */
export function tabs(pages) {
  for (const p of pages) { const front = p.bringToFront.bind(p); p.bringToFront = async () => { for (const x of pages) if (x !== p && !x.isClosed()) await behind(x, true); await behind(p, false); await front(); }; }
}
