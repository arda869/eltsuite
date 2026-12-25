// An activity on paper (a board game, a maze…) is never cut: when it doesn't fit its page, its board gets less high,
// then the whole of it a little smaller. layoutWorksheets (worksheetPages.ts) uses it for every worksheet. It must
// stay self-contained, in plain browser JavaScript, because the print runs its source.

export function fitActivity(unit: ParentNode, fits: (() => boolean) | null): void {
  const list = function (from: ParentNode, sel: string) { return Array.prototype.slice.call(from.querySelectorAll(sel)) as HTMLElement[]; };
  const pieces = list(unit, '.pa-piece');
  if (!pieces.length) return;
  // The words in a square (not its number, drawing or counter ring, which stand in a corner) against its room.
  const spills = function (sq: HTMLElement) {
    const look = getComputedStyle(sq);
    const tall = sq.clientHeight - parseFloat(look.paddingTop) - parseFloat(look.paddingBottom);
    const wide = sq.clientWidth - parseFloat(look.paddingLeft) - parseFloat(look.paddingRight);
    let used = 0, over = false;
    list(sq, ':scope > *').forEach(function (c) {
      const own = getComputedStyle(c);
      if (own.position === 'absolute' || own.display === 'none') return;
      if (c.tagName.toLowerCase() === 'svg') { used += parseFloat(own.height) + parseFloat(own.marginBottom); return; }
      used += c.offsetHeight;
      if (Math.max(c.scrollWidth, c.offsetWidth) > wide + 2) over = true;
    });
    return over || used > tall + 1;
  };
  const boards = list(unit, '.pa-board, .pa-ct');
  // The words on a board: one size for every square, small enough for the longest.
  const words = function () {
    boards.forEach(function (board) {
      const size = board.classList.contains('pa-ct') ? '--pa-ct-font' : '--pa-board-font';
      const first = board.getAttribute('data-font') || board.style.getPropertyValue(size);
      if (!first) return;
      board.setAttribute('data-font', first);
      const squares = list(board, '.pa-up');
      for (let pt = parseFloat(first); pt >= 5; pt -= 0.2) {
        board.style.setProperty(size, pt.toFixed(1) + 'pt');
        if (!squares.some(spills)) break;
      }
    });
  };
  const squash = function (by: number) { boards.forEach(function (b) { b.style.setProperty('--pa-squash', by.toFixed(2)); }); };
  pieces.forEach(function (p) { p.style.setProperty('zoom', '1'); });
  squash(1);
  words();
  if (!fits || fits()) return;
  for (let by = 0.96; boards.length && by >= 0.72; by -= 0.04) {
    squash(by);
    if (fits()) { words(); return; }
  }
  words();
  // All the pieces together, down to half their size.
  for (let z = 0.98; z >= 0.5; z -= 0.02) {
    pieces.forEach(function (p) { p.style.setProperty('zoom', z.toFixed(2)); });
    if (fits()) return;
  }
}

// A task in two columns (.ws-two in worksheetHtml.ts) that is taller than a page: its columns go one under the other,
// so it can go on to the next page. The unit is on the page, at the full width; room is the height of a page. It must
// stay self-contained too. Once folded, the task is an ordinary one, in the sheet's own columns.
export function foldColumns(unit: HTMLElement, room: number): void {
  const two = unit.querySelector('.ws-two');
  // Room for a section heading over it.
  if (!two || unit.offsetHeight <= room - 45) return;
  Array.prototype.slice.call(two.children).forEach(function (col: HTMLElement) { while (col.firstChild) two.parentNode!.insertBefore(col.firstChild, two); });
  two.remove();
  unit.removeAttribute('data-wide');
}
