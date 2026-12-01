// The page itself never scrolls: each app scrolls its own content under a top bar that stays put
// (see frame.css). These find that scroller, so "back to the top" and "keep my place" still work.

const APP_SCROLLERS = '.shell:not(.wide), .dp:not(.k-design):not(.k-slide):not(.k-flash)';

export function pageScroller(from?: Element | null): HTMLElement {
  if (from) {
    for (let el = from.parentElement; el; el = el.parentElement) {
      const o = getComputedStyle(el).overflowY;
      if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight) return el;
    }
  }
  return document.querySelector<HTMLElement>(APP_SCROLLERS) ?? (document.scrollingElement as HTMLElement) ?? document.documentElement;
}

export function scrollPageTo(top: number, behavior: ScrollBehavior = 'auto') {
  pageScroller().scrollTo({ top, behavior });
  if (pageScroller() !== document.scrollingElement) window.scrollTo({ top: 0 });
}
