// Board game drawings (proposed), built on the real board model in src/communicative/model.ts:
// boardLayout (snake grid), boardSpots('border') (squares round the edge, 1000 × 680) and boardJumps
// (fixed snakes and ladders) are ported here unchanged, so the proposals use the same squares, order and
// jumps the product already saves, plays and prints. Specials are the real ones: start, finish, back (n),
// miss, again. drawBoard(kind, mode): kind 'regular' | 'circular' | 'snakes', mode 'online' | 'color' | 'bw'.
(() => {
  // ---- ported from model.ts -------------------------------------------------------------------------
  function boardLayout(count) {
    const cols = Math.ceil(Math.sqrt(count)), rows = Math.ceil(count / cols), cells = [];
    for (let n = 0; n < count; n++) { const row = Math.floor(n / cols), col = n % cols; cells.push({ row: rows - row, col: row % 2 === 0 ? col + 1 : cols - col }); }
    return { cols, rows, cells };
  }
  const BOARD_W = 1000, BOARD_H = 680;
  function borderSpots(count) {
    let cols = 4, rows = 3;
    for (cols = 4; cols < 30; cols++) { rows = Math.max(3, Math.round(cols * BOARD_H / BOARD_W)); if (2 * cols + 2 * (rows - 2) >= count) break; }
    const cw = BOARD_W / cols, ch = BOARD_H / rows, out = [];
    const push = (c, r) => out.push({ x: c * cw + cw / 2, y: r * ch + ch / 2, w: cw - 6, h: ch - 6 });
    for (let c = 0; c < cols; c++) push(c, 0);
    for (let r = 1; r < rows; r++) push(cols - 1, r);
    for (let c = cols - 2; c >= 0; c--) push(c, rows - 1);
    for (let r = rows - 2; r >= 1; r--) push(0, r);
    return { cols, rows, cw, ch, spots: out.slice(0, count) };
  }
  function boardJumps(count) {
    const { cols, cells } = boardLayout(count), jumps = {}, used = new Set([0, count - 1]);
    const pairs = count < 20 ? 1 : count < 36 ? 2 : 3;
    const at = (row, col) => cells.findIndex(c => c.row === row && c.col === Math.max(1, Math.min(cols, col)));
    const free = (n, dir) => { while (used.has(n) && n > 0 && n < count - 1) n += dir; return n; };
    const add = (from, to) => { if (from > 0 && from < count - 1 && to > 0 && to < count - 1 && Math.abs(to - from) >= cols - 1 && !used.has(from) && !used.has(to)) { jumps[from] = to; used.add(from); used.add(to); } };
    [.12, .45, .7].slice(0, pairs).forEach((f, k) => { const from = free(Math.max(1, Math.round(f * (count - 1))), 1), c = cells[from]; if (c) add(from, at(c.row - 1 - k % 2, c.col + (k % 2 ? 1 : -1))); });
    [.58, .88, .32].slice(0, pairs).forEach((f, k) => { const from = free(Math.min(count - 2, Math.round(f * (count - 1))), -1), c = cells[from]; if (c) add(from, at(c.row + 1 + (k + 1) % 2, c.col + (k % 2 ? -1 : 1))); });
    return jumps;
  }
  // ---- sample activity: 30 squares, as a teacher would save it --------------------------------------
  const ITEMS = ['Start', 'a film you watched', 'your last weekend', 'a meal you cooked', 'a place you visited', 'Go back 2', 'a person you met', 'something you bought', 'a time you were late', 'Roll again', 'a song you liked', 'a trip you took', 'a gift you gave', 'Miss a turn', 'a book you read', 'a day at home', 'a mistake you made', 'a party you went to', 'Go back 3', 'a sport you played', 'an old friend', 'a surprise', 'Roll again', 'a long journey', 'a funny moment', 'something new', 'a café you liked', 'Miss a turn', 'a photo you took', 'Finish'];
  const SPECIAL = { 0: 'start', 29: 'finish', 5: 'back', 18: 'back', 9: 'again', 22: 'again', 13: 'miss', 27: 'miss' };
  const N = ITEMS.length;
  // ---- drawing helpers ------------------------------------------------------------------------------
  const esc = s => String(s).replace(/&/g, '&amp;');
  const wrap = (t, n) => { const w = t.split(' '), out = []; let l = ''; for (const x of w) { if ((l + ' ' + x).trim().length > n) { out.push(l.trim()); l = x; } else l += ' ' + x; } if (l.trim()) out.push(l.trim()); return out; };
  const P = mode => mode === 'bw'
    ? { bw: true, acc: '#262420', deep: '#262420', tint: '#fff', tint2: '#fff', line: '#262420', ink: '#262420', num: '#262420', field: '#fff' }
    : { bw: false, acc: '#d98f63', deep: '#a8643f', tint: '#f6e8de', tint2: '#fbf3ed', line: '#e2cdbd', ink: '#262420', num: '#a8643f', field: '#fbf6f1' };
  const text = (lines, x, y, size, fill, weight = 500, family = 'Fraunces, Georgia, serif', anchor = 'middle', ls = 0) =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${family}" font-weight="${weight}" font-size="${size}" fill="${fill}" letter-spacing="${ls}">${lines.map((l, i) => `<tspan x="${x}" dy="${i ? size * 1.16 : 0}">${esc(l)}</tspan>`).join('')}</text>`;
  const ICON = {
    back: c => `<path d="M7 -6 -3 0 7 6M-3 0h12" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    again: c => `<path d="M7 -2a7 7 0 1 1 -3 -5M7 -9v5h-5" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
    miss: c => `<path d="M-4 -7v14M4 -7v14" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`,
  };
  // Profile-picture counters (row 7): each learner's photo or avatar, 22px, in the square's top-right slot.
  const PEOPLE = [['LW', '#3f68a8', '#e9b99a', '#2b2622'], ['MC', '#d98f63', '#c58b6a', '#3a2a20'], ['AK', '#6c9a7a', '#f1cdb1', '#8a5a2b'], ['SR', '#a07bac', '#8d5e44', '#1c1714']];
  let uid = 0;
  const face = (x, y, r, k) => { const [, bg, skin, hair] = PEOPLE[k]; const id = 'cp' + (uid++); return `<g transform="translate(${x} ${y})"><circle r="${r + 2.5}" fill="#fff"/><clipPath id="${id}"><circle r="${r}"/></clipPath><g clip-path="url(#${id})"><rect x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" fill="${bg}"/><ellipse cy="${r * .98}" rx="${r * .8}" ry="${r * .55}" fill="#fff" opacity=".92"/><circle cy="${-r * .06}" r="${r * .42}" fill="${skin}"/><path d="M${-r * .46} ${-r * .1}q${r * .46} ${-r * .8} ${r * .92} 0q${-r * .12} ${-r * .4} ${-r * .46} ${-r * .42}q${-r * .34} 0 ${-r * .46} .42z" fill="${hair}"/></g><circle r="${r}" fill="none" stroke="rgba(0,0,0,.14)"/></g>`; };
  const shadow = `<filter id="lift" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.4" flood-color="#3b2a1e" flood-opacity=".14"/></filter>`;
  // A square, the same on every board: number top left, words at the foot, counter slot top right.
  function square(x, y, w, h, n, p, opts = {}) {
    const sp = SPECIAL[n], item = ITEMS[n], rx = opts.rx ?? 12;
    if (sp === 'start' || sp === 'finish') {
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${p.bw ? '#fff' : p.acc}" stroke="${p.bw ? p.ink : 'none'}" stroke-width="${p.bw ? 2.8 : 0}"/>` +
        text([sp === 'start' ? 'START' : 'FINISH'], x + w / 2, y + h / 2 + 7, Math.min(20, w / 5.4), p.bw ? p.ink : '#fff', 800, 'Karla, sans-serif', 'middle', 2.4);
    }
    const special = !!sp;
    const fill = special ? (p.bw ? '#fff' : p.deep) : opts.alt ? p.tint2 : '#fff';
    const ink = special && !p.bw ? '#fff' : p.ink;
    let g = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${p.bw ? p.ink : special ? 'none' : p.line}" stroke-width="${p.bw ? (special ? 2.6 : 1.1) : 1}" ${p.bw || special ? '' : 'filter="url(#lift)"'}/>`;
    g += text([String(n + 1)], x + 10, y + 21, 14, special && !p.bw ? 'rgba(255,255,255,.75)' : p.num, 800, 'Karla, sans-serif', 'start');
    if (special) {
      g += `<g transform="translate(${x + w / 2} ${y + h * .4})">${ICON[sp](ink)}</g>`;
      g += text(wrap(item, 11), x + w / 2, y + h * .68, Math.min(15, w / 6.6), ink, 700, 'Karla, sans-serif');
    } else if (!opts.noWords) {
      const L = wrap(item, Math.max(9, Math.floor(w / 9.2))), size = Math.min(15, w / 7.2);
      g += text(L, x + w / 2, y + h - 13 - (L.length - 1) * size * 1.16, size, ink);
    }
    return g;
  }

  // A: regular board, squares round the edge (boardSpots 'border'), the question in the middle.
  function regular(mode) {
    const p = P(mode), B = borderSpots(N);
    let g = `<rect x="0" y="0" width="${BOARD_W}" height="${BOARD_H}" rx="22" fill="${p.field}" stroke="${p.bw ? p.ink : p.line}" stroke-width="${p.bw ? 1.6 : 1}"/>`;
    B.spots.forEach((s, n) => { g += square(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h, n, p, { alt: n % 2 === 1, rx: 10 }); });
    // small arrows on the joins show the way round
    B.spots.slice(0, -1).forEach((s, n) => { const t = B.spots[n + 1], mx = (s.x + t.x) / 2, my = (s.y + t.y) / 2, a = Math.atan2(t.y - s.y, t.x - s.x) * 180 / Math.PI; g += `<path transform="translate(${mx} ${my}) rotate(${a})" d="M-3.5 -5 2.5 0 -3.5 5" fill="none" stroke="${p.bw ? p.ink : p.acc}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`; });
    // the centre: the board's question (boardCentre), the title and the rule
    const cx = BOARD_W / 2, cy = BOARD_H / 2, iw = BOARD_W - 2 * B.cw - 40, ih = BOARD_H - 2 * B.ch - 40;
    g += `<rect x="${cx - iw / 2}" y="${cy - ih / 2}" width="${iw}" height="${ih}" rx="18" fill="#fff" stroke="${p.bw ? p.ink : p.line}" stroke-width="${p.bw ? 1.2 : 1}"/>`;
    g += text(['WEEKEND TALK'], cx, cy - 98, 16, p.num, 800, 'Karla, sans-serif', 'middle', 3.5);
    g += `<g transform="translate(${cx} ${cy - 36})"><rect x="-200" y="-36" width="400" height="72" rx="36" fill="${p.bw ? '#fff' : p.tint}" stroke="${p.bw ? p.ink : 'none'}" stroke-width="2"/><path d="M-110 33 l-14 24 l34 -24z" fill="${p.bw ? '#fff' : p.tint}" stroke="${p.bw ? p.ink : 'none'}" stroke-width="2" stroke-linejoin="round"/>${p.bw ? '<path d="M-122 34 h30" stroke="#fff" stroke-width="4.5"/>' : ''}</g>`;
    g += text(['Tell us about…'], cx, cy - 25, 34, p.ink, 600);
    g += text(['Talk for 30 seconds. The others', 'ask you one more question.'], cx, cy + 40, 17, p.bw ? p.ink : '#66615b', 500);
    g += `<g transform="translate(${cx - 26} ${cy + 78})"><rect width="52" height="52" rx="12" fill="#fff" stroke="${p.bw ? p.ink : p.acc}" stroke-width="2.2"/>${[[14, 14], [38, 38], [26, 26], [38, 14], [14, 38]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="4.6" fill="${p.bw ? p.ink : p.acc}"/>`).join('')}</g>`;
    if (mode === 'online') {
      const s6 = B.spots[6], s11 = B.spots[11];
      g += face(s6.x + s6.w / 2 - 16, s6.y - s6.h / 2 + 16, 11, 0) + face(s6.x + s6.w / 2 - 40, s6.y - s6.h / 2 + 16, 11, 1) + face(s11.x + s11.w / 2 - 16, s11.y - s11.h / 2 + 16, 11, 2);
    }
    return `<svg viewBox="-4 -4 ${BOARD_W + 8} ${BOARD_H + 8}" xmlns="http://www.w3.org/2000/svg"><defs>${shadow}</defs>${g}</svg>`;
  }

  // B: circular board, a ring of 30 sectors with the question in the middle (proposed 'ring' style; replaces 'circles').
  function circular(mode) {
    const p = P(mode), W = 1000, H = 680, C = { x: W / 2, y: H / 2 }, R1 = 328, R0 = 196;
    const pt = (r, a) => [C.x + r * Math.cos(a), C.y + r * Math.sin(a)];
    let g = `<rect x="0" y="0" width="${W}" height="${H}" rx="22" fill="${p.field}" stroke="${p.bw ? p.ink : p.line}" stroke-width="${p.bw ? 1.6 : 1}"/>`;
    g += `<circle cx="${C.x}" cy="${C.y}" r="${R1 + 6}" fill="#fff" stroke="${p.bw ? p.ink : p.line}" stroke-width="${p.bw ? 1.8 : 1}"/>`;
    const gap = .006;
    for (let i = 0; i < N; i++) {
      const a0 = -Math.PI / 2 + (i / N) * 2 * Math.PI + gap, a1 = -Math.PI / 2 + ((i + 1) / N) * 2 * Math.PI - gap, am = (a0 + a1) / 2;
      const [x0, y0] = pt(R1, a0), [x1, y1] = pt(R1, a1), [x2, y2] = pt(R0, a1), [x3, y3] = pt(R0, a0);
      const sp = SPECIAL[i], end = sp === 'start' || sp === 'finish', special = sp && !end;
      const fill = end ? (p.bw ? '#fff' : p.acc) : special ? (p.bw ? '#fff' : p.deep) : i % 2 ? p.tint2 : '#fff';
      g += `<path d="M${x0} ${y0}A${R1} ${R1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${R0} ${R0} 0 0 0 ${x3} ${y3}Z" fill="${fill}" stroke="${p.bw ? p.ink : end || special ? 'none' : p.line}" stroke-width="${p.bw ? (end || special ? 2.4 : 1) : 1}"/>`;
      const ink = (end || special) && !p.bw ? '#fff' : p.ink;
      // Words run along the radius, reading outwards on the right half and inwards on the left, so none is upside down.
      const left = Math.cos(am) < -0.001, deg = am * 180 / Math.PI + (left ? 180 : 0);
      const [nx, ny] = pt(R1 - 15, am);
      if (!end) g += `<g transform="rotate(${deg} ${nx} ${ny})">${text([String(i + 1)], nx, ny + 4.5, 12.5, special && !p.bw ? 'rgba(255,255,255,.8)' : p.num, 800, 'Karla, sans-serif')}</g>`;
      const [tx, ty] = pt((R0 + R1) / 2 - 10, am);
      const L = end ? [sp === 'start' ? 'START' : 'FINISH'] : special ? wrap(ITEMS[i], 12) : wrap(ITEMS[i], 13);
      const size = end ? 15 : special ? 12.5 : 13;
      const lh = size * 1.16, ly = ty + 4.5 - (L.length - 1) * lh / 2;
      g += `<g transform="rotate(${deg} ${tx} ${ty})">${special ? `<g transform="translate(${tx + (left ? 40 : -40)} ${ty})">${ICON[sp](ink)}</g>` : ''}${text(L, tx + (special ? (left ? -12 : 12) : 0), ly, size, ink, end || special ? 800 : 500, end || special ? 'Karla, sans-serif' : 'Fraunces, Georgia, serif', 'middle', end ? 1.6 : 0)}</g>`;
    }
    const [ex, ey] = pt(R1 + 18, -Math.PI / 2 + .38);
    g += `<path d="M${C.x + 16} ${C.y - R1 - 18} A${R1 + 18} ${R1 + 18} 0 0 1 ${ex} ${ey}" fill="none" stroke="${p.bw ? p.ink : p.acc}" stroke-width="3" stroke-linecap="round" marker-end="url(#ah${mode})"/>`;
    g += `<circle cx="${C.x}" cy="${C.y}" r="${R0 - 16}" fill="${p.bw ? '#fff' : p.tint}" stroke="${p.bw ? p.ink : 'none'}" stroke-width="1.4"/>`;
    g += text(['ROUND THE WEEKEND'], C.x, C.y - 66, 13.5, p.num, 800, 'Karla, sans-serif', 'middle', 3);
    g += text(['Tell us', 'about…'], C.x, C.y - 24, 30, p.ink, 600);
    g += text(['Roll, move clockwise, talk.'], C.x, C.y + 50, 14.5, p.bw ? p.ink : '#66615b');
    g += `<g transform="translate(${C.x - 22} ${C.y + 68})"><rect width="44" height="44" rx="10" fill="#fff" stroke="${p.bw ? p.ink : p.acc}" stroke-width="2"/>${[[12, 12], [32, 32], [22, 22], [32, 12], [12, 32]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="3.8" fill="${p.bw ? p.ink : p.acc}"/>`).join('')}</g>`;
    if (mode === 'online') { const [a, b] = pt(R1 - 36, -Math.PI / 2 + (6.5 / N) * 2 * Math.PI), [c, d] = pt(R1 - 36, -Math.PI / 2 + (11.5 / N) * 2 * Math.PI); g += face(a + 10, b - 4, 11, 0) + face(a - 12, b + 8, 11, 1) + face(c, d, 11, 2); }
    return `<svg viewBox="-4 -4 ${W + 8} ${H + 8}" xmlns="http://www.w3.org/2000/svg"><defs>${shadow}<marker id="ah${mode}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M1 1L8 5L1 9" fill="none" stroke="${p.bw ? p.ink : p.acc}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>${g}</svg>`;
  }

  // C: snakes and ladders on the snake grid (boardLayout), jumps from boardJumps, in the existing board-art
  // language (outlined ladder bars, a friendly snake with eyes), refined.
  function snakes(mode) {
    const p = P(mode), L = boardLayout(N), S = 150, G = 8, W = L.cols * S + (L.cols - 1) * G, H = L.rows * S + (L.rows - 1) * G;
    const xy = n => [(L.cells[n].col - 1) * (S + G), (L.cells[n].row - 1) * (S + G)];
    const ctr = n => { const [x, y] = xy(n); return [x + S / 2, y + S / 2 + 6]; };
    let g = '';
    for (let n = 0; n < N; n++) { const [x, y] = xy(n); g += square(x, y, S, S, n, p, { alt: (L.cells[n].row + L.cells[n].col) % 2 === 0, rx: 10, noWords: true }); }
    let art = '';
    for (const [a, b] of Object.entries(boardJumps(N)).map(([a, b]) => [Number(a), b])) {
      const [x0, y0] = ctr(a), [x1, y1] = ctr(b), dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
      if (b > a) {
        const w = 16, steps = Math.max(4, Math.round(len / 30));
        const bar = (ax, ay, bx, by) => `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${p.ink}" stroke-width="9" stroke-linecap="round"/><line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${p.bw ? '#fff' : '#e7b98a'}" stroke-width="5" stroke-linecap="round"/>`;
        let r = ''; for (let i = 1; i < steps; i++) { const k = i / steps, x = x0 + dx * k, y = y0 + dy * k; r += bar(x - nx * w, y - ny * w, x + nx * w, y + ny * w); }
        art += `<g>${r}${[-1, 1].map(s => bar(x0 + nx * w * s - ux * 14, y0 + ny * w * s - uy * 14, x1 + nx * w * s + ux * 14, y1 + ny * w * s + uy * 14)).join('')}</g>`;
      } else {
        const K = 40, spine = [];
        for (let i = 0; i <= K; i++) { const k = i / K, o = 34 * Math.sin(Math.PI * Math.min(1, k * 1.15)) * Math.sin(k * 2.2 * 2 * Math.PI); spine.push([x0 + dx * k + nx * o, y0 + dy * k + ny * o]); }
        const d = 'M' + spine.map(q => q.join(' ')).join(' L'), body = p.bw ? '#fff' : '#8cc79a';
        art += `<path d="${d}" fill="none" stroke="${p.ink}" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${body}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${p.ink}" stroke-width="2.2" stroke-dasharray="3 9" stroke-linecap="round" opacity=".7"/>`;
        const [hx, hy] = spine[0], [qx, qy] = spine[2], ang = Math.atan2(hy - qy, hx - qx) * 180 / Math.PI;
        art += `<g transform="translate(${hx} ${hy}) rotate(${ang})"><path d="M18 0 l9 0 m0 0 l4 -4 m-4 4 l4 4" stroke="${p.bw ? p.ink : '#c8352a'}" stroke-width="2" fill="none" stroke-linecap="round"/><ellipse rx="19" ry="14" fill="${body}" stroke="${p.ink}" stroke-width="2.2"/><circle cx="6" cy="-6" r="2.8" fill="${p.ink}"/><circle cx="6" cy="6" r="2.8" fill="${p.ink}"/></g>`;
      }
    }
    // the words sit on paper chips above the drawing, so ladders and snakes never hide them (as the print does today)
    let words = '';
    for (let n = 1; n < N - 1; n++) {
      if (SPECIAL[n]) continue;
      const [x, y] = xy(n), Lw = wrap(ITEMS[n], 14), size = 15, top = y + S - 13 - (Lw.length - 1) * size * 1.16;
      const wmax = Math.max(...Lw.map(l => l.length)) * 7.6 + 14;
      words += `<rect x="${x + S / 2 - wmax / 2}" y="${top - size - 3}" width="${wmax}" height="${Lw.length * size * 1.16 + 9}" rx="5" fill="${(L.cells[n].row + L.cells[n].col) % 2 === 0 && !p.bw ? p.tint2 : '#fff'}" opacity=".95"/>` + text(Lw, x + S / 2, top, size, p.ink);
    }
    if (mode === 'online') { const [a, b] = xy(8), [c, d] = xy(14); words += face(a + S - 16, b + 16, 11, 0) + face(a + S - 40, b + 16, 11, 1) + face(c + S - 16, d + 16, 11, 2); }
    return `<svg viewBox="-4 -4 ${W + 8} ${H + 8}" xmlns="http://www.w3.org/2000/svg"><defs>${shadow}</defs><rect x="-4" y="-4" width="${W + 8}" height="${H + 8}" rx="16" fill="${p.field}"/>${g}${art}${words}</svg>`;
  }
  window.drawBoard = (kind, mode) => (kind === 'circular' ? circular : kind === 'snakes' ? snakes : regular)(mode);
  window.FACE = (k, r = 14) => `<svg width="${r * 2 + 6}" height="${r * 2 + 6}" viewBox="${-r - 3} ${-r - 3} ${r * 2 + 6} ${r * 2 + 6}">${face(0, 0, r, k)}</svg>`;
  window.BOARD_JUMPS = boardJumps(N);
})();
