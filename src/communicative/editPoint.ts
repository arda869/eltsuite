// Where the teacher clicked a task at rest to start editing it. An activity edited on its own look
// (ActivityTyping.tsx) opens the words under that point, so one click is enough to start typing.
let point: { x: number; y: number; at: number } | null = null;
export function markEditPoint(x: number, y: number) { point = { x, y, at: Date.now() }; }
/** The point, once, if the click was a moment ago. */
export function takeEditPoint(): { x: number; y: number } | null {
  const p = point; point = null;
  return p && Date.now() - p.at < 2000 ? p : null;
}
export const hasEditPoint = () => !!point && Date.now() - point.at < 2000;
/** The point, left in place: the look may still be settling into its size, and its words are not yet where they will be. */
export const peekEditPoint = (): { x: number; y: number } | null => (hasEditPoint() ? point : null);
