import type { DocStyles, Layout, TextStyle } from '../documentLayout';
import { BULLETS, type HeadScheme } from '../numbering';
import { isCap, LIST_NAMES, listOf, newAnchor, type Show } from '../refs';
import { lookOf } from '../styles';
import { readBorder, readLines, readWatermark, type BorderLine } from './pageExtrasCore';

// What this part of Collab reads from a Word file, whatever reads the rest (lib/docxImport.ts): paragraph styles,
// numbered headings and lists, captions, cross-references, contents and index fields, and the page's extras. It goes
// over the file's text before it is read, leaves a mark (one private character, never in real text) where each thing
// is, and turns the marks into ours in the finished HTML.
type Parts = { text: (path: string) => string; xml: (path: string) => Document | null };
type Mark = { para?: { pstyle?: string; cap?: string; anchor?: string; quiet?: boolean; plain?: boolean; legal?: boolean; bullet?: string }; list?: string; html?: string; note?: string };
const BASE = 0xf0000, MOST = 60000;
/** Any of the marks: a comment's quote can hold one, and is read without them. */
export const MARKS = /[\u{F0000}-\u{FFFFD}]/gu;
const kids = (el: Element | null | undefined) => (el ? Array.from(el.children) : []);
const kid = (el: Element | null | undefined, name: string) => kids(el).find((c) => c.nodeName === name) ?? null;
const all = (el: Element | Document | null | undefined, name: string) => Array.from(el?.getElementsByTagName(name) ?? []);
const val = (el: Element | null | undefined) => el?.getAttribute('w:val') ?? null;
const isOn = (el: Element | null | undefined) => !!el && !['0', 'false', 'none', 'off'].includes(val(el) ?? '');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const hex = (c: string | null | undefined) => (c && /^[0-9a-f]{6}$/i.test(c) ? '#' + c.toLowerCase() : null);
const paraOf = (el: Element | null) => { for (let x = el; x; x = x.parentElement) if (x.nodeName === 'w:p') return x; return null; };
const wordsOf = (el: Element) => all(el, 'w:t').map((t) => t.textContent ?? '').join('');
/** A watermark drawn in a header: it is the page's, not the header's. */
export const isWatermark = (el: Element) => all(el, 'v:shape').some((s) => /PowerPlusWaterMark|WordPictureWatermark/i.test(s.getAttribute('id') ?? '')) || all(el, 'wp:docPr').some((d) => /watermark/i.test(d.getAttribute('name') ?? ''));

export function readWord(z: Parts, body: Element) {
  const marks: Mark[] = [], doc = body.ownerDocument, layout: Partial<Layout> = {}, styles: DocStyles = {};
  const make = (name: string, attrs: Record<string, string> = {}) => { const e = doc.createElementNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main', name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const token = (m: Mark): Element | null => {
    if (marks.length >= MOST) return null;
    const r = make('w:r'), t = make('w:t');
    t.textContent = String.fromCodePoint(BASE + marks.push(m) - 1);
    r.append(t);
    return r;
  };
  const about = new Map<Element, NonNullable<Mark['para']>>(), say = (p: Element, more: Mark['para']) => about.set(p, { ...about.get(p), ...more });

  // ---------------------------------------------------------------- the page
  const settings = z.xml('word/settings.xml'), styleDoc = z.xml('word/styles.xml'), sect = all(body, 'w:sectPr')[0];
  const ln = kid(sect, 'w:lnNumType');
  if (ln) layout.lineNumbers = readLines({ every: Number(ln.getAttribute('w:countBy')) || 1, each: ['continuous', 'newSection'].includes(ln.getAttribute('w:restart') ?? '') ? 'doc' : 'page' });
  const edge = kids(kid(sect, 'w:pgBorders')).find((b) => !['nil', 'none'].includes(val(b) ?? ''));
  if (edge) { const v = val(edge) ?? '', line: BorderLine = /double|triple|thinThick|thickThin/i.test(v) ? 'double' : /dot/i.test(v) && !/dash/i.test(v) ? 'dotted' : /dash/i.test(v) ? 'dashed' : 'solid'; layout.pageBorder = readBorder({ line, pt: (Number(edge.getAttribute('w:sz')) || 8) / 8, color: hex(edge.getAttribute('w:color')) ?? '#262420' }); }
  if (isOn(all(settings, 'w:autoHyphenation')[0])) layout.hyphenate = true;
  const lang = all(all(styleDoc, 'w:rPrDefault')[0], 'w:lang')[0]?.getAttribute('w:val');
  if (lang && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang)) layout.language = lang;
  for (let i = 1; i <= 30 && !layout.watermark; i++) {
    const path = `word/header${i}.xml`;
    if (!/WaterMark/i.test(z.text(path))) continue;
    const shape = all(z.xml(path), 'v:shape').find((s) => /WaterMark/i.test(s.getAttribute('id') ?? '')), text = shape && all(shape, 'v:textpath')[0]?.getAttribute('string');
    if (text) layout.watermark = readWatermark({ text, flat: !/rotation:/i.test(shape.getAttribute('style') ?? '') });
  }

  // ---------------------------------------------------------------- styles
  const styleOf = new Map(all(styleDoc, 'w:style').filter((s) => s.getAttribute('w:type') === 'paragraph').map((s) => [s.getAttribute('w:styleId') ?? '', s])), nameOf = (id: string) => (val(kid(styleOf.get(id), 'w:name')) ?? '').toLowerCase();
  const chain = (id: string) => { const out: Element[] = []; for (let s = styleOf.get(id); s && out.length < 10 && !out.includes(s); s = styleOf.get(val(kid(s, 'w:basedOn')) ?? '')) if (s.getAttribute('w:default') !== '1') out.push(s); return out; };
  const said = (id: string, part: 'w:rPr' | 'w:pPr', name: string) => { for (const s of chain(id)) { const e = kid(kid(s, part), name); if (e) return e; } return null; };
  const levelOf = (id: string) => { const m = /^heading (\d)$/.exec(nameOf(id)); return m ? Math.min(6, Number(m[1])) : 0; };
  // What a style doesn't say, Word takes from its Normal style and then the document. Ours start from their own look, so
  // it is written down.
  const plain = [...styleOf.values()].find((s) => s.getAttribute('w:default') === '1'), usual = (part: 'w:rPr' | 'w:pPr', name: string) => kid(kid(plain, part), name) ?? kid(kid(all(styleDoc, `${part}Default`)[0], part), name);
  const look = (id: string, key: string): TextStyle => {
    const r = (n: string) => said(id, 'w:rPr', n) ?? usual('w:rPr', n), p = (n: string) => said(id, 'w:pPr', n) ?? usual('w:pPr', n), out: TextStyle = {}, n = (e: Element | null, a: string) => { const v = e?.getAttribute(a); return v == null || !Number.isFinite(Number(v)) ? undefined : Number(v); };
    const family = r('w:rFonts')?.getAttribute('w:ascii'), size = Number(val(r('w:sz'))), color = val(r('w:color')), jc = val(p('w:jc')), sp = p('w:spacing'), ind = p('w:ind'), side = (a: string) => n(said(id, 'w:pPr', 'w:spacing'), a) ?? n(usual('w:pPr', 'w:spacing'), a), line = side('w:line');
    if (family) out.family = family; if (size) out.pt = size / 2; if (hex(color) && hex(color) !== '#000000') out.color = hex(color); else if (lookOf(key).muted) out.color = '#262420';
    out.bold = isOn(r('w:b')); out.italic = isOn(r('w:i')); if (r('w:u')) out.underline = isOn(r('w:u'));
    if (jc) out.align = { center: 'center', right: 'right', end: 'right', both: 'justify', left: 'left', start: 'left' }[jc] ?? null;
    if (line && (sp!.getAttribute('w:lineRule') ?? 'auto') === 'auto') out.line = String(Math.round((line / 240) * 100) / 100);
    const before = side('w:before'), after = side('w:after'), left = n(ind, 'w:left') ?? n(ind, 'w:start'), right = n(ind, 'w:right') ?? n(ind, 'w:end'), first = n(ind, 'w:firstLine'), hang = n(ind, 'w:hanging');
    out.before = (before ?? 0) / 20; out.after = (after ?? 0) / 20;
    const built = lookOf(key);
    if (left || built.left) out.left = Math.round((left ?? 0) / 15); if (right || built.right) out.right = Math.round((right ?? 0) / 15); if (first || hang) out.first = Math.round((first ?? -hang!) / 15);
    return out;
  };
  const paras = all(body, 'w:p'), ids = new Map<string, string>();
  for (const p of paras) {
    const pr = kid(p, 'w:pPr'), ps = kid(pr, 'w:pStyle'), id = val(ps) ?? '', name = nameOf(id);
    if (!id || !wordsOf(p).trim()) continue;
    // Title, Subtitle, Quote and the styles somebody made: ours too. A style that is a heading or a list is read as one.
    let key = name === 'title' || name === 'subtitle' || name === 'quote' ? name : ids.get(id);
    if (!key && (/^Owns/.test(id) || ['1', 'true'].includes(styleOf.get(id)?.getAttribute('w:customStyle') ?? '')) && !levelOf(id) && !said(id, 'w:pPr', 'w:outlineLvl') && !said(id, 'w:pPr', 'w:numPr') && ids.size < 40 && !chain(id).some((s) => levelOf(s.getAttribute('w:styleId') ?? ''))) key = 's-w' + id.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24) + ids.size;
    if (!key || kid(pr, 'w:numPr')) continue;
    if (!styles[key]) styles[key] = { ...look(id, key), ...(key.startsWith('s-') ? { name: (val(kid(styleOf.get(id), 'w:name')) ?? id).slice(0, 60) } : {}) };
    ids.set(id, key); ps!.remove(); say(p, { pstyle: key });
  }

  // ---------------------------------------------------------------- numbers of headings and lists
  const numbering = z.xml('word/numbering.xml'), abstract = new Map(all(numbering, 'w:abstractNum').map((a) => [a.getAttribute('w:abstractNumId') ?? '', a]));
  const levels = new Map(all(numbering, 'w:num').map((n) => { const a = abstract.get(val(kid(n, 'w:abstractNumId')) ?? ''); return [n.getAttribute('w:numId') ?? '', new Map(kids(a).filter((x) => x.nodeName === 'w:lvl').map((l) => [Number(l.getAttribute('w:ilvl')), { fmt: val(kid(l, 'w:numFmt')) ?? 'bullet', text: val(kid(l, 'w:lvlText')) ?? '' }]))]; }));
  const numOf = (p: Element, id: string) => { const own = kid(kid(p, 'w:pPr'), 'w:numPr'), style = own && kid(own, 'w:numId') ? null : said(id, 'w:pPr', 'w:numPr'), at = own && kid(own, 'w:numId') ? own : style; const num = val(kid(at, 'w:numId')) ?? ''; return num && num !== '0' ? { num, lvl: Number(val(kid(own ?? at, 'w:ilvl')) ?? val(kid(at, 'w:ilvl')) ?? 0) || 0, levels: levels.get(num) } : null; };
  const headed = paras.map((p) => ({ p, id: val(kid(kid(p, 'w:pPr'), 'w:pStyle')) ?? '' })).filter((x) => levelOf(x.id) && wordsOf(x.p).trim()), numbered = headed.map((h) => ({ ...h, n: numOf(h.p, h.id) }));
  const first = numbered.find((h) => h.n?.levels)?.n?.levels, scheme: HeadScheme | null = !first ? null : /%1\.%2/.test(first.get(1)?.text ?? '') && first.get(0)?.fmt === 'decimal' ? (/^unit /i.test(first.get(0)!.text) ? 'unit' : 'legal') : first.get(0)?.fmt === 'upperRoman' && first.get(1)?.fmt === 'upperLetter' ? 'outline' : null;
  if (scheme) {
    layout.headNumbers = scheme;
    for (const h of numbered) {
      const pr = kid(h.p, 'w:pPr')!;
      kid(pr, 'w:numPr')?.remove();
      if (h.n) { const none = make('w:numPr'); none.append(make('w:numId', { 'w:val': '0' })); kid(pr, 'w:pStyle')!.after(none); } else say(h.p, { plain: true });
    }
  }
  const SIGNS: Record<string, string> = { o: 'circle', '\uf0a7': 'square', '\uf0d8': 'arrow', '\uf0fc': 'tick', '-': 'dash', ...Object.fromEntries(BULLETS.filter((b) => b.k !== 'disc').map((b) => [b.mark, b.k])) };
  for (const p of paras) {
    const id = val(kid(kid(p, 'w:pPr'), 'w:pStyle')) ?? '', n = levelOf(id) ? null : numOf(p, id), l = n?.levels?.get(n.lvl);
    if (!l) continue;
    if (l.fmt === 'bullet') { const k = SIGNS[l.text]; if (k) say(p, { bullet: k === ['disc', 'circle', 'square'][Math.min(2, n!.lvl)] ? '' : k }); } else if (/^%1\.%2/.test(n!.levels!.get(1)?.text ?? '') && n!.levels!.get(0)?.fmt === 'decimal') say(p, { legal: true });
  }

  // ---------------------------------------------------------------- borders and shading
  // Word draws a box outside the text; here it is inside its place on the page, so the text goes out by as much.
  for (const p of paras) {
    const pr = kid(p, 'w:pPr'), ind = kid(pr, 'w:ind'), lines = kids(kid(pr, 'w:pBdr')).filter((b) => !['nil', 'none'].includes(val(b) ?? 'none'));
    if (!ind || !lines.length) continue;
    for (const side of ['left', 'right']) {
      const a = ['w:' + side, side === 'left' ? 'w:start' : 'w:end'].find((x) => ind.hasAttribute(x)), b = lines.find((x) => x.nodeName === 'w:' + side), inside = b ? (Number(b.getAttribute('w:sz')) || 0) / 8 + (Number(b.getAttribute('w:space')) || 0) : 0;
      if (a && inside) ind.setAttribute(a, String(Math.max(0, Math.round(Number(ind.getAttribute(a)) - inside * 20))));
    }
  }

  // ---------------------------------------------------------------- fields
  const targets = new Map<string, string>(), anchorFor = (name: string) => { if (!targets.has(name)) targets.set(name, newAnchor()); return targets.get(name)!; };
  const starts = new Map(all(body, 'w:bookmarkStart').map((b) => [b.getAttribute('w:name') ?? '', b]));
  const quoted = (code: string) => /"((?:[^"\\]|\\.)*)"/.exec(code)?.[1]?.replace(/\\(.)/g, '$1') ?? code.trim().split(/\s+/)[1] ?? '';
  // What a field becomes: a mark in its place, or null to leave what it says.
  const caps: { p: Element; kind: string; at: Element }[] = [], pending: { at: Element; name: string; show: Show | 'ask'; now: string }[] = [];
  const inline = (code: string, now: string, at: Element): Element | null => {
    const name = /^\s*(\w+)/.exec(code)?.[1]?.toUpperCase() ?? '', arg = code.trim().split(/\s+/)[1] ?? '', p = paraOf(at);
    if (name === 'XE') { const [term, ...sub] = quoted(code).split(':').map((x) => x.trim()); return term ? token({ html: `<span data-index-entry="" data-term="${esc(term)}"${sub.length ? ` data-sub="${esc(sub.join(', '))}"` : ''}></span>` }) : null; }
    if (name === 'SEQ' && isCap(arg) && p) { const t = make('w:r'); caps.push({ p, kind: arg, at: t }); return t; }
    if (['REF', 'PAGEREF', 'NOTEREF'].includes(name) && starts.has(arg)) { const t = token({}); if (t) pending.push({ at: t, name: arg, show: name === 'PAGEREF' ? 'page' : name === 'NOTEREF' || /\\[wrn]\b/.test(code) ? 'num' : 'ask', now }); return t; }
    return null;
  };
  const listAt = (code: string, from: Element, to: Element) => {
    // Contents, a list of tables or an index: every line it wrote goes, and ours stands there.
    const name = /^\s*(\w+)/.exec(code)?.[1]?.toUpperCase(), kind = /\\c\s+"?(\w+)"?/.exec(code)?.[1], of = name === 'INDEX' ? 'index' : name === 'TOC' ? (kind ? (isCap(kind) ? kind : null) : 'headings') : null, a = paraOf(from), b = paraOf(to);
    if (!of || !a || !b || a.parentElement !== b.parentElement) return false;
    const t = token({ list: of === 'headings' ? 'headings' : of }), before = a.previousElementSibling;
    if (!t) return false;
    marks[marks.length - 1].note = /\\n\b/.test(code) ? '' : 'pages';
    if (before?.nodeName === 'w:p' && (/^toc heading$/.test(nameOf(val(kid(kid(before, 'w:pPr'), 'w:pStyle')) ?? '')) || wordsOf(before).trim() === LIST_NAMES[listOf(of)])) before.remove();
    const line = make('w:p'); line.append(t); a.before(line);
    for (let x: Element | null = a; x; ) { const next: Element | null = x === b ? null : x.nextElementSibling; x.remove(); x = next; }
    return true;
  };
  type Open = { begin: Element; code: string; sep: Element | null };
  const open: Open[] = [];
  for (const r of all(body, 'w:r')) {
    if (!r.isConnected || !body.contains(r)) continue;
    for (const c of kids(r)) {
      if (c.nodeName === 'w:instrText' && open.length) { const f = open[open.length - 1]; if (!f.sep) f.code += c.textContent ?? ''; }
      if (c.nodeName !== 'w:fldChar') continue;
      const type = c.getAttribute('w:fldCharType');
      if (type === 'begin') open.push({ begin: r, code: '', sep: null });
      else if (type === 'separate') { if (open.length) open[open.length - 1].sep = r; }
      else if (type === 'end') {
        const f = open.pop();
        if (!f || open.some((o) => /^\s*(TOC|INDEX)\b/i.test(o.code))) continue;
        if (/^\s*(TOC|INDEX)\b/i.test(f.code)) { listAt(f.code, f.begin, r); continue; }
        if (f.begin.parentElement !== r.parentElement) continue;
        const between: Element[] = []; for (let x: Element | null = f.begin; x; x = x === r ? null : x.nextElementSibling) between.push(x);
        const at = f.sep ? between.indexOf(f.sep) : -1, t = inline(f.code, at < 0 ? '' : between.slice(at).map(wordsOf).join(''), f.begin);
        if (t) { f.begin.before(t); between.forEach((x) => x.remove()); }
      }
    }
  }
  for (const f of all(body, 'w:fldSimple')) {
    if (!body.contains(f)) continue;
    const code = f.getAttribute('w:instr') ?? '';
    if (/^\s*(TOC|INDEX)\b/i.test(code)) { listAt(code, f, f); continue; }
    const t = inline(code, wordsOf(f), f);
    if (t) f.replaceWith(t);
  }
  // A caption keeps its words; its label and number are ours. Only when the label opens the paragraph.
  for (const { p, kind, at } of caps) {
    const texts = all(p, 'w:t'), before = texts.filter((t) => t.compareDocumentPosition(at) & Node.DOCUMENT_POSITION_FOLLOWING), after = texts.filter((t) => t.compareDocumentPosition(at) & Node.DOCUMENT_POSITION_PRECEDING);
    if (before.map((t) => t.textContent).join('').trim().split(/\s+/).length > 2) continue;
    before.forEach((t) => (t.textContent = ''));
    for (const t of after) { const s = (t.textContent ?? '').replace(/^[\s.:\u2013\u2014-]+/, ''); t.textContent = s; t.setAttribute('xml:space', 'preserve'); if (s) break; }
    say(p, { cap: kind }); at.remove();
  }
  // What each reference points to gets a name to be found by.
  const placed = new Set<string>();
  for (const r of pending) {
    const start = starts.get(r.name)!, p = paraOf(start) ?? (start.nextElementSibling?.nodeName === 'w:p' ? start.nextElementSibling : null), id = anchorFor(r.name), mark = marks[(all(r.at, 'w:t')[0].textContent!.codePointAt(0) ?? BASE) - BASE];
    if (!p) { mark.html = esc(r.now); continue; }
    const info = about.get(p), note = !info?.cap && r.show === 'num' ? all(p, 'w:footnoteReference').concat(all(p, 'w:endnoteReference')).find((n) => start.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) : null;
    const head = !!levelOf(val(kid(kid(p, 'w:pPr'), 'w:pStyle')) ?? ''), item = !!numOf(p, val(kid(kid(p, 'w:pPr'), 'w:pStyle')) ?? '');
    if (!placed.has(r.name)) {
      placed.add(r.name);
      if (note) { const t = token({ note: id }); if (t) paraRun(note).after(t); }
      else if (info?.cap || head || item) { if (info?.anchor) targets.set(r.name, info.anchor); else say(p, { anchor: id }); }
      else { const t = token({ html: `<span data-bookmark="" id="${id}" label="${esc((r.show === 'page' ? wordsOf(p) : r.now).trim().slice(0, 40) || 'Bookmark')}"></span>` }); if (t) (start.parentElement === p ? start : p.lastElementChild!).after(t); }
    }
    const show: Show = r.show !== 'ask' ? r.show : info?.cap ? (/^\S+\s+\d+$/.test(r.now.trim()) ? 'num' : new RegExp(`^${info.cap}\\s+\\d`).test(r.now.trim()) ? 'both' : 'text') : 'text';
    mark.html = `<span data-xref="" data-target="${esc(targets.get(r.name)!)}" data-show="${show}">${esc(r.now)}</span>`;
  }
  for (const p of paras) { if (body.contains(p) && wordsOf(p).trim() && isOn(kid(kid(p, 'w:pPr'), 'w:suppressLineNumbers')) && layout.lineNumbers) say(p, { quiet: true }); }
  for (const [p, para] of about) if (body.contains(p)) { const t = token({ para }); if (t) p.append(t); }

  return {
    /** What the page has, over what was read so far. */
    layout: (was: Partial<Layout>): Partial<Layout> => ({ ...was, ...layout, ...(Object.keys(styles).length ? { styles: { ...was.styles, ...styles } } : {}) }),
    /** The finished HTML with the marks turned into ours. */
    finish(html: string): string {
      if (!marks.length) return html;
      const page = new DOMParser().parseFromString(html, 'text/html'), walk = page.createTreeWalker(page.body, NodeFilter.SHOW_TEXT), texts: Text[] = [];
      while (walk.nextNode()) if ((walk.currentNode as Text).data.search(MARKS) >= 0) texts.push(walk.currentNode as Text);
      for (const t of texts) {
        for (let node: Text | null = t; node; ) {
          const at: number = node.data.search(MARKS);
          if (at < 0) break;
          const m = marks[node.data.codePointAt(at)! - BASE], rest: Text = node.splitText(at);
          rest.deleteData(0, 2);
          node = rest;
          if (!m) continue;
          const block = rest.parentElement?.closest('p, h1, h2, h3, h4, h5, h6');
          if (m.html) { const box = page.createElement('template'); box.innerHTML = m.html; rest.before(box.content); }
          else if (m.list && block) { const nav = page.createElement('nav'); nav.setAttribute('data-toc', ''); if (m.list !== 'headings') nav.setAttribute('data-of', m.list); if (m.note) nav.setAttribute('data-pages', 'true'); block.replaceWith(nav); break; }
          else if (m.note) { const sups: Element[] = [...page.querySelectorAll('sup[data-footnote]')].filter((s) => s.compareDocumentPosition(rest) & Node.DOCUMENT_POSITION_FOLLOWING); sups[sups.length - 1]?.setAttribute('data-id', m.note); }
          else if (m.para && block) {
            const x = m.para, li = block.closest('li');
            if (x.pstyle) block.setAttribute('data-pstyle', x.pstyle);
            if (x.cap) { block.setAttribute('data-cap-kind', x.cap); if (!block.hasAttribute('data-pstyle')) block.setAttribute('data-pstyle', 'caption'); }
            if (x.anchor) block.setAttribute('data-anchor', x.anchor);
            if (x.quiet) block.setAttribute('data-no-lines', 'true');
            if (x.plain) block.setAttribute('data-head-num', 'off');
            if (x.bullet !== undefined) { const ul = li?.parentElement; if (ul?.tagName === 'UL') { if (x.bullet) ul.setAttribute('data-bullet', x.bullet); else ul.removeAttribute('data-bullet'); } } // the usual one for its level needs no name
            if (x.legal) { let ol = li?.closest('ol'); for (let up = ol?.parentElement?.closest('ol'); up; up = ol?.parentElement?.closest('ol')) ol = up; if (ol && !ol.hasAttribute('data-scheme')) ol.setAttribute('data-scheme', 'legal'); }
          }
        }
      }
      return page.body.innerHTML.replace(MARKS, '');
    },
  };
}
const paraRun = (el: Element) => { let x = el; while (x.parentElement && x.nodeName !== 'w:r') x = x.parentElement; return x; };
