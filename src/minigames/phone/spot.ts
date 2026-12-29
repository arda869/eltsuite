export type Rect = { x: number; y: number; w: number; h: number };
/** Where the one who runs is on the screen, as parts of it. The game says it, so the finger that shows how to play isn't on them. */
export const runs: { at: Rect | null; /** Where the answers come, before they are there. */ row: Rect | null } = { at: null, row: null };
const meets = (a: Rect, b: Rect, room: number) => a.x < b.x + b.w + room && b.x < a.x + a.w + room && a.y < b.y + b.h + room && b.y < a.y + a.h + room;

/** A place this large with nothing in it, as near as can be to the middle of the lower half, where thumbs are. `was`: where it
 * stands now, and stays while nothing has come there. Nothing when the screen has no such place. */
export function freeSpot(W: number, H: number, w: number, h: number, taken: Rect[], was: Rect | null = null, room = 8): Rect | null {
  // Where it stands stays its place until something comes there.
  if (was && was.w === w && was.h === h && !taken.some((t) => meets(was, t, 2))) return was;
  let best: Rect | null = null, far = Infinity;
  for (let y = 12; y + h <= H - 12; y += 12) for (let x = 12; x + w <= W - 12; x += 12) {
    const d = Math.hypot(x + w / 2 - W / 2, (y + h / 2 - H * 0.66) * 0.8); if (d >= far) continue;
    const here = { x, y, w, h }; if (taken.some((t) => meets(here, t, room))) continue;
    best = here; far = d;
  }
  return best;
}
