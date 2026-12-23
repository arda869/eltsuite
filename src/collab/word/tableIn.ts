import { isOn, kid, kids, num, val } from './zip';
import { edgeOf, type Edge, type ParaLook, type RunLook, type Styles } from './look';

// A table from a Word file as a Collab table: its columns, merged cells, colours, lines, padding, heading rows,
// width and place, worked out from its style and what is set on it (src/lib/tableModel.ts draws the same settings).

type Side = 'top' | 'right' | 'bottom' | 'left';
type Part = { run: RunLook; para: ParaLook; edges: Partial<Record<Side | 'insideH' | 'insideV', Edge>>; fill?: string; valign?: string };
type Cell = { r: number; c: number; rs: number; cs: number; el: Element; html: string; fill: string; valign: string; pad?: Partial<Record<Side, number>> };
const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];
const readEdges = (b: Element | null) => {
  const out: Part['edges'] = {};
  for (const [k, names] of [['top', ['w:top']], ['right', ['w:right', 'w:end']], ['bottom', ['w:bottom']], ['left', ['w:left', 'w:start']], ['insideH', ['w:insideH']], ['insideV', ['w:insideV']]] as const) {
    const e = edgeOf(names.map((n) => kid(b, n)).find(Boolean));
    if (e !== undefined) out[k] = e;
  }
  return out;
};
const fillOf = (pr: Element | null) => { const s = kid(pr, 'w:shd'), f = s?.getAttribute('w:fill'); return s ? (f && /^[0-9a-f]{6}$/i.test(f) ? '#' + f.toLowerCase() : '') : undefined; };
const margins = (m: Element | null) => (m ? Object.fromEntries(SIDES.map((s) => [s, num(kid(m, 'w:' + s) ?? kid(m, s === 'left' ? 'w:start' : s === 'right' ? 'w:end' : ''), 'w:w')]).filter(([, v]) => v !== undefined)) as Partial<Record<Side, number>> : {});

export async function tableHtml(t: Element, S: Styles, o: { room: number; lost: (what: string) => void; cell: (els: Element[], look: { run: RunLook; para: ParaLook; head: boolean }) => Promise<string> }): Promise<string> {
  const pr = kid(t, 'w:tblPr'), styleId = val(kid(pr, 'w:tblStyle')) ?? S.table, chain = S.chain(styleId);
  const part = (el: Element | null, tcPr: Element | null, tblPr: Element | null): Part => ({ run: S.run(kid(el, 'w:rPr')), para: S.para(kid(el, 'w:pPr')), edges: { ...readEdges(kid(tblPr, 'w:tblBorders')), ...readEdges(kid(tcPr, 'w:tcBorders')) }, fill: fillOf(tcPr) ?? fillOf(tblPr), valign: val(kid(tcPr, 'w:vAlign')) ?? undefined });
  const mix = (a: Part, b: Part): Part => ({ run: S.over(a.run, b.run), para: S.over(a.para, b.para), edges: { ...a.edges, ...b.edges }, fill: b.fill ?? a.fill, valign: b.valign ?? a.valign });
  const whole = chain.reduce((p, s) => mix(p, part(s.el, kid(s.el, 'w:tcPr'), kid(s.el, 'w:tblPr'))), { run: {}, para: {}, edges: {} } as Part);
  const when = new Map<string, Part>();
  for (const s of chain) for (const x of kids(s.el).filter((c) => c.nodeName === 'w:tblStylePr')) { const k = x.getAttribute('w:type') ?? '', p = part(x, kid(x, 'w:tcPr'), kid(x, 'w:tblPr')); when.set(k, when.has(k) ? mix(when.get(k)!, p) : p); }
  const lk = kid(pr, 'w:tblLook'), bits = parseInt(lk?.getAttribute('w:val') ?? '0', 16) || 0;
  const flag = (name: string, bit: number) => { const v = lk?.getAttribute('w:' + name); return v == null ? !!(bits & bit) : v === '1' || v === 'true'; };
  const use = { firstRow: flag('firstRow', 0x20), lastRow: flag('lastRow', 0x40), firstCol: flag('firstColumn', 0x80), lastCol: flag('lastColumn', 0x100), bandH: !flag('noHBand', 0x200), bandV: !flag('noVBand', 0x400) };
  const own = { ...readEdges(kid(pr, 'w:tblBorders')) }, ownFill = fillOf(pr);

  // The grid, with cells merged across and down.
  const flat = (el: Element, name: string): Element[] => kids(el).flatMap((c) => (c.nodeName === name ? [c] : c.nodeName === 'w:sdt' ? flat(kid(c, 'w:sdtContent') ?? c, name) : ['w:ins', 'w:customXml'].includes(c.nodeName) ? flat(c, name) : []));
  const rows = flat(t, 'w:tr'), cells: Cell[] = [], above: (Cell | undefined)[] = [];
  let cols = 0;
  rows.forEach((tr, r) => {
    const trPr = kid(tr, 'w:trPr');
    if (kid(trPr, 'w:ins') || kid(trPr, 'w:del')) o.lost('Tracked changes to whole table rows (we kept the rows)');
    let c = num(kid(trPr, 'w:gridBefore'), 'w:val') ?? 0;
    for (const el of flat(tr, 'w:tc')) {
      const tcPr = kid(el, 'w:tcPr'), cs = Math.max(1, Math.min(63, num(kid(tcPr, 'w:gridSpan'), 'w:val') ?? 1)), vm = kid(tcPr, 'w:vMerge');
      const up = above[c];
      if (vm && val(vm) !== 'restart' && up && up.c === c && up.r + up.rs === r) { up.rs++; for (let k = 0; k < cs; k++) above[c + k] = up; c += cs; continue; }
      const cell: Cell = { r, c, rs: 1, cs, el, html: '', fill: '', valign: '' };
      cells.push(cell);
      for (let k = 0; k < cs; k++) above[c + k] = vm ? cell : undefined;
      c += cs;
    }
    cols = Math.max(cols, c);
  });
  if (!cells.length) return '';

  // Lines by their place in the grid: what is set on a cell wins over the style, then the heavier line.
  type Held = { p: number; e: Edge };
  const H = new Map<string, Held>(), V = new Map<string, Held>();
  const put = (m: Map<string, Held>, k: string, p: number, e: Edge | undefined) => { if (e === undefined) return; const was = m.get(k); if (!was || p > was.p || (p === was.p && (e?.w ?? 0) > (was.e?.w ?? 0))) m.set(k, { p, e }); };
  const looks = new Map<Cell, Part>();
  const headRow = (r: number) => isOn(kid(kid(rows[r], 'w:trPr'), 'w:tblHeader'));
  let heads = 0; while (heads < rows.length && headRow(heads)) heads++;
  const repeat = heads > 0;
  for (const x of cells) {
    const last = x.r + x.rs === rows.length, end = x.c + x.cs === cols, parts: string[] = [];
    const bodyRow = x.r - (use.firstRow ? 1 : 0), bodyCol = x.c - (use.firstCol ? 1 : 0);
    if (use.bandV && bodyCol >= 0) parts.push(bodyCol % 2 ? 'band2Vert' : 'band1Vert');
    if (use.bandH && bodyRow >= 0) parts.push(bodyRow % 2 ? 'band2Horz' : 'band1Horz');
    if (use.firstCol && x.c === 0) parts.push('firstCol');
    if (use.lastCol && end) parts.push('lastCol');
    if (use.firstRow && x.r === 0) parts.push('firstRow');
    if (use.lastRow && last) parts.push('lastRow');
    const tcPr = kid(x.el, 'w:tcPr'), direct = readEdges(kid(tcPr, 'w:tcBorders'));
    let look: Part = { ...whole, edges: {} };
    // The table's own lines run round it and between its cells; a part of its style (its first row, a band) has them
    // round that part; a cell's are its own.
    const at = (p: number, e: Part['edges'], of: 'table' | 'row' | 'col' | 'cell') => {
      const side = (s: Side): Edge | undefined => {
        const level = s === 'top' || s === 'bottom', outer = s === 'top' ? x.r === 0 : s === 'bottom' ? last : s === 'left' ? x.c === 0 : end;
        return of === 'cell' || outer || (of === 'row' && level) || (of === 'col' && !level) ? e[s] : e[level ? 'insideH' : 'insideV'];
      };
      for (let c = x.c; c < x.c + x.cs; c++) { put(H, `${x.r} ${c}`, p, side('top')); put(H, `${x.r + x.rs} ${c}`, p, side('bottom')); }
      for (let r = x.r; r < x.r + x.rs; r++) { put(V, `${x.c} ${r}`, p, side('left')); put(V, `${x.c + x.cs} ${r}`, p, side('right')); }
    };
    at(1, { ...whole.edges, ...own }, 'table');
    parts.forEach((k, i) => { const p = when.get(k); if (p) { look = mix(look, p); at(2 + i / 10, p.edges, /Row|Horz/.test(k) ? 'row' : 'col'); } });
    at(3, direct, 'cell');
    x.fill = fillOf(tcPr) ?? look.fill ?? ownFill ?? '';
    x.valign = val(kid(tcPr, 'w:vAlign')) ?? look.valign ?? '';
    const m = margins(kid(tcPr, 'w:tcMar')); if (Object.keys(m).length) x.pad = m;
    looks.set(x, look);
    if (use.firstRow && x.r === 0 && !heads && look.run.bold && x.rs === 1) heads = 1;
  }
  for (const x of cells) { const l = looks.get(x)!; x.html = await o.cell(kids(x.el), { run: l.run, para: l.para, head: x.r < heads }); }

  // How wide it is, and where it stands.
  const px = (n: number) => Math.round(n / 15);
  let grid = kids(kid(t, 'w:tblGrid')).filter((c) => c.nodeName === 'w:gridCol').map((g) => num(g, 'w:w') ?? 0);
  if (grid.length < cols || grid.some((w) => w <= 0) || (grid.length > 1 && grid.every((w) => w <= 100))) {
    grid = Array(cols).fill(0);
    for (const x of cells) { const w = kid(kid(x.el, 'w:tcPr'), 'w:tcW'), n = w?.getAttribute('w:type') === 'dxa' ? num(w, 'w:w') ?? 0 : 0; if (n && x.cs === 1) grid[x.c] = n; }
    if (grid.some((w) => !w)) grid = [];
  }
  const sum = grid.slice(0, cols).reduce((s, w) => s + w, 0), tw = kid(pr, 'w:tblW'), type = tw?.getAttribute('w:type') ?? 'auto', wide = type === 'pct' ? (num(tw, 'w:w') ?? 5000) / 5000 : (type === 'dxa' && num(tw, 'w:w') ? num(tw, 'w:w')! : sum) / 15 / o.room;
  const fit = !grid.length || (type === 'auto' && !tw && !sum) ? 'content' : wide >= 0.96 ? 'page' : 'fixed';
  const scale = sum && fit !== 'content' ? ((fit === 'page' ? 1 : wide) * o.room * 15) / sum : 1;
  const mar = { top: 0, left: 108, right: 108, bottom: 0, ...chain.reduce((m, s) => ({ ...m, ...margins(kid(kid(s.el, 'w:tblPr'), 'w:tblCellMar')) }), {}), ...margins(kid(pr, 'w:tblCellMar')) } as Record<Side, number>;
  // Every cell can have its own; a table here has one for them all, so the most common is kept.
  const pads = new Map<string, number>();
  for (const x of cells) { const k = SIDES.map((e) => x.pad?.[e] ?? mar[e]).join(); pads.set(k, (pads.get(k) ?? 0) + 1); }
  const most = [...pads].sort((x, y) => y[1] - x[1])[0][0].split(',').map(Number);
  SIDES.forEach((e, i) => { mar[e] = most[i]; });
  if (pads.size > 1) o.lost('Different padding in single cells of a table');
  const jc = val(kid(pr, 'w:jc')) ?? '', place = jc === 'center' ? 'center' : jc === 'right' || jc === 'end' ? 'right' : '';
  if (kid(pr, 'w:tblpPr')) o.lost('The exact place of tables that float beside text');

  const line = (e: Edge | undefined) => (e ? `${e.w} ${e.s} ${e.c === '#262420' ? 'ink' : e.c}` : 'none');
  // The plain grid our own downloads write for a table with no style chosen comes back as that.
  const plain = [...H.values(), ...V.values()].every(({ e }) => e?.w === 0.5 && e.s === 'solid' && e.c === '#777777') && H.size > 0 && cells.every((x) => (x.r < heads ? ['#f0f0f0', ''].includes(x.fill) : !x.fill) && !x.valign) && mar.top <= 60 && mar.left === 100;
  const attrs = [plain ? '' : ` data-look="grid" data-pad-y="${px(Math.max(mar.top, mar.bottom))}" data-pad-x="${px(Math.max(mar.left, mar.right))}"`, plain && fit === 'page' ? '' : ` data-fit="${fit}"`, place ? ` data-table-align="${place}"` : '', heads && !repeat ? ' data-repeat-header="false"' : ''].join('');
  const cellTag = (x: Cell) => {
    const tag = x.r < heads ? 'th' : 'td', w = grid.slice(x.c, x.c + x.cs).map((n) => Math.max(8, px(n * scale)));
    const fill = plain ? '' : x.fill || (tag === 'th' ? '#ffffff' : '');
    return `<${tag}${x.cs > 1 ? ` colspan="${x.cs}"` : ''}${x.rs > 1 ? ` rowspan="${x.rs}"` : ''}${w.length === x.cs && fit !== 'content' && !(plain && fit === 'page' && new Set(grid).size === 1) ? ` colwidth="${w.join(',')}"` : ''}${fill ? ` data-bg="${fill}"` : ''}${x.valign === 'center' ? ' data-valign="middle"' : x.valign === 'bottom' ? ' data-valign="bottom"' : ''}${plain ? '' : ` data-bt="${line(H.get(`${x.r} ${x.c}`)?.e)}" data-br="${line(V.get(`${x.c + x.cs} ${x.r}`)?.e)}" data-bb="${line(H.get(`${x.r + x.rs} ${x.c}`)?.e)}" data-bl="${line(V.get(`${x.c} ${x.r}`)?.e)}"`}>${x.html || '<p></p>'}</${tag}>`;
  };
  return `<table${attrs}><tbody>${rows.map((tr, r) => { const hgt = num(kid(kid(tr, 'w:trPr'), 'w:trHeight'), 'w:val'); return `<tr${hgt ? ` data-height="${px(hgt)}"` : ''}>${cells.filter((x) => x.r === r).map(cellTag).join('')}</tr>`; }).join('')}</tbody></table>`;
}
