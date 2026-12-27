// Where a card's picture of a worksheet starts: at the first picture or board on the page, never the header band
// that every worksheet shares. Measured on the laid-out printed page (pagePictures.ts), so it holds for every kind
// of task, and kept with the saved picture. A worksheet of words starts at its first task.

/** What is worth showing on its own: boards, cards, grids and drawn parts of a communicative activity. */
const BOARDS = '.pa-board-page, .pa-board, .pa-cut-grid, .pa-chart, .pa-logic, .pa-diamond, .pa-things, .pa-people, .pa-form';
/** What a picture belongs to: it is shown from the top of it, never cut in half. */
const HOLDERS = `table, .tbox, .cuew, ${BOARDS}`;
/** A card shows about this much of a page, so nothing starts lower than leaves it full. */
const SHOWN = 0.45;
/** This close under the header, the task's own first line is shown too. */
const NEAR = 0.04;

/** Where to start, as a part of the page's height (0 is its top edge). */
export function pageStart(page: HTMLElement): number {
  const box = page.getBoundingClientRect(), at = (y: number) => (y - box.top) / box.height;
  const units = [...page.querySelectorAll<HTMLElement>('.unit')];
  if (!units.length || !box.height) return 0;
  const top = Math.min(...units.map(unit => at(unit.getBoundingClientRect().top)));
  const end = Math.max(...units.map(unit => at(unit.getBoundingClientRect().bottom)));
  const found: number[] = [];
  for (const unit of units) {
    for (const board of unit.querySelectorAll(BOARDS)) found.push(at(board.getBoundingClientRect().top));
    for (const picture of unit.querySelectorAll('img')) {
      const own = picture.getBoundingClientRect();
      if (own.width < box.width * 0.07 || own.height < box.height * 0.03) continue; // an icon
      const holder = picture.closest(HOLDERS)?.getBoundingClientRect();
      // A picture far down a long table starts at its own row.
      const from = holder && at(own.top) - at(holder.top) < 0.15 ? holder : picture.closest('tr')?.getBoundingClientRect() ?? own;
      found.push(at(from.top));
    }
  }
  const first = found.length ? Math.min(...found) : top;
  if (first - top < NEAR) return round(top - 0.008);
  // A little air above it, but never half a line of the words before it.
  const words = page.ownerDocument.createTreeWalker(page, NodeFilter.SHOW_TEXT), range = page.ownerDocument.createRange();
  let above = 0;
  while (words.nextNode()) {
    if (!words.currentNode.textContent?.trim()) continue;
    range.selectNodeContents(words.currentNode);
    for (const line of range.getClientRects()) if (at(line.top) < first && at(line.bottom) <= first + 0.004) above = Math.max(above, at(line.bottom));
  }
  return round(Math.max(top - 0.008, Math.min(Math.max(first - 0.012, Math.min(above + 0.008, first)), end - SHOWN)));
}
const round = (n: number) => Math.round(Math.max(0, Math.min(1 - SHOWN, n)) * 1000) / 1000;
