// Where the open conversation goes. The words it is about always stay in sight: it stands beside the text when there
// is room, then above the words, then below them, always inside the window. Once open it stays on its side for as long
// as it fits there, so it doesn't jump while somebody writes in it.

export type Box = { left: number; top: number; right: number; bottom: number };
export type Side = 'right' | 'left' | 'above' | 'below' | 'over';
export type Put = { side: Side; left: number; top?: number; /** Above the words it grows upwards. */ bottom?: number; width: number; /** The tallest it can be here. */ room: number; /** Where its little point goes along its edge. */ nib: number };

const GAP = 10, WIDE = 344, SLIM = 272, LEAST = 170;
const clamp = (n: number, a: number, z: number) => Math.max(a, Math.min(z, n));

/** `lines`: the words. `text`: the column they are in. `view`: the part of the window it may use. `h`: how tall it wants to be. */
export function putBy(lines: Box[], text: Box, view: Box, h: number, was?: Side | null): Put {
  // Words partly out of sight count only as far as they are seen.
  const top = clamp(Math.min(...lines.map((l) => l.top)), view.top, view.bottom), bottom = clamp(Math.max(...lines.map((l) => l.bottom)), view.top, view.bottom);
  const first = lines[0], last = lines[lines.length - 1], width = Math.min(WIDE, view.right - view.left);
  const edge = { right: Math.max(text.right, ...lines.map((l) => l.right)), left: Math.min(text.left, ...lines.map((l) => l.left)) };
  const space = { right: view.right - edge.right - GAP - 6, left: edge.left - view.left - GAP - 6, above: top - GAP - view.top, below: view.bottom - bottom - GAP };
  const fits = (s: Side) => (s === 'right' || s === 'left' ? space[s] >= SLIM : s === 'over' ? false : space[s] >= h);
  const side: Side = was && fits(was) ? was
    : (['right', 'left', 'above', 'below'] as const).find(fits)
      // Nowhere is it whole: where there is more room, and it scrolls inside. Words that fill the window can't be kept clear of.
      ?? (Math.max(space.above, space.below) < LEAST ? 'over' : was === 'above' && space.above >= LEAST ? 'above' : was === 'below' && space.below >= LEAST ? 'below' : space.above > space.below ? 'above' : 'below');
  if (side === 'right' || side === 'left') {
    const w = Math.min(WIDE, space[side]), tall = view.bottom - view.top, y = clamp(top - 22, view.top, Math.max(view.top, view.bottom - Math.min(h, tall)));
    return { side, left: side === 'right' ? edge.right + GAP + 6 : edge.left - GAP - 6 - w, top: y, width: w, room: tall, nib: clamp(top + (Math.min(first.bottom, bottom) - top) / 2 - y - 6, 16, Math.max(16, h - 28)) };
  }
  if (side === 'over') return { side, left: view.right - width, top: Math.max(view.top, view.bottom - h), width, room: view.bottom - view.top, nib: 0 };
  const l = side === 'above' ? first : last, left = clamp(l.left - 16, view.left, view.right - width);
  const nib = clamp((l.left + Math.min(l.right, l.left + 60)) / 2 - left - 6, 18, width - 30);
  return side === 'above' ? { side, left, bottom: top - GAP, width, room: space.above, nib } : { side, left, top: bottom + GAP, width, room: space.below, nib };
}

/** Where somebody moved it to, kept whole inside the window. */
export const keepIn = (x: number, y: number, w: number, h: number, view: Box) => ({ left: clamp(x, view.left, Math.max(view.left, view.right - w)), top: clamp(y, view.top, Math.max(view.top, view.bottom - h)) });
