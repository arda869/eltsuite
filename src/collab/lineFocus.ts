// View → Line focus: one, three or five lines of the text stay clear and the rest of the page is
// shaded, for reading line by line. It follows the lines as the text is drawn (zoom, a narrower
// window, new text) and only changes what you see: never the shared document.

export const FOCUS_SIZES = [1, 3, 5] as const;
export type FocusSize = (typeof FOCUS_SIZES)[number];

// Which lines are clear: `count` lines around line `at`, kept inside the text at its start and end.
export function focusRange(lines: number, at: number, count: number): { from: number; to: number } {
  if (!Number.isInteger(lines) || lines < 1 || !Number.isInteger(at) || at < 0 || at >= lines || !(FOCUS_SIZES as readonly number[]).includes(count))
    throw Error('Choose a visible line and a focus size of 1, 3 or 5');
  const from = Math.max(0, Math.min(at - Math.floor(count / 2), lines - count));
  return { from, to: Math.min(lines, from + count) };
}

// The line nearest to a point down the page (for a click, or the cursor).
export function lineAt(lines: readonly { top: number; bottom: number }[], y: number): number {
  let best = 0, gap = Infinity;
  lines.forEach((l, i) => { const d = y < l.top ? l.top - y : y > l.bottom ? y - l.bottom : 0; if (d < gap) { gap = d; best = i; } });
  return best;
}
