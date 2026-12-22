import type { PDFDict, PDFObject, PDFRef } from 'pdf-lib';
import { at, mul, parseContent, latin1, type M6 } from './content';
import { baseEncoding, nameToUnicode } from './glyphNames';
import { STEMS, TrueType, browserFont, hasName, readCff, readType1Names, stemOf, type CffInfo } from './sfnt';

// A font inside a PDF: what each code on the page says and how wide it is, and which letters the
// font can really draw. Fonts in PDFs usually hold only the letters the page uses.

type Lib = typeof import('pdf-lib');
export type Family = 'sans' | 'serif' | 'mono' | 'hand';
export type FontInfo = { name: string; family: string; kind: Family; bold: boolean; italic: boolean; embedded: boolean };
export type Code = { code: number; len: number; uni: string; w: number };

export class PdfFont {
  info: FontInfo;
  composite: boolean;
  vertical = false;
  type3: boolean;
  // Why its words can't be read, in a word for the engine (the screen says it in plain words).
  unreadable = false;
  ascent = 0.75; descent = -0.22;
  private uni = new Map<number, string>();
  private widths = new Map<number, number>();
  private dw = 0;
  private scale = 1 / 1000;
  private spaces: { lo: number; hi: number; len: number }[] = [];
  private enc: Map<string, Code> | null = null;
  private file: { kind: 'ttf' | 'cff' | 't1'; b: Uint8Array } | null = null;
  private ttf: TrueType | null = null;
  private cff: CffInfo | null = null;
  private names: string[] = [];
  private symbolic = false;
  private seen = new Set<number>();
  private cidToGid: Uint8Array | null = null;
  constructor(private lib: Lib, public dict: PDFDict, public ref: PDFRef | null, std14: (name: string, ch: string) => number | null, public key = '') {
    const nm = (d: PDFDict | undefined, k: string) => { const v = d?.lookup(lib.PDFName.of(k)); return v instanceof lib.PDFName ? v.decodeText() : ''; };
    const nu = (d: PDFDict | undefined, k: string, or = 0) => { const v = d?.lookup(lib.PDFName.of(k)); return v instanceof lib.PDFNumber ? v.asNumber() : or; };
    const dictAt = (d: PDFDict | undefined, k: string) => { const v = d?.lookup(lib.PDFName.of(k)); return v instanceof lib.PDFDict ? v : undefined; };
    const sub = nm(dict, 'Subtype');
    this.composite = sub === 'Type0';
    this.type3 = sub === 'Type3';
    const kids = dict.lookup(lib.PDFName.of('DescendantFonts'));
    const desc = this.composite && kids instanceof lib.PDFArray ? (kids.lookup(0) as PDFDict) : undefined;
    const fd = dictAt(desc ?? dict, 'FontDescriptor');
    const full = nm(dict, 'BaseFont') || nm(fd, 'FontName') || nm(dict, 'Name');
    const name = full.replace(/^[A-Z]{6}\+/, '');
    const flags = nu(fd, 'Flags');
    this.symbolic = !!(flags & 4) && !(flags & 32);
    const low = name.toLowerCase();
    const family = name.replace(/PS(MT)?$|MT$/, '').replace(/[-,_ ]*(regular|roman|book|medium|bold|black|heavy|semibold|demi(bold)?|light|italic|oblique|ital|it|bd|bolditalic|std|pro|mt)+$/gi, '').replace(/[-,_ ]*(bold|italic|oblique|regular)+$/gi, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
    const kind: Family = flags & 1 || /courier|mono|consol|typewriter/.test(low) ? 'mono' : /comic|kalam|hand|script|marker|chalk/.test(low) ? 'hand' : (/times|serif|georgia|garamond|cambria|caladea|minion|palatino|book|century|baskerville|fraunces|cmr|charter|bodoni|caslon|didot|roman/.test(low) && !/sans/.test(low)) || (flags & 2 && !/arial|helvet|sans|calibri|carlito|verdana|karla/.test(low)) ? 'serif' : 'sans';
    this.info = { name, family, kind, bold: /bold|black|heavy|demi/.test(low) || !!(flags & 0x40000), italic: /italic|oblique|-it$|ital$/.test(low) || !!(flags & 64) || Math.abs(nu(fd, 'ItalicAngle')) > 1, embedded: false };
    for (const [k, t] of [['FontFile2', 'ttf'], ['FontFile3', 'cff'], ['FontFile', 't1']] as const) {
      const s = fd?.lookup(lib.PDFName.of(k));
      if (!(s instanceof lib.PDFRawStream)) continue;
      this.info.embedded = true;
      try {
        let b = lib.decodePDFRawStream(s).decode(), as: 'ttf' | 'cff' | 't1' = t;
        const tag = latin1(b, 0, 4);
        if (tag === 'OTTO') { b = new TrueType(b).tables.get('CFF ')!; as = 'cff'; } else if (t === 'cff' && (tag === '\0\x01\0\0' || tag === 'true')) as = 'ttf';
        this.file = { kind: as, b };
        if (as === 'ttf') this.ttf = new TrueType(b);
        if (as === 'cff') this.cff = readCff(b);
      } catch { /* the letters are still read; the font just isn't used for new ones */ }
    }
    const a = nu(fd, 'Ascent'), d = nu(fd, 'Descent');
    if (a > 400 && a < 1300) this.ascent = a / 1000;
    if (d < -50 && d > -500) this.descent = d / 1000;
    if (this.type3) { const m = dict.lookup(lib.PDFName.of('FontMatrix')); if (m instanceof lib.PDFArray) this.scale = Math.abs((m.lookup(0) as unknown as { asNumber(): number }).asNumber()) || 0.001; }
    const toUni = dict.lookup(lib.PDFName.of('ToUnicode'));
    const map = toUni instanceof lib.PDFRawStream ? this.readCMap(toUni) : null;
    if (this.composite) {
      this.dw = nu(desc, 'DW', 1000);
      const w = desc?.lookup(lib.PDFName.of('W'));
      if (w instanceof lib.PDFArray) for (let i = 0; i < w.size();) {
        const c = (w.lookup(i) as unknown as { asNumber(): number }).asNumber(), n = w.lookup(i + 1);
        if (n instanceof lib.PDFArray) { for (let k = 0; k < n.size(); k++) this.widths.set(c + k, (n.lookup(k) as unknown as { asNumber(): number }).asNumber()); i += 2; }
        else { const z = (n as unknown as { asNumber(): number }).asNumber(), v = (w.lookup(i + 2) as unknown as { asNumber(): number }).asNumber(); for (let k = c; k <= Math.min(z, c + 70000); k++) this.widths.set(k, v); i += 3; }
      }
      const e = dict.lookup(lib.PDFName.of('Encoding'));
      const en = e instanceof lib.PDFName ? e.decodeText() : '';
      this.vertical = /-V$/.test(en);
      if (!/^Identity-/.test(en)) this.unreadable = true; // other code tables: shown, not changed
      const g = desc?.lookup(lib.PDFName.of('CIDToGIDMap'));
      if (g instanceof lib.PDFRawStream) this.cidToGid = lib.decodePDFRawStream(g).decode();
      this.spaces = [{ lo: 0, hi: 0xffff, len: 2 }];
      if (map) map.uni.forEach((v, k) => this.uni.set(k, v));
      else if (this.ttf) this.ttf.unicode().forEach((gid, c) => { if (!this.uni.has(gid)) this.uni.set(gid, String.fromCodePoint(c)); });
      if (!this.uni.size) this.unreadable = true;
    } else {
      const e = dict.lookup(lib.PDFName.of('Encoding'));
      let base: string[] | null = null;
      const diff = new Map<number, string>();
      if (e instanceof lib.PDFName) base = baseEncoding(e.decodeText());
      if (e instanceof lib.PDFDict) {
        const b = nm(e, 'BaseEncoding');
        if (b) base = baseEncoding(b);
        const df = e.lookup(lib.PDFName.of('Differences'));
        let c = 0;
        if (df instanceof lib.PDFArray) for (let i = 0; i < df.size(); i++) { const v = df.lookup(i); if (v instanceof lib.PDFNumber) c = v.asNumber(); else if (v instanceof lib.PDFName) diff.set(c++, v.decodeText()); }
      }
      base ??= !this.info.embedded || !this.symbolic ? baseEncoding('StandardEncoding') : null;
      // No table says what the codes mean: only the letter's own number in the font can tell, if it is there.
      let back: Map<number, string> | null = null;
      if (!base && !map && this.ttf) { back = new Map(); for (const t of this.ttf.cmaps()) if (t.platform === 3 && t.encoding === 1) t.map.forEach((g, ch) => { if (!back!.has(g)) back!.set(g, String.fromCodePoint(ch)); }); }
      const first = nu(dict, 'FirstChar'), ws = dict.lookup(lib.PDFName.of('Widths'));
      this.dw = nu(fd, 'MissingWidth');
      if (ws instanceof lib.PDFArray) for (let k = 0; k < ws.size(); k++) { const v = ws.lookup(k); if (v instanceof lib.PDFNumber) this.widths.set(first + k, v.asNumber()); }
      this.names = Array.from({ length: 256 }, (_, c) => diff.get(c) ?? '');
      for (let c = 0; c < 256; c++) {
        const u = map?.uni.get(c) ?? (diff.has(c) ? nameToUnicode(diff.get(c)!) : base ? base[c] : back?.get(this.gidOf(c)) ?? '');
        if (u) this.uni.set(c, u);
        if (!this.widths.size || !(ws instanceof lib.PDFArray)) { const w = u ? std14(name, u) : null; if (w !== null) this.widths.set(c, w); }
      }
      if (!this.uni.size) this.unreadable = true;
    }
    for (const [c, u] of this.uni) if (/[\ufb00-\ufb06]/.test(u)) this.uni.set(c, u.normalize('NFKC')); // “ﬁ” is read as f and i
    this.weigh(fd, dict);
  }
  // Bold that isn't in the font's name: from its description, or from how thick its letters are drawn.
  private weigh(fd: PDFDict | undefined, dict: PDFDict) {
    const { PDFName: N, PDFNumber: Nu, PDFDict: D, PDFRawStream: RS, PDFArray: A } = this.lib;
    const named = this.info.bold || (/light|thin|regular|roman|book/i.test(this.info.name) && !this.type3);
    const v = fd?.lookup(N.of('FontWeight'));
    if (v instanceof Nu && v.asNumber() >= 600) this.info.bold = true;
    const all: number[] = [], feet: number[] = [];
    const cp = this.type3 ? dict.lookup(N.of('CharProcs')) : undefined, fm = dict.lookup(N.of('FontMatrix'));
    for (const [code, u] of this.uni) {
      if (!STEMS.includes(u) || all.length > 8) continue;
      let w: number | null = null;
      const shape = this.ttf ? this.ttf.outline(this.gidOf(code)) : null;
      if (this.ttf && shape) { w = stemOf(shape, this.ttf.upm); const f = 'lIihnmkTHFPrf'.includes(u) ? stemOf(shape, this.ttf.upm, 0.012) : null; if (w && f) feet.push(f / w); }
      else if (cp instanceof D && fm instanceof A) {
        const s = cp.lookup(N.of(this.names[code]));
        if (s instanceof RS) try { w = stemOf(drawn(this.lib.decodePDFRawStream(s).decode(), fm.asArray().map((x) => (x as unknown as { asNumber(): number }).asNumber()) as M6), 1); } catch { /* drawn some other way */ }
      }
      if (w && w > 0.02 && w < 0.35) all.push(w);
    }
    // Feet on its letters: a serif font, whatever its name says.
    if (this.info.kind === 'sans' && feet.length > 2 && feet.sort((a, b) => a - b)[feet.length >> 1] > 1.7) this.info.kind = 'serif';
    if (named || this.info.bold) return;
    if (all.length) this.info.bold = all.sort((a, b) => a - b)[all.length >> 1] > (this.info.kind === 'serif' ? 0.13 : 0.108);
    else { const sv = fd?.lookup(N.of('StemV')); if (sv instanceof Nu && sv.asNumber() >= 130) this.info.bold = true; }
  }
  private readCMap(s: PDFObject) {
    const uni = new Map<number, string>();
    try {
      const toNum = (b: Uint8Array) => b.reduce((v, x) => v * 256 + x, 0);
      const text = (b: Uint8Array) => { let o = ''; for (let i = 0; i + 1 < b.length; i += 2) o += String.fromCharCode((b[i] << 8) | b[i + 1]); return (b.length === 1 ? String.fromCharCode(b[0]) : o).replace(/\0/g, ''); };
      for (const o of parseContent(this.lib.decodePDFRawStream(s as never).decode())) {
        const a = o.args as Uint8Array[];
        if (o.op === 'endbfchar') for (let i = 0; i + 1 < a.length; i += 2) { if (a[i + 1] instanceof Uint8Array) uni.set(toNum(a[i]), text(a[i + 1])); }
        if (o.op === 'endbfrange') for (let i = 0; i + 2 < a.length; i += 3) {
          const lo = toNum(a[i]), hi = Math.min(toNum(a[i + 1]), lo + 0xffff), t = a[i + 2] as unknown;
          if (Array.isArray(t)) t.forEach((x, k) => x instanceof Uint8Array && uni.set(lo + k, text(x)));
          else if (t instanceof Uint8Array) { const s0 = text(t); for (let c = lo; c <= hi; c++) uni.set(c, s0.slice(0, -1) + String.fromCharCode(s0.charCodeAt(s0.length - 1) + c - lo)); }
        }
      }
    } catch { /* read what we can */ }
    return { uni };
  }
  // The words of a string on the page, letter by letter.
  decode(b: Uint8Array): Code[] {
    const out: Code[] = [];
    const n = this.composite ? this.spaces[0].len : 1;
    for (let i = 0; i + n <= b.length; i += n) {
      const code = n === 2 ? (b[i] << 8) | b[i + 1] : b[i];
      this.seen.add(code);
      out.push({ code, len: n, uni: this.uni.get(code) ?? (this.blank(code) ? ' ' : ''), w: this.widthOf(code) });
    }
    return out;
  }
  // A code nobody explains that draws nothing is a space.
  private blank(code: number) { const g = this.ttf ? this.gidOf(code) : 0; return g > 0 && !!this.ttf && g < this.ttf.glyphs && !this.ttf.drawn(g); }
  widthOf(code: number) { return (this.widths.get(code) ?? this.dw) * this.scale; }
  bytes(c: Code): number[] { return c.len === 2 ? [c.code >> 8, c.code & 255] : [c.code]; }

  private gidOf(code: number): number {
    if (this.composite) {
      if (this.cidToGid) return (this.cidToGid[code * 2] << 8) | this.cidToGid[code * 2 + 1];
      if (this.cff?.cid) return this.cff.cids.indexOf(code);
      return code;
    }
    if (!this.ttf) return -1;
    const cm = this.ttf.cmaps(), get = (p: number, e: number) => cm.find((c) => c.platform === p && c.encoding === e)?.map;
    const u = this.uni.get(code);
    return (!this.symbolic && u && get(3, 1)?.get(u.codePointAt(0)!)) || get(3, 0)?.get(code) || get(3, 0)?.get(0xf000 + code) || get(1, 0)?.get(code) || (u && get(3, 1)?.get(u.codePointAt(0)!)) || 0;
  }
  // Can the font inside the PDF really draw this code? Used on the page is proof; otherwise look.
  private real(code: number): boolean {
    if (this.seen.has(code)) return true;
    if (this.type3) return false;
    if (!this.info.embedded) return !this.composite && this.widthOf(code) > 0;
    if (!this.file) return false;
    if (this.ttf) return this.ttf.drawn(this.gidOf(code));
    if (this.cff) {
      if (this.composite) { const g = this.gidOf(code); return g > 0 && g < this.cff.count; }
      const u = this.uni.get(code);
      this.cffNames ??= hasName(this.cff.names);
      return !!u && this.cffNames.has(u) && this.widths.has(code) && this.widthOf(code) > 0;
    }
    if (this.file.kind === 't1') { this.t1 ??= readType1Names(this.file.b); const n = this.names[code]; return !!this.t1 && (n ? this.t1.has(n) : !!this.uni.get(code) && hasName(this.t1).has(this.uni.get(code)!)) && this.widthOf(code) > 0; }
    return false;
  }
  private cffNames: Set<string> | null = null;
  private t1: Set<string> | null | undefined;
  // The code for a letter, or null when the font can't draw it.
  encode(ch: string): Code | null {
    if (!this.enc) {
      this.enc = new Map();
      if (!this.unreadable && !this.vertical) for (const [code, u] of this.uni) {
        const k = u === '\u00a0' ? ' ' : u;
        const had = this.enc.get(k);
        if (had && (this.seen.has(had.code) || !this.seen.has(code))) continue;
        const space = !k.trim();
        if (space ? this.widthOf(code) > 0 && this.widthOf(code) < 1.2 : this.real(code)) this.enc.set(k, { code, len: this.composite ? 2 : 1, uni: u, w: this.widthOf(code) });
      }
    }
    return this.enc.get(ch) ?? ALIKE[ch]?.map((c) => this.enc!.get(c)).find(Boolean) ?? null;
  }
  // Words as the font draws them: joined letters (fi, ffl) where it has them and the page uses them,
  // or where it has no other way to draw them.
  letters(text: string): string[] {
    this.encode(' ');
    this.joined ??= [...this.enc!].filter(([u]) => u.length > 1 && u.length < 4 && /^\p{L}+$/u.test(u)).map(([u]) => u).sort((a, b) => b.length - a.length);
    const out: string[] = [];
    for (let i = 0; i < text.length;) {
      const j = this.joined.find((u) => text.startsWith(u, i)), one = String.fromCodePoint(text.codePointAt(i)!);
      out.push(j && (this.seen.has(this.enc!.get(j)!.code) || [...j].some((c) => !this.encode(c))) ? j : one);
      i += out[out.length - 1].length;
    }
    return out;
  }
  private joined: string[] | null = null;
  missing(text: string): string[] {
    return [...new Set(this.letters(text.normalize('NFC')))].filter((c) => c.trim() && c !== '\u00ad' && !this.encode(c));
  }
  // The same letters for the browser, so typing looks like the page.
  forBrowser(): Uint8Array | null {
    if (!this.file || this.file.kind === 't1' || this.type3) return null;
    const map = new Map<number, number>();
    const byName = this.cff && !this.cff.cid ? new Map(this.cff.names.map((n, g) => [nameToUnicode(n), g])) : null;
    for (const [code, u] of this.uni) {
      if ([...u].length !== 1) continue;
      const g = byName && !this.composite ? byName.get(u) ?? -1 : this.gidOf(code);
      if (g > 0) map.set(u === '\u00a0' ? 32 : u.codePointAt(0)!, g);
    }
    if (!map.size) return null;
    try {
      const back = new Map<number, number>();
      if (this.file.kind === 'cff') this.uni.forEach((u, code) => { const g = map.get(u.codePointAt(0)!); if (g !== undefined) back.set(g, this.widthOf(code) * 1000); });
      return browserFont(this.file.kind, this.file.b, map, (g) => back.get(g) ?? 500, this.cff?.count ?? 0);
    } catch { return null; }
  }
}
// What a letter kept as a drawing looks like, as straight pieces.
function drawn(b: Uint8Array, m0: M6): [number, number][][] {
  const out: [number, number][][] = [], stack: M6[] = [];
  let m = m0, p: [number, number] = [0, 0];
  const n = (v: unknown) => (typeof v === 'number' ? v : 0), put = (x: number, y: number) => out[out.length - 1]?.push(at(m, x, y));
  for (const { op, args: a } of parseContent(b)) {
    if (op === 'q') stack.push(m); else if (op === 'Q') m = stack.pop() ?? m;
    else if (op === 'cm') m = mul(a.map(n) as M6, m);
    else if (op === 'm') { out.push([]); put(n(a[0]), n(a[1])); p = [n(a[0]), n(a[1])]; }
    else if (op === 'l') { put(n(a[0]), n(a[1])); p = [n(a[0]), n(a[1])]; }
    else if (op === 're') { const [x, y, w, h] = a.map(n); out.push([]); put(x, y); put(x + w, y); put(x + w, y + h); put(x, y + h); }
    else if (op === 'c' || op === 'v' || op === 'y') {
      const v = a.map(n), [x1, y1, x2, y2, x3, y3] = op === 'c' ? v : op === 'v' ? [...p, ...v] : [...v, v[2], v[3]];
      for (const t of [0.25, 0.5, 0.75, 1]) { const u = 1 - t; put(u ** 3 * p[0] + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3, u ** 3 * p[1] + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3); }
      p = [x3, y3];
    }
  }
  return out;
}
// Letters that may stand in for each other when a font has only one of them.
const ALIKE: Record<string, string[]> = { '’': ["'"], '‘': ["'"], "'": ['’'], '“': ['"'], '”': ['"'], '"': ['”'], '‑': ['-'], '\u00ad': ['-'] };
