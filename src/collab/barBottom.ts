// Where a document's tools end (--cd-bar-bottom): what rests under them follows the title and menus as those fold away
// (src/identity.css), so it is kept as the height of that bar and the rest, never as one number.

/** The pixels a length made of lengths comes to: “calc(calc(52px + -20px) + 48px)” is 80. */
export const pixelsOf = (length: string) => [...length.matchAll(/(-?\d*\.?\d+)px/g)].reduce((sum, m) => sum + Number(m[1]), 0);
const asSet = (el: Element, name: string) => pixelsOf(getComputedStyle(el).getPropertyValue(name));
/** How far down the window the tools end now, for something in the document. */
export const barBottom = (el: Element) => asSet(el, '--cd-bar-bottom');
/** What to keep: the tools' own place and height, on top of the bar over them. */
export function barBottomOf(bar: HTMLElement): string {
  const rest = (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight - asSet(bar, '--suite-header-height');
  return `calc(var(--suite-header-height) + ${Math.round(rest * 100) / 100}px)`;
}
