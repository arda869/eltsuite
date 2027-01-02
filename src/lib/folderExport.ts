import { lessonSpace } from './media';
import { plural } from './count';
import { inWords } from '../../functions/emoji/teaching.js';
import type { ToolKind } from '../tools/model';
import { emojiHtml } from '../emoji/pictures';
import { allTabsJSON } from '../collab/tabs';
import { layoutOf } from '../collab/runningStore';
import { footerDistance, headerDistance, idsAt, NO_IDS, startOf, type RunIds } from '../collab/running';
import * as Y from 'yjs';
import { yXmlFragmentToProsemirrorJSON } from 'y-prosemirror';
import type { JSONContent } from '@tiptap/react';
import { collection, getDocs, orderBy, query, getDoc, doc } from 'firebase/firestore';
import { db } from './firebase';
import type { SharedDoc } from './sharedDocs';
import type { ClassLesson } from './classFiles';
import type { ExportTask } from './textformat';
import { readState } from '../collab/provider';
import { brandMark, credit, type Brand } from './brand';
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
import { miniLabels } from '../minigames/model';
import { configOf, plainOf, type Card, type FlashConfig } from './flash';
import { piecesText, reference, type CiteStyle } from './cite';
import type { ReadSource } from '../pd/PdReading';
import { theme, type ThemeKey } from './themes';
import { plainColours } from './pdfMake';
import { pageMetrics, type Layout } from '../collab/documentLayout';
import { documentTableCss } from './tableModel';
import { paginate } from '../collab/pagination';
import { layerOf } from '../collab/objects/place';
import { pageList } from '../collab/refs';
import { fillPages, hasHoles, pageNumber } from '../collab/word/pageNumbers';
import { LINE_GAP, markPicture, numberLines, pageCanvas, pageSvg, readBorder, readLines, readWatermark, textLinesIn, writeHyphens } from '../collab/word/pageExtrasCore';
import { mapFlow } from '../collab/pageFlowDom';

// Everything in a folder, downloaded in one go: each kind of file in the form people use
// outside the app, with the brand on it.
//   Collab document → Word and PDF · Slides → PowerPoint · Flashcards → Excel
//   PD reading → Word · PDF → the PDF · Lesson → Word worksheet

export type OutFile = { name: string; data: Uint8Array };
const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'File';
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

async function yDoc(key: string) {
  const s = await readState(key);
  const d = new Y.Doc();
  if (s) Y.applyUpdate(d, s);
  return d;
}

// A collab document's text, as the editor keeps it.
// The hidden text that makes a PDF searchable lives in pdfText.ts, shared by every PDF export.
export { textLayerWords, drawTextLayer } from './pdfText';
import { textLayerWords, drawTextLayer } from './pdfText';

// A PDF of a document: its text laid out on A4 pages, with the brand at the top.
export async function htmlToPdf(bodyHtml: string, brand: Brand | null, layout?: Layout, title = '', about: { author?: string; space?: string; /** who made it, in small print at the end: never on a document written in Collab */ credit?: boolean; /** Told before each page is drawn; it can stop the work by throwing. */ at?: (page: number, of: number) => void } = {}): Promise<Uint8Array> {
  const [{ jsPDF }, h2c] = await Promise.all([import('jspdf'), import('html2canvas')]);
  const host = document.createElement('div');
  const metrics = layout ? pageMetrics(layout) : null;
  // On the page but clipped away, so the picture of it is not blank and nobody sees it.
  host.style.cssText = 'position:fixed;left:0;top:0;width:595px;background:#fff;color:#111;font:11pt/1.5 Arial,sans-serif;padding:0;z-index:-1;clip-path:inset(0 0 100% 0);pointer-events:none';
  if (metrics) host.style.width = `${metrics.w - metrics.m.left - metrics.m.right}px`;
  const pageColour = layout?.pageColour && /^#[0-9a-f]{6}$/i.test(layout.pageColour) ? layout.pageColour : '';
  // With a watermark or a border the text is drawn on a page that already has them (word/pageExtras).
  const backed = !!layout && !!(readWatermark(layout.watermark) || readBorder(layout.pageBorder));
  if (pageColour) host.style.background = pageColour;
  if (backed) host.style.background = 'transparent';
  if (layout?.language) host.lang = layout.language;
  const worksheetStyle = bodyHtml.includes('class="doc-worksheet"')
    ? '@scope (.doc-export) {' + (await import('./worksheetHtml')).sheetCss({header:false,key:false}) + '}' : '';
  host.innerHTML = `<style>${worksheetStyle}.pdfx h1{font-size:20pt;margin:0 0 18px;text-align:center}.pdfx h2{font-size:15pt;margin:18px 0 6px}.pdfx h3{font-size:13pt;margin:14px 0 6px}.pdfx p{margin:0 0 10px}.pdfx ul,.pdfx ol{margin:0 0 10px;padding-left:28px}.pdfx table{border-collapse:collapse;width:100%;margin:10px 0}.pdfx td,.pdfx th{border:.5pt solid #666;padding:5px 7px;vertical-align:top;text-align:left}.pdfx img,.pdfx svg{max-width:100%;height:auto}.pdfx{overflow-wrap:anywhere}.pdfx table{table-layout:fixed}.pdfx :is(td,th) p{margin:0}${documentTableCss('.pdfx table')}.doc-worksheet .paper-card{border:1px dashed #777;padding:8px;margin:6px 0}.pdfx .brand{display:flex;justify-content:flex-end;margin:0 0 18px}.pdfx .brand img{height:30px}.pdfx .foot{margin-top:28px;color:#8a847d;font-size:9pt;text-align:center}</style><div class="pdfx" style="padding:0 4px">${brand ? `<div class="brand"><img src="${brand.dataUrl}" alt=""></div>` : ''}${emojiHtml(bodyHtml)}${about.credit ? `<p class="foot">${esc(credit().by)}<br><span style="font-size:8pt">${esc(credit().note)}</span></p>` : ''}</div>`;
  host.dataset.pdfhost = '';
  document.body.append(host);
  // Its headers and footers, drawn off to one side: measured first, then copied onto each page.
  const heads = document.createElement('div');
  heads.dataset.pdfhost = '';
  try {
    const runs = layout ? await headsFor(layout, brand, title, about, heads, host) : null;
    await Promise.all([...host.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((r) => ((i.onload = r), (i.onerror = r))))));
    await document.fonts.ready;
    if (host.querySelector('.eq')) await (await import('../collab/math/equationCss')).equationPictures(host);
    if (layout?.hyphenate) writeHyphens(host);
    // A section on its side: as wide as a turned page, on pages of its own.
    const wide = metrics ? metrics.h - metrics.m.left - metrics.m.right : 0;
    if (layout && (layout.columns ?? 1) === 1) turnSections(host, layout.orientation, wide);
    // A picture of the text, cut into A4 pages between blocks so no line is split.
    const scale = 2;
    const pageW = metrics ? metrics.w * .75 : 595.28, pageH = metrics ? metrics.h * .75 : 841.89, m = metrics ? metrics.margin * .75 : 50;
    // Each side's margin, in pt.
    const mt = metrics ? metrics.m.top * .75 : m, mb = metrics ? metrics.m.bottom * .75 : m, ml = metrics ? metrics.m.left * .75 : m, mr = metrics ? metrics.m.right * .75 : m;
    const k = (pageW - ml - mr) / host.offsetWidth; // pt per CSS pixel
    const room = (pageH - mt - mb) / k; // CSS pixels a page holds
    // Which section each page starts in, for its header and footer.
    const ids: RunIds[] = [idsAt(host.querySelector('.doc-export > :not(style)')?.closest('section') ? host.querySelector('.doc-export > section') : null)];
    const turned: boolean[] = [!!host.querySelector('.doc-export > :not(style)')?.closest('[data-turned]')];
    const roomOf = (page: number) => runs?.room(page, ids[page] ?? ids[ids.length - 1], !!turned[page]) ?? { top: mt / k, bottom: mb / k };
    const holds = (page: number) => (metrics ? (turned[page] ? metrics.w : metrics.h) - roomOf(page).top - roomOf(page).bottom : room);
    const top = host.getBoundingClientRect().top;
    let total = host.offsetHeight;
    const things = host.querySelector('[data-place]') ? await import('../collab/word/things') : null;
    let free: import('../collab/word/things').PageThing[] = [];
    // Each page shows the flow from `from` to `to`, below a table's heading rows when it goes on.
    let pages: { from: number; to: number; repeat: { top: number; height: number } | null }[] = [];
    const cutPages = () => { pages = []; total = host.offsetHeight; if ((layout?.columns ?? 1) > 1) {
      // Text in columns: cut between blocks, as it always has.
      const ends = [...host.querySelectorAll('.pdfx > *, .doc-export > *, .doc-worksheet > *, .pdfx li, .pdfx tr')].map((e) => e.getBoundingClientRect().bottom - top).sort((a, b) => a - b);
      const forced = [...host.querySelectorAll('[data-doc-page-break], section[data-new-page]')].map((e) => e.getBoundingClientRect().top - top).filter((n) => n > 1).sort((a, b) => a - b);
      const cuts: number[] = [0];
      while (total - cuts[cuts.length - 1] > holds(cuts.length - 1) || forced.some((n) => n > cuts[cuts.length - 1] + 1 && n < total - 1)) {
        const from = cuts[cuts.length - 1], room = holds(cuts.length - 1);
        const nextForced = forced.find((n) => n > from + 1);
        const fit = ends.filter((e) => e > from + 40 && e <= from + room);
        cuts.push(nextForced && nextForced <= from + room ? nextForced : fit.length ? fit[fit.length - 1] : Math.min(total, from + room));
      }
      cuts.push(total);
      for (let i = 0; i < cuts.length - 1; i++) pages.push({ from: cuts[i], to: cuts[i + 1], repeat: null });
    } else {
      // The same page breaks as the editor's Pages view (collab/pagination.ts): keep with next,
      // keep lines together, widow and orphan control, page break before, and a table's heading
      // rows again at the top of each page it goes on to.
      const pdfx = host.querySelector<HTMLElement>('.pdfx')!;
      const blocks = ([...pdfx.children] as HTMLElement[]).flatMap((c) => (c.tagName === 'STYLE' ? [] : c.classList.contains('doc-export') ? ([...c.children] as HTMLElement[]).filter((x) => x.tagName !== 'STYLE') : [c]));
      const flowMap = () => mapFlow(blocks, (r) => ({ top: r.top - top, bottom: r.bottom - top }), { lines: true, rows: true });
      const cut = (map: ReturnType<typeof mapFlow>) => paginate(map.total, (page, gap) => { if (page) { const el = gap >= 0 ? map.targets[gap].el : null; ids[page] = el ? idsAt(el) : ids[page - 1]; turned[page] = el ? isTurned(el) : turned[page - 1]; } return holds(page); }, map.gaps);
      // Things that stand free on the page, with the words round them, as on screen (collab/objects).
      const root = host.querySelector<HTMLElement>('.doc-export'), left = host.getBoundingClientRect().left;
      if (metrics && root && things) {
        free = things.thingsOnPaper(root, () => blocks, (r) => ({ top: r.top - top, bottom: r.bottom - top, left: r.left - left, right: r.right - left }), () => {
          const sheet = (page: number, from: number, lift: number) => ({ from, top: roomOf(page).top + lift, room: holds(page) - lift });
          return [sheet(0, 0, 0), ...cut(flowMap()).map((c, i) => sheet(i + 1, c.start, c.repeat?.height ?? 0))];
        }, { paged: true, w: metrics.w, h: metrics.h, left: metrics.m.left, width: host.offsetWidth });
        total = host.offsetHeight;
      }
      const map = flowMap();
      let from = 0, repeat: { top: number; height: number } | null = null;
      for (const c of cut({ ...map, total })) { pages.push({ from, to: c.end, repeat }); from = c.start; repeat = c.repeat; }
      pages.push({ from, to: total, repeat });
    } };
    cutPages();
    // Page numbers in the text (contents, an index, “see page 4”): written in, and laid out again until they agree.
    if (layout && hasHoles(host)) for (let i = 0; i < 5; i++) {
      const list = pages.filter((p) => p.to - p.from >= 2), at = (el: Element) => { const y = el.getBoundingClientRect().top - top; let found = 0; list.forEach((p, n) => { if (p.from <= y + 1) found = n; }); return found; };
      if (!fillPages(host, at, (n) => pageList(n, (p) => pageNumber(p, startOf(layout), layout.numberFormat)))) break;
      cutPages();
    }
    const pdf = new jsPDF({ unit: 'pt', format: metrics ? [pageW, pageH] : 'a4', orientation: layout?.orientation === 'landscape' ? 'landscape' : 'portrait' });
    const keep = pages.map((p, i) => p.to - p.from >= 2 || free.some((t) => t.page === i)), shown = pages.filter((_, i) => keep[i]), sideways = pages.map((_, i) => !!turned[i]).filter((_, i) => keep[i]);
    if (sideways[0]) { pdf.addPage([pageH, pageW], pageH > pageW ? 'landscape' : 'portrait'); pdf.deletePage(1); }
    const thingsOf = (p: (typeof pages)[number]) => free.filter((t) => Math.min(t.page, pages.length - 1) === pages.indexOf(p)).sort((a, b) => layerOf(a.thing.p) - layerOf(b.thing.p));
    const pics = free.length ? await things!.thingPictures(free, h2c.default, 2, plainColours) : [];
    const words = textLayerWords(host, sideways.some(Boolean) ? Math.max(0, wide - host.offsetWidth) : 0);
    const drawn = runs ? await runs.draw(shown.map((_, i) => ids[i] ?? ids[ids.length - 1] ?? NO_IDS), sideways, h2c.default, backed ? null : pageColour || '#fff') : null;
    const backOf = async (w: number, h: number) => pageCanvas(pageSvg(layout!, w, h, metrics!.m, await markPicture(layout!, about.space ?? '')), w, h, scale, pageColour || '#fff');
    const backs = backed ? [await backOf(metrics!.w, metrics!.h), sideways.some(Boolean) ? await backOf(metrics!.h, metrics!.w) : null] : [];
    let back: HTMLCanvasElement | null = null;
    // What is behind a part of the page, with the part drawn over it.
    const over = (part: HTMLCanvasElement, x: number, y: number) => { if (!back) return part; const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = part.width; c.height = part.height; g.fillStyle = pageColour || '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(back, -Math.round(x * scale), -Math.round(y * scale)); g.drawImage(part, 0, 0); return c; };
    const set = readLines(layout?.lineNumbers), pageOf = (y: number) => { let found = 0; shown.forEach((p, n) => { if (p.from <= y + 1) found = n; }); return found; };
    const lines = set ? numberLines(textLinesIn(host.querySelector('.doc-export') ?? host, (r) => ({ top: r.top - top, bottom: r.bottom - top, left: r.left - host.getBoundingClientRect().left })), set, (l) => pageOf(l.top)) : [];
    // A slice of the flow as a picture. Render only this part: a tall document can exceed the
    // browser's canvas limit even when every individual page fits comfortably.
    let textW = host.offsetWidth;
    const slice = (y: number, h: number, clear = false) => h2c.default(host, {
      scale, y, height: Math.ceil(h), width: textW,
      // Only the document is copied for the drawing, not the whole app behind it, for each page again.
      ignoreElements: (el) => el.parentElement === document.body && el !== host && !/^(STYLE|LINK)$/.test(el.tagName),
      useCORS: true, backgroundColor: clear || backed ? null : pageColour || '#fff', windowWidth: metrics ? Math.max(metrics.w, textW) : 595,
      onclone: d => {
        d.querySelectorAll<HTMLElement>('[data-pdfhost]').forEach(x => { x.style.clipPath = 'none'; if (clear) x.style.background = 'none'; });
        plainColours(d);
      },
    });
    // Copying a long document for the drawing takes far longer than drawing it, so pages that follow one another are
    // drawn together and cut apart, as many as fit well inside the smallest canvas limit (a phone's).
    let slab: { y: number; to: number; c: HTMLCanvasElement } | null = null;
    const plain = (i: number) => !sideways[i] && !(free.length && thingsOf(shown[i]).some((t) => t.thing.p.wrap === 'behind'));
    const pagePart = async (i: number) => {
      const { from, to } = shown[i], h = Math.ceil(to - from);
      if (!slab || from < slab.y || from + h > slab.to) {
        let end = from + h;
        for (let j = i + 1; j < shown.length && plain(j) && shown[j].from >= from; j++) { const next = shown[j].from + Math.ceil(shown[j].to - shown[j].from); if (next - from > 4000 || (next - from) * textW * scale * scale > 14e6) break; end = Math.max(end, next); }
        slab = { y: from, to: end, c: await slice(from, end - from) };
      }
      const c = document.createElement('canvas');
      c.width = slab.c.width; c.height = h * scale;
      c.getContext('2d')!.drawImage(slab.c, 0, -Math.round((from - slab.y) * scale));
      return c;
    };
    const across = pageW, tall = pageH;
    for (let i = 0; i < shown.length; i++) {
      const { from, to, repeat } = shown[i];
      about.at?.(i + 1, shown.length);
      const h = to - from, lift = repeat ? repeat.height : 0, mt = roomOf(i).top * k;
      const pageW = sideways[i] ? tall : across, pageH = sideways[i] ? across : tall;
      textW = sideways[i] ? wide : host.offsetWidth;
      back = backs[sideways[i] ? 1 : 0] ?? null;
      if (i) if (metrics) pdf.addPage([pageW, pageH], pageW > pageH ? 'landscape' : 'portrait'); else pdf.addPage();
      if (pageColour) { pdf.setFillColor(pageColour); pdf.rect(0, 0, pageW, pageH, 'F'); }
      if (back) pdf.addImage(back.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pageW, pageH, 'page', 'FAST');
      if (repeat) {
        const head = await slice(repeat.top, repeat.height);
        pdf.addImage(over(head, ml / k, mt / k).toDataURL('image/jpeg', 0.92), 'JPEG', ml, mt, pageW - ml - mr, repeat.height * k);
        drawTextLayer(pdf, words.filter((w) => w.y >= repeat.top - 0.5 && w.y < repeat.top + repeat.height), { ml, mt, k, from: repeat.top });
      }
      const here = thingsOf(shown[i]), under = here.some((t) => t.thing.p.wrap === 'behind');
      const lay = (behind: boolean) => { for (const t of here) { const p = pics.find((x) => x.t === t); if (p && (t.thing.p.wrap === 'behind') === behind) pdf.addImage(p.png, 'PNG', p.x * k, p.y * k, p.w * k, p.h * k); } };
      lay(true);
      const part = h < 2 ? null : under || sideways[i] ? await slice(from, h, under) : await pagePart(i), sheet = part && !under ? over(part, ml / k, mt / k + lift) : part;
      if (sheet) pdf.addImage(sheet.toDataURL(under ? 'image/png' : 'image/jpeg', 0.92), under ? 'PNG' : 'JPEG', ml, mt + lift * k, pageW - ml - mr, h * k);
      lay(false);
      for (const t of here) if (!t.thing.p.rot) { const p = pics.find((x) => x.t === t); if (p) drawTextLayer(pdf, textLayerWords(p.holder), { ml: p.x * k, mt: p.y * k, k, from: 0 }); }
      if (set) { pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor('#66615b'); for (const l of lines) if (l.page === i) pdf.text(String(l.n), ml + (l.left - LINE_GAP) * k, mt + ((l.top + l.bottom) / 2 - from + lift) * k, { align: 'right', baseline: 'middle' }); }
      // The page is a picture, so its words go over it as invisible text in their places:
      // the PDF can be searched, and its words selected and copied, in any PDF reader.
      drawTextLayer(pdf, words.filter((w) => w.y >= from && w.y < to), { ml, mt: mt + lift * k, k, from });
      for (const d of drawn?.[i] ?? []) {
        const y = d.part === 'header' ? headerDistance(layout!) * k : pageH - (footerDistance(layout!) + d.h) * k;
        pdf.addImage(d.picture, backed ? 'PNG' : 'JPEG', ml, y, pageW - ml - mr, d.h * k);
        drawTextLayer(pdf, d.words, { ml, mt: y, k, from: 0 });
      }
    }
    pics.forEach((p) => p.holder.remove());
    return new Uint8Array(pdf.output('arraybuffer'));
  } finally {
    document.querySelectorAll('.pdfx[data-pdfhost]').forEach((x) => x.remove());
    host.remove();
    heads.remove();
  }
}

// Sections turned the other way from the document: laid out as wide as their page, with a page of their own before and after.
function turnSections(host: HTMLElement, orientation: string, width: number) {
  for (const s of host.querySelectorAll<HTMLElement>('section[data-doc-section][data-orient]')) {
    if (s.dataset.orient === orientation || s.parentElement?.closest('section[data-doc-section]')) continue;
    s.dataset.turned = '';
    s.style.width = width + 'px';
    s.setAttribute('data-new-page', '');
    const next = s.nextElementSibling;
    if (!next || next.matches('[data-new-page], [data-doc-page-break], .doc-page-break, style')) continue;
    const stop = document.createElement('div');
    stop.setAttribute('data-doc-page-break', '');
    s.after(stop);
  }
}
// A page break belongs to what follows it.
function isTurned(el: HTMLElement) {
  while (el.matches('[data-doc-page-break], .doc-page-break') && el.nextElementSibling) el = el.nextElementSibling as HTMLElement;
  return !!el.closest('[data-turned]');
}

// The headers and footers of a PDF. Each page's is written out with its own number, all of them one
// under another, and drawn together, so a long document takes no longer.
async function headsFor(layout: Layout, brand: Brand | null, title: string, about: { author?: string; space?: string }, box: HTMLElement, body: HTMLElement) {
  const [{ pageRunner, runCss, runPaper }, { EXPORT_DEFAULT, runningHtml }] = await Promise.all([import('../collab/runningPaper'), import('../collab/export')]);
  const paper = await runPaper(layout, { title, ...about, logo: brand });
  if (!Object.keys(paper.running).length) return null;
  const m = pageMetrics(layout), width = m.w - m.m.left - m.m.right, o = { ...EXPORT_DEFAULT, layout, font: layout.font, size: layout.pt };
  box.style.cssText = body.style.cssText;
  box.innerHTML = `<style> .hfx table { border-collapse: collapse; } .hfx td, .hfx th { border: .5pt solid #666; padding: 5px 7px; vertical-align: top; text-align: left; } ${runCss(`'${layout.font.replace(/['<\\]/g, '')}', Georgia, serif`, layout.pt)} .hfx { width: ${width}px; } .hfx ul, .hfx ol { padding-left: 28px; }</style><div class="hfx"></div>`;
  document.body.append(box);
  const probe = box.querySelector<HTMLElement>('.hfx')!;
  const loaded = (el: HTMLElement) => Promise.all([...el.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; }))));
  // Pictures carry their size, so a header can be measured before they load.
  const run = pageRunner(paper, (j) => emojiHtml(runningHtml(j, o)), (h) => { probe.innerHTML = h; return probe.offsetHeight; });
  const widthOf = (page: number, turned: boolean[]) => (turned[page] ? m.h - m.m.left - m.m.right : width);
  type Drawn = { part: 'header' | 'footer'; h: number; picture: string; words: ReturnType<typeof textLayerWords> };
  const draw = async (ids: RunIds[], turned: boolean[], h2c: typeof import('html2canvas').default, paperColour: string | null): Promise<Drawn[][]> => {
    const out: Drawn[][] = ids.map(() => []);
    probe.remove();
    const wanted = ids.flatMap((x, page) => (['header', 'footer'] as const).map((part) => ({ page, part, html: run.at(part, page, ids.length, x) }))).filter((x) => x.html);
    for (let at = 0; at < wanted.length; ) {
      const rows: { page: number; part: 'header' | 'footer'; el: HTMLElement }[] = [];
      const style = box.querySelector('style')!;
      box.replaceChildren(style);
      while (at < wanted.length && box.offsetHeight < 4000) {
        const { html, ...x } = wanted[at++], el = document.createElement('div');
        el.className = 'hfx';
        el.innerHTML = html;
        el.style.width = widthOf(x.page, turned) + 'px';
        box.append(el);
        rows.push({ ...x, el });
      }
      await loaded(box);
      const most = Math.max(...rows.map((r) => widthOf(r.page, turned)));
      const c = await h2c(box, { scale: 2, useCORS: true, backgroundColor: paperColour, width: most, windowWidth: Math.max(m.w, most), onclone: (d: Document) => { d.querySelectorAll<HTMLElement>('[data-pdfhost]').forEach((x) => (x.style.clipPath = 'none')); plainColours(d); } });
      for (const r of rows) {
        const h = r.el.offsetHeight, part = document.createElement('canvas');
        part.width = Math.round(widthOf(r.page, turned) * 2); part.height = Math.max(1, Math.round(h * 2));
        part.getContext('2d')!.drawImage(c, 0, -Math.round(r.el.offsetTop * 2));
        out[r.page].push({ part: r.part, h, picture: paperColour ? part.toDataURL('image/jpeg', 0.92) : part.toDataURL('image/png'), words: textLayerWords(r.el) });
      }
    }
    return out;
  };
  return { room: (page: number, ids: RunIds, turned: boolean) => run.room(page, ids, turned ? m.h - m.m.left - m.m.right : width, turned ? m.w : m.h), draw };
}

async function collabDoc(d: SharedDoc, brand: Brand | null): Promise<OutFile[]> {
  const [{ docxBlob }, { json, o, pdf }] = await Promise.all([import('../collab/export'), collabParts(d)]);
  const [docx, made] = await Promise.all([docxBlob(json, d.title, o, brand).then(bytes), pdf(brand)]);
  return [{ name: safe(d.title) + '.docx', data: docx }, { name: safe(d.title) + '.pdf', data: made }];
}
async function collabParts(d: SharedDoc) {
  const { docBodyHtml, prepareDocumentPrint, EXPORT_DEFAULT } = await import('../collab/export');
  const state = await yDoc(d.docKey);
  // Every tab of the document, in order.
  const json = allTabsJSON(state, (f) => yXmlFragmentToProsemirrorJSON(f)) as JSONContent;
  const layout = layoutOf(state);
  state.destroy();
  const about = { author: d.ownerName, space: 'doc:' + d.id };
  const o = { ...EXPORT_DEFAULT, ...about, layout, style: ((d as SharedDoc & { citeStyle?: CiteStyle }).citeStyle) || EXPORT_DEFAULT.style };
  await prepareDocumentPrint(json, 'doc:' + d.id);
  return { json, o, pdf: (brand: Brand | null, at?: (n: number, of: number) => void) => htmlToPdf(docBodyHtml(json, d.title, o), brand, layout, d.title, { ...about, at }) };
}
/** One document's PDF for the viewer, as its own Download makes it. */
export async function documentPdf(d: SharedDoc, at: (n: number, of: number) => void): Promise<Uint8Array> {
  const [{ needsLogo }, { orgMark }, { o, pdf }] = await Promise.all([import('../collab/export'), import('./brand'), collabParts(d)]);
  return pdf(needsLogo(o.layout) ? await orgMark() : null, at);
}

// Flashcards: one row a card, one column a field, with the brand and the set's name on top.
async function flash(d: SharedDoc, brand: Brand | null): Promise<OutFile[]> {
  const ExcelJS = (await import('exceljs')).default;
  const cfg: FlashConfig = configOf((d as SharedDoc & { flash?: Partial<FlashConfig> }).flash, !(d as SharedDoc & { flash?: unknown }).flash);
  const cards = (await getDocs(query(collection(db, 'sharedDocs', d.id, 'cards'), orderBy('order')))).docs.map((x) => ({ id: x.id, ...(x.data() as Omit<Card, 'id'>) }));
  const wb = new ExcelJS.Workbook();
  wb.creator = brand?.name ?? 'ELT Suite';
  const ws = wb.addWorksheet('Cards', { views: [{ state: 'frozen', ySplit: 4 }] });
  const fields = cfg.fields.filter((f) => f.type !== 'audio');
  const n = Math.max(2, fields.length);
  if (brand) {
    const id = wb.addImage({ base64: brand.dataUrl, extension: 'png' });
    ws.addImage(id, { tl: { col: 0, row: 0 }, ext: { width: Math.round((brand.w / brand.h) * 32), height: 32 } });
  }
  ws.getRow(1).height = 28;
  ws.getCell(2, 1).value = inWords(d.title);
  ws.getCell(2, 1).font = { bold: true, size: 15, name: 'Georgia' };
  ws.getCell(3, 1).value = `${plural(cards.length, 'card')} · front: ${cfg.front.map((k) => cfg.fields.find((f) => f.id === k)?.name).filter(Boolean).join(', ') || '…'}`;
  ws.getCell(3, 1).font = { color: { argb: 'FF8A847D' }, size: 10 };
  const last = 6 + cards.length;
  ws.getCell(last, 1).value = credit().by;
  ws.getCell(last, 1).font = { color: { argb: 'FF8A847D' }, size: 9 };
  ws.getCell(last + 1, 1).value = credit().note;
  ws.getCell(last + 1, 1).font = { color: { argb: 'FF8A847D' }, size: 9, italic: true };
  const head = ws.getRow(4);
  fields.forEach((f, i) => {
    const c = head.getCell(i + 1);
    c.value = inWords(f.name) + (cfg.front.includes(f.id) ? ' (front)' : cfg.back.includes(f.id) ? ' (back)' : '');
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF975F40' } };
  });
  cards.forEach((card, r) => {
    const row = ws.getRow(5 + r);
    fields.forEach((f, i) => (row.getCell(i + 1).value = f.type === 'image' ? (card.f[f.id] ? '[picture]' : '') : inWords(plainOf(card.f[f.id] ?? null))));
  });
  for (let i = 1; i <= n; i++) ws.getColumn(i).width = 28;
  return [{ name: safe(d.title) + '.xlsx', data: new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer) }];
}

// PD reading: the reference list in the file's style, and the notes under each source.
async function pd(d: SharedDoc, brand: Brand | null): Promise<OutFile[]> {
  const { docxBlob, EXPORT_DEFAULT } = await import('../collab/export');
  const style = (((d as SharedDoc & { pd?: { style?: CiteStyle } }).pd)?.style ?? (d as SharedDoc & { citeStyle?: CiteStyle }).citeStyle ?? 'apa') as CiteStyle;
  const srcs = (await getDocs(collection(db, 'sharedDocs', d.id, 'sources'))).docs.map((x) => ({ ...(x.data() as ReadSource), id: x.id })).sort((a, b) => a.order - b.order);
  const content: JSONContent[] = [];
  for (const s of srcs) {
    content.push({ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: s.title || 'Source' }] });
    const ref = piecesText(reference(s, style));
    if (ref) content.push({ type: 'paragraph', content: [{ type: 'text', text: ref }] });
    if (s.notes?.content) content.push(...s.notes.content);
    for (const sec of s.sections ?? []) {
      if (sec.page) content.push({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: `Page ${sec.page}` }] });
      if (sec.content?.content) content.push(...sec.content.content);
    }
  }
  if (!content.length) content.push({ type: 'paragraph', content: [{ type: 'text', text: 'No sources yet.' }] });
  const blob = await docxBlob({ type: 'doc', content }, d.title, EXPORT_DEFAULT, brand);
  return [{ name: safe(d.title) + '.docx', data: await bytes(blob) }];
}

async function pdfFile(d: SharedDoc): Promise<OutFile[]> {
  const { loadPdf } = await import('../pdf/pdfData');
  return [{ name: safe(d.title).replace(/\.pdf$/i, '') + '.pdf', data: await loadPdf('file:' + d.id) }];
}

// A minigame's words and clues, as a list that opens in a spreadsheet and can be pasted into another game.
function minigame(d: SharedDoc): OutFile[] {
  const cell = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = [miniLabels(d.mini?.game ?? ''), ...(d.mini?.items ?? []).filter((i) => i.w || i.c).map((i) => [i.w, i.c])];
  return [{ name: safe(d.title) + '.csv', data: new TextEncoder().encode(inWords('\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n'))) }];
}
// A survey's questions and choices, as a list that opens in a spreadsheet. Its answers are never in a file: they are downloaded from its page.
async function survey(d: SharedDoc): Promise<OutFile[]> {
  const { cleanSurvey, choicesOf } = await import('../../functions/surveys/model.js'), { kindName } = await import('../surveys/making'), { csv } = await import('../../functions/surveys/results.js');
  const rows = [['Section', 'Question', 'How people answer', 'Statements', 'Choices'], ...cleanSurvey(d.survey).sections.flatMap((s) => s.questions.map((q) => [s.title, q.prompt, kindName(q.type), (q.rows ?? []).join(' / '), (q.options ?? choicesOf(q)).join(' / ')]))];
  return [{ name: safe(d.title) + '.csv', data: new TextEncoder().encode('\ufeff' + csv(rows)) }];
}
// A lesson, as the Word worksheet teachers download from it.
async function worksheet(title: string, tasks: ExportTask[], accent: string, key = true): Promise<OutFile[]> {
  const { flattenWithSections, lessonDocx } = await import('./worksheet');
  const items = flattenWithSections(tasks.filter((t) => !t.hidden));
  const blob = await lessonDocx(title, items, { header: true, key, accent });
  return [{ name: safe(title) + '.docx', data: await bytes(blob) }];
}
async function lessonFile(d: SharedDoc, key = true): Promise<OutFile[]> {
  const rows = (await getDocs(query(collection(db, 'sharedDocs', d.id, 'tasks'), orderBy('order')))).docs.map((x) => x.data() as ExportTask & { kind: string });
  return worksheet(d.title, rows, '#d98f63', key);
}
export async function classLessonFiles(c: Pick<ClassLesson, 'classId' | 'itemId' | 'title'>, key = true): Promise<OutFile[]> {
  const { gatherLesson } = await import('./transfer');
  const [l, cls] = await Promise.all([gatherLesson(c.classId, c.itemId), getDoc(doc(db, 'classes', c.classId)).catch(() => null)]);
  return worksheet(l.title || c.title, l.tasks, theme(cls?.data()?.themeColor as ThemeKey).accent, key);
}
/** A lesson as the Print screen makes it to begin with: the whole of it, each of its versions. */
export async function lessonPdf(classId: string, itemId: string, key: boolean): Promise<OutFile[]> {
  const [{ gatherLesson }, { fileLessonOf }, { flattenWithSections, printedVersions }, { sheetPictures, sheetSounds }, { allVersionsHtml, worksheetHtml }, { pdfName, worksheetPdf }, { lessonStyleOf }] = await Promise.all([import('./transfer'), import('./tasks'), import('./worksheet'), import('./sheetMedia'), import('./worksheetHtml'), import('./pdfMake'), import('./lessonStyle')]);
  const file = fileLessonOf(classId), [l, home] = await Promise.all([gatherLesson(classId, itemId), getDoc(file ? doc(db, 'sharedDocs', file) : doc(db, 'classes', classId)).then((s) => s.data(), () => undefined)]);
  const space = file ? lessonSpace(file, String(home?.owner ?? '')) : classId, style = lessonStyleOf(home as Parameters<typeof lessonStyleOf>[0]);
  const versions = printedVersions(l.tasks).map((v) => ({ letter: v.letter ?? '', items: flattenWithSections(l.tasks, v.ids, style) })), every = versions.flatMap((v) => v.items);
  if (!every.some((x) => x.kind === 'task')) throw new Error('empty');
  const [media, sounds] = await Promise.all([sheetPictures(space, every), sheetSounds(space, every)]);
  const o = { lessonStyle: style, header: true, key, qr: false, paper: 'A4' as const, columns: 1 as const, density: l.density, minutes: l.minutes, accent: theme(home?.themeColor as ThemeKey).accent, origin: location.origin, media, sounds };
  return [{ name: pdfName(l.title) + '.pdf', data: await worksheetPdf(versions.length > 1 ? allVersionsHtml(l.title, versions, o) : worksheetHtml(l.title, versions[0].items, o)) }];
}
/** A Collab document as a Word file by itself. */
export async function documentWord(d: SharedDoc): Promise<OutFile[]> {
  const [{ docxBlob }, brand, { json, o }] = await Promise.all([import('../collab/export'), brandMark().catch(() => null), collabParts(d)]);
  return [{ name: safe(d.title) + '.docx', data: await bytes(await docxBlob(json, d.title, o, brand)) }];
}

// A map or a chart is a picture. A conversation or a writing task is a worksheet, like the task it becomes.
async function toolFile(d: SharedDoc, key = true): Promise<OutFile[]> {
  if ((d.kind === 'map' || d.kind === 'chart') && d.tool?.figure) {
    const { figureDataUrl } = await import('../figures/FigureCanvas');
    return [{ name: `${d.title.replace(/[\\/:*?"<>|]/g, '-')}.png`, data: new Uint8Array(await (await fetch(figureDataUrl(d.tool.figure))).arrayBuffer()) }];
  }
  const { taskFrom } = await import('../tools/toLesson');
  const { nodeId: _n, ...task } = await taskFrom(d.kind as ToolKind, d.title, d.tool, 'look');
  return worksheet(d.title, [{ kind: 'task', ...task, title: '' }], '#a3523a', key);
}
export async function sharedDocFiles(d: SharedDoc, key = true): Promise<OutFile[]> {
  const brand = await brandMark().catch(() => null);
  switch (d.kind) {
    case 'game':
      return [];
    case 'doc':
      return collabDoc(d, brand);
    case 'minigame':
      return minigame(d);
    case 'survey':
      return survey(d);
    case 'map':
    case 'chart':
    case 'talk':
    case 'write':
    case 'say':
      return toolFile(d, key);
    case 'flash':
      return flash(d, brand);
    case 'pd':
      return pd(d, brand);
    case 'pdf':
      return pdfFile(d);
    case 'lesson':
      return lessonFile(d, key);
    case 'file': {
      const { loadAnyFile, extOf } = await import('./fileStore');
      const x = extOf(d.file?.name ?? '');
      const name = !x || d.title.toLowerCase().endsWith('.' + x) ? d.title : `${d.title}.${x}`;
      return [{ name: name.replace(/[\\/:*?"<>|]/g, '-'), data: new Uint8Array(await (await loadAnyFile(d.id, d.file)).arrayBuffer()) }];
    }
    default:
      return [];
  }
}
