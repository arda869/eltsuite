// An activity on paper (a board game, a logic grid, a survey…) is never cut: when it doesn't fit the page with
// its task's heading, its words and then the whole of it get a little smaller. One function for the print
// (worksheetHtml.ts puts its source in the page) and for the Paper view (SheetView.tsx), so the two lay out the
// same. It must stay self-contained, in plain browser JavaScript, because the print runs its source.

export function fitActivity(unit: ParentNode, fits: (() => boolean) | null): void {
  const list = function (from: ParentNode, sel: string) { return Array.prototype.slice.call(from.querySelectorAll(sel)) as HTMLElement[]; };
  const pieces = list(unit, '.pa-piece');
  if (!pieces.length) return;
  // What stands in a square (not its number or counter ring, which are placed in a corner) against its room.
  const spills = function (sq: HTMLElement) {
    const look = getComputedStyle(sq);
    const tall = sq.clientHeight - parseFloat(look.paddingTop) - parseFloat(look.paddingBottom);
    const wide = sq.clientWidth - parseFloat(look.paddingLeft) - parseFloat(look.paddingRight);
    let used = 0, over = false;
    list(sq, ':scope > *').forEach(function (c) {
      const own = getComputedStyle(c);
      if (own.position === 'absolute' || own.display === 'none') return;
      used += c.offsetHeight * (parseFloat(c.style.getPropertyValue('zoom')) || 1) + (parseFloat(own.marginTop) || 0) + (parseFloat(own.marginBottom) || 0);
      if (Math.max(c.scrollWidth, c.offsetWidth) * (parseFloat(c.style.getPropertyValue('zoom')) || 1) > wide + 2) over = true;
    });
    return over || used > tall + 1;
  };
  // The words on a board: one size for every square, small enough for the longest. Start and Finish have their own.
  list(unit, '.pa-board, .pa-free').forEach(function (board) {
    const first = board.getAttribute('data-font') || board.style.getPropertyValue('--pa-board-font');
    if (!first) return;
    board.setAttribute('data-font', first);
    const squares = list(board, '.pa-sq').map(function (sq) { return { sq: sq.querySelector<HTMLElement>('.pa-up') || sq, end: sq.querySelector<HTMLElement>('.pa-sf') }; });
    const words = squares.filter(function (s) { return !s.end; });
    for (let size = parseFloat(first); size >= 5; size -= 0.2) {
      board.style.setProperty('--pa-board-font', size.toFixed(1) + 'pt');
      if (!words.some(function (s) { return spills(s.sq); })) break;
    }
    squares.forEach(function (s) {
      if (!s.end) return;
      for (let z = 1; z >= 0.5; z -= 0.05) { s.end.style.setProperty('zoom', z.toFixed(2)); if (!spills(s.sq)) break; }
    });
  });
  pieces.forEach(function (p) { p.style.setProperty('zoom', '1'); });
  if (!fits || fits()) return;
  const shrink = function (p: HTMLElement, least: number) {
    for (let z = 0.98; z >= least; z -= 0.02) { p.style.setProperty('zoom', z.toFixed(2)); if (fits()) return true; }
    p.style.setProperty('zoom', '1');
    return false;
  };
  // With everything in its task, if it only has to shrink a little; else each part on a page of its own.
  if (pieces.length === 1 && shrink(pieces[0], 0.75)) return;
  pieces.forEach(function (p) {
    const others = (Array.prototype.slice.call(p.parentElement!.children) as HTMLElement[]).filter(function (c) { return c !== p; });
    const was = others.map(function (o) { return o.style.display; });
    others.forEach(function (o) { o.style.display = 'none'; });
    if (!fits()) shrink(p, 0.5);
    others.forEach(function (o, i) { o.style.display = was[i]; });
  });
}
