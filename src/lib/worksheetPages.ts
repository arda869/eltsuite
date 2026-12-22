// Lays the worksheets of a lesson's activities on pages of their own: a whole landscape page, a whole portrait
// page, two halves with a cut line in the middle, or cards to cut out (src/communicative/paperKinds.ts says
// which). One function for the print (worksheetHtml.ts puts its source in the page) and for the Paper view
// (SheetView.tsx), so the two are the same. It must stay self-contained, in plain browser JavaScript.
//
// Each source is <section class="ws-src" data-form data-count data-key data-task> holding one .ws-bit for each
// sheet of the worksheet, each with its head (.wsh) first. Pages go into `into`. Lines in the lesson that say
// "One each: A or B" (refs) become "Half a page each: A or B" when the halves fit on one page.
export function layoutWorksheets(sources: HTMLElement[], into: HTMLElement, foot: string, fit: (unit: ParentNode, fits: (() => boolean) | null) => void, refs: ParentNode[]): void {
  const doc = into.ownerDocument;
  const list = function (from: ParentNode, sel: string) { return Array.prototype.slice.call(from.querySelectorAll(sel)) as HTMLElement[]; };
  const over = function (col: HTMLElement) { return col.scrollHeight > col.clientHeight + 1; };
  const div = function (cls: string) { const d = doc.createElement('div'); d.className = cls; return d; };
  // What is never cut in two when a worksheet runs on to a second page.
  const SOLID = 'svg, img, figure, p, li, tr, .pa-board-page, .pa-ct-page, .pa-maze, .pa-maze-walled, .pa-tg-grid, .pa-tg-clues, .pa-opinion, .pa-form-field, .pa-pass, .pa-tg-hang, .pa-pair-evidence, .pa-version, .pa-summary-lines, .pa-diamond, .qr-block, .tl, .dgw, .wordbox, .ws-lines, .ws-snk';
  // Move the last parts of el into rest (an empty copy of it) until its page is no longer too full.
  const split = function (col: HTMLElement, el: HTMLElement, rest: HTMLElement, room: number): void {
    while (over(col) && el.children.length) {
      const last = el.lastElementChild as HTMLElement;
      const table = last.matches('table') && (last as HTMLTableElement).tBodies.length > 0;
      if (!table && (last.matches(SOLID) || !last.children.length || last.getBoundingClientRect().height <= room * 0.6)) {
        if (el.children.length === 1) return;
        rest.insertBefore(last, rest.firstChild);
        while (el.children.length > 1 && el.lastElementChild!.matches('h3, .pa-pair-h, .ex-head')) rest.insertBefore(el.lastElementChild!, rest.firstChild);
        continue;
      }
      const copy = last.cloneNode(false) as HTMLElement;
      rest.insertBefore(copy, rest.firstChild);
      if (table) {
        const from = (last as HTMLTableElement).tBodies[0];
        const head = (last as HTMLTableElement).tHead;
        if (head) copy.appendChild(head.cloneNode(true));
        const to = copy.appendChild(doc.createElement('tbody'));
        while (over(col) && from.children.length > 1) to.insertBefore(from.lastElementChild!, to.firstChild);
        if (over(col) && el.children.length > 1) { while (to.firstChild) from.appendChild(to.firstChild); rest.replaceChild(last, copy); continue; }
        if (!to.children.length) rest.removeChild(copy);
        return;
      }
      split(col, last, copy, room);
      if (!copy.children.length) rest.removeChild(copy);
      if (over(col) && el.children.length > 1) { while (copy.firstChild) last.appendChild(copy.firstChild); if (copy.parentNode) rest.removeChild(copy); rest.insertBefore(last, rest.firstChild); continue; }
      return;
    }
  };
  // On a page with coloured cards the card's height is what counts: every card on a sheet is the same size.
  const evenCards = function (col: HTMLElement, set: HTMLElement, next: () => { col: HTMLElement; body: HTMLElement }, body: HTMLElement) {
    const cards = Array.prototype.slice.call(set.children) as HTMLElement[];
    let grid = div('cut-grid');
    body.appendChild(grid);
    set.remove();
    grid.style.gridAutoRows = 'auto';
    grid.style.alignItems = 'start';
    cards.forEach(function (c) { grid.appendChild(c); });
    const avail = col.getBoundingClientRect().bottom - grid.getBoundingClientRect().top - 2;
    const tallest = Math.max.apply(null, cards.map(function (c) { return c.getBoundingClientRect().height; }));
    const rows = Math.max(1, Math.min(7, Math.floor(avail / Math.max(tallest, avail / 7 - 0.01)))); // never smaller than a seventh of the page
    grid.removeAttribute('style');
    cards.forEach(function (c, i) {
      if (i && i % (rows * 2) === 0) { grid = div('cut-grid'); next().body.appendChild(grid); }
      c.style.height = Math.floor(avail / rows) + 'px';
      grid.appendChild(c);
    });
  };

  sources.forEach(function (src) {
    const form = src.dataset.form || 'portrait', count = Number(src.dataset.count) || 0;
    const bits = list(src, ':scope > .ws-bit');
    const made: { page: HTMLElement; letter: string }[] = [];
    const newPage = function (cls: string, letter: string) {
      const page = div('page ws-sheet' + cls);
      page.dataset.key = src.dataset.key || '';
      page.dataset.task = src.dataset.task || '';
      page.innerHTML = foot;
      into.appendChild(page);
      made.push({ page, letter });
      return page;
    };
    // A column with one worksheet in it: its head, then a body to fill.
    const place = function (box: HTMLElement, bit: HTMLElement, whole: boolean) {
      const cols = div('cols'), col = div('col'), unit = div(bit.querySelector('.cut-set') ? 'ws-unit' : 'unit ws-unit'), body = div('ws-body pa-piece');
      const head = bit.querySelector('.wsh');
      if (head) unit.appendChild(head.cloneNode(true));
      if (whole) list(bit, ':scope > *:not(.wsh)').forEach(function (c) { body.appendChild(c.cloneNode(true)); });
      unit.appendChild(body); col.appendChild(unit); cols.appendChild(col);
      const footer = box.querySelector(':scope > .foot');
      box.insertBefore(cols, footer);
      return { col, unit, body };
    };
    // Two sheets on one page, cut exactly in the middle. Only when both fit at their normal size.
    const halves = function (a: HTMLElement, b: HTMLElement, letter: string) {
      const page = newPage(' halves', letter);
      const footer = page.querySelector('.foot');
      const both = [a, b].map(function (bit) { const half = div('ws-half'); page.insertBefore(half, footer); return place(half, bit, true); });
      both.forEach(function (x) { fit(x.unit, null); });
      if (both.some(function (x) { return over(x.col); })) { page.remove(); made.pop(); return false; }
      const line = div('ws-cut');
      line.innerHTML = '<span><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.6 7.6 20 18M8.6 16.4 20 6"/></svg>Cut here</span>';
      page.insertBefore(line, footer);
      return true;
    };
    const pages = function (own: HTMLElement[], letter: string) {
      let at: { col: HTMLElement; unit: HTMLElement; body: HTMLElement } | null = null;
      own.forEach(function (bit) {
        const land = bit.dataset.form === 'landscape', cards = bit.dataset.form === 'cards';
        const cls = land ? ' land' : cards ? ' cut-page' : '';
        const next = function () { return place(newPage(cls, letter), bit, false); };
        const fresh = !at || cards || land || bit.dataset.own === '1';
        if (fresh) at = place(newPage(cls, letter), bit, true);
        else list(bit, ':scope > *:not(.wsh)').forEach(function (c) { at!.body.appendChild(c.cloneNode(true)); });
        let here = at!;
        const set = here.body.querySelector<HTMLElement>('.cut-set');
        if (set) { evenCards(here.col, set, next, here.body); at = null; return; }
        let grid = here.body.querySelector<HTMLElement>('.pa-cut-grid');
        if (cards && grid) {
          // As many whole cards as the page takes; the rest go on to the next page.
          for (let guard = 0; grid && guard < 200 && over(here.col); guard++) {
            const rest: HTMLElement[] = [];
            while (over(here.col) && grid.children.length > 1) rest.unshift(grid.removeChild(grid.lastElementChild!) as HTMLElement);
            // Whole rows only, so a page never ends with half a row.
            const cols = Number(grid.style.getPropertyValue('--pa-cols')) || 1;
            while (rest.length && grid.children.length > cols && grid.children.length % cols) rest.unshift(grid.removeChild(grid.lastElementChild!) as HTMLElement);
            if (over(here.col)) { if (grid.style.getPropertyValue('--pa-cols') === '1') fit(here.unit, (function (c) { return function () { return !over(c); }; })(here.col)); grid.style.setProperty('--pa-cols', '1'); }
            if (!rest.length) break;
            const shell = grid.cloneNode(false) as HTMLElement;
            here = next();
            const wrap = div('pa-activity'); wrap.appendChild(shell); here.body.appendChild(wrap);
            rest.forEach(function (c) { shell.appendChild(c); });
            grid = shell;
          }
          at = null;
          return;
        }
        const fits = function () { return !over(here.col); };
        if (land) { fit(here.unit, fits); at = null; return; }
        fit(here.unit, null);
        // A little too long: a little smaller. Longer: it goes on to another page, between its parts.
        for (let z = 0.98; z >= 0.86 && !fits(); z -= 0.02) here.body.style.setProperty('zoom', z.toFixed(2));
        if (fits()) return;
        here.body.style.setProperty('zoom', '1');
        for (let guard = 0; guard < 60 && !fits(); guard++) {
          const rest = here.body.cloneNode(false) as HTMLElement;
          rest.removeAttribute('style');
          const before = here;
          split(here.col, here.body, rest, here.col.clientHeight);
          if (!rest.children.length) { fit(before.unit, fits); break; }
          const page = next();
          page.unit.replaceChild(rest, page.body);
          here = { col: page.col, unit: page.unit, body: rest };
        }
        at = here;
      });
    };
    if (form === 'copies' && bits.length) {
      // The same sheet twice on a page when it fits; else once. count: how many of it the teacher wants.
      let two = bits.length === 1;
      for (let n = 0; two && n < Math.max(1, Math.ceil(count / 2)); n++) two = halves(bits[0], bits[0], 'copy' + n);
      if (!two) for (let n = 0; n < Math.max(1, count); n++) pages(bits, 'copy' + n);
    } else if (form === 'halves') {
      const letters: string[] = [];
      bits.forEach(function (b) { const l = b.dataset.letter || ''; if (letters.indexOf(l) < 0) letters.push(l); });
      const of = function (l: string) { return bits.filter(function (b) { return (b.dataset.letter || '') === l; }); };
      let half = letters.length > 1;
      for (let i = 0; i < letters.length; i += 2) {
        const a = of(letters[i]), b = letters[i + 1] !== undefined ? of(letters[i + 1]) : [];
        if (a.length === 1 && b.length === 1 && a[0].dataset.form === 'portrait' && b[0].dataset.form === 'portrait' && halves(a[0], b[0], letters[i])) continue;
        half = false;
        pages(a, letters[i]);
        if (b.length) pages(b, letters[i + 1]);
      }
      if (half) refs.forEach(function (root) { list(root, '.ws-ref').forEach(function (r) {
        const line = r.querySelector('.ws-ref-each');
        if (r.dataset.key === src.dataset.key && line) line.textContent = 'Half a page each: ';
      }); });
    } else pages(bits, '');
    // "Worksheet 2, page 1 of 2".
    made.forEach(function (m) {
      const same = made.filter(function (x) { return x.letter === m.letter; });
      if (same.length > 1) list(m.page, '.wsh-no i').forEach(function (i) { i.textContent = ', page ' + (same.indexOf(m) + 1) + ' of ' + same.length; });
    });
  });
}
