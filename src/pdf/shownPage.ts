// A PDF page is shown through its crop box, turned: what lies outside the box is cut off, and the box need not
// start at the page's corner. Notes are kept as parts of the page as shown, so writing them into the file needs
// its shown size, and the way from there to the page's own coordinates (a transform as PDF writes them).
export type Box = { x: number; y: number; width: number; height: number };
export type Shown = { width: number; height: number; /** null when the page's own coordinates are already the shown ones */ to: [number, number, number, number, number, number] | null };
const inside = (crop: Box, media: Box): Box => {
  const x = Math.max(crop.x, media.x), y = Math.max(crop.y, media.y), width = Math.min(crop.x + crop.width, media.x + media.width) - x, height = Math.min(crop.y + crop.height, media.y + media.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : media; // a crop box off the page counts for nothing, as in every reader
};
const upright = (b: Box): Box => ({ x: Math.min(b.x, b.x + b.width), y: Math.min(b.y, b.y + b.height), width: Math.abs(b.width), height: Math.abs(b.height) });
export function shownPage(page: { getCropBox(): Box; getMediaBox(): Box; getRotation(): { angle: number } }): Shown {
  const { x, y, width: w, height: h } = inside(upright(page.getCropBox()), upright(page.getMediaBox())), r = ((page.getRotation().angle % 360) + 360) % 360;
  if (r === 90) return { width: h, height: w, to: [0, 1, -1, 0, x + w, y] };
  if (r === 180) return { width: w, height: h, to: [-1, 0, 0, -1, x + w, y + h] };
  if (r === 270) return { width: h, height: w, to: [0, -1, 1, 0, x, y + h] };
  return { width: w, height: h, to: x || y ? [1, 0, 0, 1, x, y] : null };
}
