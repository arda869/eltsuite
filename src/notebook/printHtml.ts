import type { JSONContent } from '@tiptap/core';
import { blockPieces } from '../collab/export';
import { esc, sheetParts } from '../lib/worksheetHtml';
import { arrowHead, boxOf, inkPath } from './ink';
import { pictureData } from './media';
import { fileKindName } from '../lib/fileStore';
import { hasWords, type ReadPage } from './read';
import { firstLine } from './rows';
import { inkColour } from './tools';
import type { InkItem, ShapeItem } from './pageDoc';
import css from './notebook.css?inline';

// Notebook pages on paper. Each keeps its places, as they are on the page: the words, the pictures and what is
// drawn over them stay together, made smaller as one until they fit across. A page longer than a sheet goes on
// to the next, between two notes where it can, else between two rows. The header band, the footer and the paper
// are the worksheet's own (lib/worksheetHtml.ts).

export type PrintPage = { id: string; title: string; section: string; at: number; read: ReadPage };
export type PrintLook = { classId: string; className: string; level: string; accent: string; cover: string; name: boolean; lines: boolean; mono: boolean; wide: boolean; origin: string };

const svg = (b: { x: number; y: number; w: number; h: number }, inside: string, marks = false) =>
  `<svg class="nbp-i cnb-ink${marks ? ' is-marks' : ''}" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" aria-hidden="true">${inside}</svg>`;
const ink = (i: InkItem) => svg(boxOf(i), `<path transform="translate(${i.x} ${i.y})" d="${inkPath(i.p, i.s, i.m)}" style="fill:${inkColour(i.c)}"/>`, i.m);
function shape(s: ShapeItem) {
  const b = boxOf(s), look = `style="fill:none;stroke:${inkColour(s.c)};stroke-width:${s.s};stroke-linecap:round;stroke-linejoin:round"`, wide = { x: b.x - 16, y: b.y - 16, w: b.w + 32, h: b.h + 32 };
  return svg(wide, s.f === 'rect' ? `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="4" ${look}/>`
    : s.f === 'ellipse' ? `<ellipse cx="${b.x + b.w / 2}" cy="${b.y + b.h / 2}" rx="${b.w / 2}" ry="${b.h / 2}" ${look}/>`
    : `<path d="M${s.x} ${s.y}L${s.x + s.w} ${s.y + s.h}${s.f === 'arrow' ? arrowHead(s) : ''}" ${look}/>`);
}
async function noteHtml(classId: string, note: JSONContent) {
  const pieces = await blockPieces(note, classId);
  return (note.content ?? []).map((n, i) => (n.attrs?.nbTag ? pieces[i].replace(/^<(\w+)/, `<$1 data-cnb-tag="${esc(String(n.attrs.nbTag))}"`) : pieces[i])).join('');
}

async function source(p: PrintPage, o: PrintLook) {
  const { items, look, notes } = p.read;
  const inside = await Promise.all(items.map(async (i) => {
    if (i.k === 'ink') return ink(i);
    if (i.k === 'shape') return shape(i);
    if (i.k === 'pic') {
      const src = await pictureData(o.classId, i.src).catch(() => '');
      return src ? `<div class="nbp-i cnb-pic" style="left:${i.x}px;top:${i.y}px;width:${i.w}px;height:${i.h}px"><img src="${esc(src)}" alt="${esc(i.alt ?? '')}">${i.credit ? `<span class="cnb-credit">${esc(i.credit)}</span>` : ''}</div>` : '';
    }
    if (i.k === 'file') return `<div class="nbp-i cnb-pic cnb-file" style="left:${i.x}px;top:${i.y}px;width:${i.w}px;height:${i.h}px"><span class="cnb-file-name"><b>${esc(i.name)}</b><small>${esc(fileKindName(i.name))} · in your class notebook</small></span></div>`;
    return hasWords(notes[i.id]) ? `<div class="nbp-i cnb-note" style="left:${i.x}px;top:${i.y}px;width:${i.w}px"><div class="cnb-text cd-text">${await noteHtml(o.classId, notes[i.id])}</div></div>` : '';
  }));
  const lined = o.lines && look.lines, colour = o.lines && !o.mono && /^#[0-9a-f]{6}$/i.test(look.colour ?? '') ? look.colour! : '';
  // The rows keep their height even when the lines don't print, so nothing moves from what is drawn on it.
  return `<div class="nbp-src" data-colour="${colour}"><div class="cnb"><div class="cnb-sheet${look.lines ? ` is-lined is-${look.lines}` : ''}">${lined ? `<div class="cnb-rules" style="top:${firstLine(0)}px"></div>` : ''}${inside.join('')}</div></div></div>`;
}

const EXTRA = `
.cnb.cnb { display: block; overflow: visible; border: 0; border-radius: 0; background: none; --paper: #fff; --hair: #d6d3cd; --hair-strong: #a9a49d; --surface: #f7f6f3; --sans: Karla, sans-serif; --serif: Fraunces, serif; --c: var(--accent); font: 16px/1.5 Karla, sans-serif; }
.nbp-src { position: absolute; left: 0; top: 0; visibility: hidden; }
.cnb .cnb-sheet { background: none; }
.nbp-i { position: absolute; } .nbp-src p { margin: 0; }
.cnb-ink.nbp-i { inset: auto; overflow: visible; }
.cnb .cnb-credit { opacity: 1; font: 9px/1.4 Karla, sans-serif; }
.cnb .cnb-text ul, .cnb .cnb-text ol { margin: 0; } .cnb .cnb-text .doc-check { display: flex; gap: 8px; } .cnb .cnb-text ul:has(> .doc-check) { padding-left: 0; }
.cnb .cnb-text a { color: inherit; } .cnb .cnb-text :is(h1, h2, h3) { font-weight: 600; letter-spacing: normal; }
.nbp-body { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 5mm var(--side) 0; }
.later > .nbp-body { padding-top: var(--side); }
.nbp-date { flex: none; margin: 0 0 3mm; font: 500 7.6pt/1.3 Karla, sans-serif; color: var(--muted, #66615b); }
/* Of a piece: the printer never moves what is in it on to the next sheet by itself. */
.nbp-win { flex: 1; min-height: 0; position: relative; overflow: hidden; contain: size layout paint; break-inside: avoid; }
.nbp-win.has-colour { border-radius: 2mm; }
.nbp-win > .cnb { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.nbp-none { font: 9pt/1.5 Karla, sans-serif; color: #66615b; }
html.nbp-mono .cnb { --cnb-ink: #1d1b18; --cnb-blue: #1d1b18; --cnb-plum: #1d1b18; --cnb-amber: #1d1b18; --cnb-rose: #1d1b18; --cnb-grey: #77726c; --cnb-yellow: #dcd9d3; --cnb-sky: #dcd9d3; --cnb-pink: #dcd9d3; --cnb-mint: #dcd9d3; }
html.nbp-mono .nbp-win img { filter: grayscale(1); }`;

// Runs in the page that prints, where the words are measured as they will be printed.
const LAYOUT = `
(function () {
  var ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios || (/AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/.test(ua))) document.documentElement.className += ' wk';
  if (!window.CSS || !CSS.supports('page', 'land')) document.documentElement.className += ' noland';
  var root = document.getElementById('pages'), done = false;
  function all(el, s) { return Array.prototype.slice.call(el.querySelectorAll(s)); }
  // A note's rows, and the things in it that are never cut.
  function rowsOf(note, y) {
    var out = [];
    all(note, 'p, h1, h2, h3, h4, tr, img, svg, .doc-worksheet').forEach(function (el) {
      if (el.parentElement.closest('tr, .doc-worksheet, svg')) return;
      var rects;
      if (/^(P|H[1-4])$/.test(el.tagName)) { var r = document.createRange(); r.selectNodeContents(el); rects = Array.prototype.slice.call(r.getClientRects()); }
      else rects = [el.getBoundingClientRect()];
      rects.forEach(function (b) { if (b.height) out.push({ top: b.top - y, bottom: b.bottom - y }); });
    });
    return out;
  }
  // The lowest place on the sheet that nothing in the list goes across.
  function clear(list, from, limit) {
    var best = 0;
    list.forEach(function (i) {
      [i.top - 2, i.bottom + 2].forEach(function (c) {
        if (c > from + 1 && c <= limit && c > best && !list.some(function (o) { return o.top < c - .5 && o.bottom > c + .5; })) best = c;
      });
    });
    return best;
  }
  function layout() {
    root.innerHTML = '';
    all(document, '.nbp-src').forEach(function (src, n) {
      var sheet = src.querySelector('.cnb-sheet'), o = sheet.getBoundingClientRect();
      var items = all(src, '.nbp-i').map(function (el) { var b = el.getBoundingClientRect(); return { el: el, top: b.top - o.top, bottom: b.bottom - o.top, left: b.left - o.left, right: b.right - o.left, note: el.classList.contains('cnb-note'), pic: el.classList.contains('cnb-pic') }; });
      var left = Math.max(0, Math.min.apply(null, items.map(function (i) { return i.left; })) - 4), right = Math.max.apply(null, items.map(function (i) { return i.right; })) + 4;
      var end = Math.max.apply(null, items.map(function (i) { return i.bottom; })), from = items.length ? Math.min.apply(null, items.map(function (i) { return i.top; })) - 6 : 0;
      var ruled = !!src.querySelector('.cnb-rules'), first = true, set = document.getElementById('pages').children.length;
      do {
        var page = document.createElement('div');
        page.className = 'page' + (WIDE ? ' land' : '') + (first ? '' : ' later');
        page.innerHTML = (first ? document.getElementById('nbp-band-' + n).innerHTML : '') + '<div class="nbp-body">' + (first ? '<p class="nbp-date"></p>' : '') + '<div class="nbp-win"></div></div>' + document.getElementById('nbp-foot-' + n).innerHTML;
        if (first) page.querySelector('.nbp-date').textContent = DATES[n];
        root.appendChild(page);
        var win = page.querySelector('.nbp-win');
        if (!items.length) { win.innerHTML = '<p class="nbp-none">Nothing on this page yet.</p>'; break; }
        // Never larger than 10pt words, and as small as the widest thing needs.
        var k = Math.min(.85, win.clientWidth / (right - left)), room = win.clientHeight / k, limit = from + room, to = end, split = false;
        if (end > limit + 1) {
          var left_ = items.filter(function (i) { return i.bottom > from; });
          var solid = left_.filter(function (i) { return i.note || i.pic; });
          to = clear(left_, from, limit);
          if (to < from + room * .5) to = Math.max(to, clear(solid, from, limit));
          if (to < from + room * .5) {
            var rows = [];
            solid.forEach(function (i) { if (i.pic) rows.push(i); else rows = rows.concat(rowsOf(i.el, o.top)); });
            to = Math.max(to, clear(rows, from, limit)); 
          }
          if (!to) to = limit;
          split = left_.some(function (i) { return i.top < to - .5 && i.bottom > to + .5; });
        }
        var copy = src.querySelector('.cnb').cloneNode(true), at = all(copy, '.nbp-i');
        items.forEach(function (i, x) {
          if (i.bottom <= from || i.top >= to) at[x].remove();
          // Only the words on this sheet can be found and copied in a PDF.
          else if (i.note && (i.top < from || i.bottom > to)) {
            var was = all(i.el, 'p, h1, h2, h3, h4, tr'), now = all(at[x], 'p, h1, h2, h3, h4, tr');
            was.forEach(function (el, y) { var b = el.getBoundingClientRect(); if (b.bottom - o.top <= from + 1 || b.top - o.top >= to - 1) now[y].style.visibility = 'hidden'; });
          }
        });
        copy.style.transform = 'scale(' + k + ') translate(' + -left + 'px,' + -from + 'px)';
        var rules = copy.querySelector('.cnb-rules');
        if (rules) { rules.style.left = left + 'px'; rules.style.width = win.clientWidth / k + 'px'; rules.style.height = (split ? to : limit) - parseFloat(rules.style.top) + 'px'; }
        if (split) { win.style.flex = 'none'; win.style.height = (to - from) * k + 'px'; }
        if (src.dataset.colour) { win.style.background = src.dataset.colour; win.className += ' has-colour'; }
        win.appendChild(copy);
        // What comes next starts at the top of its sheet; a page with lines keeps to them.
        var next = items.filter(function (i) { return i.bottom > to; }).map(function (i) { return Math.max(to, i.top - 6); });
        from = Math.max(to, next.length ? Math.min.apply(null, next) : to);
        first = false;
      } while (from < end - 1);
      var mine = Array.prototype.slice.call(root.children, set);
      mine.forEach(function (p, i) { p.querySelector('.pn').textContent = (i + 1) + ' / ' + mine.length; });
    });
    document.getElementById('status').textContent = root.children.length + (root.children.length === 1 ? ' page' : ' pages');
    window.__laidOut = true;
    if (window.__autoPrint) setTimeout(function () { window.print(); }, 120);
  }
  function go() {
    if (done) return; done = true;
    Promise.all(all(document, 'img').map(function (i) { return i.decode ? i.decode().catch(function () {}) : null; })).then(function () { return document.fonts.ready; }).then(layout, layout);
  }
  Promise.all(['400 16px Karla', '700 16px Karla', '800 16px Karla', 'italic 400 16px Karla', '600 16px Fraunces', '400 16px Fraunces'].map(function (f) { return document.fonts.load(f); })).then(go, go);
  setTimeout(go, 4000);
})();`;

const dated = (at: number) => new Date(at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export async function notebookHtml(list: PrintPage[], o: PrintLook) {
  const parts = list.map((p) => sheetParts(p.title || 'Untitled page', [], { header: o.name, key: false, accent: o.accent, mono: o.mono, className: [o.className, p.section].filter(Boolean).join(' · '), level: o.level, cover: o.cover, origin: o.origin }));
  // The band says whose class it is; the footer, which section too.
  const bands = list.map((p) => sheetParts(p.title || 'Untitled page', [], { header: o.name, key: false, accent: o.accent, mono: o.mono, className: o.className, level: o.level, cover: o.cover, origin: o.origin }).band);
  const sources = await Promise.all(list.map((p) => source(p, o)));
  return `<!doctype html><html lang="en"${o.mono ? ' class="nbp-mono"' : ''}><head><meta charset="utf-8"><title>${esc(list.length === 1 ? list[0].title || 'Untitled page' : `${o.className} · Class notebook`)}</title>
<style>${css}</style><style>${parts[0]?.css ?? ''}${EXTRA}</style></head><body>
<div class="toolbar"><span id="status">Laying out the pages…</span><button onclick="window.print()">Print or save as PDF</button></div>
<div id="pages"></div>
<div style="position:absolute;left:0;top:0;width:0;height:0;overflow:hidden">${sources.join('')}</div>
${parts.map((p, n) => `<template id="nbp-band-${n}">${bands[n]}</template><template id="nbp-foot-${n}">${p.foot}</template>`).join('')}
<script>var WIDE = ${o.wide}, DATES = ${JSON.stringify(list.map((p) => dated(p.at)))};${LAYOUT}</script></body></html>`;
}
