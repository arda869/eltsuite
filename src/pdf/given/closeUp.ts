export const BOX_W = 1280; // the width boxes are laid out at (PdfStack.tsx)

export const MOST = 4, READ = 16, SPACE = 12;
/** How far to move in on a box, and whether its words must grow by themselves too: a box as wide as the page is never made
 *  wider than the screen, or its own lines would have to be pulled sideways. `share`: how much of the page's width it has. */
export function closeUp(words: number, share: number, screen: number, now: number): { zoom: number; grow: boolean } {
  const read = (READ * BOX_W) / (words * screen), fit = (screen - 2 * SPACE) / (share * screen);
  const zoom = Math.min(MOST, Math.max(1, Math.min(fit, Math.max(read, now))));
  return { zoom, grow: zoom < read - 0.001 };
}
