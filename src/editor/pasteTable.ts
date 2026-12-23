// Tables pasted from a word processor or a spreadsheet: their column widths, merged cells, shading, lines and
// alignment are written the way our own tables keep them (the data- attributes in tableKit.ts), before the editor
// reads them. Fonts and sizes are ours. A table copied from ELT Suite is left as it is.

type Styles = Record<string, string>;
const read = (css: string): Styles => {
  const out: Styles = {};
  for (const part of css.split(';')) { const i = part.indexOf(':'); if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim(); }
  return out;
};
const NAMED: Record<string, string> = { windowtext: '#000000', black: '#000000', white: '#ffffff', window: '#ffffff', red: '#ff0000', yellow: '#ffff00', lime: '#00ff00', green: '#008000', blue: '#0000ff', aqua: '#00ffff', cyan: '#00ffff', fuchsia: '#ff00ff', magenta: '#ff00ff', gray: '#808080', grey: '#808080', silver: '#c0c0c0', navy: '#000080', teal: '#008080', maroon: '#800000', purple: '#800080', olive: '#808000', orange: '#ffa500' };
export function hexOf(v: string | null | undefined): string | null {
  const s = (v ?? '').trim().toLowerCase();
  let m = /#([0-9a-f]{6})\b/.exec(s);
  if (m) return '#' + m[1];
  if ((m = /#([0-9a-f]{3})\b/.exec(s))) return '#' + [...m[1]].map((x) => x + x).join('');
  if ((m = /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?/.exec(s))) return m[4] === '0' ? null : '#' + [1, 2, 3].map((i) => Math.min(255, Number(m![i])).toString(16).padStart(2, '0')).join('');
  for (const w of s.split(/[\s,]+/)) if (NAMED[w]) return NAMED[w];
  return null;
}
const UNIT: Record<string, number> = { px: 1, pt: 96 / 72, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, pc: 16 };
/** A length in px. Shares (%) are of a page 640 px wide. */
function px(v: string | null | undefined): number | null {
  const m = /^(-?[\d.]+)\s*(px|pt|in|cm|mm|pc|%)?$/i.exec((v ?? '').trim());
  if (!m) return null;
  const n = Number(m[1]) * (m[2] === '%' ? 6.4 : UNIT[(m[2] ?? 'px').toLowerCase()]);
  return n > 0 ? n : null;
}
type Side = 'top' | 'right' | 'bottom' | 'left';
const SIDES: [Side, string][] = [['top', 'bt'], ['right', 'br'], ['bottom', 'bb'], ['left', 'bl']];
const ink = (hex: string | null) => (!hex || hex === '#000000' ? 'ink' : hex);
/** One side's line as our tables write it, “none” when it says there is none, null when it says nothing. */
function lineOf(st: Styles, side: Side): string | null {
  const whole = [st.border, st[`border-${side}`]].filter((x) => x !== undefined).pop();
  const style = st[`border-${side}-style`] ?? /\b(solid|dashed|dotted|double|none|hidden|dash\w*|dot\w*|inset|outset|ridge|groove)\b/i.exec(whole ?? '')?.[1] ?? st['border-style']?.split(/\s+/)[0];
  if (whole === undefined && !style) return null;
  if (!style || /none|hidden/i.test(style)) return 'none';
  const w = st[`border-${side}-width`] ?? /(?:^|\s)([\d.]+(?:px|pt|in|cm|mm))/i.exec(whole ?? '')?.[1] ?? st['border-width']?.split(/\s+/)[0] ?? '1px';
  const pt = Math.max(0.5, Math.min(6, Math.round(((px(w) ?? 1) * 72 / 96) * 4) / 4));
  const kind = /double/i.test(style) ? 'double' : /dash/i.test(style) ? 'dashed' : /dot/i.test(style) ? 'dotted' : 'solid';
  return `${pt} ${kind} ${ink(hexOf(st[`border-${side}-color`] ?? whole?.replace(/^[\d.]+\w*/, '') ?? st['border-color']))}`;
}

export function pasteTables(doc: Document, everything: string) {
  if (/data-pm-slice/.test(everything)) return;
  // A spreadsheet keeps its formats in classes: “.xl65 { background: yellow; … }”.
  const classes = new Map<string, Styles>();
  doc.querySelectorAll('style').forEach((s) => { for (const m of (s.textContent ?? '').replace(/<!--|-->|\/\*[\s\S]*?\*\//g, '').matchAll(/\.([\w-]+)\s*\{([^}]*)\}/g)) classes.set(m[1], { ...classes.get(m[1]), ...read(m[2]) }); });
  const stylesOf = (el: Element): Styles => Object.assign({}, ...[...el.classList].map((c) => classes.get(c) ?? {}), read(el.getAttribute('style') ?? ''));
  doc.querySelectorAll('table').forEach((table) => {
    // A table inside another is page layout, not a table of words.
    if (table.hasAttribute('data-lines') || table.querySelector('table')) return;
    [...table.rows].forEach((r) => { if (/^none$/i.test(read(r.getAttribute('style') ?? '').display ?? '')) r.remove(); });
    const rows = [...table.rows];
    if (!rows.length) return;
    type Cell = { el: HTMLTableCellElement; r: number; c: number; rs: number; cs: number; st: Styles };
    const at: Cell[][] = rows.map(() => []), cells: Cell[] = [];
    rows.forEach((row, r) => { let c = 0; for (const el of [...row.cells]) { while (at[r][c]) c++; const x = { el, r, c, rs: Math.min(rows.length - r, Math.max(1, el.rowSpan)), cs: Math.max(1, el.colSpan), st: stylesOf(el) }; cells.push(x); for (let y = r; y < r + x.rs; y++) for (let i = c; i < c + x.cs; i++) at[y][i] ??= x; c += x.cs; } });
    const n = Math.max(...at.map((r) => r.length)), tst = stylesOf(table);

    // Widths: the columns' own, or those of the cells that cover one column each.
    const widths: (number | null)[] = [...table.querySelectorAll('col')].flatMap((c) => Array(Math.max(1, Number(c.getAttribute('span')) || 1)).fill(px(read(c.getAttribute('style') ?? '').width) ?? px(c.getAttribute('width')))).slice(0, n);
    while (widths.length < n) widths.push(null);
    for (const x of cells) if (x.cs === 1 && widths[x.c] === null) widths[x.c] = px(x.st.width) ?? px(x.el.getAttribute('width'));
    const sized = widths.every((w) => w !== null);
    if (sized) for (const x of cells) x.el.setAttribute('colwidth', widths.slice(x.c, x.c + x.cs).map((w) => Math.max(16, Math.round(w!))).join(','));
    const full = /^(9[5-9]|100)(\.\d+)?%$/.test(tst.width ?? table.getAttribute('width') ?? '');
    table.setAttribute('data-fit', full ? 'page' : sized ? 'fixed' : 'content');
    const place = table.getAttribute('align') ?? table.parentElement?.closest('div[align]')?.getAttribute('align') ?? (tst['margin-left'] === 'auto' ? (tst['margin-right'] === 'auto' ? 'center' : 'right') : '');
    if (/^(center|right)$/i.test(place)) table.setAttribute('data-table-align', place.toLowerCase());

    // Lines, by their place between the cells: a line one of two neighbours has is there.
    const H: (string | null)[][] = Array.from({ length: rows.length + 1 }, () => Array(n).fill(null)), V: (string | null)[][] = Array.from({ length: n + 1 }, () => Array(rows.length).fill(null));
    const all = Number(table.getAttribute('border')) > 0 ? '0.75 solid ink' : null;
    const put = (list: (string | null)[], i: number, v: string | null) => { if (v && (!list[i] || list[i] === 'none')) list[i] = v; };
    for (const x of cells) {
      const [t, r, b, l] = SIDES.map(([side]) => lineOf(x.st, side) ?? all);
      for (let c = x.c; c < x.c + x.cs; c++) { put(H[x.r], c, t); put(H[x.r + x.rs], c, b); }
      for (let y = x.r; y < x.r + x.rs; y++) { put(V[x.c], y, l); put(V[x.c + x.cs], y, r); }
    }
    const seen = cells.flatMap((x) => [H[x.r][x.c], V[x.c + x.cs][x.r], H[x.r + x.rs][x.c], V[x.c][x.r]]);
    const lined = seen.some((l) => l && l !== 'none'), even = seen.every((l) => l && l === seen[0]) && /^(0\.5|0\.75|1) solid (ink|#[0-9a-f]{6})$/.test(seen[0]!);
    table.setAttribute('data-look', lined && even ? 'grid' : 'simple');
    if (lined && !even) for (const x of cells) [H[x.r][x.c], V[x.c + x.cs][x.r], H[x.r + x.rs][x.c], V[x.c][x.r]].forEach((l, i) => x.el.setAttribute(`data-${SIDES[i][1]}`, l ?? 'none'));

    // Colours and alignment of each cell.
    const weight = (v?: string) => !!v && (/bold/i.test(v) || Number(v) >= 600);
    const bold = (x: Cell) => { const words = (x.el.textContent ?? '').trim(); if (!words) return true; if (weight(x.st['font-weight'])) return true; let inside = ''; x.el.querySelectorAll<HTMLElement>('b, strong, span').forEach((e) => { if (!e.parentElement?.closest('b, strong') && (e.tagName !== 'SPAN' || weight(read(e.getAttribute('style') ?? '')['font-weight']))) inside += e.textContent; }); return inside.trim() === words; };
    for (const x of cells) {
      const bg = hexOf(x.st['background-color'] ?? x.st.background ?? x.el.getAttribute('bgcolor')), p = x.el.querySelector('p, div'), pst = p ? stylesOf(p) : {};
      if (bg && bg !== '#ffffff') x.el.setAttribute('data-bg', bg);
      const only = [...x.el.querySelectorAll<HTMLElement>('span, font')].find((e) => (e.textContent ?? '').trim() === (x.el.textContent ?? '').trim());
      const colour = hexOf(only ? read(only.getAttribute('style') ?? '').color ?? only.getAttribute('color') : null) ?? hexOf(x.st.color);
      if (colour && colour !== '#000000' && (x.el.textContent ?? '').trim() && !(colour === '#ffffff' && !bg)) x.el.setAttribute('data-ink', colour);
      const align = (x.st['text-align'] ?? x.el.getAttribute('align') ?? pst['text-align'] ?? p?.getAttribute('align') ?? '').toLowerCase();
      if (align === 'center' || align === 'right') x.el.setAttribute('data-align', align);
      const v = (x.st['vertical-align'] ?? x.el.getAttribute('valign') ?? '').toLowerCase();
      if (v === 'middle' || v === 'center') x.el.setAttribute('data-valign', 'middle');
    }
    rows.forEach((r) => { const h = px(read(r.getAttribute('style') ?? '').height) ?? px(r.getAttribute('height')); if (h && h >= 40) r.setAttribute('data-height', String(Math.round(h))); });

    // The heading row: marked as one, or in bold all the way across.
    const top = cells.filter((x) => x.r === 0), words = top.filter((x) => (x.el.textContent ?? '').trim()).length;
    const heads = table.tHead?.rows.length || (rows.length > 1 && words > 0 && words === top.length && top.every(bold) ? 1 : 0);
    if (heads < rows.length) for (const x of cells) if (x.r < heads && x.el.tagName === 'TD') {
      const th = doc.createElement('th');
      for (const a of [...x.el.attributes]) th.setAttribute(a.name, a.value);
      while (x.el.firstChild) th.appendChild(x.el.firstChild);
      x.el.replaceWith(th); x.el = th;
    }
    for (const el of [table, ...table.querySelectorAll('tr, td, th')]) { el.removeAttribute('style'); el.removeAttribute('width'); }
  });
}
