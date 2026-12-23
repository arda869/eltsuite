import type { PDFDocument, PDFPage, PDFRawStream, PDFRef } from 'pdf-lib';
import { FontBook, readPageText } from './pageText';

// A smaller file: only the pictures are made again, no larger than their place on the page needs. The
// words, lines and shapes aren't touched, so they stay as sharp as they were.
type Lib = typeof import('pdf-lib');
export type Level = 'print' | 'screen';
export const LEVELS: Record<Level, { dpi: number; page: number; q: number }> = { print: { dpi: 200, page: 200, q: 0.8 }, screen: { dpi: 120, page: 150, q: 0.68 } };
export type Smaller = { bytes: Uint8Array; from: number; to: number; done: number; left: number };
// A picture as it is in the file: a JPEG, or its points (1 or 3 bytes each).
export type Raw = { jpeg: Uint8Array } | { data: Uint8Array; comps: 1 | 3; w: number; h: number };
export type Draw = (from: Raw, w: number, h: number, q: number) => Promise<Uint8Array>;

// Points saved as the difference from their neighbours (PNG's way), put back.
export function unfilter(b: Uint8Array, w: number, h: number, comps: number): Uint8Array | null {
  const row = w * comps, out = new Uint8Array(row * h);
  if (b.length < (row + 1) * h) return null;
  for (let y = 0; y < h; y++) {
    const how = b[y * (row + 1)], s = y * (row + 1) + 1, d = y * row;
    if (how > 4) return null;
    for (let x = 0; x < row; x++) {
      const l = x >= comps ? out[d + x - comps] : 0, u = y ? out[d + x - row] : 0, c = x >= comps && y ? out[d + x - row - comps] : 0;
      let add = 0;
      if (how === 1) add = l; else if (how === 2) add = u; else if (how === 3) add = (l + u) >> 1;
      else if (how === 4) { const p = l + u - c, pl = Math.abs(p - l), pu = Math.abs(p - u), pc = Math.abs(p - c); add = pl <= pu && pl <= pc ? l : pu <= pc ? u : c; }
      out[d + x] = b[s + x] + add;
    }
  }
  return out;
}
// How many colours a JPEG has, and its size.
export function jpegShape(b: Uint8Array): { w: number; h: number; comps: number } | null {
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b[i + 5] * 256 + b[i + 6], w: b[i + 7] * 256 + b[i + 8], comps: b[i + 9] };
    i += 2 + b[i + 2] * 256 + b[i + 3];
  }
  return null;
}
// A drawing or a screenshot has few colours. It is small already, and a photo's way of saving would smudge it.
export function isPhoto(b: Uint8Array, comps: number): boolean {
  const seen = new Set<number>(), n = b.length / comps, step = Math.max(1, Math.floor(n / 20000));
  for (let k = 0; k < n; k += step) { const i = k * comps; seen.add(comps === 1 ? b[i] : (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]); if (seen.size > (comps === 1 ? 160 : 1500)) return true; }
  return false;
}
// The size a picture needs for the widest and tallest place it has.
export function sizeFor(w: number, h: number, at: { w: number; h: number }, dpi: number) {
  const k = Math.max((at.w / 72) * dpi / w, (at.h / 72) * dpi / h);
  return k < 0.85 ? { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) } : { w, h };
}

export async function smaller(lib: Lib, bytes: Uint8Array, level: Level, draw: Draw, open: (b: Uint8Array) => Promise<{ doc: PDFDocument; save: () => Promise<Uint8Array> }>): Promise<Smaller> {
  const ed = await open(bytes), { doc } = ed, ctx = doc.context, N = lib.PDFName.of.bind(lib.PDFName), L = LEVELS[level], book = new FontBook(lib, ctx);
  const at = new Map<PDFRef, { w: number; h: number; whole: boolean }>();
  doc.getPages().forEach((page: PDFPage) => {
    const { width, height } = page.getSize();
    for (const q of readPageText(lib, doc, page, book).pictures) {
      if (!q.ref) continue;
      const [a, b, c, d] = q.ctm, w = Math.hypot(a, b), h = Math.hypot(c, d), was = at.get(q.ref);
      at.set(q.ref, { w: Math.max(w, was?.w ?? 0), h: Math.max(h, was?.h ?? 0), whole: !!was?.whole || w * h > 0.6 * width * height });
    }
  });
  let done = 0, left = 0;
  for (const [ref, place] of at) {
    const s = ctx.lookup(ref);
    if (!(s instanceof lib.PDFRawStream)) continue;
    const old = s.getContents().length;
    if (old < 12_000) continue;
    const got = readPicture(lib, s);
    if (!got) { left++; continue; }
    // A picture of a whole page usually has words in it, so it keeps more.
    const to = sizeFor(got.w, got.h, place, place.whole ? L.page : L.dpi), less = to.w < got.w;
    let made: Uint8Array;
    try { made = await draw(got.raw, to.w, to.h, L.q); } catch (e) { console.warn('pdf picture', e); left++; continue; }
    if (made.length > old * (less ? 0.9 : 0.75)) continue;
    const dict = s.dict.clone(ctx);
    ['DecodeParms', 'Decode', 'Length', 'Metadata', 'PieceInfo'].forEach((k) => dict.delete(N(k)));
    dict.set(N('Filter'), N('DCTDecode'));
    dict.set(N('Width'), lib.PDFNumber.of(to.w)); dict.set(N('Height'), lib.PDFNumber.of(to.h));
    dict.set(N('BitsPerComponent'), lib.PDFNumber.of(8));
    if (got.comps === 1) dict.set(N('ColorSpace'), N('DeviceRGB'));
    ctx.assign(ref, lib.PDFRawStream.of(dict, made));
    done++;
  }
  const out = await ed.save();
  return out.length < Math.min(bytes.length * 0.95, bytes.length - 20_000) ? { bytes: out, from: bytes.length, to: out.length, done, left } : { bytes, from: bytes.length, to: bytes.length, done: 0, left };
}
// Only pictures we can read exactly: eight bits, grey or red, green and blue, nothing special about their colours.
function readPicture(lib: Lib, s: PDFRawStream): { raw: Raw; w: number; h: number; comps: number } | null {
  const N = lib.PDFName.of.bind(lib.PDFName), d = s.dict, num = (k: string) => { const v = d.lookup(N(k)); return v instanceof lib.PDFNumber ? v.asNumber() : 0; };
  const w = num('Width'), h = num('Height');
  if (!w || !h || w * h > 120e6 || num('BitsPerComponent') !== 8 || d.has(N('Decode')) || d.lookup(N('Mask')) instanceof lib.PDFArray || num('SMaskInData')) return null;
  const mask = d.lookup(N('SMask'));
  if (mask instanceof lib.PDFStream && mask.dict.has(N('Matte'))) return null;
  let cs = d.lookup(N('ColorSpace')), comps = 0;
  if (cs instanceof lib.PDFArray && cs.lookup(0) === N('ICCBased')) { const p = cs.lookup(1), n = p instanceof lib.PDFStream ? p.dict.lookup(N('N')) : null; comps = n instanceof lib.PDFNumber ? n.asNumber() : 0; }
  else { if (cs instanceof lib.PDFArray && cs.size() === 1) cs = cs.lookup(0); comps = cs === N('DeviceRGB') ? 3 : cs === N('DeviceGray') ? 1 : 0; }
  if (comps !== 1 && comps !== 3) return null;
  let f = d.lookup(N('Filter')), parms = d.lookup(N('DecodeParms'));
  if (f instanceof lib.PDFArray) { if (f.size() !== 1) return null; f = f.lookup(0); }
  if (parms instanceof lib.PDFArray) parms = parms.lookup(0);
  if (f === N('DCTDecode')) {
    const jpeg = s.getContents(), j = jpegShape(jpeg);
    return j && j.comps === comps && j.w === w && j.h === h ? { raw: { jpeg }, w, h, comps } : null;
  }
  if (f !== N('FlateDecode')) return null;
  const p = (k: string, v: number) => { const x = parms instanceof lib.PDFDict ? parms.lookup(N(k)) : null; return x instanceof lib.PDFNumber ? x.asNumber() : v; }, kind = p('Predictor', 1);
  let data: Uint8Array | null;
  try { data = lib.decodePDFRawStream(s).decode(); } catch { return null; }
  if (kind >= 10) data = p('Columns', 1) === w && p('Colors', 1) === comps ? unfilter(data, w, h, comps) : null; else if (kind !== 1) return null;
  if (!data || data.length < w * h * comps) return null;
  data = data.subarray(0, w * h * comps);
  return isPhoto(data, comps) ? { raw: { data, comps, w, h }, w, h, comps } : null;
}
