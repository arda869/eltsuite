import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { aboutOf, type Block, type Board, type Reading } from '../../functions/surveys/board.js';
import { choicesOf } from '../../functions/surveys/model.js';
import { esc, houseBand, houseFoot, sheetCss } from '../lib/worksheetHtml';
import { BlockIn } from './Blocks';
import { lookNow } from './charts';
import charts from './charts.css?inline';

// A dashboard on paper, in the house style (CLAUDE.md, How printed worksheets look): the header band, one accent, the footer
// with its page number. Its rows stay whole: a row that doesn't fit starts the next page. Text wraps as on the screen, and
// every bar has its number, so a black and white copy says the same.

const css = (accent: string) => `
.band-over { margin: 0 0 1mm; font: 800 7pt/1.2 Karla, sans-serif; letter-spacing: .14em; text-transform: uppercase; color: var(--accent-ink); }
.sheet-body { flex: 1; min-height: 0; overflow: hidden; margin: 7mm var(--side) 0; display: flex; flex-direction: column; gap: 5mm; } .sheet-body > * { flex: none; } .page.later > .sheet-body { margin-top: 12mm; }
.d-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5mm; break-inside: avoid; }
.d-row > div { min-width: 0; grid-column: span var(--w); } .d-row > .is-chart { padding-top: 2.4mm; border-top: .5pt solid #d6d3cd; }
.dsh-head { margin: 0 0 2.4mm; } .dsh-head h3 { margin: 0; font: 600 10.6pt/1.35 Fraunces, serif; color: #262420; } .dsh-head small { font: 500 7.4pt/1.4 Karla, sans-serif; color: #66615b; }
.dsh-big { margin: 0; font: 800 9.6pt/1.3 Karla, sans-serif; letter-spacing: .06em; text-transform: uppercase; color: ${accent}; border-bottom: .8pt solid ${accent}; padding-bottom: 1mm; } .dsh-text { margin: 0; font: 400 10.2pt/1.5 Fraunces, serif; white-space: pre-line; }
.d-say { margin: 0; font: 500 8pt/1.5 Karla, sans-serif; color: #66615b; }
.svd { --svd: ${accent}; --svd-high: 30mm; font-size: 8.6pt; } .svd-words li, .svd-said li { font-size: 9.6pt; } .svd-themes details { display: none; } .svd-themes .svd-row { font-size: 9.2pt; } .svd-rest { font-size: 7.4pt; } .svd-big b { font-size: 22pt; line-height: 26pt; } .svd-note, .svd-hush, .svd-key { font-size: 7.8pt; } .svd-foot, .svd-ends, .svd-col b, .svd-table thead th { font-size: 7.4pt; }
.svd .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } .svd-scroll { overflow: visible; } .svd-table { table-layout: fixed; } .svd-table :is(th, td) { padding: 1.4mm 1mm; overflow-wrap: anywhere; } .svd-table :is(th, td):first-child { width: 28%; padding-left: 0; }
.svd li { break-inside: avoid; }
.svd-by button { display: none; } .svd-words li small { font: 500 7.4pt/1.5 Karla, sans-serif; } .svd-words { display: block; } .svd-words li { margin-bottom: 2mm; } [style*='--w:4'] .svd-words { columns: 2; column-gap: 8mm; }
`;
const script = `(function () {
  var pages = document.getElementById('pages'), html = function (id) { return document.getElementById(id).innerHTML; }, done = false;
  function page(first) { var p = document.createElement('div'); p.className = 'page' + (first ? '' : ' later'); p.innerHTML = (first ? html('band') : '') + '<div class="body sheet-body"></div>' + html('foot'); pages.appendChild(p); return p.querySelector('.body'); }
  function over(b) { return b.scrollHeight > b.clientHeight + 1; }
  // Written answers that don't fit go on over the page, when at least a few stay here.
  function split(row, body, least) {
    var lists = row.querySelectorAll('.svd-words'), list = lists[lists.length - 1];
    if (!list || list.children.length <= least) return null;
    var rest = row.cloneNode(true), to = rest.querySelectorAll('.svd-words'); to = to[to.length - 1]; to.innerHTML = '';
    while (over(body) && list.children.length > least) to.insertBefore(list.lastElementChild, to.firstChild);
    if (over(body)) { while (to.firstChild) list.appendChild(to.firstChild); return null; }
    return rest;
  }
  function go() {
    if (done) return; done = true;
    var body = page(true), rows = [].slice.call(document.getElementById('rows').content.children).map(function (n) { return document.importNode(n, true); });
    while (rows.length) {
      var row = rows.shift(); body.appendChild(row);
      if (!over(body)) continue;
      var before = row.previousElementSibling, head = before && before.matches('.is-head') ? before : null, first = body.children.length === (head ? 2 : 1), rest = split(row, body, first ? 1 : 6);
      if (rest) rows.unshift(rest);
      // A row that doesn't fit starts the next page, with its heading.
      else if (!first) { row.remove(); rows.unshift(row); if (head) { head.remove(); rows.unshift(head); } }
      else { row.style.zoom = Math.max(.4, body.clientHeight / body.scrollHeight - .01); if (!rows.length) break; }
      body = page(false);
    }
    var all = pages.querySelectorAll('.page'); [].forEach.call(all, function (p, i) { p.querySelector('.pn').textContent = (i + 1) + ' / ' + all.length; });
    document.getElementById('status').textContent = all.length + (all.length === 1 ? ' page' : ' pages'); window.__laidOut = true;
    if (window.__autoPrint) setTimeout(function () { window.print(); }, 120);
  }
  Promise.all(['400 10pt Fraunces', '600 10pt Fraunces', '500 10pt Karla', '700 10pt Karla', '800 10pt Karla'].map(function (f) { return document.fonts.load(f, 'a’'); })).then(function () { return document.fonts.ready; }).then(go, go);
  setTimeout(go, 4000);
})();`;

/** Blocks beside each other as on the screen, a row at a time. */
function rowsOf(blocks: Block[]) { const rows: Block[][] = []; let left = 0; for (const b of blocks) { if (b.w > left) { rows.push([]); left = 4; } rows.at(-1)!.push(b); left -= b.w; } return rows; }

/** Nothing on paper scrolls: a table with many columns has the whole width, however wide its block is on the screen. */
function roomFor(b: Block, reading: Reading): Block {
  const about = aboutOf(reading.form, b);
  if (b.kind === 'text' || !about || about.type === 'count') return b;
  const parts = reading.groups.length, columns = about.type === 'grid' ? (b.show === 'table' && parts < 2 ? choicesOf(about.q!).length : 0) : lookNow(about.type, b.show, reading, parts) === 'table' ? parts : 0;
  return columns > 3 ? { ...b, w: 4 } : b;
}
export function dashboardSheet({ title, board, reading, colour, say, filtered }: { title: string; board: Board; reading: Reading; colour: string; say: string[]; filtered: boolean }) {
  const look = { accent: colour, origin: location.origin, header: false, key: false, columns: 1 as const, paper: 'A4' as const, className: '', level: '' };
  const rows = rowsOf(board.blocks.filter((b) => (b.kind === 'text' ? b.text.trim() : aboutOf(reading.form, b))).map((b) => roomFor(b, reading))), told = [...(filtered ? ['Some of the answers only: the dashboard was filtered.'] : []), ...say];
  const draw = (b: Block) => `<div class="is-${b.kind}" style="--w:${b.w}">${renderToStaticMarkup(createElement(BlockIn, { b, reading, colour, most: 40 }))}</div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)} · Dashboard</title><style>${sheetCss(look)}${charts}${css(colour)}</style></head><body>
<div class="toolbar"><span id="status">Laying out the pages…</span><button onclick="window.print()">Print or save as PDF</button></div><div id="pages"></div>
<template id="band">${houseBand(title, reading.compare === 'rounds' ? `Survey results · ${reading.groups.length} rounds` : `Survey results · ${reading.n} ${reading.n === 1 ? 'person' : 'people'}`, look)}</template><template id="foot">${houseFoot(`${title} · Survey results`)}</template>
<template id="rows">${told.map((t) => `<p class="d-say">${esc(t)}</p>`).join('')}${rows.map((r) => `<div class="d-row${r.length === 1 && r[0].kind === 'text' && r[0].big ? ' is-head' : ''}">${r.map(draw).join('')}</div>`).join('')}</template>
<script>${script}</script></body></html>`;
}
