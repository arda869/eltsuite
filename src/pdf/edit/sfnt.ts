// Font files, read and written just enough for editing a PDF's words: which letters a font inside a
// PDF can really draw, a copy the browser can type with, and small subsets of our own open fonts.
import { latin1 } from './content';
import { nameToUnicode } from './glyphNames';

const u16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
const i16 = (b: Uint8Array, o: number) => { const v = u16(b, o); return v & 0x8000 ? v - 65536 : v; };
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

export type CmapTable = { platform: number; encoding: number; map: Map<number, number> };
export class TrueType {
  tables = new Map<string, Uint8Array>();
  upm = 1000; glyphs = 0; ascent = 0; descent = 0;
  private loca: number[] = [];
  private cmapsRead: CmapTable[] | null = null;
  constructor(public b: Uint8Array) {
    const n = u16(b, 4);
    if (!n || n > 80) throw new Error('Not a font file.');
    for (let k = 0; k < n; k++) {
      const o = 12 + k * 16;
      this.tables.set(latin1(b, o, o + 4), b.subarray(u32(b, o + 8), u32(b, o + 8) + u32(b, o + 12)));
    }
    const head = this.tables.get('head'), maxp = this.tables.get('maxp'), hhea = this.tables.get('hhea');
    if (head) this.upm = u16(head, 18) || 1000;
    if (maxp) this.glyphs = u16(maxp, 4);
    if (hhea) { this.ascent = i16(hhea, 4); this.descent = i16(hhea, 6); }
    const loca = this.tables.get('loca');
    if (loca && head) {
      const long = u16(head, 50) === 1;
      for (let k = 0; k <= this.glyphs; k++) this.loca.push(long ? (k * 4 + 4 <= loca.length ? u32(loca, k * 4) : 0) : (k * 2 + 2 <= loca.length ? u16(loca, k * 2) * 2 : 0));
    }
  }
  glyph(gid: number): Uint8Array {
    const g = this.tables.get('glyf');
    if (!g || gid < 0 || gid >= this.glyphs) return new Uint8Array(0);
    return g.subarray(this.loca[gid], Math.max(this.loca[gid], this.loca[gid + 1]));
  }
  drawn(gid: number) { return this.glyph(gid).length > 0; }
  width(gid: number) {
    const hhea = this.tables.get('hhea'), hmtx = this.tables.get('hmtx');
    if (!hhea || !hmtx) return 0;
    const n = Math.max(1, u16(hhea, 34));
    return u16(hmtx, Math.min(gid, n - 1) * 4) || 0;
  }
  // The outline of a simple letter, as straight pieces; [] for one built from others.
  outline(gid: number): [number, number][][] {
    const g = this.glyph(gid), n = g.length ? i16(g, 0) : 0;
    if (n <= 0) return [];
    const ends = Array.from({ length: n }, (_, k) => u16(g, 10 + k * 2)), count = ends[n - 1] + 1;
    let o = 10 + n * 2;
    o += 2 + u16(g, o);
    const flags: number[] = [];
    while (flags.length < count && o < g.length) { const f = g[o++]; flags.push(f); if (f & 8) for (let r = g[o++]; r > 0; r--) flags.push(f); }
    const read = (short: number, same: number) => { let v = 0; return flags.map((f) => { if (f & short) v += f & same ? g[o++] : -g[o++]; else if (!(f & same)) { v += i16(g, o); o += 2; } return v; }); };
    const xs = read(2, 16), ys = read(4, 32), out: [number, number][][] = [];
    let a = 0;
    for (const z of ends) {
      const p = Array.from({ length: z - a + 1 }, (_, k) => ({ x: xs[a + k], y: ys[a + k], on: !!(flags[a + k] & 1) })), full: typeof p = [];
      p.forEach((q, k) => { const r = p[(k + 1) % p.length]; full.push(q); if (!q.on && !r.on) full.push({ x: (q.x + r.x) / 2, y: (q.y + r.y) / 2, on: true }); });
      const s = Math.max(0, full.findIndex((q) => q.on)), line: [number, number][] = [];
      for (let k = 0; k < full.length; k++) {
        const q = full[(s + k) % full.length], r = full[(s + k + 1) % full.length], b = line[line.length - 1];
        if (q.on) line.push([q.x, q.y]);
        else if (b) for (const t of [0.25, 0.5, 0.75]) line.push([(1 - t) ** 2 * b[0] + 2 * t * (1 - t) * q.x + t * t * r.x, (1 - t) ** 2 * b[1] + 2 * t * (1 - t) * q.y + t * t * r.y]);
      }
      out.push(line);
      a = z + 1;
    }
    return out;
  }
  cmaps(): CmapTable[] {
    if (this.cmapsRead) return this.cmapsRead;
    const t = this.tables.get('cmap'), out: CmapTable[] = [];
    if (t) for (let k = 0; k < u16(t, 2); k++) {
      const o = u32(t, 4 + k * 8 + 4), map = new Map<number, number>();
      const f = u16(t, o);
      if (f === 0) for (let c = 0; c < 256; c++) { if (t[o + 6 + c]) map.set(c, t[o + 6 + c]); }
      else if (f === 4) {
        const seg = u16(t, o + 6) / 2, end = o + 14, start = end + seg * 2 + 2, delta = start + seg * 2, range = delta + seg * 2;
        for (let s = 0; s < seg; s++) {
          const a = u16(t, start + s * 2), z = u16(t, end + s * 2), d = u16(t, delta + s * 2), r = u16(t, range + s * 2);
          for (let c = a; c <= z && c < 0xffff; c++) {
            let g = r ? u16(t, range + s * 2 + r + (c - a) * 2) : c;
            if (r && !g) continue;
            g = (g + d) & 0xffff;
            if (g) map.set(c, g);
          }
        }
      } else if (f === 6) { const first = u16(t, o + 6), n = u16(t, o + 8); for (let c = 0; c < n; c++) { const g = u16(t, o + 10 + c * 2); if (g) map.set(first + c, g); } }
      else if (f === 12) { const n = u32(t, o + 12); for (let g = 0; g < n; g++) { const p = o + 16 + g * 12, a = u32(t, p), z = Math.min(u32(t, p + 4), a + 70000), s = u32(t, p + 8); for (let c = a; c <= z; c++) map.set(c, s + c - a); } }
      out.push({ platform: u16(t, 4 + k * 8), encoding: u16(t, 6 + k * 8), map });
    }
    return (this.cmapsRead = out);
  }
  unicode(): Map<number, number> {
    const all = this.cmaps().filter((c) => (c.platform === 3 && (c.encoding === 1 || c.encoding === 10)) || c.platform === 0);
    return all.sort((a, b) => b.map.size - a.map.size)[0]?.map ?? new Map();
  }
}

// How thick the first upright of a letter is, a quarter of the size above the line. Bold is about
// 0.14 of the size, regular about 0.09.
export function stemOf(shape: [number, number][][], em: number, height = 0.25): number | null {
  const y = height * em + 0.00013 * em, xs: [number, number][] = [];
  for (const c of shape) c.forEach((p, k) => { const q = c[(k + 1) % c.length]; if (p[1] <= y !== q[1] <= y) xs.push([p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]), q[1] > p[1] ? 1 : -1]); });
  xs.sort((a, b) => a[0] - b[0]);
  let inside = 0;
  for (const [x, d] of xs) if (!(inside += d)) return (x - xs[0][0]) / em;
  return null;
}
export const STEMS = 'lIihnmrkbTtHEFLPRDB';

// The names (or CIDs) of the letters in a CFF font, in glyph order; null where it can't be read.
export type CffInfo = { cid: boolean; names: string[]; cids: number[]; count: number };
export function readCff(b: Uint8Array): CffInfo | null {
  try {
    const index = (o: number) => {
      const n = u16(b, o), items: [number, number][] = [];
      if (!n) return { items, end: o + 2 };
      const sz = b[o + 2], off = (k: number) => { let v = 0; for (let j = 0; j < sz; j++) v = v * 256 + b[o + 3 + k * sz + j]; return v; };
      const base = o + 3 + (n + 1) * sz - 1;
      for (let k = 0; k < n; k++) items.push([base + off(k), base + off(k + 1)]);
      return { items, end: base + off(n) };
    };
    const names = index(b[2]), tops = index(names.end), strings = index(tops.end);
    const [s, e] = tops.items[0];
    const top = new Map<number, number[]>();
    let st: number[] = [];
    for (let i = s; i < e;) {
      const c = b[i++];
      if (c <= 21) { const k = c === 12 ? 1200 + b[i++] : c; top.set(k, st); st = []; }
      else if (c === 28) { st.push(i16(b, i)); i += 2; }
      else if (c === 29) { st.push(u32(b, i) | 0); i += 4; }
      else if (c === 30) { let v = ''; for (let go = true; go && i < e;) { const x = b[i++]; for (const h of [x >> 4, x & 15]) { if (h === 15) { go = false; break; } v += '0123456789.EE -'[h] + (h === 12 ? '-' : ''); } } st.push(parseFloat(v)); }
      else if (c <= 246) st.push(c - 139);
      else if (c <= 250) st.push((c - 247) * 256 + b[i++] + 108);
      else st.push(-(c - 251) * 256 - b[i++] - 108);
    }
    const count = index(top.get(17)![0]).items.length, cid = top.has(1230);
    const sids = [0], cs = top.get(15)?.[0] ?? 0;
    if (cs > 2) {
      let o = cs;
      const f = b[o++];
      if (f === 0) while (sids.length < count) { sids.push(u16(b, o)); o += 2; }
      else while (sids.length < count) { const first = u16(b, o), left = f === 1 ? b[o + 2] : u16(b, o + 2); o += f === 1 ? 3 : 4; for (let k = 0; k <= left && sids.length < count; k++) sids.push(first + k); }
    } else for (let k = 1; k < count; k++) sids.push(k); // the standard set, in order
    const nameOf = (sid: number) => (sid < STD_STRINGS.length ? STD_STRINGS[sid] : sid >= 391 && strings.items[sid - 391] ? latin1(b, ...strings.items[sid - 391]) : '');
    return { cid, cids: cid ? sids : [], names: cid ? [] : sids.map(nameOf), count };
  } catch { return null; }
}
// The first 229 standard names, enough for Latin text.
const STD_STRINGS = ('.notdef space exclam quotedbl numbersign dollar percent ampersand quoteright parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore quoteleft a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde exclamdown cent sterling fraction yen florin section currency quotesingle quotedblleft guillemotleft guilsinglleft guilsinglright fi fl endash dagger daggerdbl periodcentered paragraph bullet quotesinglbase quotedblbase quotedblright guillemotright ellipsis perthousand questiondown grave acute circumflex tilde macron breve dotaccent dieresis ring cedilla hungarumlaut ogonek caron emdash AE ordfeminine Lslash Oslash OE ordmasculine ae dotlessi lslash oslash oe germandbls ' +
  'onesuperior logicalnot mu trademark Eth onehalf plusminus Thorn onequarter divide brokenbar degree thorn threequarters twosuperior registered minus eth multiply threesuperior copyright Aacute Acircumflex Adieresis Agrave Aring Atilde Ccedilla Eacute Ecircumflex Edieresis Egrave Iacute Icircumflex Idieresis Igrave Ntilde Oacute Ocircumflex Odieresis Ograve Otilde Scaron Uacute Ucircumflex Udieresis Ugrave Yacute Ydieresis Zcaron aacute acircumflex adieresis agrave aring atilde ccedilla eacute ecircumflex edieresis egrave iacute icircumflex idieresis igrave ntilde oacute ocircumflex odieresis ograve otilde scaron uacute ucircumflex udieresis ugrave yacute ydieresis zcaron').split(' ');

// The letters a Type 1 font draws: its private part is lightly scrambled, then lists them by name.
export function readType1Names(b: Uint8Array): Set<string> | null {
  try {
    const text = latin1(b, 0, Math.min(b.length, 60000));
    let o = text.indexOf('eexec');
    if (o < 0) return null;
    o += 5;
    while (b[o] === 32 || b[o] === 10 || b[o] === 13 || b[o] === 9) o++;
    let src = b.subarray(o);
    if (/^[0-9a-fA-F\s]{8}/.test(latin1(src, 0, 8))) src = Uint8Array.from((latin1(src).replace(/[^0-9a-fA-F]/g, '').match(/../g) ?? []).map((h) => parseInt(h, 16)));
    const out = new Uint8Array(src.length);
    let r = 55665;
    for (let i = 0; i < src.length; i++) { out[i] = src[i] ^ (r >> 8); r = ((src[i] + r) * 52845 + 22719) & 0xffff; }
    const names = new Set<string>();
    const s = latin1(out);
    for (const m of s.slice(Math.max(0, s.indexOf('/CharStrings'))).matchAll(/\/([A-Za-z0-9._]+)\s+\d+\s+(?:RD|-\||\S+)\s/g)) names.add(m[1]);
    return names.size ? names : null;
  } catch { return null; }
}
export const hasName = (names: Iterable<string>) => { const s = new Set<string>(); for (const n of names) { const u = nameToUnicode(n); if (u) s.add(u); } return s; };

// ---- writing ----------------------------------------------------------------------------------
class W {
  a: number[] = [];
  u8(...v: number[]) { this.a.push(...v.map((x) => x & 255)); return this; }
  u16(...v: number[]) { for (const x of v) this.a.push((x >> 8) & 255, x & 255); return this; }
  u32(...v: number[]) { for (const x of v) this.a.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255); return this; }
  bytes() { return Uint8Array.from(this.a); }
}
const sum = (b: Uint8Array) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + (((b[i] << 24) | ((b[i + 1] ?? 0) << 16) | ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0)) >>> 0)) >>> 0; return s; };
export function buildSfnt(tables: Record<string, Uint8Array>, version = 0x00010000): Uint8Array {
  const tags = Object.keys(tables).sort();
  const n = tags.length, p = 2 ** Math.floor(Math.log2(n));
  const head = new W().u32(version).u16(n, p * 16, Math.log2(p), n * 16 - p * 16);
  let at = 12 + n * 16;
  for (const t of tags) { const b = tables[t]; head.u8(...[...t].map((c) => c.charCodeAt(0))).u32(sum(b), at, b.length); at += (b.length + 3) & ~3; }
  const out = new Uint8Array(at);
  out.set(head.bytes(), 0);
  at = 12 + n * 16;
  for (const t of tags) { out.set(tables[t], at); at += (tables[t].length + 3) & ~3; }
  return out;
}
export function cmapTable(map: Map<number, number>): Uint8Array {
  const list = [...map].filter(([c]) => c > 0 && c < 0x110000).sort((a, b) => a[0] - b[0]);
  const four = list.filter(([c]) => c < 0xffff);
  const w4 = new W(), seg = four.length + 1;
  const e = Math.floor(Math.log2(seg));
  w4.u16(4, 16 + seg * 8, 0, seg * 2, 2 ** (e + 1), e, seg * 2 - 2 ** (e + 1));
  four.forEach(([c]) => w4.u16(c)); w4.u16(0xffff, 0);
  four.forEach(([c]) => w4.u16(c)); w4.u16(0xffff);
  four.forEach(([c, g]) => w4.u16((g - c) & 0xffff)); w4.u16(1);
  for (let k = 0; k < seg; k++) w4.u16(0);
  const f4 = w4.bytes();
  const w12 = new W().u16(12, 0).u32(16 + list.length * 12, 0, list.length);
  list.forEach(([c, g]) => w12.u32(c, c, g));
  const f12 = w12.bytes();
  const head = new W().u16(0, 2).u16(3, 1).u32(20).u16(3, 10).u32(20 + f4.length).bytes();
  const out = new Uint8Array(20 + f4.length + f12.length);
  out.set(head); out.set(f4, 20); out.set(f12, 20 + f4.length);
  return out;
}
const patched = (b: Uint8Array | undefined, size: number, ...set: [number, number][]) => { const o = new Uint8Array(size); if (b) o.set(b.subarray(0, size)); for (const [at, v] of set) { o[at] = (v >> 8) & 255; o[at + 1] = v & 255; } return o; };

// A font the browser can type with, from the one inside a PDF: its own letters, with a table that
// says which letter is which (fonts in PDFs often leave it out).
export function browserFont(kind: 'ttf' | 'cff', b: Uint8Array, map: Map<number, number>, widths: (gid: number) => number, count: number): Uint8Array {
  const tables: Record<string, Uint8Array> = {};
  let upm = 1000, asc = 800, desc = -250, glyphs = count;
  if (kind === 'ttf') {
    const t = new TrueType(b);
    upm = t.upm; glyphs = t.glyphs; asc = t.ascent || upm * 0.8; desc = t.descent || -upm * 0.25;
    for (const k of ['glyf', 'loca', 'cvt ', 'fpgm', 'prep', 'maxp', 'hhea', 'hmtx']) { const x = t.tables.get(k); if (x) tables[k] = x.slice(); }
    tables.head = patched(t.tables.get('head'), 54);
  } else {
    tables['CFF '] = b;
    tables.head = new W().u32(0x00010000, 0x00010000, 0, 0x5f0f3cf5).u16(3, upm).u32(0, 0, 0, 0).u16(-200, -300, 1200, 1000, 0, 8, 2, 0, 0).bytes();
    tables.maxp = new W().u32(0x00005000).u16(glyphs).bytes();
    const hm = new W();
    for (let g = 0; g < glyphs; g++) hm.u16(Math.round(widths(g)), 0);
    tables.hmtx = hm.bytes();
    tables.hhea = new W().u32(0x00010000).u16(asc, desc, 0, 1200, 0, 0, 1200, 1, 0, 0, 0, 0, 0, 0, 0, glyphs).bytes();
  }
  tables.cmap = cmapTable(map);
  const codes = [...map.keys()];
  tables['OS/2'] = new W().u16(4, 500, 400, 5, 0, 650, 700, 0, 140, 650, 700, 0, 480, 50, 250, 0).u8(0, 0, 0, 0, 0, 0, 0, 0, 0, 0).u32(1, 0, 0, 0).u8(69, 76, 84, 83).u16(64, Math.min(0xffff, ...codes, 0xffff), Math.min(0xffff, Math.max(32, ...codes)), Math.round(asc), Math.round(desc), 0, Math.round(asc), Math.round(-desc)).u32(1, 0).u16(500, 700, 0, 32, 1).bytes();
  const names: [number, string][] = [[1, 'PdfText'], [2, 'Regular'], [3, 'PdfText'], [4, 'PdfText'], [6, 'PdfText']];
  const nm = new W().u16(0, names.length, 6 + names.length * 12), str = new W();
  for (const [id, s] of names) { nm.u16(3, 1, 0x409, id, s.length * 2, str.a.length); for (const c of s) str.u16(c.charCodeAt(0)); }
  tables.name = Uint8Array.from([...nm.a, ...str.a]);
  tables.post = new W().u32(0x00030000, 0).u16(-100, 50).u32(0, 0, 0, 0, 0).bytes();
  return buildSfnt(tables, kind === 'cff' ? 0x4f54544f : 0x00010000);
}

// Only the letters used, numbered from 0 again, with the parts accented letters are built from.
export function subsetTrueType(t: TrueType, gids: number[]): { bytes: Uint8Array; gid: (old: number) => number } {
  const order = [0], seen = new Map([[0, 0]]);
  const add = (g: number) => { if (!seen.has(g)) { seen.set(g, order.length); order.push(g); } return seen.get(g)!; };
  gids.forEach(add);
  const glyf: Uint8Array[] = [];
  for (let k = 0; k < order.length; k++) {
    const g = t.glyph(order[k]).slice();
    if (g.length && i16(g, 0) < 0) {
      for (let o = 10; ;) {
        const f = u16(g, o), to = add(u16(g, o + 2));
        g[o + 2] = to >> 8; g[o + 3] = to & 255;
        o += 4 + (f & 1 ? 4 : 2) + (f & 8 ? 2 : f & 0x40 ? 4 : f & 0x80 ? 8 : 0);
        if (!(f & 0x20)) break;
      }
    }
    glyf.push(g);
  }
  const loca = new W();
  let at = 0;
  const body: Uint8Array[] = [];
  for (const g of glyf) { loca.u32(at); const pad = (g.length + 3) & ~3, x = new Uint8Array(pad); x.set(g); body.push(x); at += pad; }
  loca.u32(at);
  const all = new Uint8Array(at);
  let o = 0;
  for (const x of body) { all.set(x, o); o += x.length; }
  const hm = new W(), old = t.tables.get('hmtx')!, full = u16(t.tables.get('hhea')!, 34);
  for (const g of order) hm.u16(t.width(g), g < full ? u16(old, g * 4 + 2) : u16(old, full * 4 + (g - full) * 2) || 0);
  const tables: Record<string, Uint8Array> = { glyf: all, loca: loca.bytes(), hmtx: hm.bytes(), head: patched(t.tables.get('head'), 54, [50, 1]), hhea: patched(t.tables.get('hhea'), 36, [34, order.length]), maxp: patched(t.tables.get('maxp'), t.tables.get('maxp')!.length, [4, order.length]) };
  for (const k of ['cvt ', 'fpgm', 'prep']) { const x = t.tables.get(k); if (x) tables[k] = x.slice(); }
  return { bytes: buildSfnt(tables), gid: (g) => seen.get(g) ?? 0 };
}
