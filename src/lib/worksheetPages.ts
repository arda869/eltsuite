// Lays the worksheets of a lesson's activities on pages of their own: a whole landscape page, a whole portrait
// page, two halves with a cut line in the middle, or cards to cut out (src/communicative/paperKinds.ts says
// which). One function for the print (worksheetHtml.ts puts its source in the page) and for the Paper view
// (SheetView.tsx), so the two are the same. It must stay self-contained, in plain browser JavaScript.
//
// Each source is <section class="ws-src" data-form data-key data-task> holding one .ws-bit for each sheet of the
// worksheet, each with its header band (.band) first. The band is on a worksheet's first page only; the next ones
// say which worksheet they belong to at the foot. Pages go into `into`. Lines in the lesson that say
// "One each: A or B" (refs) become "Half a page each: A or B" when the halves fit on one page.
//
// data-form="end" is not a worksheet: it holds learner B's half of the activities whose half A is in the lesson. They
// go on the lesson's own last pages, after every worksheet, numbered on from lessonPages, and the lesson's lines
// (.ab-page) get the true number.
export function layoutWorksheets(sources: HTMLElement[], into: HTMLElement, foot: string, fit: (unit: ParentNode, fits: (() => boolean) | null) => void, refs: ParentNode[], lessonPages = 0): void {
  const doc = into.ownerDocument;
  const list = function (from: ParentNode, sel: string) { return Array.prototype.slice.call(from.querySelectorAll(sel)) as HTMLElement[]; };
  const over = function (col: HTMLElement) { return col.scrollHeight > col.clientHeight + 1; };
  // The Paper view shows its pages smaller or larger; what is measured on them is too.
  const scaleOf = function (el: HTMLElement) { return el.offsetHeight ? el.getBoundingClientRect().height / el.offsetHeight : 1; };
  const div = function (cls: string) { const d = doc.createElement('div'); d.className = cls; return d; };
  // What is never cut in two when a worksheet runs on to a second page.
  const SOLID = 'svg, img, figure, p, li, tr, .pa-board-page, .pa-ct-page, .pa-tg-grid, .pa-tg-clues, .pa-pass, .pa-pair-evidence, .pa-version, .pa-summary-lines, .pa-diamond, .qr-block, .tl, .dgw, .wordbox, .ws-lines, .ws-snk';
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
  // A small set of cards again on the same page while a whole set fits, so one page serves more groups.
  const repeat = function (col: HTMLElement, body: HTMLElement) {
    const set = Array.prototype.slice.call(body.children) as HTMLElement[];
    const name = function (n: number) { const p = doc.createElement('p'); p.className = 'ws-set'; p.textContent = 'Set ' + n; return p as HTMLElement; };
    let sets = 1;
    body.insertBefore(name(1), body.firstChild);
    for (; sets < 6; sets++) {
      const more = [name(sets + 1)].concat(set.map(function (c) { return c.cloneNode(true) as HTMLElement; }));
      more.forEach(function (c) { body.appendChild(c); });
      if (over(col)) { more.forEach(function (c) { body.removeChild(c); }); break; }
    }
    if (sets === 1) { body.removeChild(body.firstChild!); return; }
    const line = col.closest('.page')!.querySelector('.wsh > span:last-child');
    if (line) line.textContent += ' · ' + sets + ' sets on this page';
  };
  // On a page with coloured cards the card's height is what counts: every card on a sheet is the same size.
  const evenCards = function (col: HTMLElement, set: HTMLElement, next: () => { col: HTMLElement; body: HTMLElement }, body: HTMLElement, again: boolean) {
    const cards = Array.prototype.slice.call(set.children) as HTMLElement[];
    let grid = div('cut-grid');
    body.appendChild(grid);
    set.remove();
    grid.style.gridAutoRows = 'auto';
    grid.style.alignItems = 'start';
    cards.forEach(function (c) { grid.appendChild(c); });
    const avail = col.getBoundingClientRect().bottom - grid.getBoundingClientRect().top - 2;
    const high = function () { return Math.max.apply(null, cards.map(function (c) { return c.getBoundingClientRect().height; })); };
    // Larger text makes the cards larger, on more pages. A card that would be taller than its page, or a word wider
    // than its card, is a little smaller again.
    const tooBig = function () { return high() > avail || cards.some(function (c) { return c.scrollWidth > c.clientWidth + 1; }); };
    for (let z = Number(getComputedStyle(grid).getPropertyValue('--cut-z')) || 1; z > 1 && tooBig();) { z = Math.max(1, z - 0.05); cards.forEach(function (c) { c.style.setProperty('--cut-z', z.toFixed(2)); }); }
    const tallest = high();
    const rows = Math.max(1, Math.min(7, Math.floor(avail / Math.max(tallest, avail / 7 - 0.01)))); // never smaller than a seventh of the page
    grid.removeAttribute('style');
    cards.forEach(function (c, i) {
      if (i && i % (rows * 2) === 0) { grid = div('cut-grid'); next().body.appendChild(grid); }
      c.style.height = Math.floor(avail / rows) + 'px';
      grid.appendChild(c);
    });
    if (again && cards.length <= rows * 2) repeat(col, body);
  };

  sources.forEach(function (src) {
    const form = src.dataset.form || 'portrait';
    const bits = list(src, ':scope > .ws-bit');
    if (form === 'end') {
      let at = lessonPages, col: HTMLElement | null = null;
      const open = function () {
        const first = !col;
        const page = div('page end-page' + (first ? '' : ' later')), cols = div('cols'), c = div('col');
        page.innerHTML = foot;
        const band = src.querySelector(':scope > .band');
        if (band && first) page.insertBefore(band.cloneNode(true), page.firstChild);
        cols.style.gridTemplateColumns = '1fr';
        cols.appendChild(c);
        page.insertBefore(cols, page.querySelector('.foot'));
        into.appendChild(page);
        at++;
        const pn = page.querySelector('.foot .pn');
        if (pn) pn.textContent = String(at);
        return c;
      };
      bits.forEach(function (bit) {
        const unit = bit.firstElementChild!.cloneNode(true) as HTMLElement;
        unit.dataset.task = bit.dataset.task || '';
        let here = col || (col = open());
        here.appendChild(unit);
        fit(unit, null);
        if (over(here) && here.children.length > 1) { here.removeChild(unit); here = col = open(); here.appendChild(unit); }
        if (over(here)) fit(unit, function () { return !over(here); });
        refs.forEach(function (root) { list(root, '.ab-page').forEach(function (r) { if (r.dataset.half === bit.dataset.half) r.textContent = String(at); }); });
      });
      return;
    }
    const CONTENT = ':scope > *:not(.band):not(.ws-who)';
    const made: { page: HTMLElement; letter: string }[] = [];
    const newPage = function (cls: string, letter: string, band: Element | null) {
      const start = !made.some(function (m) { return m.letter === letter; });
      const page = div('page ws-sheet' + cls);
      page.dataset.key = src.dataset.key || '';
      page.dataset.task = src.dataset.task || '';
      page.innerHTML = foot;
      if (band && start) page.insertBefore(band.cloneNode(true), page.firstChild);
      into.appendChild(page);
      made.push({ page, letter });
      return page;
    };
    // A column with one worksheet in it: its head, then a body to fill.
    const place = function (box: HTMLElement, bit: HTMLElement, whole: boolean) {
      const cols = div('cols'), col = div('col'), unit = div(bit.querySelector('.cut-set') ? 'ws-unit' : 'unit ws-unit'), body = div('ws-body pa-piece');
      const who = box.classList.contains('ws-half') && bit.querySelector(':scope > .ws-who');
      if (who) unit.appendChild(who.cloneNode(true));
      if (whole) list(bit, CONTENT).forEach(function (c) { body.appendChild(c.cloneNode(true)); });
      unit.appendChild(body); col.appendChild(unit); cols.appendChild(col);
      const footer = box.querySelector(':scope > .foot');
      box.insertBefore(cols, footer);
      return { col, unit, body };
    };
    // Two sheets on one page, cut exactly in the middle. Only when both fit at their normal size.
    const halves = function (a: HTMLElement, b: HTMLElement, letter: string) {
      const page = newPage(' halves', letter, null);
      const footer = page.querySelector('.foot');
      const both = [a, b].map(function (bit) { const half = div('ws-half'); page.insertBefore(half, footer); if (bit === a && src.firstElementChild) half.appendChild(src.firstElementChild.cloneNode(true)); return place(half, bit, true); });
      both.forEach(function (x) { fit(x.unit, null); });
      if (both.some(function (x) { return over(x.col); })) { page.remove(); made.pop(); return false; }
      const line = div('ws-cut');
      line.innerHTML = '<span><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.6 7.6 20 18M8.6 16.4 20 6"/></svg>Cut here</span>';
      page.insertBefore(line, footer);
      return true;
    };
    // Cards to cut out: every card of a deck has one size, whole rows on each page, and they grow to fill it. Two
    // groups of cards share a page when both fit. A small deck is printed again on the same page.
    const deckPages = function (decks: HTMLElement[], letter: string) {
      const start = function (bit: HTMLElement) { return place(newPage(' cut-page', letter, bit.querySelector(':scope > .band')), bit, true); };
      const gridsOf = function (box: ParentNode) { return list(box, '.pa-cut-grid'); };
      const faces = function (box: ParentNode) { return list(box, '.pa-cut-grid > .cut-card > .pa-face'); };
      const wide = function (f: HTMLElement) { return f.scrollWidth > f.clientWidth + 1; };
      const type = function (boxes: HTMLElement[], by: number) { boxes.forEach(function (b) { b.style.setProperty('--pa-fs', by.toFixed(2)); }); };
      // No word wider than its card.
      const narrow = function (box: HTMLElement) { let by = 1; for (; by >= 0.55; by -= 0.05) { type([box], by); if (!faces(box).some(wide)) break; } return by; };
      const colsOf = function (g: HTMLElement) { return Number(g.style.getPropertyValue('--pa-cols')) || 1; };
      const rowsOf = function (g: HTMLElement) { return Math.ceil(g.children.length / colsOf(g)); };
      const tallest = function (g: HTMLElement) { g.style.gridAutoRows = 'auto'; return Math.max.apply(null, Array.prototype.map.call(g.children, function (c: HTMLElement) { return c.offsetHeight; }) as number[]); };
      // Larger text is a zoom on the cards, and their own sizes don't count it: the room for them is measured the same way.
      const zoomed = function (g: HTMLElement, col: HTMLElement) { return g.offsetHeight ? g.getBoundingClientRect().height / g.offsetHeight / scaleOf(col) : 1; };
      const setRows = function (g: HTMLElement, h: number) { g.style.gridAutoRows = Math.floor(h) + 'px'; };
      const mm = function (n: number) { return n * 96 / 25.4; };
      const mostOf = function (g: HTMLElement) { return mm(Number(g.dataset.max) || 0); };
      // Larger type while every card still holds its words.
      const grow = function (boxes: HTMLElement[], from: number) {
        for (let by = 1.25; by > from; by -= 0.05) {
          type(boxes, by);
          if (!boxes.some(function (b) { return faces(b).some(function (f) { return wide(f) || f.scrollHeight > f.clientHeight + 1; }); })) return;
        }
        type(boxes, from);
      };
      // What is on one page, its rows as high as the page lets them be.
      const fill = function (at: { col: HTMLElement; body: HTMLElement }, h0: number) {
        const grids = gridsOf(at.body), rows = grids.reduce(function (n, g) { return n + rowsOf(g); }, 0), most = mostOf(grids[0]);
        const spare = (at.col.clientHeight - (at.body.getBoundingClientRect().bottom - at.col.getBoundingClientRect().top) / scaleOf(at.col) - 3) / zoomed(grids[0], at.col);
        const h = most ? Math.min(Math.max(h0, most), h0 + Math.max(0, spare) / rows) : h0;
        grids.forEach(function (g) { setRows(g, h); });
        return h;
      };
      const first = start(decks[0]);
      if (decks.length > 1) {
        decks.slice(1).forEach(function (d) { list(d, CONTENT).forEach(function (c) { first.body.appendChild(c.cloneNode(true)); }); });
        const by = narrow(first.body), h0 = Math.max.apply(null, gridsOf(first.body).map(tallest));
        gridsOf(first.body).forEach(function (g) { setRows(g, h0); });
        if (!over(first.col)) { fill(first, h0); grow([first.body], by); return; }
        // Too many for one page: each group on pages of its own.
        while (first.body.firstChild) first.body.removeChild(first.body.firstChild);
        list(decks[0], CONTENT).forEach(function (c) { first.body.appendChild(c.cloneNode(true)); });
      }
      decks.forEach(function (deck, d) {
        const here = d ? place(newPage(' cut-page', letter, null), deck, true) : first;
        const grid = gridsOf(here.body)[0];
        let by = narrow(here.body), h0 = tallest(grid);
        const top = function (at: { col: HTMLElement }, g: HTMLElement) { return (at.col.clientHeight - (g.getBoundingClientRect().top - at.col.getBoundingClientRect().top) / scaleOf(at.col) - 4) / zoomed(g, at.col); };
        let room = top(here, grid);
        if (h0 > room && colsOf(grid) > 1) { grid.style.setProperty('--pa-cols', '1'); by = narrow(here.body); h0 = tallest(grid); room = top(here, grid); }
        setRows(grid, h0);
        if (h0 > room) { fit(here.unit, function () { return !over(here.col); }); return; }
        const total = rowsOf(grid), cols = colsOf(grid), one = Math.max(1, Math.floor(room / h0));
        if (total <= one) {
          if (decks.length === 1 && src.dataset.repeat === '1') repeat(here.col, here.body);
          fill(here, h0);
          grow([here.body], by);
          return;
        }
        // The rows shared out evenly, so the last page is not nearly empty.
        const cards = Array.prototype.slice.call(grid.children) as HTMLElement[], more = Math.max(one, Math.floor((here.col.clientHeight - 4) / zoomed(grid, here.col) / h0));
        const count = 1 + Math.ceil((total - one) / more), at = [here], per = [Math.min(one, Math.floor(total / count))];
        for (let n = 1, left = total - per[0]; n < count; n++) { const k = Math.min(more, Math.ceil(left / (count - n))); per.push(k); left -= k; }
        let from = per[0] * cols;
        const shells = [grid];
        for (let n = 1; n < count; n++) {
          const page = place(newPage(' cut-page', letter, null), deck, false), wrap = div('pa-activity'), shell = grid.cloneNode(false) as HTMLElement;
          wrap.appendChild(shell); page.body.appendChild(wrap);
          cards.slice(from, from + per[n] * cols).forEach(function (c) { shell.appendChild(c); });
          from += per[n] * cols;
          at.push(page); shells.push(shell);
        }
        const most = mostOf(grid);
        let h = most ? Math.max(h0, most) : h0;
        shells.forEach(function (g, n) { h = Math.min(h, top(at[n], g) / per[n]); });
        shells.forEach(function (g) { setRows(g, Math.max(h, h0)); });
        grow(at.map(function (x) { return x.body; }), by);
      });
    };
    const pages = function (own: HTMLElement[], letter: string) {
      let at: { col: HTMLElement; unit: HTMLElement; body: HTMLElement } | null = null;
      // An activity's cards go on their pages all together.
      const decks = own.filter(function (b) { return b.dataset.form === 'cards' && b.querySelector('.pa-cut-grid'); });
      own.forEach(function (bit) {
        if (decks.indexOf(bit) >= 0) { if (bit === decks[0]) { deckPages(decks, letter); at = null; } return; }
        const land = bit.dataset.form === 'landscape', cards = bit.dataset.form === 'cards';
        const cls = land ? ' land' : cards ? ' cut-page' : '';
        const next = function () { return place(newPage(cls, letter, null), bit, false); };
        const fresh = !at || cards || land || bit.dataset.own === '1';
        if (fresh) at = place(newPage(cls, letter, bit.querySelector(':scope > .band')), bit, true);
        else list(bit, CONTENT).forEach(function (c) { at!.body.appendChild(c.cloneNode(true)); });
        let here = at!;
        const set = here.body.querySelector<HTMLElement>('.cut-set');
        if (set) { evenCards(here.col, set, next, here.body, src.dataset.repeat === '1'); at = null; return; }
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
    if (form === 'halves') {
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
      const pn = m.page.querySelector('.foot .pn'), chip = src.querySelector('.wsh-no');
      if (pn && chip && same.length > 1) pn.textContent = (chip.firstChild!.textContent || '') + m.letter + ' · ' + (same.indexOf(m) + 1) + ' / ' + same.length;
    });
  });
}
