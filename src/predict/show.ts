import { fewer } from './cut';

// How a suggestion is drawn, the same in an editor and in the title's box. The words are drawn by the style sheet from an
// attribute, so there is no text on the page to select, copy, spell-check or find.
export function showIn(el: HTMLElement, text: string, key: boolean) {
  let rest = el.firstElementChild as HTMLElement | null;
  if (!rest) { rest = document.createElement('span'); rest.className = 'pt-rest'; el.append(rest); }
  delete el.dataset.none;
  rest.dataset.rest = text;
  if (key) rest.dataset.key = 'Tab'; else delete rest.dataset.key;
}
/** As many of its words as there is room for before `right`, with the Tab key when it has one, so nothing on the page
 *  moves. Where the key would leave one word or none of several (a narrow cell), the key goes. '' when there is no room at all. */
export function fitTo(el: HTMLElement, text: string, right: number): string {
  const rest = el.firstElementChild as HTMLElement, fits = cutTo(el, text, right);
  if (!rest.dataset.key || fits === text || /\S\s+\S/.test(fits)) return fits;
  delete rest.dataset.key; rest.dataset.rest = text;
  return cutTo(el, text, right);
}
function cutTo(el: HTMLElement, text: string, right: number): string {
  const rest = el.firstElementChild as HTMLElement, room = right - el.getBoundingClientRect().left;
  let now = text, wide = rest.getBoundingClientRect().width;
  for (let i = 0; i < 6 && wide > room; i++) {
    const n = now.trim().split(/\s+/).length;
    now = fewer(now, Math.min(n - 1, Math.max(0, Math.round((n * room) / wide))));
    if (n < 2 || now.replace(/[^\p{L}\p{N}]/gu, '').length < 3) return '';
    rest.dataset.rest = now;
    wide = rest.getBoundingClientRect().width;
  }
  return wide > room ? '' : now;
}
/** The right edge of the words in a block, inside its padding, on a page of any zoom. */
export function edgeOf(block: HTMLElement): number {
  const box = block.getBoundingClientRect(), css = getComputedStyle(block);
  return box.right - (parseFloat(css.paddingRight) + parseFloat(css.borderRightWidth)) * (block.offsetWidth ? box.width / block.offsetWidth : 1);
}
