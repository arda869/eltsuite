import { imageToData } from './flash';
import { BOX_TONES } from '../editor/TextBox';
import { HIGHLIGHTS } from '../editor/Highlight';
import { TEXT_COLORS } from './textColours';
import { colorOf } from '../collab/people';
import { type DocStyles, type Layout } from '../collab/documentLayout';
import type { WordComment, WordStart } from '../collab/word/start';
import { bulletOf, listTypeOf, readLists, readStyles, type ParaLook, type RunLook } from '../collab/word/look';
import { tableHtml } from '../collab/word/tableIn';
import { all, isOn, kid, kids, num, openZip, val } from '../collab/word/zip';
import { isWatermark, MARKS, readWord } from '../collab/word/readWord';
import { pageIn, thingIn } from '../collab/word/thingsIn';
import { ommlToSource } from '../collab/math/omml';
import { markFields } from '../collab/merge/word';

// A Word file (.docx) turned into a Collab document: its words and how they look, lists, tables, pictures, links,
// notes, tracked changes (as suggestions) and text boxes come as HTML the editor reads; its page, headers and
// footers, the look of its styles and its comments come beside it (`start`, src/collab/word/start.ts).
// What a Collab document can't hold is left out, and named so the teacher knows.

export type DocxResult = { html: string; title: string; lost: string[]; start: WordStart };
/** The file has a password: ask for it, and open again with what `openWord` (src/collab/word/office.ts) gives back. */
export class NeedsPassword extends Error {}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml' };
// How many heading levels a document has, and how each looks before a style says otherwise (.pg-text in styles.css).
const LEVELS = 3;
const HEAD: Record<number, { size: number; before: number; after: number }> = { 1: { size: 2, before: 1.1, after: 0.35 }, 2: { size: 1.5, before: 1, after: 0.3 }, 3: { size: 1.2, before: 0.9, after: 0.3 } };
const AFTER = 7.5; // pt under a paragraph
const SYMBOLS: Record<string, string> = { f0fc: '✓', f0fb: '✗', f0a8: '☐', f06f: '☐', f0fe: '☑', f0fd: '☒', f0e0: '→', f0df: '←', f0b7: '•', f0a7: '▪', f0d8: '➢', f04a: '☺', f0ab: '★', f028: '☎' };
const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by;
const round = (n: number, by = 100) => Math.round(n * by) / by;
const hl = (hex: string) => HIGHLIGHTS.find((h) => h.bg === hex)?.key ?? (hex === '#ffff00' ? 'yellow' : hex);
const ink = (hex: string) => TEXT_COLORS.find((t) => t.c === hex)?.key ?? hex;

type Story = { rels: Map<string, { target: string; type: string; external: boolean }>; running: boolean };
type Ctx = { story: Story; cell?: { run: RunLook; para: ParaLook; head: boolean }; depth: number };
type Block = { html: string; list: { numId: string; lvl: number } | null; style: string; tight: boolean; left: number; empty: boolean; toc: boolean; quote: boolean; check: boolean | null; tag: string };
type Field = { code: string; shown: boolean; hide: boolean; link: string };

export async function docxToHtml(file: Blob, name = ''): Promise<DocxResult> {
  const data = new Uint8Array(await file.arrayBuffer());
  if (data[0] === 0xd0 && data[1] === 0xcf && data[2] === 0x11) throw new NeedsPassword('This Word file has a password.');
  const z = openZip(data), body = all(z.xml('word/document.xml'), 'w:body')[0];
  if (!body) throw new Error('not a Word file');
  markFields(body); // merge/word: each merge field is one run
  const own = readWord(z, body); // word/readWord: styles, numbers, captions, references, contents and page extras
  const lost = new Set<string>(), S = readStyles(z), lists = readLists(z), settings = z.xml('word/settings.xml');
  const relsOf = (path: string): Story['rels'] => new Map(all(z.xml(path), 'Relationship').map((r) => [r.getAttribute('Id') ?? '', { target: r.getAttribute('Target') ?? '', type: r.getAttribute('Type') ?? '', external: r.getAttribute('TargetMode') === 'External' }]));
  const main: Story = { rels: relsOf('word/_rels/document.xml.rels'), running: false };

  // ---------------------------------------------------------------- styles: which are headings, and how the text looks
  const heads = new Map<string, number>();
  let titleStyle = '';
  for (const s of S.list.values()) {
    if (s.type !== 'paragraph') continue;
    const m = /^heading (\d)$/.exec(s.name) ?? /^Heading(\d)$/.exec(s.id);
    if (m) heads.set(s.id, Math.min(LEVELS, Number(m[1])));
    else if (s.name === 'title') { heads.set(s.id, 1); titleStyle = s.id; }
    else if (s.name === 'subtitle') heads.set(s.id, 2);
    else { const l = S.paraOf(s.id).outline; if (l !== undefined && l < 3) heads.set(s.id, l + 1); }
  }
  // With a title in the Title style, Word's headings come one level under it.
  const used = new Set(all(body, 'w:pStyle').map((p) => val(p) ?? ''));
  const shift = !!titleStyle && used.has(titleStyle);
  const levelOf = (style: string, outline?: number) => {
    const h = heads.get(style) ?? (outline !== undefined && outline < 3 ? outline + 1 : 0);
    return h && shift && style !== titleStyle ? Math.min(LEVELS, h + 1) : h;
  };
  const plainRun = S.fullRun(''), plainPara = S.fullPara('');
  const base = { font: plainRun.font!, pt: plainRun.pt!, color: plainRun.color ?? '' };
  const lineOf = (p: ParaLook, pt: number) => (!p.line ? 1 : (p.rule ?? 'auto') === 'auto' ? round(p.line / 240) : round(p.line / 20 / pt));
  const spacing = Math.max(0.8, Math.min(3, lineOf(plainPara, base.pt)));
  const styles: DocStyles = base.color ? { p: { color: ink(base.color) } } : {}, headLook: Record<number, Required<Pick<RunLook, 'font' | 'pt' | 'color' | 'bold'>>> = {};
  for (let l = 1; l <= LEVELS; l++) {
    const id = [...used].filter((s) => levelOf(s) === l).sort((a, b) => (S.list.get(a)?.name ?? '').localeCompare(S.list.get(b)?.name ?? ''))[0] ?? [...heads.keys()].find((s) => levelOf(s) === l);
    const r = id ? S.fullRun(id) : { ...plainRun, pt: base.pt * HEAD[l].size, bold: true };
    headLook[l] = { font: r.font!, pt: r.pt!, color: r.color ?? '', bold: !!r.bold };
    if (!id) continue;
    const h = headLook[l], look = { family: h.font === base.font ? null : h.font, pt: near(h.pt, base.pt * HEAD[l].size, 0.3) ? null : h.pt, color: h.color ? ink(h.color) : null, bold: h.bold };
    if (look.family || look.pt || look.color || !h.bold) styles[('h' + l) as 'h1'] = look;
  }

  // ---------------------------------------------------------------- comments, with their replies
  const threads: WordComment[] = [], rootOf = new Map<string, string>();
  if (z.has('word/comments.xml')) {
    const ext = new Map<string, { parent: string; done: boolean }>();
    for (const e of all(z.xml('word/commentsExtended.xml'), 'w15:commentEx')) ext.set(e.getAttribute('w15:paraId') ?? '', { parent: e.getAttribute('w15:paraIdParent') ?? '', done: e.getAttribute('w15:done') === '1' });
    const read = all(z.xml('word/comments.xml'), 'w:comment').slice(0, 2000).map((c) => {
      const ps = all(c, 'w:p'), para = ps[ps.length - 1]?.getAttribute('w14:paraId') ?? '', at = Date.parse(c.getAttribute('w:date') ?? '');
      return { id: c.getAttribute('w:id') ?? '', para, name: (c.getAttribute('w:author') || 'Someone').slice(0, 80), at: Number.isFinite(at) ? at : Date.now(), text: ps.map((p) => all(p, 'w:t').map((t) => t.textContent ?? '').join('')).join('\n').trim().slice(0, 5000) };
    });
    const byPara = new Map(read.filter((c) => c.para).map((c) => [c.para, c]));
    for (const c of read) {
      let top = c;
      for (let k = 0; k < 20; k++) { const up = byPara.get(ext.get(top.para)?.parent ?? ''); if (!up || up === top) break; top = up; }
      if (top !== c) { rootOf.set(c.id, top.id); continue; }
      rootOf.set(c.id, c.id);
      threads.push({ id: 'w' + c.id.replace(/\W/g, ''), from: c.id, name: c.name, text: c.text || '…', at: c.at, done: !!ext.get(c.para)?.done, quote: '', replies: [] });
    }
    for (const c of read) { const r = rootOf.get(c.id); if (r !== c.id) threads.find((t) => t.from === r)?.replies.push({ name: c.name, text: c.text || '…', at: c.at }); }
  }
  const threadOf = (id: string) => threads.find((t) => t.from === (rootOf.get(id) ?? '')), openNow = new Set<WordComment>(), placed = new Set<WordComment>();

  // ---------------------------------------------------------------- footnotes and endnotes
  const notes = { foot: new Map<string, string>(), end: new Map<string, string>() };
  for (const [kind, path, tag] of [['foot', 'word/footnotes.xml', 'w:footnote'], ['end', 'word/endnotes.xml', 'w:endnote']] as const)
    for (const n of all(z.xml(path), tag)) {
      if (n.getAttribute('w:type') && n.getAttribute('w:type') !== 'normal') continue;
      if (all(n, 'w:drawing').length || all(n, 'w:tbl').length) lost.add('Pictures and tables inside footnotes');
      if (['w:b', 'w:i', 'w:u', 'w:hyperlink'].some((t) => all(n, t).length)) lost.add('Bold, italics and links inside footnotes (their words are kept)');
      notes[kind].set(n.getAttribute('w:id') ?? '', all(n, 'w:p').map((p) => all(p, 'w:r').filter((r) => r.parentElement?.nodeName !== 'w:del').flatMap((r) => kids(r)).map((c) => (c.nodeName === 'w:t' ? c.textContent ?? '' : c.nodeName === 'w:tab' || c.nodeName === 'w:br' ? ' ' : '')).join('')).join('\n').trim());
    }

  // ---------------------------------------------------------------- pictures, made smaller as pictures in documents are
  const pics = new Map<string, string>();
  const picture = async (rid: string, story: Story) => {
    const r = story.rels.get(rid);
    if (!r) return '';
    if (r.external) { lost.add('Pictures kept on a website instead of in the file'); return ''; }
    const path = r.target.startsWith('/') ? r.target.slice(1) : 'word/' + r.target.replace(/^(\.\/)+/, '');
    if (pics.has(path)) return pics.get(path)!;
    const bytes = z.bytes(path), ext = (/\.([a-z]+)$/i.exec(path)?.[1] ?? '').toLowerCase();
    let src = '';
    if (bytes && MIME[ext]) {
      const blob = new Blob([bytes.slice()], { type: MIME[ext] });
      src = ext === 'svg' || ext === 'gif' ? await blobUrl(blob) : await imageToData(blob, 1100).catch(() => '');
    }
    if (!src) lost.add('Some kinds of picture (for example, drawings and old Word pictures)');
    pics.set(path, src);
    return src;
  };

  const lookMarks = (html: string, r: RunLook, to: { font: string; pt: number; color: string; bold: boolean }, link: boolean) => {
    let s = html;
    if (r.vert) s = `<${r.vert}>${s}</${r.vert}>`;
    if (r.bold && !to.bold) s = `<strong>${s}</strong>`;
    if (r.italic) s = `<em>${s}</em>`;
    if (r.underline && !link) s = `<u>${s}</u>`;
    if (r.strike) s = `<s>${s}</s>`;
    if (r.mark) s = `<mark data-color="${hl(r.mark)}">${s}</mark>`;
    // #262420 is our own ink: what a coloured cell's words have when nobody chose a colour.
    if ((r.color ?? '') !== to.color && !link && !(r.color === '#262420' && !to.color)) s = `<span data-tc="${r.color ? ink(r.color) : 'black'}">${s}</span>`;
    const family = r.font && r.font !== to.font ? r.font : '', pt = r.pt && !near(r.pt, to.pt, 0.2) ? r.pt : 0;
    if (family || pt) s = `<span data-font="" style="${family ? `font-family:'${esc(family)}';` : ''}${pt ? `font-size:${pt}pt` : ''}">${s}</span>`;
    return s;
  };

  // The words of a paragraph, with their marks. A page break inside it comes as BREAK, at the top level only.
  const BREAK = '\u0001';
  const fields: Field[] = [];
  type P = { ctx: Ctx; run: RunLook; to: Parameters<typeof lookMarks>[2]; before: string[]; after: string[]; stops: { pos: number; val: string }[]; tab: number; points: WordComment[] };
  const wrapReview = (s: string, words: string, change: string) => {
    if (!s) return s;
    if (change) s = change.replace('|', s);
    for (const t of openNow) { placed.add(t); if (t.quote.length < 160) t.quote = (t.quote + words).slice(0, 160); s = `<span data-comment="${t.id}">${s}</span>`; }
    return s;
  };
  const equation = (el: Element, display = false) => { const s = ommlToSource(el as never); return s.trim() ? `<span data-equation="${esc(s)}"${display ? ' data-display=""' : ''}></span>` : ''; };
  const suggest = (el: Element, tag: 'ins' | 'del') => { const who = (el.getAttribute('w:author') || 'Someone').slice(0, 80), by = 'word:' + who; return `<${tag} data-s="" by="${esc(by)}" name="${esc(who)}" color="${colorOf(by)}">|</${tag}>`; };
  const runs = async (el: Element, p: P, link = '', change = ''): Promise<string> => {
    let out = '';
    for (const c of kids(el)) {
      switch (c.nodeName) {
        case 'w:r': out += await run(c, p, link, change); break;
        case 'w:hyperlink': {
          const r = p.ctx.story.rels.get(c.getAttribute('r:id') ?? ''), ok = r?.external && /^(https?:\/\/|mailto:)/i.test(r.target);
          if (!ok && c.getAttribute('w:anchor') && !/^_Toc/.test(c.getAttribute('w:anchor')!)) lost.add('Links to places inside the document');
          out += await runs(c, p, ok ? r!.target : link, change);
          break;
        }
        case 'w:ins': case 'w:moveTo': out += await runs(c, p, link, change || (p.ctx.story.running ? '' : suggest(c, 'ins'))); break;
        case 'w:del': case 'w:moveFrom':
          if (p.ctx.story.running) { lost.add('Tracked changes in headers and footers (we kept the text as it is now)'); break; }
          out += await runs(c, p, link, suggest(c, 'del')); break;
        case 'w:fldSimple': {
          const f: Field = { code: c.getAttribute('w:instr') ?? '', shown: false, hide: false, link: '' };
          fields.push(f);
          out += fieldNow(f, p, c) + (await runs(c, p, f.link || link, change));
          fields.pop();
          break;
        }
        case 'w:smartTag': case 'w:customXml': case 'w:bdo': case 'w:dir': out += await runs(c, p, link, change); break;
        case 'w:sdt': out += await runs(kid(c, 'w:sdtContent') ?? c, p, link, change); break;
        // Equations (src/collab/math/omml.ts).
        case 'm:oMath': out += wrapReview(equation(c), '', change); break;
        case 'm:oMathPara': out += kids(c).filter((m) => m.nodeName === 'm:oMath').map((m) => wrapReview(equation(m, true), '', change)).join('<br>'); break;
        case 'w:commentRangeStart': { const t = threadOf(c.getAttribute('w:id') ?? ''); if (t && !t.done) openNow.add(t); break; }
        case 'w:commentRangeEnd': { const t = threadOf(c.getAttribute('w:id') ?? ''); if (t) openNow.delete(t); break; }
      }
    }
    return out;
  };
  // A field in a header or footer stays one (the page number, the date); anywhere else it shows what it last said.
  const FIELD: Record<string, string> = { PAGE: 'page', NUMPAGES: 'pages', SECTIONPAGES: 'pages', DATE: 'date', TIME: 'date', CREATEDATE: 'date', SAVEDATE: 'date', PRINTDATE: 'date', TITLE: 'title', AUTHOR: 'author' };
  const fieldNow = (f: Field, p: P, at: Element): string => {
    f.shown = true;
    const name = /^\s*(\w+)/.exec(f.code)?.[1]?.toUpperCase() ?? '';
    const url = name === 'HYPERLINK' ? /HYPERLINK\s+(?:\\\w\s+)*"([^"]+)"/i.exec(f.code)?.[1] ?? '' : '';
    if (/^(https?:\/\/|mailto:)/i.test(url)) f.link = url;
    if (!p.ctx.story.running || !FIELD[name]) return '';
    f.hide = true;
    const r = at.nodeName === 'w:r' ? at : all(at, 'w:r')[0];
    return lookMarks(`<span data-run-field="${FIELD[name]}"></span>`, S.over<RunLook>(p.run, S.runOf(val(kid(kid(r, 'w:rPr'), 'w:rStyle')) ?? ''), S.run(kid(r, 'w:rPr'))), p.to, false);
  };
  const run = async (r: Element, p: P, link: string, change: string): Promise<string> => {
    const pr = kid(r, 'w:rPr'), charStyle = val(kid(pr, 'w:rStyle')) ?? '', look = S.over<RunLook>(p.run, S.runOf(charStyle), S.run(pr));
    let s = '', words = '', out = '';
    const inField = fields.map((f) => f.link).filter(Boolean).pop() ?? '', to = link || inField;
    const put = () => { if (s) { let h = lookMarks(s, look, p.to, !!to); if (to) h = `<a href="${esc(to)}">${h}</a>`; out += wrapReview(h, words, change); } s = ''; words = ''; };
    for (const c of kids(r)) {
      if (c.nodeName === 'w:fldChar') {
        const type = c.getAttribute('w:fldCharType'), f = fields[fields.length - 1];
        put();
        if (type === 'begin') fields.push({ code: '', shown: false, hide: false, link: '' });
        else if (type === 'separate' && f) out += fieldNow(f, p, r);
        else if (type === 'end' && f) { if (!f.shown) out += fieldNow(f, p, r); fields.pop(); }
        continue;
      }
      if (c.nodeName === 'w:instrText') { const f = fields[fields.length - 1]; if (f) f.code += c.textContent ?? ''; continue; }
      if (look.hidden || fields.some((f) => !f.shown || f.hide)) continue;
      switch (c.nodeName) {
        case 'w:t': case 'w:delText': { const raw = (c.textContent ?? '').replace(/[\r\n\t\u0001]/g, ' '), t = look.caps ? raw.toLocaleUpperCase() : raw; s += esc(t); words += t; break; }
        case 'w:mergeName': s += `<span data-merge-field="${esc(val(c) ?? '')}"></span>`; words += `«${val(c) ?? ''}»`; break;
        case 'w:tab': case 'w:ptab': s += tab(p, c); words += ' '; break;
        case 'w:br': case 'w:cr': {
          const type = c.getAttribute('w:type');
          if (type === 'page') { put(); out += BREAK; }
          else if (type === 'column') lost.add('Breaks to the next column');
          else s += '<br>';
          break;
        }
        case 'w:noBreakHyphen': s += '‑'; words += '-'; break;
        case 'w:sym': { const ch = SYMBOLS[(c.getAttribute('w:char') ?? '').toLowerCase()]; if (ch) { s += ch; words += ch; } else lost.add('Some symbols'); break; }
        case 'w:footnoteReference': case 'w:endnoteReference': {
          const kind = c.nodeName === 'w:footnoteReference' ? 'foot' : 'end', text = notes[kind].get(c.getAttribute('w:id') ?? '');
          if (text !== undefined) { put(); out += wrapReview(`<sup data-footnote="" data-text="${esc(text)}"${kind === 'end' ? ' data-kind="end"' : ''}></sup>`, '', change); }
          break;
        }
        case 'w:commentReference': { const t = threadOf(c.getAttribute('w:id') ?? ''); if (t && !t.done && !placed.has(t) && rootOf.get(c.getAttribute('w:id') ?? '') === c.getAttribute('w:id')) p.points.push(t); break; }
        case 'w:drawing': case 'w:pict': case 'w:object': case 'mc:AlternateContent': { put(); const d = await drawing(c, p); out += wrapReview(d, '', change); break; }
      }
    }
    put();
    return out;
  };
  // In a header the first tab goes to the middle and the second to the right edge; Word sets where each goes.
  const tab = (p: P, el: Element) => {
    if (!p.ctx.story.running) return '<span data-doc-tab=""></span>';
    const stop = el.nodeName === 'w:ptab' ? el.getAttribute('w:alignment') ?? '' : p.stops.shift()?.val ?? '';
    const to = stop === 'center' ? 1 : stop === 'right' || stop === 'end' ? 2 : Math.min(2, p.tab + 1), n = Math.max(p.tab < 2 ? 1 : 0, to - p.tab);
    p.tab = Math.min(2, p.tab + n);
    return '<span data-doc-tab=""></span>'.repeat(n);
  };
  const sheetIn = pageIn(all(body, 'w:sectPr')[0]);
  const drawing = async (c: Element, p: P): Promise<string> => {
    // The same drawing is often written twice, for older programs: read the first.
    if (p.ctx.story.running && isWatermark(c)) return ''; // word/readWord: the page's, read there
    const el = c.nodeName === 'mc:AlternateContent' ? kid(c, 'mc:Choice') ?? kid(c, 'mc:Fallback') ?? c : c;
    // Pictures, shapes and boxes that stand free on the page (src/collab/word/thingsIn.ts). A box goes before its paragraph.
    if (!p.ctx.story.running && p.ctx.depth <= 6) {
      const thing = await thingIn(el, sheetIn, (rid) => picture(rid, p.ctx.story), (els) => blocks(els, { ...p.ctx, depth: p.ctx.depth + 1 }), toneOf(el));
      if (thing) { if (thing.before) (/^<div[^>]* data-place=/.test(thing.before) ? p.before : p.after).push(thing.before); return thing.inline; }
    }
    if (all(el, 'wp:anchor').length) lost.add('The exact place of pictures and boxes that float beside text');
    const boxes = all(el, 'w:txbxContent').filter((x) => { for (let u = x.parentElement; u && u !== el; u = u.parentElement) if (u.nodeName === 'w:txbxContent' || u.nodeName === 'mc:Fallback') return false; return true; });
    if (boxes.length) {
      if (p.ctx.depth > 6) return '';
      for (const b of boxes) { const inner = await blocks(kids(b), { ...p.ctx, depth: p.ctx.depth + 1 }); if (inner.replace(/<p[^>]*><\/p>/g, '')) p.after.push(p.ctx.story.running ? inner : `<div data-text-box="" style="box" tone="${toneOf(el)}">${inner}</div>`); }
      return '';
    }
    if (all(el, 'c:chart').length || all(el, 'dgm:relIds').length) { lost.add('Charts and SmartArt'); return ''; }
    let out = '';
    for (const blip of [...all(el, 'a:blip'), ...all(el, 'v:imagedata')]) {
      const rid = blip.getAttribute('r:embed') ?? blip.getAttribute('r:id') ?? blip.getAttribute('r:link'), src = rid ? await picture(rid, p.ctx.story) : '';
      if (!src) continue;
      const pic = blip.closest('pic\\:pic'), size = (pic && all(pic, 'a:ext').find((e) => e.hasAttribute('cx'))) ?? all(el, 'wp:extent')[0], doc = all(el, 'wp:docPr')[0];
      const css = all(el, 'v:shape')[0]?.getAttribute('style') ?? '', vw = parseFloat(/width:([\d.]+)pt/.exec(css)?.[1] ?? '') * 96 / 72;
      const w = Math.round(size ? (num(size, 'cx') ?? 0) / 9525 : vw || 0), h = size ? (num(size, 'cy') ?? 0) / 9525 : 0;
      const cut = pic && all(pic, 'a:srcRect')[0], [l, t, r, b] = ['l', 't', 'r', 'b'].map((k) => Math.max(0, (num(cut, k) ?? 0) / 100000));
      const crop = l + t + r + b > 0.005 && l + r < 1 && t + b < 1 && h ? ` crop="${[l, t, 1 - l - r, 1 - t - b].map((n) => round(n, 1e4)).join(' ')}" ar="${round(w / h, 1e4)}"` : '';
      out += `<img src="${esc(src)}" alt="${esc(doc?.getAttribute('descr') ?? '')}"${w ? ` w="${Math.min(w, 1400)}"` : ''}${crop}>`;
    }
    if (!out && c.nodeName !== 'w:object' && !all(el, 'a:blip').length) lost.add('Shapes and drawings');
    if (c.nodeName === 'w:object') lost.add('Files placed inside the document');
    return out;
  };

  // ---------------------------------------------------------------- a paragraph
  const counts = new Map<string, number[]>(); // where each list has counted to
  const tabSets = new Map<string, number>();
  let numbered = '';
  const label = (numId: string, lvl: number) => {
    const l = lists.get(numId); if (!l) return '';
    const key = l.again ? numId : 'a' + l.abs, at = counts.get(key) ?? [];
    at[lvl] = (at[lvl] ?? (l.levels.get(lvl)?.start ?? 1) - 1) + 1; at.length = lvl + 1; counts.set(key, at);
    return (l.levels.get(lvl)?.text ?? '').replace(/%(\d)/g, (_, k) => String(at[Number(k) - 1] ?? 1));
  };
  const para = async (p: Element, ctx: Ctx): Promise<Block[]> => {
    const pr = kid(p, 'w:pPr'), style = val(kid(pr, 'w:pStyle')) ?? S.normal, direct = S.para(pr), info = S.list.get(style), look = S.over<ParaLook>(S.dPara, ctx.cell?.para, S.paraOf(style), direct);
    const running = ctx.story.running, level = running ? 0 : levelOf(style, direct.outline);
    // What the words look like before any of their own settings, and what the page gives them already.
    const runLook = S.over<RunLook>(S.dRun, ctx.cell?.run, S.runOf(style));
    const to = level ? headLook[level] : { font: base.font, pt: base.pt, color: base.color, bold: !!ctx.cell?.head }; // a heading cell is bold by itself
    const l = look.numId && look.numId !== '0' ? lists.get(look.numId) : undefined;
    let list = l && look.numId ? { numId: look.numId, lvl: Math.max(0, Math.min(8, look.lvl ?? [...l.levels].find(([, x]) => x.text === '%none')?.[0] ?? 0)) } : null;
    const stops = (look.tabs ?? []).filter((t) => t.val !== 'clear' && t.val !== 'bar'), sheet: P = { ctx, run: runLook, to, before: [], after: [], stops: [...stops], tab: 0, points: [] };
    if (!running && all(p, 'w:tab').some((t) => t.parentElement?.nodeName === 'w:r') && stops.length) {
      const key = stops.map((t) => t.pos).join(','); tabSets.set(key, (tabSets.get(key) ?? 0) + 1);
      if (stops.some((t) => !['left', 'start', 'num'].includes(t.val))) lost.add('Tab stops that line text up on the right, in the middle or on a decimal point');
    }
    if (look.rtl) lost.add('Right-to-left paragraphs');
    if (kid(pr, 'w:framePr')) lost.add('The exact place of text in frames');
    if (all(p, 'w:rPrChange').length || kid(pr, 'w:pPrChange')) lost.add('Tracked changes to how text looks (we kept the new look)');
    if (!running) for (const s of all(p, 'w:softHyphen')) s.remove();
    let inner = await runs(p, sheet);
    // A whole paragraph that came or went is one suggestion, and goes with its words.
    const mark = kid(pr, 'w:rPr'), came = mark && kid(mark, 'w:ins') ? 'ins' : mark && kid(mark, 'w:del') ? 'del' : '';
    if (came) {
      if (new RegExp(`^(<${came} [^>]*>(?:(?!</${came}>).)*</${came}>)+$`).test(inner)) inner = inner.replace(new RegExp(`<${came} data-s=""`, 'g'), `<${came} data-s="" block="true"`);
      else if (inner) lost.add('Tracked changes to paragraph breaks (we kept the text as it is now)');
    }
    for (const t of sheet.points) { placed.add(t); t.quote = (p.textContent ?? '').trim().slice(0, 160); if (inner.replace(/<[^>]*>|\u0001/g, '')) inner = `<span data-comment="${t.id}">${inner.split(BREAK).join(`</span>${BREAK}<span data-comment="${t.id}">`)}</span>`; }
    // A numbered heading keeps its number as words.
    if (level && list) { const n = label(list.numId, list.lvl); if (n && l!.levels.get(list.lvl)?.fmt !== 'bullet') { inner = esc(n) + ' ' + inner; numbered = 'yes'; } list = null; }
    const edges = Object.entries(look.edges ?? {}).filter(([, e]) => e), bare = !inner.replace(/<br>|\u0001/g, '').trim();
    if (bare && edges.length === 1 && edges[0][0] === 'b' && !sheet.after.length && !sheet.before.length && !list) return [block('<hr>', { style, tag: 'hr' })];
    const box = edges.length || look.fill ? { ...Object.fromEntries(edges), ...(look.pad ? { pad: look.pad } : {}), ...(look.fill ? { fill: look.fill } : {}) } : null;
    // An equation on a line of its own stands in the middle, as it does in Word.
    if (!look.jc && /^(?:<span data-equation="[^"]*" data-display=""><\/span>(?:<br>)?)+$/.test(inner.replace(MARKS, ''))) look.jc = 'center';
    const attrs = paraAttrs(look, { level, list: !!list, cell: !!ctx.cell, running, pt: runLook.pt ?? base.pt }) + (box ? ` data-box="${esc(JSON.stringify(box))}"` : '') + (info?.name === 'caption' ? ' data-pstyle="caption"' : '');
    const quote = !running && !ctx.cell && /^(intense )?quote$/.test(info?.name ?? ''), toc = !running && /^toc (\d|heading)$/.test(info?.name ?? '');
    const tick = /^((?:<[^>]+>)*)\s*([☐☑☒])\s?/.exec(inner), check = tick && !level && !running && !ctx.cell ? tick[2] !== '☐' : null;
    if (check !== null) { inner = tick![1] + inner.slice(tick![0].length); list = null; }
    const tag = level ? 'h' + level : 'p', pieces = inner.split(BREAK), out: Block[] = sheet.before.map((x) => block(x, { style, tag: 'box' }));
    // The small space our own files leave after a table.
    if (bare && info?.name === 'after table') return out;
    const breakBefore = look.breakBefore && !running && !ctx.cell;
    if (breakBefore && bare && !sheet.after.length) return [...out, block('<div data-doc-page-break=""></div>', { style, tag: 'break' })];
    pieces.forEach((x, i) => {
      if (i && !ctx.cell && !running) out.push(block('<div data-doc-page-break=""></div>', { style, tag: 'break' }));
      const empty = !x.replace(/<br>/g, '').trim();
      // A page break alone in its paragraph leaves no empty line behind.
      if (empty && pieces.length > 1) return;
      out.push(block(empty ? `<p${breakBefore && !i ? ' data-break-before="true"' : ''}></p>` : `<${tag}${attrs}${breakBefore && !i ? ' data-break-before="true"' : ''}>${x}</${tag}>`, { list, style, tight: !!look.tight, left: look.left ?? 0, empty, toc, quote, check: i ? null : check, tag }));
    });
    for (const x of sheet.after) out.push(block(x, { style, tag: 'box' }));
    // The words of an empty paragraph that only held a box go with it.
    return sheet.after.length + sheet.before.length && bare ? out.filter((b) => !(b.tag === tag && b.empty)) : out;
  };
  const block = (html: string, more: Partial<Block>): Block => ({ html, list: null, style: '', tight: false, left: 0, empty: false, toc: false, quote: false, check: null, tag: 'p', ...more });
  // Its settings, only where they differ from what the page does by itself.
  const paraAttrs = (l: ParaLook, at: { level: number; list: boolean; cell: boolean; running: boolean; pt: number }) => {
    const css: string[] = [], data: string[] = [];
    const jc = l.jc === 'center' ? 'center' : l.jc === 'right' || l.jc === 'end' ? 'right' : l.jc === 'both' || l.jc === 'distribute' ? 'justify' : '';
    if (jc) css.push('text-align:' + jc);
    if (!at.running) {
      const h = HEAD[at.level], pt = at.level ? headLook[at.level].pt : at.pt, before = Math.min(200, l.before ?? 0), after = Math.min(200, l.after ?? 0);
      if (!near(before, h ? h.before * pt : 0, h ? 2 : 0.6)) { css.push(`margin-top:${round(before)}pt`); data.push(`data-space-before="${round(before)}"`); }
      if (!near(after, at.cell ? 0 : h ? h.after * pt : AFTER, h ? 2 : 0.6)) { css.push(`margin-bottom:${round(after)}pt`); data.push(`data-space-after="${round(after)}"`); }
      const line = lineOf(l, at.pt);
      if (!near(line, spacing, 0.03) && line > 0.4 && line < 6) css.push('line-height:' + line);
      if (l.keepNext && !at.level) data.push('data-keep-next="true"');
      if (at.level && l.keepNext === false) data.push('data-keep-next="false"');
      if (!l.keepLines && !at.level && !at.cell) data.push('data-keep-lines="false"');
      if (l.widow === false) data.push('data-widow="false"');
      if (!at.list) { if (l.left) data.push(`data-indent-px="${Math.min(l.left, 600)}"`); if (l.first) data.push(`data-first-line="${l.first}"`); }
    }
    if (l.right && !at.list) data.push(`data-indent-right="${Math.min(l.right, 400)}"`);
    return (css.length ? ` style="${css.join(';')}"` : '') + (data.length ? ' ' + data.join(' ') : '');
  };

  // ---------------------------------------------------------------- blocks in order, with lists put back together
  let toldList = false;
  async function blocks(source: Element[], ctx: Ctx): Promise<string> {
    const items: Block[] = [];
    const add = async (els: Element[]) => {
      for (const el of els) {
        if (el.nodeName === 'w:p') items.push(...(await para(el, ctx)));
        else if (el.nodeName === 'w:tbl') {
          if (ctx.depth > 8) continue;
          const html = await tableHtml(el, S, { room, lost: (w) => lost.add(w), cell: (e, look) => blocks(e, { ...ctx, cell: look, depth: ctx.depth + 1 }) });
          if (html) items.push(block(html, { tag: 'table' }));
        } else if (el.nodeName === 'w:sdt') {
          const c = kid(el, 'w:sdtContent');
          if (/table of contents/i.test(val(all(kid(el, 'w:sdtPr'), 'w:docPartGallery')[0]) ?? '')) items.push(block('', { toc: true }));
          else await add(kids(c));
        } else if (['w:customXml', 'w:ins', 'w:moveTo'].includes(el.nodeName)) await add(kids(el));
        else if (el.nodeName === 'w:commentRangeStart') { const t = threadOf(el.getAttribute('w:id') ?? ''); if (t && !t.done) openNow.add(t); }
        else if (el.nodeName === 'w:commentRangeEnd') { const t = threadOf(el.getAttribute('w:id') ?? ''); if (t) openNow.delete(t); }
        else if (el.nodeName === 'w:altChunk') lost.add('Files placed inside the document');
      }
    };
    await add(source);
    let out = '', group = '';
    const stack: { tag: string; lvl: number; key: string; numId: string; type: string; left: number }[] = [];
    const close = (to: number) => { while (stack.length && stack[stack.length - 1].lvl >= to) out += `</li></${stack.pop()!.tag}>`; };
    const ticks: number[] = []; // how far in each tick list inside another stands
    const leave = (next = '') => { if (group && group !== next) { out += group === 'quote' ? '</blockquote>' : group === 'check' ? '</li></ul>'.repeat(ticks.length) : ''; group = ''; ticks.length = 0; } };
    for (let i = 0; i < items.length; i++) {
      const b = items[i];
      // “No space between paragraphs of the same style” belongs to the pair, so it is worked out here.
      if (b.tight && !b.empty) {
        if (items[i + 1]?.style === b.style && items[i + 1].tag === b.tag) b.html = setSpace(b.html, 'after');
        if (items[i - 1]?.style === b.style && items[i - 1].tag === b.tag) b.html = setSpace(b.html, 'before');
      }
      if (b.toc) { close(0); if (group !== 'toc') { leave(); out += '<nav data-toc=""></nav>'; group = 'toc'; } continue; }
      if (b.list) {
        leave();
        const l = lists.get(b.list.numId)!, lv = l.levels.get(b.list.lvl) ?? { fmt: 'bullet', text: '', start: 1 }, bullet = lv.fmt === 'bullet' || lv.fmt === 'none', tag = bullet ? 'ul' : 'ol', shape = bullet ? bulletOf(lv.text) : '', type = !bullet ? listTypeOf(lv.fmt) : shape === ['', 'circle', 'square'][Math.min(2, b.list.lvl)] ? '' : shape || 'disc', key = l.again ? b.list.numId : 'a' + l.abs;
        if (!bullet && /%\d.*%\d/.test(lv.text) && !/^%1(\.%\d)+$/.test(lv.text) && !toldList) { toldList = true; lost.add('List numbers with several parts, such as 1.1 (each level counts by itself)'); }
        const counted = counts.get(key) ?? [], n = (counted[b.list.lvl] ?? lv.start - 1) + 1;
        counted[b.list.lvl] = n; counted.length = b.list.lvl + 1; counts.set(key, counted);
        close(b.list.lvl + 1);
        const top = stack[stack.length - 1];
        if (top && top.lvl === b.list.lvl && top.tag === tag && (tag === 'ul' || top.key === key)) out += '</li><li>';
        else {
          if (top && top.lvl === b.list.lvl) close(b.list.lvl);
          const scheme = bullet ? '' : [...l.levels.values()].some((x) => /%1.*%2/.test(x.text)) ? ' data-scheme="legal"' : '';
          out += `<${tag}${!bullet && type !== '1' ? ` type="${type}"` : ''}${!bullet && n !== 1 ? ` start="${n}"` : ''}${bullet && type ? ` data-bullet="${type}"` : ''}${scheme}><li>`;
          stack.push({ tag, lvl: b.list.lvl, key, numId: b.list.numId, type, left: lv.left ?? b.left });
        }
        out += b.html || '<p></p>';
        continue;
      }
      // Text set in as far as the item above it goes on with that item.
      const top = stack[stack.length - 1];
      if (top && b.left > 0 && b.left === top.left && b.tag === 'p' && !b.empty && b.check === null) { out += b.html.replace(/ data-(indent-px|first-line)="[^"]*"/g, ''); continue; }
      close(0);
      if (b.check !== null) { 
        leave('check'); group = 'check';
        while (ticks.length > 1 && b.left < ticks[ticks.length - 1]) { ticks.pop(); out += '</li></ul>'; }
        if (!ticks.length || b.left > ticks[ticks.length - 1]) { ticks.push(b.left); out += '<ul data-type="taskList">'; } else out += '</li>';
        out += `<li data-type="taskItem" data-checked="${b.check}">${b.html.replace(/ data-(indent-px|first-line)="[^"]*"/g, '')}`;
        continue;
      }
      if (group === 'check' && b.left > 0 && b.left === ticks[ticks.length - 1] && b.tag === 'p' && !b.empty) { out += b.html.replace(/ data-(indent-px|first-line)="[^"]*"/g, ''); continue; }
      if (b.quote) { if (group !== 'quote') { leave(); out += '<blockquote>'; group = 'quote'; } out += b.html.replace(/ data-(indent-px|first-line|indent-right)="[^"]*"/g, ''); continue; }
      leave();
      out += b.html;
    }
    close(0); leave();
    return out;
  }
  const setSpace = (html: string, side: 'before' | 'after') => {
    const prop = side === 'after' ? 'margin-bottom' : 'margin-top', data = 'data-space-' + side;
    return html.replace(/^<(\w+)([^>]*)>/, (_, tag, a: string) => {
      a = a.replace(new RegExp(`;?${prop}:[^;"]*`), '').replace(new RegExp(` ${data}="[^"]*"`), '').replace(/ style=";?"/, '').replace('style=";', 'style="');
      if (side === 'before' && !/^h/.test(tag)) return `<${tag}${a}>`;
      return `<${tag}${/ style="/.test(a) ? a.replace(' style="', ` style="${prop}:0pt;`) : `${a} style="${prop}:0pt"`} ${data}="0">`;
    });
  };

  // ---------------------------------------------------------------- the page and its sections
  type Section = { els: Element[]; pr: Element | null };
  const sections: Section[] = [];
  let els: Element[] = [];
  const flatBody = (list: Element[]): Element[] => list.flatMap((el) => (el.nodeName === 'w:sdt' && all(el, 'w:sectPr').length ? flatBody(kids(kid(el, 'w:sdtContent'))) : el.nodeName === 'w:customXml' ? flatBody(kids(el)) : [el]));
  for (const el of flatBody(kids(body))) {
    if (el.nodeName === 'w:sectPr') { sections.push({ els, pr: el }); els = []; continue; }
    const pr = el.nodeName === 'w:p' ? kid(kid(el, 'w:pPr'), 'w:sectPr') : null;
    if (!pr) { els.push(el); continue; }
    if (all(el, 'w:r').length) els.push(el); // an empty paragraph here only held the section's settings
    sections.push({ els, pr }); els = [];
  }
  if (els.length || !sections.length) sections.push({ els, pr: null });
  const pageOf = (s: Section) => {
    const size = kid(s.pr, 'w:pgSz'), mar = kid(s.pr, 'w:pgMar'), cols = kid(s.pr, 'w:cols'), w = num(size, 'w:w') ?? 11906, h = num(size, 'w:h') ?? 16838;
    const side = (k: string, d: number) => Math.max(0, Math.min(400, Math.round(Math.abs(num(mar, 'w:' + k) ?? d) / 15)));
    const count = Math.max(1, num(cols, 'w:num') ?? (kids(cols).length || 1));
    if (count > 3) lost.add('More than three columns');
    if (cols?.getAttribute('w:equalWidth') === '0' && kids(cols).length > 1 && new Set(kids(cols).map((c) => c.getAttribute('w:w'))).size > 1) lost.add('Columns of different widths');
    if (isOn(kid(s.pr, 'w:vAlign')) && !['top', null].includes(val(kid(s.pr, 'w:vAlign')))) lost.add('Text centred from top to bottom of the page');
    return { w, h, land: w > h, margin: { top: side('top', 1440), bottom: side('bottom', 1440), left: side('left', 1440) + side('gutter', 0), right: side('right', 1440) }, header: side('header', 708), footer: side('footer', 708), columns: Math.min(3, count), first: isOn(kid(s.pr, 'w:titlePg')) };
  };
  const pages = sections.map(pageOf), first = pages[0];
  const short = Math.min(first.w, first.h), long = Math.max(first.w, first.h);
  if (!near(short, 11906, 60) || !near(long, 16838, 60)) lost.add(`The paper size (${round(short / 56.7, 10)} × ${round(long / 56.7, 10)} cm in the file; pages here are A4)`);
  if (pages.some((p) => !near(Math.min(p.w, p.h), short, 60) || !near(Math.max(p.w, p.h), long, 60))) lost.add('Different paper sizes in one document');
  if (pages.some((p) => !p.land === !first.land && Object.entries(p.margin).some(([k, v]) => !near(v, first.margin[k as 'top'], 4)))) lost.add('Different margins in different parts');
  const room = (first.land ? 1123 : 794) - first.margin.left - first.margin.right;

  // Headers and footers. A section that says nothing has the one before it.
  const running: Record<string, string> = {}, even = isOn(kid(settings?.documentElement, 'w:evenAndOddHeaders'));
  const made = new Map<string, string>();
  const partHtml = async (rid: string) => {
    const r = main.rels.get(rid); if (!r || r.external) return '';
    const path = 'word/' + r.target.replace(/^\/?(word\/)?/, '');
    if (!made.has(path)) made.set(path, await blocks(kids(z.xml(path)?.documentElement), { story: { rels: relsOf(path.replace(/([^/]+)$/, '_rels/$1.rels')), running: true }, depth: 1 }));
    return made.get(path)!;
  };
  type Refs = Record<string, string>;
  const refsOf = (s: Section, part: 'header' | 'footer', was: Refs): Refs => ({ ...was, ...Object.fromEntries(kids(s.pr).filter((c) => c.nodeName === `w:${part}Reference`).map((c) => [c.getAttribute('w:type') ?? 'default', c.getAttribute('r:id') ?? ''])) });
  const SLOT: Record<string, string> = { default: '', first: 'First', even: 'Even' };
  let refs: Record<'header' | 'footer', Refs> = { header: {}, footer: {} }, ids = { header: '', footer: '' }, html = '';
  if (pages.slice(1).some((p, i) => p.first && kids(sections[i + 1].pr).some((c) => /^w:(header|footer)Reference$/.test(c.nodeName) && c.getAttribute('w:type') === 'first'))) lost.add('A different first page in the later parts of the document');
  for (const [i, s] of sections.entries()) {
    const page = pages[i], next = { header: refsOf(s, 'header', refs.header), footer: refsOf(s, 'footer', refs.footer) };
    for (const part of ['header', 'footer'] as const) {
      const words = async (r: Refs) => JSON.stringify([await partHtml(r.default ?? ''), even ? await partHtml(r.even ?? '') : '']);
      if (i && (await words(next[part])) === (await words(refs[part]))) continue;
      const id = i ? 'w' + i + part[0] : '';
      ids = { ...ids, [part]: id };
      for (const [type, rid] of Object.entries(next[part])) {
        if ((type === 'first' && (i || !first.first)) || (type === 'even' && !even)) continue;
        const h = await partHtml(rid);
        if (h.replace(/<p[^>]*><\/p>/g, '')) running[(id ? id + ':' : '') + part + SLOT[type]] = h;
      }
      if (i && !Object.keys(running).some((k) => k.startsWith(id + ':'))) running[`${id}:${part}`] = '<p></p>';
    }
    refs = next;
    const inner = await blocks(s.els, { story: main, depth: 0 }), type = val(kid(s.pr, 'w:type')) ?? 'nextPage', newPage = !['continuous', 'nextColumn'].includes(type);
    if (!inner && i === sections.length - 1 && !newPage) continue;
    const own = i > 0 && (newPage || page.columns !== first.columns || page.land !== first.land || ids.header || ids.footer);
    html += own ? `<section data-doc-section="" data-columns="${page.columns}"${newPage ? ' data-new-page=""' : ''}${page.land !== first.land ? ` data-orient="${page.land ? 'landscape' : 'portrait'}"` : ''}${ids.header ? ` data-header-id="${ids.header}"` : ''}${ids.footer ? ` data-footer-id="${ids.footer}"` : ''}>${inner || '<p></p>'}</section>` : inner;
  }
  if (numbered) lost.add('Automatic numbers in headings (they are kept as plain text)');
  html = own.finish(html); // word/readWord
  for (const t of threads) t.quote = t.quote.replace(MARKS, '');
  if (/data-(new-page|break-before)/.test(html) === false) html = html.replace(/^(<p><\/p>)+/, '');
  // No more than one empty line in a row, and none at the end.
  html = html.replace(/(<p><\/p>){3,}/g, '<p></p><p></p>').replace(/^(<p><\/p>)+|(<p><\/p>)+$/g, '');
  const unplaced = threads.filter((t) => !t.done && !placed.has(t));
  if (unplaced.length) lost.add('Comments on something that is not text');
  if (all(settings, 'w:documentProtection').some((e) => ['1', 'true', 'on'].includes(e.getAttribute('w:enforcement') ?? ''))) lost.add('The limits on who can change the file (sharing here decides that)');
  if ([...all(body, 'w:sdt')].some((s) => ['w:dropDownList', 'w:comboBox', 'w:date'].some((t) => all(kid(s, 'w:sdtPr'), t).length)) || all(body, 'w:ffData').length) lost.add('Form boxes (their words are kept)');
  if ([...made.keys()].some((p) => /WaterMark/i.test(z.text(p))) && !own.layout({}).watermark) lost.add('A watermark that is a picture');

  // Tab stops belong to the whole document here: the ones most paragraphs use.
  const tabs = [...tabSets].sort((a, b) => b[1] - a[1]);
  if (tabs.length > 1) lost.add('Tab stops that change from paragraph to paragraph (the most used ones are kept)');
  const start = kid(sections[0].pr, 'w:pgNumType'), fmt = listTypeOf(start?.getAttribute('w:fmt') ?? ''), back = isOn(kid(settings?.documentElement, 'w:displayBackgroundShape')) ? kid(body.parentElement, 'w:background')?.getAttribute('w:color') : null;
  const layout: Partial<Layout> = own.layout({ // word/readWord
    paged: true, sized: true, hfRich: true, font: base.font, pt: base.pt, lineSpacing: spacing, orientation: first.land ? 'landscape' : 'portrait', columns: first.columns, margin: first.margin,
    headerDistance: first.header, footerDistance: first.footer, pageNumberStart: num(start, 'w:start') ?? 1, ...(first.first ? { firstDifferent: true } : {}), ...(even ? { evenDifferent: true } : {}), ...(fmt !== '1' ? { numberFormat: fmt as 'a' } : {}),
    ...(tabs.length ? { tabs: tabs[0][0].split(',').map(Number).slice(0, 30) } : {}), ...(back && /^[0-9a-f]{6}$/i.test(back) && !/^f{6}$/i.test(back) ? { pageColour: '#' + back.toLowerCase() } : {}), ...(Object.keys(styles).length ? { styles } : {}),
  });
  const coreTitle = all(z.xml('docProps/core.xml'), 'dc:title')[0]?.textContent?.trim();
  // A heading at the very top names the document. It stays in the text too: the page shows nothing but its words.
  const top = /^<(h1|p(?= [^>]*data-pstyle="title"))[^>]*>(.*?)<\/\1>/.exec(html), topText = top ? new DOMParser().parseFromString(top[2], 'text/html').body.textContent?.trim() ?? '' : '';
  return {
    html: html || '<p></p>', title: (topText || name.replace(/\.docx$/i, '') || coreTitle || 'Word document').slice(0, 200), lost: [...lost],
    start: { layout, running, comments: threads.filter((t) => t.done || placed.has(t)).map(({ from: _f, ...t }) => (void _f, { ...t, replies: t.replies.sort((a, b) => a.at - b.at) })) as WordComment[] },
  };
}

// The nearest of our box colours to the one in the file.
const toneOf = (el: Element) => {
  const c = all(el, 'wps:spPr').flatMap((s) => kids(s)).filter((x) => x.nodeName === 'a:solidFill').flatMap((x) => all(x, 'a:srgbClr'))[0]?.getAttribute('val') ?? all(el, 'v:shape')[0]?.getAttribute('fillcolor')?.replace('#', '') ?? '';
  const rgb = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (!/^[0-9a-f]{6}$/i.test(c)) return 'mist';
  const want = rgb(c);
  return [...BOX_TONES].sort((a, b) => [a, b].map((t) => rgb(t.bg.slice(1)).reduce((n, v, i) => n + (v - want[i]) ** 2, 0)).reduce((x, y) => x - y))[0].key;
};
const blobUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(b);
  });
