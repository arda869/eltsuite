import type { PDFContext, PDFDict, PDFDocument, PDFObject, PDFPage, PDFRawStream, PDFRef } from 'pdf-lib';
import { I6, at, inv, isDict, isName, latin1, mul, num, parseContent, type Arg, type M6, type Op } from './content';
import { PdfFont, type Code } from './fonts';

// Every letter on a page, in the order the page draws it: what it says, where it sits, how it looks
// and exactly which bytes put it there. Text inside form XObjects (shared headers, placed artwork)
// is read the same way. Letters are numbered from 0; the numbers are what saved edits refer to.

type Lib = typeof import('pdf-lib');
export type TextState = {
  font: PdfFont | null; fontName: string; tfs: number; tc: number; tw: number; th: number; rise: number; mode: number;
  fill: string; fillCs: string; rgb: string; ctm: M6; clip: Box | null; // fill: the page's own colour instructions
};
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type Glyph = {
  i: number; uni: string; c: Code; font: PdfFont; st: TextState;
  x: number; y: number; ax: number; ay: number; // where it starts, and where it moves on to
  ang: number; size: number; hs: number; skew: number; // in the page's own points
  stream: number; op: number; el: number; off: number; mc: number[];
};
export type Stream = { id: number; parent: number; parentOp: number; name: string; ref: PDFRef | null; obj: PDFObject | null; bytes: Uint8Array; ops: Op[]; res: PDFDict; depth: number };
export type Marked = { id: number; stream: number; op: number; mcid: number; actual: string | null; outer: number };
export type Rule = { stream: number; from: number; to: number; x0: number; x1: number; y: number; thick: number; used?: boolean };
export type Picture = { i: number; stream: number; op: number; name: string; ctm: M6; ref: PDFRef | null; inline?: boolean };
export type ShowState = { tlm: M6; tx: number; st: TextState; bt: number };
export type PageModel = { streams: Stream[]; glyphs: Glyph[]; marks: Marked[]; rules: Rule[]; pictures: Picture[]; shows: Map<string, ShowState>; fonts: PdfFont[]; frames: Box[]; view: { box: Box; rotate: number } };

export const MAX_GLYPHS = 60_000;
const hex2 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');
export const rgbHex = (r: number, g: number, b: number) => '#' + hex2(r) + hex2(g) + hex2(b);
const cmyk = (c: number, m: number, y: number, k: number) => rgbHex((1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k));

export class FontBook {
  private byRef = new Map<string, PdfFont>();
  constructor(private lib: Lib, private ctx: PDFContext) {}
  private std = new Map<string, { widthOfTextAtSize(t: string, s: number): number } | null>();
  // Widths of the standard fonts, which PDFs may leave out.
  width14 = (name: string, ch: string): number | null => {
    if (!this.std.has(name)) {
      const n = name.toLowerCase().replace(/[^a-z]/g, ''), b = /bold/.test(n), i = /italic|oblique/.test(n);
      const base = /^(arial|helvetica)/.test(n) ? ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'] : /^times/.test(n) ? ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'] : /^courier/.test(n) ? ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'] : /^symbol/.test(n) ? ['Symbol', 'Symbol', 'Symbol', 'Symbol'] : /^zapf/.test(n) ? ['ZapfDingbats', 'ZapfDingbats', 'ZapfDingbats', 'ZapfDingbats'] : null;
      const F = (this.lib as unknown as { StandardFontEmbedder: { for(n: string): { widthOfTextAtSize(t: string, s: number): number } } }).StandardFontEmbedder;
      this.std.set(name, base ? F.for(base[(b ? 1 : 0) + (i ? 2 : 0)]) : F.for('Helvetica'));
    }
    try { return this.std.get(name)!.widthOfTextAtSize(ch, 1000); } catch { return null; }
  };
  get(res: PDFDict | undefined, name: string): PdfFont | null {
    const { PDFDict: D, PDFName: N, PDFRef: R } = this.lib;
    const fonts = res?.lookup(N.of('Font'));
    if (!(fonts instanceof D)) return null;
    const raw = fonts.get(N.of(name)), d = fonts.lookup(N.of(name));
    if (!(d instanceof D)) return null;
    return this.of(d, raw instanceof R ? raw : null, name);
  }
  of(d: PDFDict, ref: PDFRef | null, name = ''): PdfFont | null {
    const key = ref ? ref.toString() : d.toString() + name;
    if (!this.byRef.has(key)) {
      try { this.byRef.set(key, new PdfFont(this.lib, d, ref, this.width14, key)); } catch (e) { console.warn('font', e); return null; }
    }
    return this.byRef.get(key)!;
  }
  // Every font in the file: another part of the same family may have the letters needed.
  all(): PdfFont[] {
    const { PDFDict: D, PDFName: N } = this.lib;
    for (const [ref, o] of this.ctx.enumerateIndirectObjects()) {
      if (!(o instanceof D) || o.get(N.of('Type')) !== N.of('Font')) continue;
      const s = o.get(N.of('Subtype'));
      if (s === N.of('Type0') || s === N.of('TrueType') || s === N.of('Type1') || s === N.of('MMType1')) this.of(o, ref);
    }
    return [...this.byRef.values()];
  }
}

const n = (a: Arg | undefined) => (typeof a === 'number' ? a : 0);
export function contentBytes(lib: Lib, page: PDFPage): Uint8Array {
  const c = page.node.Contents();
  const list = c instanceof lib.PDFArray ? c.asArray().map((r) => page.doc.context.lookup(r)) : c ? [c] : [];
  const parts = list.filter((s): s is PDFRawStream => s instanceof lib.PDFRawStream).map((s) => lib.decodePDFRawStream(s).decode());
  if (parts.length === 1) return parts[0];
  const out = new Uint8Array(parts.reduce((k, p) => k + p.length + 1, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; out[o++] = 10; }
  return out;
}

export function readPageText(lib: Lib, doc: PDFDocument, page: PDFPage, book: FontBook): PageModel {
  const { PDFDict: D, PDFName: N, PDFRef: R, PDFRawStream: RS, PDFArray: A, PDFNumber: Nu } = lib;
  const crop = page.getCropBox();
  const model: PageModel = {
    streams: [], glyphs: [], marks: [], rules: [], pictures: [], shows: new Map(), fonts: [], frames: [],
    view: { box: { x0: crop.x, y0: crop.y, x1: crop.x + crop.width, y1: crop.y + crop.height }, rotate: ((page.getRotation().angle % 360) + 360) % 360 },
  };
  const none = doc.context.obj({}) as PDFDict;
  const fontsSeen = new Set<PdfFont>();
  const get = (res: PDFDict, kind: string, name: string) => { const d = res.lookup(N.of(kind)); return d instanceof D ? { raw: d.get(N.of(name)), val: d.lookup(N.of(name)) } : { raw: undefined, val: undefined }; };

  const run = (bytes: Uint8Array, res: PDFDict, from: TextState, parent: number, parentOp: number, name: string, ref: PDFRef | null, obj: PDFObject | null, depth: number, outerMarks: number[]) => {
    const ops = parseContent(bytes), id = model.streams.length;
    model.streams.push({ id, parent, parentOp, name, ref, obj, bytes, ops, res, depth });
    let st: TextState = { ...from };
    const stack: TextState[] = [];
    let tlm: M6 = I6, tx = 0, tl = 0, bt = -1;
    let marks = [...outerMarks];
    // The path being drawn: enough to notice a thin line under words, and the edges of a clip.
    let path: { from: number; kind: string; pts: [number, number][] } | null = null, clipNext = false;
    const point = (k: number, x: number, y: number, kind: string) => { path ??= { from: k, kind: '', pts: [] }; path.kind += kind; path.pts.push(at(st.ctm, x, y)); };
    const setFill = (raw: string, rgb: string) => { st = { ...st, fill: raw, rgb }; };
    const show = (op: number, items: Arg[]) => {
      model.shows.set(id + ':' + op, { tlm, tx, st, bt });
      const f = st.font;
      items.forEach((it, el) => {
        if (typeof it === 'number') { tx -= (it / 1000) * st.tfs * st.th; return; }
        if (!(it instanceof Uint8Array) || !f) return;
        let off = 0;
        for (const c of f.decode(it)) {
          const m = mul([1, 0, 0, 1, tx, 0], mul(tlm, st.ctm));
          const r: M6 = mul([st.tfs * st.th, 0, 0, st.tfs, 0, st.rise], m);
          const sx = Math.hypot(r[0], r[1]) || 1e-6, ca = r[0] / sx, sa = r[1] / sx;
          const size = -r[2] * sa + r[3] * ca, lean = r[2] * ca + r[3] * sa;
          const adv = (c.w * st.tfs + st.tc + (c.len === 1 && c.code === 32 ? st.tw : 0)) * st.th;
          if (model.glyphs.length < MAX_GLYPHS) model.glyphs.push({
            i: model.glyphs.length, uni: c.uni, c, font: f, st, x: r[4], y: r[5], ax: m[0] * adv, ay: m[1] * adv,
            ang: Math.atan2(sa, ca), size: Math.abs(size), hs: size ? sx / Math.abs(size) : 1, skew: size ? lean / size : 0,
            stream: id, op, el, off, mc: marks,
          });
          tx += f.vertical ? 0 : adv;
          off += c.len;
        }
      });
    };
    ops.forEach((o, k) => {
      const a = o.args;
      switch (o.op) {
        case 'q': stack.push(st); break;
        case 'Q': st = stack.pop() ?? st; break;
        case 'cm': st = { ...st, ctm: mul([n(a[0]), n(a[1]), n(a[2]), n(a[3]), n(a[4]), n(a[5])], st.ctm) }; break;
        case 'BT': tlm = I6; tx = 0; bt = k; break;
        case 'ET': bt = -1; break;
        case 'Tf': if (isName(a[0])) { const f = book.get(res, a[0].n); if (f) fontsSeen.add(f); st = { ...st, font: f, fontName: a[0].n, tfs: n(a[1]) }; } break;
        case 'Tc': st = { ...st, tc: n(a[0]) }; break;
        case 'Tw': st = { ...st, tw: n(a[0]) }; break;
        case 'Tz': st = { ...st, th: n(a[0]) / 100 }; break;
        case 'TL': tl = n(a[0]); break;
        case 'Ts': st = { ...st, rise: n(a[0]) }; break;
        case 'Tr': st = { ...st, mode: n(a[0]) }; break;
        case 'Td': tlm = mul([1, 0, 0, 1, n(a[0]), n(a[1])], tlm); tx = 0; break;
        case 'TD': tl = -n(a[1]); tlm = mul([1, 0, 0, 1, n(a[0]), n(a[1])], tlm); tx = 0; break;
        case 'Tm': tlm = [n(a[0]), n(a[1]), n(a[2]), n(a[3]), n(a[4]), n(a[5])]; tx = 0; break;
        case 'T*': tlm = mul([1, 0, 0, 1, 0, -tl], tlm); tx = 0; break;
        case 'Tj': show(k, a.slice(0, 1)); break;
        case 'TJ': show(k, Array.isArray(a[0]) ? a[0] : []); break;
        case "'": tlm = mul([1, 0, 0, 1, 0, -tl], tlm); tx = 0; show(k, a.slice(0, 1)); break;
        case '"': st = { ...st, tw: n(a[0]), tc: n(a[1]) }; tlm = mul([1, 0, 0, 1, 0, -tl], tlm); tx = 0; show(k, [a[2]]); break;
        case 'g': setFill(`${num(n(a[0]))} g`, rgbHex(n(a[0]), n(a[0]), n(a[0]))); break;
        case 'rg': setFill(`${num(n(a[0]))} ${num(n(a[1]))} ${num(n(a[2]))} rg`, rgbHex(n(a[0]), n(a[1]), n(a[2]))); break;
        case 'k': setFill(`${num(n(a[0]))} ${num(n(a[1]))} ${num(n(a[2]))} ${num(n(a[3]))} k`, cmyk(n(a[0]), n(a[1]), n(a[2]), n(a[3]))); break;
        case 'cs': { const raw = latin1(bytes, o.s, o.e); st = { ...st, fillCs: raw, fill: raw, rgb: '#000000' }; break; }
        case 'sc': case 'scn': {
          const v = a.filter((x): x is number => typeof x === 'number');
          st = { ...st, fill: (st.fillCs ? st.fillCs + ' ' : '') + latin1(bytes, o.s, o.e), rgb: isName(a[a.length - 1]) ? '#333333' : tint(st.fillCs, v, res) };
          break;
        }
        case 'gs': {
          if (!isName(a[0])) break;
          const g = get(res, 'ExtGState', a[0].n).val, f = g instanceof D ? g.lookup(N.of('Font')) : undefined;
          if (f instanceof A) { const fr = f.get(0), fd = f.lookup(0), z = f.lookup(1); if (fd instanceof D) { const pf = book.of(fd, fr instanceof R ? fr : null, ''); if (pf) fontsSeen.add(pf); st = { ...st, font: pf, fontName: '', tfs: z instanceof Nu ? z.asNumber() : st.tfs }; } }
          break;
        }
        case 'BMC': case 'BDC': {
          const p = a[1];
          let mcid = -1, actual: string | null = null;
          const pick = (d: Map<string, Arg>) => { if (typeof d.get('MCID') === 'number') mcid = d.get('MCID') as number; const t = d.get('ActualText'); if (t instanceof Uint8Array) actual = pdfText(t); };
          if (isDict(p)) pick(p.d);
          if (isName(p)) {
            const d = get(res, 'Properties', p.n).val;
            if (d instanceof D) { const m = d.lookup(N.of('MCID')); if (m instanceof Nu) mcid = m.asNumber(); const t = d.lookup(N.of('ActualText')); if (t && 'decodeText' in t) actual = (t as { decodeText(): string }).decodeText(); }
          }
          const mk: Marked = { id: model.marks.length, stream: id, op: k, mcid, actual, outer: outerMarks.length };
          model.marks.push(mk);
          marks = [...marks, mk.id];
          break;
        }
        case 'EMC': if (marks.length > outerMarks.length) marks = marks.slice(0, -1); break;
        case 'm': point(k, n(a[0]), n(a[1]), 'm'); break;
        case 'l': point(k, n(a[0]), n(a[1]), 'l'); break;
        case 'c': point(k, n(a[0]), n(a[1]), 'c'); point(k, n(a[2]), n(a[3]), ''); point(k, n(a[4]), n(a[5]), ''); break;
        case 'v': case 'y': point(k, n(a[0]), n(a[1]), 'c'); point(k, n(a[2]), n(a[3]), ''); break;
        case 're': { const [x, y, w, h] = a.map(n); point(k, x, y, 'r'); point(k, x + w, y, ''); point(k, x + w, y + h, ''); point(k, x, y + h, ''); break; }
        case 'W': case 'W*': clipNext = true; break;
        case 'S': case 's': case 'f': case 'F': case 'f*': case 'B': case 'B*': case 'b': case 'b*': case 'n': {
          const p = path as { from: number; kind: string; pts: [number, number][] } | null;
          if (p) {
            const xs = p.pts.map((q) => q[0]), ys = p.pts.map((q) => q[1]);
            const b = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
            if (clipNext) st = { ...st, clip: st.clip ? { x0: Math.max(b.x0, st.clip.x0), y0: Math.max(b.y0, st.clip.y0), x1: Math.min(b.x1, st.clip.x1), y1: Math.min(b.y1, st.clip.y1) } : b };
            else if (o.op !== 'n' && b.y1 - b.y0 < 2.2 && b.x1 - b.x0 > 3 && (p.kind === 'r' || p.kind === 'ml' || /^m?l{3,4}$/.test(p.kind))) model.rules.push({ stream: id, from: p.from, to: k, x0: b.x0, x1: b.x1, y: (b.y0 + b.y1) / 2, thick: Math.max(0.4, b.y1 - b.y0) });
            // Boxes and upright lines (panels, table cells): words shouldn't run through them.
            if (!clipNext && o.op !== 'n' && b.y1 - b.y0 > 8 && model.frames.length < 4000) model.frames.push(b);
          }
          path = null; clipNext = false;
          break;
        }
        case 'BI': model.pictures.push({ i: model.pictures.length, stream: id, op: k, name: '', ctm: st.ctm, ref: null, inline: true }); break;
        case 'Do': {
          if (!isName(a[0])) break;
          const { raw, val } = get(res, 'XObject', a[0].n);
          if (!(val instanceof RS)) break;
          const sub = val.dict.lookup(N.of('Subtype'));
          if (sub === N.of('Image')) { model.pictures.push({ i: model.pictures.length, stream: id, op: k, name: a[0].n, ctm: st.ctm, ref: raw instanceof R ? raw : null }); break; }
          if (sub !== N.of('Form') || depth >= 8 || model.glyphs.length >= MAX_GLYPHS) break;
          const m = val.dict.lookup(N.of('Matrix')), r2 = val.dict.lookup(N.of('Resources')), bb = val.dict.lookup(N.of('BBox'));
          const nums = (x: unknown) => (x instanceof A ? x.asArray().map((v) => (doc.context.lookup(v) as unknown as { asNumber(): number }).asNumber()) : null);
          const ctm = nums(m) ? mul(nums(m) as M6, st.ctm) : st.ctm, bx = nums(bb);
          let clip = st.clip;
          if (bx) { const ps = [at(ctm, bx[0], bx[1]), at(ctm, bx[2], bx[1]), at(ctm, bx[0], bx[3]), at(ctm, bx[2], bx[3])]; const c = { x0: Math.min(...ps.map((q) => q[0])), y0: Math.min(...ps.map((q) => q[1])), x1: Math.max(...ps.map((q) => q[0])), y1: Math.max(...ps.map((q) => q[1])) }; clip = clip ? { x0: Math.max(c.x0, clip.x0), y0: Math.max(c.y0, clip.y0), x1: Math.min(c.x1, clip.x1), y1: Math.min(c.y1, clip.y1) } : c; }
          let inner: Uint8Array;
          try { inner = lib.decodePDFRawStream(val).decode(); } catch { break; }
          run(inner, r2 instanceof D ? r2 : res, { ...st, ctm, clip }, id, k, a[0].n, raw instanceof R ? raw : null, val, depth + 1, marks);
          break;
        }
      }
    });
  };
  const start: TextState = { font: null, fontName: '', tfs: 1, tc: 0, tw: 0, th: 1, rise: 0, mode: 0, fill: '0 g', fillCs: '', rgb: '#000000', ctm: I6, clip: null };
  run(contentBytes(lib, page), page.node.Resources() ?? none, start, -1, -1, '', null, null, 0, []);
  // “fi” drawn as one letter, or a letter with no reading of its own: the page may say it separately.
  for (const m of model.marks) {
    if (m.actual === null) continue;
    const own = model.glyphs.filter((g) => g.mc.includes(m.id));
    if (own.length === 1) own[0].uni = m.actual;
  }
  model.fonts = [...fontsSeen];
  return model;

  function tint(cs: string, v: number[], res: PDFDict): string {
    if (v.length === 3) return rgbHex(v[0], v[1], v[2]);
    if (v.length === 4) return cmyk(v[0], v[1], v[2], v[3]);
    const name = /\/(\S+)\s+cs/.exec(cs)?.[1];
    if (name && !/^(DeviceGray|CalGray|G)$/.test(name)) {
      // A spot colour: its nearest printed colour, when the page gives it simply.
      const sp = get(res, 'ColorSpace', name).val;
      if (sp instanceof A && sp.lookup(0) === N.of('Separation')) {
        const f = sp.lookup(3), d = f instanceof D ? f : f instanceof RS ? f.dict : null, c1 = d?.lookup(N.of('C1'));
        if (c1 instanceof A) { const c = c1.asArray().map((x) => (x as unknown as { asNumber(): number }).asNumber() * (v[0] ?? 1)); return c.length === 4 ? cmyk(c[0], c[1], c[2], c[3]) : c.length === 3 ? rgbHex(c[0], c[1], c[2]) : rgbHex(1 - (v[0] ?? 1), 1 - (v[0] ?? 1), 1 - (v[0] ?? 1)); }
        return rgbHex(1 - (v[0] ?? 1), 1 - (v[0] ?? 1), 1 - (v[0] ?? 1));
      }
    }
    return rgbHex(v[0] ?? 0, v[0] ?? 0, v[0] ?? 0);
  }
}
export const pdfText = (b: Uint8Array) => {
  if (b[0] === 254 && b[1] === 255) { let o = ''; for (let i = 2; i + 1 < b.length; i += 2) o += String.fromCharCode((b[i] << 8) | b[i + 1]); return o; }
  if (b[0] === 239 && b[1] === 187) return new TextDecoder().decode(b.subarray(3));
  return latin1(b);
};
export { inv };
