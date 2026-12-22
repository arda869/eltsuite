// Which pages go on which side of paper. Only numbers here: savers.ts makes the file.
export type Layout = 'one' | 'two' | 'booklet';
/** The sides, in the order they print; null is an empty place. */
export function sidesOf(count: number, how: Layout): (number | null)[][] {
  const at = (i: number) => (i < count ? i : null);
  if (how === 'one') return Array.from({ length: count }, (_, i) => [i]);
  if (how === 'two') return Array.from({ length: Math.ceil(count / 2) }, (_, i) => [at(i * 2), at(i * 2 + 1)]);
  // A booklet: sheets laid on one another and folded, so the first and last pages share the outside.
  const n = Math.ceil(count / 4) * 4;
  return Array.from({ length: n / 4 }, (_, s) => [[at(n - 1 - 2 * s), at(2 * s)], [at(2 * s + 1), at(n - 2 - 2 * s)]]).flat();
}
export const sheetsOf = (sides: number, how: Layout, both: boolean) => (both || how === 'booklet' ? Math.ceil(sides / 2) : sides);
