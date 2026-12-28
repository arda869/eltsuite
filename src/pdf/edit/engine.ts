import { breakAt, dress } from './runs';
import type { PDFDict, PDFDocument, PDFObject, PDFRawStream, PDFRef } from 'pdf-lib';
import { at, hexOf, inv, isDict, isName, mul, num, parseContent, splice, type M6, type Splice } from './content';
import { toLines, toParas, toRuns, type Letter, type Para } from './blocks';
import { closest, fromFile, fromOurs, shipped, type Shipped } from './fontChoice';
import type { PdfFont } from './fonts';
import { FontBook, readPageText, rgbHex, type Box, type Glyph, type PageModel } from './pageText';
import { HOLE, answerOf, regap, withAnswers, withGaps } from './gaps';
import { TrueType, subsetTrueType } from './sfnt';
import { changedPart, inLine, onPage } from './scan';
import { fitScale, wrap, type Cell, type Laid } from './wrap';
import type { Block, BlockStyle, Change, Clash, EditRun, FontNote, Gap, Made, PageBlocks, PagePicture, PageWords, PdfEdit, PictureEdit, Range, Refusal, ScanEdit, ScanLine, Stamp, TextEdit, ViewBox, WordBlock } from './types';

// The editing engine: reads a PDF's own words as paragraphs, and writes changed ones back into the
// page as real text. Letters that change are cut out of the page's instructions and new ones written
// in their place; everything else keeps its bytes. Runs in a worker (worker.ts) and in the tests.

type Lib = typeof import('pdf-lib');
export type Assets = { font: (file: string) => Promise<Uint8Array>; picture?: (src: string) => Promise<{ bytes: Uint8Array; type: string }> };
export class Refused extends Error { constructor(public why: Refusal) { super('refused:' + why); } }

type OursFont = { ship: Shipped; ttf: TrueType; style: number; key: string; ref: PDFRef | null; used: Map<number, string>; ids: Map<number, number> };
type Face = { pdf: PdfFont | null; ours: OursFont | null; bold: boolean; italic: boolean }; // bold/italic: drawn on, when the font has none
type Page = { n: number; model: PageModel; paras: Para[]; letters: Map<number, Letter>; dirs: Map<Para, number>; skipped: number };

const rangesOf = (ids: number[]): Range[] => {
  const out: Range[] = [];
  for (const i of [...new Set(ids)].filter((x) => x >= 0).sort((a, b) => a - b)) { const l = out[out.length - 1]; if (l && l[1] === i) l[1]++; else out.push([i, i + 1]); }
  return out;
};
const idsOf = (r: Range[] = []) => r.flatMap(([a, b]) => Array.from({ length: Math.max(0, b - a) }, (_, k) => a + k));
const rot = (ang: number, x: number, y: number): [number, number] => [x * Math.cos(ang) + y * Math.sin(ang), -x * Math.sin(ang) + y * Math.cos(ang)];
const unrot = (ang: number, u: number, v: number): [number, number] => [u * Math.cos(ang) - v * Math.sin(ang), u * Math.sin(ang) + v * Math.cos(ang)];
const textOf = (runs: EditRun[]) => runs.map((r) => r.t).join('');
const UP = 0.78, DOWN = 0.24; // how far letters reach above and below their line

export class PdfEditor {
  private book: FontBook;
  private pages = new Map<number, Page>();
  private ours = new Map<string, Promise<OursFont>>();
  private everyFont: PdfFont[] | null = null;
  constructor(private lib: Lib, public doc: PDFDocument, private assets: Assets) { this.book = new FontBook(lib, doc.context); }

  static async open(lib: Lib, bytes: Uint8Array, assets: Assets): Promise<PdfEditor> {
    let doc: PDFDocument;
    try { doc = await lib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, parseSpeed: Infinity, throwOnInvalidObject: false }); }
    catch (e) { console.warn(e); throw new Refused('damaged'); }
    const enc = doc.context.trailerInfo.Encrypt;
    if (enc) {
      const d = doc.context.lookup(enc);
      const p = d instanceof lib.PDFDict ? d.lookup(lib.PDFName.of('P')) : undefined;
      const may = p instanceof lib.PDFNumber ? p.asNumber() : 0;
      throw new Refused(!(may & 8) ? 'restricted' : 'encrypted');
    }
    return new PdfEditor(lib, doc, assets);
  }
  get count() { return this.doc.getPageCount(); }

  // ---- reading --------------------------------------------------------------------------------
  page(n: number): Page {
    const had = this.pages.get(n);
    if (had) return had;
    const model = readPageText(this.lib, this.doc, this.doc.getPage(n), this.book);
    const angles: { ang: number; ls: Letter[] }[] = [];
    const letters = new Map<number, Letter>();
    let skipped = 0;
    for (const g of model.glyphs) {
      if (g.st.mode === 3 || g.st.mode === 7) { skipped++; continue; } // invisible: the words of a scan
      let a = angles.find((x) => Math.abs(Math.atan2(Math.sin(x.ang - g.ang), Math.cos(x.ang - g.ang))) < 0.01);
      if (!a) angles.push((a = { ang: Math.abs(g.ang) < 1e-4 ? 0 : g.ang, ls: [] }));
      const [u, v] = rot(a.ang, g.x, g.y);
      const under = model.rules.some((r) => a!.ang === 0 && r.y < g.y + 0.3 && g.y - r.y < 0.28 * g.size && r.x0 < g.x + g.ax * 0.6 && r.x1 > g.x + g.ax * 0.4 && this.underline(model, r));
      const l: Letter = { i: g.i, uni: g.uni, u, v, w: Math.hypot(g.ax, g.ay), size: g.size, under, look: [g.font.key || g.font.info.name, g.size.toFixed(1), g.st.rgb, g.skew.toFixed(1)].join('|') };
      a.ls.push(l);
      letters.set(g.i, l);
    }
    const paras: Para[] = [], dirs = new Map<Para, number>();
    for (const a of angles) {
      const us = a.ls.map((l) => l.u), b = model.view.box;
      const pageEdge = a.ang === 0 ? { left: b.x0, right: b.x1, walls: [...model.frames.filter((f) => f.x1 - f.x0 < 0.92 * (b.x1 - b.x0) || f.y1 - f.y0 < 0.5 * (b.y1 - b.y0)), ...model.pictures.map((q) => pictureBox(q.ctm)).map((x) => ({ x0: x[0], y0: x[1], x1: x[2], y1: x[3] }))] } : { left: Math.min(...us), right: Math.max(...us) };
      for (const p of toParas(toLines(a.ls), pageEdge)) { paras.push(p); dirs.set(p, a.ang); }
    }
    const out = { n, model, paras, letters, dirs, skipped };
    this.pages.set(n, out);
    return out;
  }
  // A thin line is an underline when the words over it are as long as it is; a line to write on isn't.
  private under = new WeakMap<object, boolean>();
  private underline(m: PageModel, r: PageModel['rules'][number]): boolean {
    if (!this.under.has(r)) {
      const over = m.glyphs.filter((g) => Math.abs(g.ang) < 0.01 && r.y < g.y + 0.3 && g.y - r.y < 0.28 * g.size && g.x + g.ax > r.x0 + 0.2 && g.x < r.x1 - 0.2);
      const x0 = Math.min(...over.map((g) => g.x)), x1 = Math.max(...over.map((g) => g.x + g.ax));
      this.under.set(r, over.length > 0 && Math.abs(x0 - r.x0) < 2.5 && Math.abs(x1 - r.x1) < 4 && r.thick < 0.15 * over[0].size);
    }
    return this.under.get(r)!;
  }
  private glyphIds(p: Para) { return p.lines.flatMap((l) => l.letters.map((x) => x.i)).filter((i) => i >= 0); }
  private markerIds(p: Para) { return p.lines.flatMap((l) => (l.marker ?? []).map((x) => x.i)).filter((i) => i >= 0); }
  private idOf(n: number, p: Para) { return `${n}:${Math.min(...this.glyphIds(p))}`; }

  private view(m: PageModel, ang: number, u0: number, top: number, w: number, h: number): ViewBox {
    // From the text's own directions to the page as shown (it may be turned in the file).
    const b = m.view.box, W = b.x1 - b.x0, H = b.y1 - b.y0, r = m.view.rotate;
    const [x, y] = unrot(ang, u0, top);
    const fx = (x - b.x0) / W, fy = 1 - (y - b.y0) / H;
    const [px, py] = r === 90 ? [1 - fy, fx] : r === 180 ? [1 - fx, 1 - fy] : r === 270 ? [fy, 1 - fx] : [fx, fy];
    const [sw, sh] = r === 90 || r === 270 ? [H, W] : [W, H];
    const turn = ((((r - (ang * 180) / Math.PI) % 360) + 540) % 360) - 180;
    return { x: px, y: py, w: w / sw, h: h / sh, turn: Math.abs(turn) < 0.05 ? 0 : turn };
  }
  private styleOf(m: PageModel, i: number): BlockStyle {
    const g = m.glyphs[i] ?? m.glyphs[0], f = g.font.info;
    return { font: f.name || 'Unknown', label: f.name.replace(/PS(MT)?$|MT$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-,_]+/g, ' ').trim() || 'The page’s font', key: g.font.key, kind: f.kind, size: +g.size.toFixed(2), color: g.st.rgb, bold: f.bold, italic: f.italic || Math.abs(g.skew) > 0.1 };
  }

  // Call 1 for other screens: the blocks of text on a page (paragraphs, headings, captions) with the
  // box each one takes up, and the pictures. Saved changes are already in.
  async listBlocks(n: number, edits: PdfEdit[] = []): Promise<PageBlocks> {
    const pg = this.page(n), m = pg.model, b = m.view.box;
    const mine = current(edits, n);
    const turned = m.view.rotate === 90 || m.view.rotate === 270;
    const W = b.x1 - b.x0, H = b.y1 - b.y0;
    const blocks: Block[] = [];
    for (const p of pg.paras) {
      const ang = pg.dirs.get(p)!, id = this.idOf(n, p);
      const ids = this.glyphIds(p), runs = this.runsOf(p);
      const edit = mine.find((e): e is TextEdit => e.k === 'text' && e.id === id);
      if (edit && !edit.runs.length) continue;
      const text = textOf(runs), locked = lockOf(text, m.glyphs[ids[0]].font);
      const styles: Record<number, BlockStyle> = {};
      for (const r of [...runs, ...(edit?.runs ?? [])]) if (r.s >= 0) styles[r.s] ??= this.styleOf(m, r.s);
      const box = edit ? await this.boxOf(pg, edit) : this.paraBox(p);
      blocks.push({
        id, page: n, g: rangesOf(ids), text: edit ? textOf(edit.runs) : text, runs: edit?.runs ?? runs, styles, locked, track: this.habits(pg, id).track,
        align: edit?.al ?? p.align, lead: edit?.lead ?? p.lead, size: p.size, indent: edit?.ind ?? p.indent, lines: box.lines, width: edit?.w ?? p.width, u: box.x0,
        view: this.view(m, ang, box.x0, box.y1, box.x1 - box.x0, box.y1 - box.y0), room: Math.max(edit?.w ?? p.width, box.x1 - box.x0) / (turned === (Math.abs(Math.sin(ang)) > 0.7) ? W : H),
        ...(p.lines[0].marker ? { marker: p.lines[0].markerText, markerView: this.view(m, ang, Math.min(...p.lines[0].marker.map((l) => l.u)), box.y1, p.left - Math.min(...p.lines[0].marker.map((l) => l.u)), p.size * (UP + DOWN + 0.12)) } : {}), ...(edit ? { edit, clash: await this.clash(pg, p, edit, mine) } : {}),
      });
    }
    const pictures: PagePicture[] = [];
    for (const q of m.pictures) {
      const id = `${n}:p${q.i}`, edit = mine.find((e): e is PictureEdit => e.k === 'picture' && e.id === id);
      if (edit?.del) continue;
      const flat = Math.abs(q.ctm[1]) < 1e-3 && Math.abs(q.ctm[2]) < 1e-3;
      const bx = edit?.m ?? pictureBox(q.ctm);
      if (bx[2] - bx[0] < 8 || bx[3] - bx[1] < 8) continue;
      pictures.push({ id, n: q.i, m: bx, view: this.view(m, 0, bx[0], bx[3], bx[2] - bx[0], bx[3] - bx[1]), locked: q.inline ? 'inline' : flat && m.view.rotate === 0 ? '' : 'turned', ...(edit ? { edit } : {}) });
    }
    const covers = m.pictures.some((q) => { const x = pictureBox(q.ctm); return (Math.min(x[2], b.x1) - Math.max(x[0], b.x0)) * (Math.min(x[3], b.y1) - Math.max(x[1], b.y0)) > 0.6 * W * H; });
    const seen = m.glyphs.length - pg.skipped;
    return { page: n, kind: covers && seen < 20 ? 'scan' : m.glyphs.length || m.pictures.length ? 'text' : 'empty', ocr: pg.skipped > 0, blocks, pictures, width: turned ? H : W, height: turned ? W : H };
  }
  private wordCache = new WeakMap<Para, Set<string>>();
  private wordsOf(p: Para): Set<string> {
    for (const pg of this.pages.values()) if (!this.wordCache.has(p) && pg.paras.includes(p)) {
      const w = new Set(pg.paras.flatMap((x) => x.lines.flatMap((l) => l.text.toLowerCase().match(/\p{L}{4,}/gu) ?? [])));
      pg.paras.forEach((x) => this.wordCache.set(x, w));
    }
    return this.wordCache.get(p) ?? new Set();
  }
  private runsOf(p: Para): EditRun[] {
    const v = new Map<number, number>();
    p.lines.forEach((l) => l.letters.forEach((x) => { const d = x.v - l.v; if (x.i >= 0 && Math.abs(d) > 0.03 * l.size) v.set(x.i, +d.toFixed(2)); }));
    return toRuns(p, this.wordsOf(p)).map((r) => ({ ...r, ...(v.has(r.s) ? { r: v.get(r.s) } : {}) }));
  }
  private paraBox(p: Para): Box & { lines: number } {
    return { x0: p.left, x1: Math.max(...p.lines.map((l) => l.u1)), y1: p.lines[0].v + UP * p.lines[0].size + 0.12 * p.size, y0: p.lines[p.lines.length - 1].v - DOWN * p.size, lines: p.lines.length };
  }
  private find(n: number, id: string): Para {
    const p = this.page(n).paras.find((x) => this.idOf(n, x) === id);
    if (!p) throw new Error('We couldn’t find that text on the page.');
    return p;
  }

  // ---- fonts ----------------------------------------------------------------------------------
  private loadOurs(s: Shipped, style: number): Promise<OursFont> {
    const have = s.files[style] ? style : s.files[style & 1] && style & 1 ? 1 : s.files[style & 2] && style & 2 ? 2 : 0;
    const key = s.key + have;
    if (!this.ours.has(key)) this.ours.set(key, this.assets.font(s.files[have]!).then((b) => ({ ship: s, ttf: new TrueType(b), style: have, key, ref: null, used: new Map(), ids: new Map() })));
    return this.ours.get(key)!;
  }
  // Which font draws each part. `own` letters come first; otherwise one of ours for the whole paragraph.
  private async faces(m: PageModel, runs: EditRun[]): Promise<{ faces: Face[]; note: FontNote | null; noLetters: string[] }> {
    const want = runs.map((r) => { const g = m.glyphs[r.s], f = g.font.info, it = f.italic || Math.abs(g.skew) > 0.1; return { g, text: r.gw ? '' : r.t.replace(/[\n\t]/g, ' ').normalize('NFC'), bold: r.b ?? f.bold, italic: r.i ?? it, skewed: !f.italic && Math.abs(g.skew) > 0.1 && (r.i ?? true) }; });
    const picked = runs.find((r) => r.f)?.f;
    if (!picked) {
      const parts = want.map((w) => {
        this.everyFont ??= this.book.all();
        const fam = this.everyFont.filter((f) => f !== w.g.font && f.info.family && f.info.family === w.g.font.info.family && !f.unreadable && !f.vertical);
        const cand = (f: PdfFont) => ({ f, missing: (t: string) => f.missing(t), bold: f.info.bold, italic: f.info.italic || (f === w.g.font && w.skewed) });
        return { want: w, own: cand(w.g.font), family: fam.map(cand) };
      });
      const got = fromFile(parts);
      if (got) {
return { faces: got.map((c) => ({ pdf: c.f, ours: null, bold: false, italic: false })), note: null, noLetters: [] };
      }
    }
    const lead = want.reduce((a, w) => (w.text.length > a.text.length ? w : a), want[0]);
    const list = picked && shipped(picked) ? [shipped(picked)!, ...closest(lead.g.font.info.name, lead.g.font.info.kind)] : closest(lead.g.font.info.name, lead.g.font.info.kind);
    const all = want.map((w) => w.text).join('');
    const loaded = new Map<string, OursFont>();
    // Try them closest first, loading each only when the one before lacks a letter.
    let font: Shipped | null = null, missing: string[] = [];
    for (const s of list) {
      const f = await this.loadOurs(s, 0);
      loaded.set(s.key, f);
      const r = fromOurs([s], all, (_, t) => [...new Set([...t])].filter((c) => c.trim() && c !== '\u00ad' && !f.ttf.unicode().get(c.codePointAt(0)!)));
      if (r.font) { font = r.font; missing = []; break; }
      if (!missing.length || r.missing.length < missing.length) missing = r.missing;
    }
    if (!font) return { faces: [], note: null, noLetters: missing };
    const chosen = font;
    const faces = await Promise.all(want.map(async (w) => { const style = (w.bold ? 1 : 0) + (w.italic ? 2 : 0); const f = await this.loadOurs(chosen, style); return { pdf: null, ours: f, bold: w.bold && !(f.style & 1), italic: w.italic && !(f.style & 2) }; }));
    const lacks = [...new Set(want.flatMap((w) => w.g.font.missing(w.text)))];
    return { faces, note: picked === chosen.key || (chosen.like.test(plain(lead.g.font.info.name)) && !faces.some((f) => f.bold || f.italic)) ? null : { from: this.styleOf(m, lead.g.i).label, to: chosen.label, missing: lacks }, noLetters: [] };
  }

  // ---- laying out -----------------------------------------------------------------------------
  private async lay(pg: Page, e: TextEdit): Promise<{ lines: { v: number; laid: Laid }[]; cells: (Cell & { run: number; size: number; gap: number })[]; faces: Face[]; note: FontNote | null; noLetters: string[] }> {
    const m = pg.model, scale = e.fit ?? 1;
    const f = await this.faces(m, e.runs);
    if (f.noLetters.length) return { lines: [], cells: [], ...f };
    const cells: (Cell & { run: number; size: number; gap: number })[] = [];
    const habits = this.habits(pg, e.id);
    let c = 0;
    e.runs.forEach((r, k) => {
      const g = m.glyphs[r.s], face = f.faces[k];
      const size = (r.z ?? g.size) * scale, unit = g.st.tfs ? (g.size / Math.abs(g.st.tfs)) : 0;
      const track = (face.pdf ? g.st.tc * Math.abs(unit) : 0) * (size / g.size) + (face.pdf === g.font ? habits.track * size : 0);
      const words = r.t.normalize('NFC');
      for (const ch of face.pdf ? face.pdf.letters(words) : words) {
        const i = c;
        c += ch.length;
        if (i < e.from || i >= e.to) continue;
        let w = 0, gap = 0;
        if (r.gw) { cells.push({ ch: HOLE, w: r.gw * scale, run: k, size, gap: 0 }); continue; }
        if (ch === '\u00ad') { const w = face.pdf ? (face.pdf.encode('-')?.w ?? 0) * size * g.hs : (face.ours!.ttf.width(face.ours!.ttf.unicode().get(45) ?? 0) / face.ours!.ttf.upm) * size; cells.push({ ch, w: 0, hyphen: w, run: k, size, gap: 0 }); continue; }
        if (ch !== '\n') {
          const isSpace = ch === ' ' || ch === '\t';
          if (face.pdf) { const code = face.pdf.encode(isSpace ? ' ' : ch); w = (code ? code.w : isSpace ? 0.25 : 0) * size * g.hs; if (isSpace) { if (face.pdf === g.font && habits.space) w = habits.space * size; else w += g.st.tw * Math.abs(unit) * g.hs * (code?.len === 1 ? 1 : 0); } }
          else { const t = face.ours!.ttf; w = (t.width(t.unicode().get(isSpace ? 32 : ch.codePointAt(0)!) ?? 0) / t.upm) * size; }
          const last = cells[cells.length - 1];
          const kern = last && last.run === k && face.pdf === g.font ? habits.pair.get(last.ch + ch) : undefined;
          if (last && kern !== undefined && last.ch.trim() && ch.trim()) { last.w += (kern - habits.track) * size; last.gap += (kern - habits.track) * size; }
          gap = track; w += track;
        }
        cells.push({ ch, w, run: k, size, gap });
      }
    });
    const laid = wrap(cells, e.w, { align: e.al, indent: e.from === 0 || this.startsPara(e) ? e.ind : 0, openEnd: e.to < c });
    return { cells, lines: laid.map((l, k) => ({ laid: l, v: e.v - k * e.lead * scale })), ...f };
  }
  private startsPara(e: TextEdit) { return textOf(e.runs)[e.from - 1] === '\n'; }
  // How this paragraph spaces its letters: pairs it brings closer, extra room between letters.
  private habitCache = new WeakMap<Para, { pair: Map<string, number>; track: number; space: number }>();
  private habits(pg: Page, id: string) {
    const p = pg.paras.find((x) => this.idOf(pg.n, x) === id);
    if (!p) return { pair: new Map<string, number>(), track: 0, space: 0 };
    if (!this.habitCache.has(p)) {
      const pair = new Map<string, number>(), all: number[] = [], spaces: number[] = [];
      // A justified line is spread out on purpose; its last line shows how the letters really sit.
      for (const l of p.align === 'justify' ? p.lines.slice(-1) : p.lines) l.letters.forEach((b, k) => {
        const a = l.letters[k - 1];
        if (a && a.uni && b.uni && a.i >= 0 && b.i >= 0 && a.look === b.look && a.uni.trim() && b.uni.trim()) { const d = (b.u - a.u - a.w) / b.size; if (Math.abs(d) < 0.5) { pair.set(a.uni + b.uni, d); all.push(d); } }
        if (b.uni === ' ') { const n = l.letters[k + 1]; if (n && a) spaces.push((n.u - a.u - a.w) / a.size); }
      });
      const med = (x: number[]) => [...x].sort((q, r) => q - r)[x.length >> 1] ?? 0;
      const track = all.length > 3 ? med(all) : 0, sp = med(spaces);
      this.habitCache.set(p, { pair, track: Math.abs(track) < 0.004 ? 0 : track, space: p.align !== 'justify' && sp > 0.12 && sp < 0.6 ? sp : 0 });
    }
    return this.habitCache.get(p)!;
  }
  private async boxOf(pg: Page, e: TextEdit): Promise<Box & { lines: number }> {
    const kept = idsOf(e.keep).map((i) => pg.letters.get(i)).filter((l): l is Letter => !!l && !!l.uni.trim());
    const { lines, cells } = await this.lay(pg, e);
    const size = Math.max(4, ...cells.map((c) => c.size), 0), ys = [...kept.map((l) => l.v), ...lines.map((l) => l.v)];
    if (!ys.length) return { x0: e.u, x1: e.u + e.w, y0: e.v - size * DOWN, y1: e.v + size * UP, lines: 1 };
    const inked = (e.al === 'center' || e.al === 'right') && lines.length ? lines.map((l) => e.u + l.laid.x) : [e.u];
    return { x0: Math.min(...inked, ...kept.map((l) => l.u)), x1: Math.max(e.u + 4, ...kept.map((l) => l.u + l.w), ...lines.map((l) => e.u + l.laid.x + l.laid.width)), y0: Math.min(...ys) - size * DOWN, y1: Math.max(...ys) + size * (UP + 0.12), lines: new Set(ys.map((y) => Math.round(y))).size };
  }

  // Changing one block. Lines that read as before stay exactly where they are; the rest is laid out
  // again. Returns the record to save, and what the teacher should know.
  async makeEdit(n: number, id: string, ch: Change, base: number, edits: PdfEdit[] = []): Promise<Made> {
    const pg = this.page(n), p = this.find(n, id), m = pg.model, ang = pg.dirs.get(p)!;
    const had = current(edits, n).find((e): e is TextEdit => e.k === 'text' && e.id === id);
    const runs = tidy(ch.runs);
    if (lockOf(textOf(this.runsOf(p)), m.glyphs[this.glyphIds(p)[0]].font)) throw new Refused('locked');
    const all = this.glyphIds(p);
    const blank: TextEdit = { k: 'text', id, page: n, base, g: rangesOf(all), runs, from: 0, to: textOf(runs).length, al: ch.align ?? had?.al ?? p.align, lead: ch.lead ?? had?.lead ?? p.lead, ind: p.indent, ang, u: p.left, v: p.lines[0].v, w: ch.width ?? had?.w ?? p.width, ...(ch.fit ? { fit: ch.fit } : {}) };
    if (!textOf(runs).trim()) return { edit: { ...blank, g: rangesOf([...all, ...this.markerIds(p)]), runs: [], from: 0, to: 0 }, note: null, clash: null };
    // Where it sits: as before, or moved.
    const du = (had ? had.u - p.left : 0), was = had ? this.top(p, had) : p.lines[0].v;
    const [mu, mv] = [ch.moveX ?? 0, ch.moveY ?? 0];
    blank.u = p.left + du + mu;
    blank.v = was + mv;
    if (blank.al !== p.align) blank.ind = 0;
    if ((p.align === 'center' || p.align === 'right') && ch.width === undefined && !had) { blank.u = Math.min(...p.lines.map((l) => l.u0)); blank.w = Math.max(...p.lines.map((l) => l.u1)) - blank.u; if (p.lines.length === 1) grow(blank, m, p, ang); }
    // Alignment on a single line needs the room of its column, not of its words.
    const orig = this.runsOf(p);
    const same = !blank.fit && !mu && !mv && Math.abs(blank.u - p.left) < 0.01 + (p.align === 'left' || p.align === 'justify' ? 0 : 1e9) && Math.abs(blank.v - p.lines[0].v) < 0.01 && blank.al === p.align && Math.abs(blank.lead - p.lead) < 0.01 && Math.abs(blank.w - p.width) < 0.01 + (p.align === 'center' || p.align === 'right' ? 1e9 : 0);
    if (same && sameRuns(orig, runs)) return { edit: null, note: null, clash: null };
    let e = blank;
    const first = await this.faces(m, runs);
    if (first.noLetters.length) return { edit: null, note: null, clash: null, noLetters: first.noLetters };
    if (same && !first.note) e = await this.keepLines(pg, p, blank, orig);
    if (had?.gaps?.length && had.full) { const g = regap(e.runs, had.full, had.gaps); if (g.gaps.length) Object.assign(e, g); }
    const { note } = await this.faces(m, e.runs);
    return { edit: e, note, face: first.faces.find((f) => f.ours)?.ours?.ship.key, clash: await this.clash(pg, p, e, edits) };
  }
  private top(p: Para, e: TextEdit) { const k = idsOf(e.keep).length ? p.lines[0].v : e.v; return k; }
  private async keepLines(pg: Page, p: Para, e: TextEdit, orig: EditRun[]): Promise<TextEdit> {
    const a = styled(orig), b = styled(e.runs);
    let pre = 0;
    while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
    if (a.length === b.length && pre === a.length) return e;
    // Where each line starts in the text.
    const at0: number[] = [], text = textOf(orig);
    let c = 0;
    p.lines.forEach((l) => { while (text[c] === ' ') c++; at0.push(c); const t = l.letters.map((x) => x.uni).join('').trimEnd(); c += t.length; });
    let k = 0;
    while (k < p.lines.length - 1) { const next = at0[k + 1], w = /^\S*/.exec(text.slice(next))![0].length; if (pre >= next + w && (pre > next + w || pre === b.length || b[pre]?.startsWith(' '))) k++; else break; }
    let out: TextEdit = { ...e, from: at0[k], v: p.lines[k].v, ind: k ? 0 : e.ind };
    const { lines, cells } = await this.lay(pg, out);
    // Lines after the change that came out as they were: leave those alone too.
    let tail = 0;
    const chars = [0];
    for (const x of cells) chars.push(chars[chars.length - 1] + x.ch.length);
    if (k + lines.length === p.lines.length) {
      while (tail < lines.length - 1) {
        const l = lines[lines.length - 1 - tail].laid, li = p.lines[p.lines.length - 1 - tail];
        const now = cells.slice(l.from, l.to).map((x) => x.ch).join(''), startB = b.length - (a.length - at0[p.lines.length - 1 - tail]);
        const j = at0[p.lines.length - 1 - tail];
        if (now !== li.letters.map((x) => x.uni).join('').trimEnd() || a.slice(j).join('') !== b.slice(startB).join('') || out.from + chars[l.from] !== startB) break;
        tail++;
      }
    }
    const keep = [...p.lines.slice(0, k), ...p.lines.slice(p.lines.length - tail)].flatMap((l) => l.letters.map((x) => x.i)).filter((i) => i >= 0);
    if (tail) out = { ...out, to: b.length - (a.length - at0[p.lines.length - tail]) };
    if (keep.length) out.keep = rangesOf(keep);
    return out;
  }
  // Does it now touch the words under it, a picture, or the edge of the page?
  private async clash(pg: Page, p: Para, e: TextEdit, edits: PdfEdit[]): Promise<Clash> {
    if (!e.runs.length) return null;
    const box = await this.boxOf(pg, e), was = this.paraBox(p), mine = current(edits, pg.n);
    const hit = (a: Box, b: Box, s = 1) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > s && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > s;
    const tight = (b: Box): Box => ({ x0: b.x0, x1: b.x1, y0: b.y0 + 0.06 * p.size, y1: b.y1 - 0.2 * p.size });
    for (const o of pg.paras) {
      if (o === p || pg.dirs.get(o) !== e.ang) continue;
      const oe = mine.find((x): x is TextEdit => x.k === 'text' && x.id === this.idOf(pg.n, o));
      if (oe && !oe.runs.length) continue;
      const b = oe ? await this.boxOf(pg, oe) : this.paraBox(o);
      // Lines crowded together count too, not only letters on letters.
      const crowd = (x: Box): Box => ({ ...tight(x), y0: x.y0 - 0.1 * p.size });
      if (hit(crowd(box), tight(b)) && !hit(crowd(was), tight(b))) return 'text';
    }
    const v = pg.model.view.box, c = [unrot(e.ang, box.x0, box.y0), unrot(e.ang, box.x1, box.y1)];
    const pb: Box = { x0: Math.min(c[0][0], c[1][0]), x1: Math.max(c[0][0], c[1][0]), y0: Math.min(c[0][1], c[1][1]), y1: Math.max(c[0][1], c[1][1]) };
    if (pb.x0 < v.x0 - 1 || pb.y0 < v.y0 - 1 || pb.x1 > v.x1 + 1 || pb.y1 > v.y1 + 1) return 'page';
    const cw = [unrot(e.ang, was.x0, was.y0), unrot(e.ang, was.x1, was.y1)];
    const wb: Box = { x0: Math.min(cw[0][0], cw[1][0]), x1: Math.max(cw[0][0], cw[1][0]), y0: Math.min(cw[0][1], cw[1][1]), y1: Math.max(cw[0][1], cw[1][1]) };
    // Across a line drawn on the page, such as the edge of a table's cell.
    const { rules, frames } = pg.model;
    const over = (x: Box, r: Box) => Math.min(x.x1, r.x1) - Math.max(x.x0, r.x0) > (r.x1 - r.x0 < 2 ? -0.1 : 3) && Math.min(x.y1, r.y1) - Math.max(x.y0, r.y0) > (r.y1 - r.y0 < 2.2 ? -0.1 : 3) && (r.x1 - r.x0 < 2 ? r.x0 > x.x0 + 1 && r.x1 < x.x1 - 1 : r.y0 > x.y0 + 1 && r.y1 < x.y1 - 1);
    for (const r of [...rules.filter((x) => !this.underline(pg.model, x)).map((x) => ({ x0: x.x0, x1: x.x1, y0: x.y, y1: x.y })), ...frames.filter((f) => f.x1 - f.x0 < 2)]) if (over(pb, r) && !over(wb, r)) return 'line';
    // Out of the panel or table cell it was in.
    for (const f of pg.model.frames) {
      const holds = (x: Box, e2: number) => x.x0 >= f.x0 - e2 && x.x1 <= f.x1 + e2 && x.y0 >= f.y0 - e2 && x.y1 <= f.y1 + e2;
      if (f.x1 - f.x0 > 12 && holds(wb, 2) && !holds(pb, 2)) return 'box';
    }
    for (const q of pg.model.pictures) {
      const x = pictureBox(q.ctm), b = { x0: x[0], y0: x[1], x1: x[2], y1: x[3] };
      if (hit(pb, b, 2) && !hit(wb, b, 2)) return 'picture';
    }
    return null;
  }
  // “Make it fit”: smaller letters and lines until nothing touches; null when even small isn't enough.
  async makeFit(n: number, id: string, ch: Change, base: number, edits: PdfEdit[] = []): Promise<Made | null> {
    const ok = new Map<number, Made>();
    for (let s = 0.98; s >= 0.6; s = +(s - 0.02).toFixed(2)) { const r = await this.makeEdit(n, id, { ...ch, fit: s }, base, edits); ok.set(s, r); if (!r.clash) break; }
    const s = fitScale((x) => ok.get(x)?.clash === null);
    return s === null ? null : ok.get(s)!;
  }

  // The gaps of a block: every one it should have now, counted in its whole words. Each is as long as
  // its words, or `length` points, and never too short to write in. When they don't fit in the lines the
  // paragraph had: one line more, if there is room under it; then shorter gaps, all of them alike; then
  // letters a little smaller. `long`: even that wasn't enough. `gl`: how long they became.
  async setGaps(n: number, id: string, gaps: Gap[], length: 'same' | number, base: number, edits: PdfEdit[] = []): Promise<Made> {
    const pg = this.page(n), p = this.find(n, id);
    const had = current(edits, n).find((e): e is TextEdit => e.k === 'text' && e.id === id);
    const full = had?.full ?? had?.runs ?? this.runsOf(p), fit0 = had?.gaps ? had.fit0 : had?.fit, lead0 = had?.gaps ? had.lead0 : had?.lead;
    const own = new Map<string, number>();
    for (const g of gaps) {
      const { cells } = await this.lay(pg, { ...blankOf(n, id, base, pg, p), runs: full, from: g.first ? g.from + [...answerOf(full, g)][0].length : g.from, to: g.to });
      own.set(g.id, Math.max(MIN_GAP, cells.reduce((k, x) => k + x.w, 0)));
    }
    const rest = edits.map((e) => (e.id === id && e.k === 'text' ? { ...e, gaps: undefined, full: undefined, fit: fit0, lead: lead0 ?? p.lead } : e)), col = this.columnOf(pg, p);
    // One line alone may run on past its column; with gaps it stays in it, and wraps as the lines round it do.
    const w = col === null || (had && had.w !== p.width && had.w !== col.w) ? undefined : gaps.length ? col.w : p.width, lead1 = lead0 ?? col?.lead ?? p.lead;
    const lines = async (e: TextEdit | null) => (e ? (await this.boxOf(pg, e)).lines : p.lines.length);
    const make = async (wide: (g: Gap) => number, fit: number | undefined, lead = lead1) => {
      const made = await this.makeEdit(n, id, { runs: withGaps(full, gaps, wide), width: w, ...(gaps.length ? { lead } : {}), ...(fit && fit !== 1 ? { fit } : {}) }, base, rest);
      if (made.edit && gaps.length) Object.assign(made.edit, { gaps, full, ...(fit0 ? { fit0 } : {}), ...(lead0 ? { lead0 } : {}) });
      return made;
    };
    if (!gaps.length) return make(() => 0, fit0);
    const was = await lines((await this.makeEdit(n, id, { runs: full, width: w, ...(fit0 ? { fit: fit0 } : {}) }, base, rest)).edit);
    const top = length === 'same' ? 0 : Math.max(MIN_GAP, length), sizes = length === 'same' ? [0] : [1, 0.8, 0.6, 0.4, 0.2, 0].map((k) => MIN_GAP + (top - MIN_GAP) * k).filter((v, i, l) => !i || v < l[i - 1] - 0.5);
    let made!: Made;
    for (const s of [1, 0.98, 0.96, 0.94]) for (const gl of sizes) {
      made = await make((g) => (length === 'same' ? own.get(g.id)! : gl), s * (fit0 ?? 1));
      if (!made.edit) return made;
      if (gl) made.edit.gl = gl;
      const now = await lines(made.edit);
      if (!made.clash && now <= was) return made;
      if (now !== was + 1) continue;
      // Room for the line, or nearly: then the lines stand a very little closer.
      const short = (CLEAR - (await this.roomUnder(pg, p, made.edit, edits))) / (now - 1);
      if (short > 0.1 * lead1) continue;
      if (short > 0) { made = await make((g) => (length === 'same' ? own.get(g.id)! : gl), s * (fit0 ?? 1), lead1 - short - 0.05); if (gl) made.edit!.gl = gl; }
      if (!made.clash && (await this.roomUnder(pg, p, made.edit!, edits)) >= CLEAR) return made;
    }
    // Too full: gaps you can still write in, in letters of the size they were.
    made = await make((g) => (length === 'same' ? own.get(g.id)! : MIN_GAP), fit0);
    if (length !== 'same') made.edit!.gl = MIN_GAP;
    made.edit!.long = true;
    return made;
  }
  // The column of a single line, from the paragraphs it lines up with; null when it can't be told.
  private columnOf(pg: Page, p: Para): { w: number; lead: number } | null {
    if (p.lines.length > 1 || p.align !== 'left') return null;
    const mates = pg.paras.filter((o) => o.lines.length > 1 && pg.dirs.get(o) === pg.dirs.get(p) && Math.abs(o.left - p.left) < 0.5 * p.size && Math.abs(o.size - p.size) < 0.12 * p.size), right = Math.max(...mates.map((o) => o.left + o.width));
    const near = [...mates].sort((a, b) => Math.abs(a.lines[0].v - p.lines[0].v) - Math.abs(b.lines[0].v - p.lines[0].v))[0];
    return right >= p.right && right - p.left < p.width ? { w: right - p.left + 0.2 * p.size, lead: near.lead } : null;
  }
  // The free space under a changed paragraph, down to the next words, picture or line.
  private async roomUnder(pg: Page, p: Para, e: TextEdit, edits: PdfEdit[]): Promise<number> {
    const box = await this.boxOf(pg, e), mine = current(edits, pg.n), m = pg.model;
    let free = Infinity;
    const next = (x0: number, x1: number, y1: number) => { if (Math.min(box.x1, x1) - Math.max(box.x0, x0) > 1 && y1 < box.y1 - 0.5 * p.size) free = Math.min(free, box.y0 - y1); };
    for (const o of pg.paras) {
      if (o === p || pg.dirs.get(o) !== e.ang) continue;
      const oe = mine.find((x): x is TextEdit => x.k === 'text' && x.id === this.idOf(pg.n, o));
      if (oe && !oe.runs.length) continue;
      const b = oe ? await this.boxOf(pg, oe) : this.paraBox(o);
      next(b.x0, b.x1, b.y1 - 0.2 * o.size); // the top of its capitals
    }
    if (e.ang === 0) {
      for (const r of m.rules) if (!this.underline(m, r)) next(r.x0, r.x1, r.y);
      for (const f of m.frames) { next(f.x0, f.x1, f.y1); next(f.x0, f.x1, f.y0); }
      for (const q of m.pictures) { const [x0, , x1, y1] = pictureBox(q.ctm); next(x0, x1, y1); }
      next(m.view.box.x0, m.view.box.x1, m.view.box.y0);
    }
    return free;
  }
  // Where a line of a paragraph ends although the next word would have fitted: places in its words.
  private shortLines(p: Para): number[] {
    const text = textOf(this.runsOf(p)), out: number[] = [];
    let c = 0;
    p.lines.forEach((l, i) => {
      while (text[c] === ' ') c++;
      if (i) { const before = p.lines[i - 1], word = /^\S*/.exec(text.slice(c))![0].length, w = l.letters.slice(0, word).reduce((k, x) => k + x.w, 0); if (p.width - (before.u1 - before.u0) > w + 0.6 * p.size) out.push(c); }
      c += l.letters.map((x) => x.uni).join('').trimEnd().length;
    });
    return out;
  }
  // A page's changes with every word that can be edited in our clearer font. What doesn't fit, or has
  // letters the font lacks, keeps its own; `left` counts those.
  async clearer(n: number, edits: PdfEdit[]): Promise<{ edits: PdfEdit[]; left: number }> {
    let all = current(edits, n), left = 0;
    for (const b of (await this.listBlocks(n, all)).blocks) {
      if (!/\p{L}/u.test(b.text)) continue;
      const had = all.find((e): e is TextEdit => e.k === 'text' && e.id === b.id), pg = this.page(n), p = this.find(n, b.id), ends = this.shortLines(p);
      const runs = dress(ends.length ? breakAt(b.runs, ends) : b.runs, 0, 0, { f: 'atkinson' }), lines = async (e: TextEdit | null) => (e ? (await this.boxOf(pg, e)).lines : p.lines.length), was = had ? await lines(had) : p.lines.length;
      let done: TextEdit | null = null;
      // Lines that end early on purpose (a list, an address) stay lines; in words changed already, they can't be told.
      if (!b.locked && !(had && ends.length)) for (const s of [1, 0.98, 0.96, 0.94, 0.92, 0.9]) {
        const fit = s * (had?.fit ?? 1), list = had?.full ? all.map((e) => (e === had ? { ...had, full: dress(had.full!, 0, 0, { f: 'atkinson' }) } : e)) : all;
        const r = await this.makeEdit(n, b.id, { runs, ...(fit !== 1 ? { fit } : {}) }, had?.base ?? 0, list);
        if (!r.edit || r.face !== 'atkinson') break;
        const now = await lines(r.edit);
        if ((!r.clash || r.clash === b.clash) && (now <= was || (!ends.length && now === was + 1 && (await this.roomUnder(pg, p, r.edit, list)) >= 2 * CLEAR))) { done = r.edit; break; }
      }
      if (done) all = [...all.filter((e) => e !== had), done]; else left++;
    }
    return { edits: all, left };
  }
  // One page's changes with the answers in the gaps, in as many lines as the gaps take.
  async answersIn(n: number, edits: PdfEdit[]): Promise<PdfEdit[]> {
    const out: PdfEdit[] = [], pg = this.page(n);
    for (const e of current(edits, n)) {
      if (e.k !== 'text' || !e.gaps?.length || !e.full) { out.push(e); continue; }
      const was = (await this.boxOf(pg, e)).lines, tries: TextEdit[] = [];
      for (const s of [1, 0.98, 0.96, 0.94, 0.92, 0.9]) {
        const { edit, clash } = await this.makeEdit(n, e.id, { runs: withAnswers(e.full, e.gaps), ...(s * (e.fit0 ?? 1) !== 1 ? { fit: s * (e.fit0 ?? 1) } : {}) }, e.base, [{ ...e, gaps: undefined, full: undefined }]);
        if (!edit) break;
        tries.push(edit);
        if (!clash && (await this.boxOf(pg, edit)).lines <= was) { tries.splice(0, tries.length, edit); break; }
      }
      if (tries.length) out.push(tries[0]);
    }
    return out;
  }
  // Every word of a page and where it is, and the gaps made in it.
  async listWords(n: number, edits: PdfEdit[] = []): Promise<PageWords> {
    const pg = this.page(n), m = pg.model, all = await this.listBlocks(n, edits), mine = current(edits, n), blocks: WordBlock[] = [];
    for (const p of pg.paras) {
      const id = this.idOf(n, p), b = all.blocks.find((x) => x.id === id);
      if (!b) continue;
      const e = mine.find((x): x is TextEdit => x.k === 'text' && x.id === id), ang = pg.dirs.get(p)!;
      const orig = textOf(this.runsOf(p)), runs = e?.runs ?? this.runsOf(p), text = textOf(runs);
      // Where each character is: letters left alone keep their places, the rest is where it was laid out.
      const at: { o: number; n: number; u: number; w: number; v: number; size: number }[] = [], kept = e ? new Set(idsOf(e.keep)) : null, moved = text.length - orig.length;
      let c = 0;
      for (const l of p.lines) {
        while (orig[c] === ' ') c++;
        for (const x of l.letters) {
          if (c >= orig.length) break;
          if (x.i >= 0 && (!kept || kept.has(x.i))) at.push({ o: e && c >= e.from ? c + moved : c, n: x.uni.length, u: x.u, w: x.w, v: l.v, size: x.size });
          c += x.uni.length;
        }
        if (orig[c - 1] === ' ') c--;
      }
      if (e) {
        const { lines, cells } = await this.lay(pg, e), off = [e.from];
        for (const x of cells) off.push(off[off.length - 1] + x.ch.length);
        for (const { laid, v } of lines) { let u = e.u + laid.x; for (let k = laid.from; k < laid.to; k++) { const x = cells[k], w = x.w + (x.ch === ' ' ? laid.stretch : 0); at.push({ o: off[k], n: x.ch.length, u, w, v, size: x.size }); u += w; } }
      }
      const boxes = (from: number, to: number): ViewBox[] => {
        const rows = new Map<number, { u0: number; u1: number; size: number }>();
        for (const x of at) if (x.o < to && x.o + x.n > from) { const k = Math.round(x.v * 2) / 2, r = rows.get(k); if (r) { r.u0 = Math.min(r.u0, x.u); r.u1 = Math.max(r.u1, x.u + x.w); } else rows.set(k, { u0: x.u, u1: x.u + x.w, size: x.size }); }
        return [...rows].map(([v, r]) => this.view(m, ang, r.u0, v + UP * r.size + 0.06 * r.size, r.u1 - r.u0, r.size * (UP + DOWN + 0.06)));
      };
      // Places in the words as shown, and in the whole words with every gap filled in.
      const gaps = e?.gaps ?? [], spans: { id: string; from: number; to: number }[] = [];
      let k = 0;
      for (const r of runs) { const from = k; k += r.t.length; if (!r.k) continue; const l = spans[spans.length - 1]; if (l?.id === r.k) l.to = k; else spans.push({ id: r.k, from, to: k }); }
      const whole = (o: number) => { let d = 0; for (const s of spans) { const g = gaps.find((x) => x.id === s.id); if (g && s.to <= o) d += g.to - g.from - (s.to - s.from); } return o + d; };
      const words = [...text.matchAll(/[\p{L}\p{N}](?:[\p{L}\p{N}\p{M}\u00ad]|[’'\-](?=\p{L}))*/gu)].map((w) => ({ from: w.index!, to: w.index! + w[0].length, t: w[0] })).filter((w) => !spans.some((s) => w.from < s.to && w.to > s.from));
      const st = m.glyphs[this.glyphIds(p)[0]];
      blocks.push({
        id, text: e?.full ? textOf(e.full) : text, bold: st.font.info.bold, size: p.size, marker: b.marker ?? '', view: b.view, locked: b.locked, clash: b.clash ?? null, ...(e?.long ? { long: true } : {}),
        words: b.locked ? [] : words.map((w) => ({ from: whole(w.from), to: whole(w.to), t: w.t.replace(/\u00ad/g, ''), views: boxes(w.from, w.to) })).filter((w) => w.views.length),
        gaps: spans.flatMap((s) => { const g = gaps.find((x) => x.id === s.id), view = boxes(s.from, s.to).pop(); return g && view ? [{ ...g, block: id, answer: answerOf(e!.full!, g), view }] : []; }),
      });
    }
    return { page: n, kind: all.kind, blocks };
  }

  // The page's own letters, for the browser to type with.
  browserFont(n: number, s: number): Uint8Array | null { return this.page(n).model.glyphs[s]?.font.forBrowser() ?? null; }

  // ---- writing --------------------------------------------------------------------------------
  // Every saved change, written into the pages. The editor can't be used again afterwards.
  async apply(edits: PdfEdit[]): Promise<void> {
    const byPage = new Map<number, PdfEdit[]>();
    for (const e of edits) if (e.page >= 0 && e.page < this.count && !byPage.has(e.page)) byPage.set(e.page, current(edits, e.page));
    for (const [n, list] of byPage) await this.writePage(this.page(n), list);
    await this.writeOurs();
  }
  // Pictures and drawings taken off a page. They leave the file too, unless something else uses them.
  private loose = new Set<PDFRef>();
  // One page on its own, with its changes in, for the screen: the rest of the file isn't touched, so
  // it is quick in a long PDF and the editor can go on being used.
  async pageAlone(n: number, edits: PdfEdit[]): Promise<Uint8Array> {
    const { PDFName: N, PDFDocument } = this.lib, node = this.doc.getPage(n).node, keys = ['Contents', 'Resources', 'Thumb', 'PieceInfo'].map((k) => N.of(k));
    const was = keys.map((k) => node.get(k));
    try {
      await this.writePage(this.page(n), current(edits, n), true);
      await this.writeOurs();
      const out = await PDFDocument.create({ updateMetadata: false });
      const [p] = await out.copyPages(this.doc, [n]);
      p.node.delete(N.of('Annots'));
      out.addPage(p);
      return await out.save({ updateFieldAppearances: false, objectsPerTick: Infinity });
    } finally {
      keys.forEach((k, i) => (was[i] ? node.set(k, was[i]!) : node.delete(k)));
      this.loose.clear();
      this.ours.clear();
    }
  }
  // ---- a line of a scanned page ---------------------------------------------------------------
  // The words from one character to another, in the font closest to the picture's, with their widths.
  private async scanPieces(l: ScanLine, runs: EditRun[], from: number, to: number, fit = 1): Promise<{ pieces: { r: EditRun; f: OursFont; ids: number[]; w: number; size: number; bold: boolean; italic: boolean; row: number }[]; noLetters: string[]; face: string }> {
    const all = textOf(runs).replace(/\s/g, ' '), pieces: Awaited<ReturnType<PdfEditor['scanPieces']>>['pieces'] = [], own = shipped(l.font) ?? shipped('sans')!, list = [...new Set([own, ...closest(own.label, own.kind)])];
    const lacks = async (s: Shipped, t: string) => { const u = (await this.loadOurs(s, 0)).ttf.unicode(); return [...new Set(t)].filter((c) => c.trim() && !u.get(c.codePointAt(0)!)); };
    let main: Shipped | null = null, least: string[] = [];
    for (const s of list) { const no = await lacks(s, all); if (!no.length) { main = s; break; } if (!least.length || no.length < least.length) least = no; }
    if (!main) return { pieces, noLetters: least, face: own.key };
    let c = 0, row = 0;
    for (const r of runs) {
      const a = Math.max(0, from - c), t = r.t.slice(a, Math.max(a, to - c)), bold = r.b ?? l.bold, italic = r.i ?? l.italic, asked = r.f ? shipped(r.f) : undefined, ship = asked && !(await lacks(asked, r.t)).length ? asked : main, f = await this.loadOurs(ship, (bold ? 1 : 0) + (italic ? 2 : 0)), u = f.ttf.unicode(), size = (r.z ?? l.size) * fit;
      c += r.t.length;
      t.normalize('NFC').split('\n').forEach((part, k) => {
        if (k) row++;
        const ids = [...part].map((ch) => (/\s/.test(ch) ? u.get(32) : u.get(ch.codePointAt(0)!)) ?? 0);
        if (ids.length) pieces.push({ r: { ...r, t: part }, f, ids, w: (ids.reduce((n, g) => n + f.ttf.width(g), 0) / f.ttf.upm) * size * l.sx, size, bold: bold && !(f.style & 1), italic: italic && !(f.style & 2), row });
      });
    }
    return { pieces, noLetters: [], face: main.key };
  }
  // A line of a scan with other words. The words before the change stay in the picture, and so do those
  // after it when the new ones fit in the old ones' place, squeezed or spread a very little.
  async makeScan(l: ScanLine, given: EditRun[], at: { mx: number; my: number; lead?: number; fit?: number }, base: number): Promise<Made> {
    const runs = tidy(given), text = textOf(runs), lead = at.lead ?? l.size * 1.25, pad = 0.12 * l.size, made = { note: null, clash: null };
    const e: ScanEdit = { k: 'scan', id: l.id, page: l.page, base, line: l, runs, from: 0, to: text.length, cover: [-2 * pad, l.w + 2 * pad], x: 0, wide: [0], tail: null, mx: at.mx, my: at.my, lead, ...(at.fit ? { fit: at.fit } : {}) };
    if (!text.trim()) return { ...made, edit: null, scan: { ...e, runs: [], to: 0 } };
    const part = changedPart(l, runs), moved = !!at.mx || !!at.my || !!at.fit;
    if (!part && !moved) return { ...made, edit: null, scan: null };
    const measure = async () => { const { pieces, noLetters, face } = await this.scanPieces(l, runs, e.from, e.to, at.fit), wide: number[] = [0]; pieces.forEach((p) => { while (wide.length <= p.row) wide.push(0); wide[p.row] += p.w; }); return { wide, noLetters, face }; };
    if (part && !moved && part.first > 0) {
      const w = l.words[part.first], b = l.words[part.first - 1], end = b[1] + b[2];
      e.from = Math.min(part.from, text.length);
      e.x = w ? w[1] : end + 0.27 * l.size * l.sx;
      e.cover[0] = Math.max((end + (w ? w[1] : end + 2 * pad)) / 2, e.x - pad);
    }
    if (part?.tail && !moved && part.to > e.from) {
      e.to = part.to;
      const next = l.words[part.tail][1], b = l.words[part.tail - 1], had = part.tail > part.first ? next - b[1] - b[2] : 0.27 * l.size, { wide } = await measure(), sq = (next - Math.max(had, 0.2 * l.size) - e.x) / (wide[0] || 1);
      if (sq > 0.9 && sq < 1.12) { e.tail = part.tail; e.sq = +sq.toFixed(4); e.cover[1] = next - Math.min(pad, had / 2); } else e.to = text.length;
    }
    const { wide, noLetters, face } = await measure();
    if (noLetters.length) return { ...made, edit: null, noLetters };
    e.wide = wide.map((w) => +(w * (e.sq ?? 1)).toFixed(2));
    return { ...made, edit: null, scan: e, face };
  }
  private async writeScan(pg: Page, e: ScanEdit, atEnd: string[], off: Set<number>, font: (o: PDFObject) => string) {
    const { box: b, rotate: r } = pg.model.view, l = e.line, W = b.x1 - b.x0, H = b.y1 - b.y0, s = r % 180 ? { w: H, h: W } : { w: W, h: H }, th = ((r - l.a) * Math.PI) / 180, ca = Math.cos(th), sa = Math.sin(th), out: string[] = [];
    // From the page as shown to the page's own numbers.
    const own = (x: number, y: number): [number, number] => { const [fx, fy] = r === 90 ? [y, 1 - x] : r === 180 ? [1 - x, 1 - y] : r === 270 ? [1 - y, x] : [x, y]; return [b.x0 + fx * W, b.y0 + (1 - fy) * H]; };
    const q = (u: number, v: number) => own(...onPage(l, s, u, v)).map(num).join(' '), four = (c: string, u0: number, v0: number, u1: number, v1: number) => out.push(`${hexRg(c)} ${q(u0, v0)} m ${q(u1, v0)} l ${q(u1, v1)} l ${q(u0, v1)} l h f`);
    // The paper, in strips from left to right, each running on under the next so no line shows between.
    const [from, to] = e.cover, n = l.paper.length;
    l.paper.forEach((c, k) => { const x0 = k ? (k * l.w) / n : from, x1 = k < n - 1 ? ((k + 1) * l.w) / n : to; if (Math.min(x1, to) > Math.max(x0, from) && (!k || c !== l.paper[k - 1] || x0 <= from)) four(c, Math.max(x0, from), -l.up, to, l.dn); });
    // Words hidden under the picture by whoever scanned it go with the words they stood for.
    for (const g of pg.model.glyphs) if (g.st.mode === 3 || g.st.mode === 7) { const [x, y] = asShown(b, W, H, r, g.x + g.ax / 2 - 0.3 * g.size * Math.sin(g.ang), g.y + g.ay / 2 + 0.3 * g.size * Math.cos(g.ang)), [u, v] = inLine(l, s, x, y); if (u > from && u < to && v > -l.up && v < l.dn) off.add(g.i); }
    const { pieces } = e.runs.length ? await this.scanPieces(l, e.runs, e.from, e.to, e.fit) : { pieces: [] }, sx = l.sx * (e.sq ?? 1);
    let row = -1, u = 0;
    for (const p of pieces) {
      if (p.row !== row) { row = p.row; u = e.x + e.mx; }
      const v = row * e.lead - e.my, c = p.r.c ?? l.color, slant = p.italic ? 0.2 : 0, [x, y] = own(...onPage(l, s, u, v)), w = p.w * (e.sq ?? 1);
      const ids = p.ids.map((g, i) => { if (!p.f.ids.has(g)) { p.f.ids.set(g, p.f.ids.size + 1); p.f.used.set(g, [...p.r.t][i]?.trim() || ' '); } return p.f.ids.get(g)!; });
      out.push(`BT 0 Tc 0 Tw 100 Tz 0 Ts ${p.bold ? `2 Tr ${hexRg(c).replace('rg', 'RG')}` : '0 Tr'} /${esc(font((p.f.ref ??= this.doc.context.nextRef())))} ${num(p.size)} Tf ${hexRg(c)} ${[sx * ca, sx * sa, slant * ca - sa, slant * sa + ca, x, y].map(num6).join(' ')} Tm <${ids.map((g) => g.toString(16).padStart(4, '0')).join('')}> Tj ET`);
      if (p.r.u) four(c, u, v + 0.12 * p.size, u + w, v + 0.17 * p.size);
      u += w;
    }
    atEnd.push(out.join('\n'));
  }
  private async writePage(pg: Page, list: PdfEdit[], onScreen = false) {
    const { lib, doc } = this, m = pg.model, { PDFName: N, PDFDict: D } = lib, page = doc.getPage(pg.n);
    const off = new Set<number>();
    const splices = new Map<number, Splice[]>();
    const after = new Map<string, string[]>(); // new text, right after the instruction that drew the old
    const atEnd: string[] = [], underAt = new Map<string, string[]>();
    const add = (s: number, x: Splice) => { if (!splices.has(s)) splices.set(s, []); splices.get(s)!.push(x); };
    // Resources are copied before anything is added: pages often share one list.
    const resOf = new Map<number, PDFDict>();
    const res = (s: number) => { if (!resOf.has(s)) resOf.set(s, m.streams[s].res.clone(doc.context)); return resOf.get(s)!; };
    const register = (s: number, kind: string, o: PDFObject): string => {
      const r = res(s);
      let d = r.lookup(N.of(kind));
      const copied = d instanceof D && COPIED.has(d);
      if (!(d instanceof D)) { d = doc.context.obj({}) as PDFDict; COPIED.add(d); r.set(N.of(kind), d); } else if (!copied) { d = (d as PDFDict).clone(doc.context); COPIED.add(d); r.set(N.of(kind), d); }
      const dict = d as PDFDict;
      for (const [k, v] of dict.entries()) if (v === o && /^E[FX]\d+$/.test(k.decodeText())) return k.decodeText();
      let i = 1;
      while (dict.has(N.of('E' + kind[0] + i))) i++;
      dict.set(N.of('E' + kind[0] + i), o);
      return 'E' + kind[0] + i;
    };
    for (const e of list) if (e.k === 'text') idsOf(e.g).filter((i) => i < m.glyphs.length).forEach((i) => off.add(i));
    for (const e of list) if (e.k === 'text') idsOf(e.keep).forEach((i) => off.delete(i));
    for (const e of list) {
      if (e.k === 'scan') { await this.writeScan(pg, e, atEnd, off, (o) => register(0, 'Font', o)); continue; }
      if (e.k === 'picture') { await this.writePicture(m, e, add, register); continue; }
      const ids = idsOf(e.g).filter((i) => off.has(i));
      if (!e.runs.length || !ids.length) continue;
      const { lines, cells, faces } = await this.lay(pg, e);
      if (!lines.length) continue;
      const g0 = m.glyphs[ids[0]], box = await this.boxOf(pg, e);
      const corners = [[box.x0, box.y0], [box.x1, box.y0], [box.x0, box.y1], [box.x1, box.y1]].map(([u, v]) => unrot(e.ang, u, v));
      const cl = g0.st.clip;
      const clipped = !!cl && corners.some(([x, y]) => x < cl.x0 - 1 || x > cl.x1 + 1 || y < cl.y0 - 1 || y > cl.y1 + 1);
      const s = clipped ? 0 : g0.stream, inside = clipped ? null : inv(g0.st.ctm);
      const toStream: M6 = inside ?? [1, 0, 0, 1, 0, 0];
      const end = clipped || !inside;
      const out: string[] = [], under: string[] = [];
      let colour = '', font = '', mode = -1;
      for (const { laid, v } of lines) {
        let u = e.u + laid.x;
        for (let k = laid.from; k < laid.to;) {
          const run = cells[k].run, r = e.runs[run], g = m.glyphs[r.s], face = faces[run], size = cells[k].size;
          if (r.gw) {
            // A gap: a line to write on and nothing else.
            const w = cells[k++].w, pad = Math.min(1.2, w * 0.06), t = Math.max(0.5, size * 0.05), dy = size * 0.14, q = (a: number, b: number) => at(toStream, ...unrot(e.ang, a, b)).map(num).join(' ');
            under.push(`${hexRg(g.st.rgb)} ${q(u + pad, v - dy)} m ${q(u + w - pad, v - dy)} l ${q(u + w - pad, v - dy - t)} l ${q(u + pad, v - dy - t)} l h f`);
            u += w;
            continue;
          }
          const u0 = u, items: (number[] | number)[] = [];
          let shift = 0;
          for (; k < laid.to && cells[k].run === run; k++) {
            const soft = cells[k].hyphen !== undefined, c = soft ? { ...cells[k], ch: '-', w: cells[k].hyphen! } : cells[k], isSpace = c.ch === ' ' || c.ch === '\t';
            if (soft && (k < laid.to - 1 || laid.last)) continue;
            const w = c.w + (isSpace ? laid.stretch : 0);
            let drawn = 0, b: number[] | null = null;
            if (face.pdf) { const code = face.pdf.encode(isSpace ? ' ' : c.ch); if (code) { b = face.pdf.bytes(code); drawn = code.w * size * g.hs; } }
            else { const f = face.ours!, gid = f.ttf.unicode().get(isSpace ? 32 : c.ch.codePointAt(0)!) ?? 0; if (!f.ids.has(gid)) { f.ids.set(gid, f.ids.size + 1); f.used.set(gid, isSpace ? ' ' : c.ch); } const id = f.ids.get(gid)!; b = [id >> 8, id & 255]; drawn = (f.ttf.width(gid) / f.ttf.upm) * size; }
            if (b) { if (Math.abs(shift) > 1e-4) items.push(shift); const l = items[items.length - 1]; if (Array.isArray(l) && Math.abs(shift) <= 1e-4) l.push(...b); else items.push([...b]); shift = w - drawn; } else shift += w;
            u += w;
          }
          const hs = face.pdf ? g.hs : 1, slant = face.italic ? 0.2 : face.pdf === g.font ? g.skew : face.pdf ? 0 : 0;
          if (items.some(Array.isArray)) {
            const [x, y] = unrot(e.ang, u0, v + (r.r ?? 0) * (size / g.size)), ca = Math.cos(e.ang), sa = Math.sin(e.ang);
            const tm = mul([hs * ca, hs * sa, slant * ca - sa, slant * sa + ca, x, y], toStream);
            const name = face.pdf ? (g.stream === s && face.pdf === g.font && g.st.fontName ? g.st.fontName : register(s, 'Font', face.pdf.ref ?? face.pdf.dict)) : register(s, 'Font', (face.ours!.ref ??= doc.context.nextRef()));
            const f = `/${esc(name)} ${num(size)} Tf`;
            if (f !== font) out.push((font = f));
            const own = g.stream === s && !end ? g.st.fill : hexRg(g.st.rgb), col = r.c ? hexRg(r.c) : own;
            if (col !== colour) out.push((colour = col));
            const md = face.bold ? 2 : g.st.mode < 3 ? g.st.mode : 0;
            if (md !== mode) out.push(`${(mode = md)} Tr`);
            if (face.bold) out.push(`${hexRg(r.c ?? g.st.rgb).replace('rg', 'RG')}`); // the line that thickens the letters
            out.push(`${tm.map(num).join(' ')} Tm [${items.map((it) => (Array.isArray(it) ? hexOf(it) : num((-it / (size * hs)) * 1000))).join('')}] TJ`);
          }
          if (r.u) {
            const old = m.rules.find((x) => this.underline(m, x) && x.x0 < g.x + g.ax * 0.6 && x.x1 > g.x + g.ax * 0.4 && x.y < g.y + 0.3 && g.y - x.y < 0.28 * g.size);
            const t = old ? (old.thick * size) / g.size : Math.max(0.5, size * 0.055), dy = old ? ((g.y - old.y - old.thick / 2) * size) / g.size : size * 0.12;
            const q = (a: number, b: number) => at(toStream, ...unrot(e.ang, a, b)).map(num).join(' ');
            under.push(`${r.c ? hexRg(r.c) : hexRg(g.st.rgb)} ${q(u0, v - dy)} m ${q(u, v - dy)} l ${q(u, v - dy - t)} l ${q(u0, v - dy - t)} l h f`);
          }
        }
      }
      const plain = '0 Tc 0 Tw 100 Tz 0 Ts';
      if (end) { atEnd.push(`BT ${plain} ${out.join('\n')} ET ${under.join(' ')}`); continue; }
      const key = `${g0.stream}:${g0.op}`, sh = m.shows.get(key)!;
      if (!after.has(key)) after.set(key, []);
      after.get(key)!.push(`${plain}\n${out.join('\n')}`);
      if (under.length) { const ops = m.streams[g0.stream].ops; let k = g0.op; while (k < ops.length && ops[k].op !== 'ET') k++; const uk = `${g0.stream}:${k}`; underAt.set(uk, [...(underAt.get(uk) ?? []), ...under]); }
      void sh;
    }
    // Cut the letters out, instruction by instruction; the rest of each line keeps its place.
    const cut = new Map<string, Glyph[]>();
    for (const i of off) { const g = m.glyphs[i], k = g.stream + ':' + g.op; if (!cut.has(k)) cut.set(k, []); cut.get(k)!.push(g); }
    for (const [key, gone] of cut) {
      const [s, k] = key.split(':').map(Number), op = m.streams[s].ops[k], goneAt = new Map(gone.map((g) => [g.el + ':' + g.off, g]));
      const raw = op.op === 'TJ' ? (Array.isArray(op.args[0]) ? op.args[0] : []) : op.op === '"' ? [op.args[2]] : op.args.slice(0, 1);
      const sh = m.shows.get(key)!, f = sh.st.font!, items: (number[] | number)[] = [];
      let tx = sh.tx;
      const push = (v: number | number[]) => { const l = items[items.length - 1]; if (typeof v === 'number' && typeof l === 'number') items[items.length - 1] = l + v; else if (Array.isArray(v) && Array.isArray(l)) l.push(...v); else items.push(Array.isArray(v) ? [...v] : v); };
      raw.forEach((it, el) => {
        if (typeof it === 'number') { push(it); tx -= (it / 1000) * sh.st.tfs * sh.st.th; return; }
        if (!(it instanceof Uint8Array)) return;
        let o = 0;
        for (const c of f.decode(it)) {
          const adv = c.w * sh.st.tfs + sh.st.tc + (c.len === 1 && c.code === 32 ? sh.st.tw : 0);
          if (goneAt.has(el + ':' + o)) { if (sh.st.tfs) push((-adv / sh.st.tfs) * 1000); } else push(Array.from(it.subarray(o, o + c.len)));
          if (!f.vertical) tx += adv * sh.st.th;
          o += c.len;
        }
      });
      const lead = op.op === "'" ? 'T* ' : op.op === '"' ? `${num(sh.st.tw)} Tw ${num(sh.st.tc)} Tc T* ` : '';
      let text = `${lead}[${items.map((it) => (Array.isArray(it) ? hexOf(it) : num(it))).join('')}] TJ`;
      const fresh = after.get(key);
      if (fresh) {
        // The new words, then everything the page's next instructions rely on, put back as it was.
        const st = sh.st, name = st.fontName || register(s, 'Font', f.ref ?? f.dict);
        const back = `${num(st.tc)} Tc ${num(st.tw)} Tw ${num(st.th * 100)} Tz ${num(st.rise)} Ts ${st.mode} Tr /${esc(name)} ${num(st.tfs)} Tf ${st.fill} ${sh.tlm.map((x) => +x.toPrecision(10)).map((x) => num6(x)).join(' ')} Tm`;
        const n1 = st.tfs * st.th ? (-tx / (st.tfs * st.th)) * 1000 : 0;
        text += `\n${fresh.join('\n')}\n${back}${Math.abs(n1) > 1e-6 ? ` [${num(n1)}] TJ` : ''}`;
      }
      add(s, { s: op.s, e: op.e, text });
    }
    for (const [key, list2] of underAt) { const [s, k] = key.split(':').map(Number), op = m.streams[s].ops[k]; if (op) add(s, { s: op.e, e: op.e, text: `\nq ${list2.join(' ')} Q\n` }); }
    // Underlines go with their words.
    for (const r of m.rules) {
      if (!this.underline(m, r)) continue;
      const over = m.glyphs.filter((g) => Math.abs(g.ang) < 0.01 && r.y < g.y + 0.3 && g.y - r.y < 0.28 * g.size && g.x + g.ax * 0.5 > r.x0 && g.x + g.ax * 0.5 < r.x1);
      if (over.length && over.every((g) => off.has(g.i))) { const ops = m.streams[r.stream].ops; add(r.stream, { s: ops[r.from].s, e: ops[r.to].e, text: '' }); }
    }
    // A second copy of the words for screen readers (ActualText) must not outlive them.
    const marks = new Set<number>();
    off.forEach((i) => m.glyphs[i].mc.forEach((x) => marks.add(x)));
    for (const x of marks) {
      const mk = m.marks[x], op = m.streams[mk.stream].ops[mk.op];
      if (mk.actual !== null) { const lang = isDict(op.args[1]) ? op.args[1].d.get('Lang') : undefined; const keep = [mk.mcid >= 0 ? `/MCID ${mk.mcid}` : '', lang instanceof Uint8Array ? `/Lang ${hexOf(lang)}` : ''].filter(Boolean).join(' '); add(mk.stream, { s: op.s, e: op.e, text: `/${esc(isName(op.args[0]) ? op.args[0].n : 'Span')} ${keep ? `<<${keep}>> BDC` : 'BMC'}` }); }
    }
    if (!onScreen) this.cleanStructure(pg, marks);
    // Write the streams, inside ones first; a shared one is copied, so other pages keep theirs.
    for (let s = m.streams.length - 1; s > 0; s--) {
      if (!splices.has(s) && !resOf.has(s)) continue;
      const st = m.streams[s], dict = (st.obj as PDFRawStream).dict.clone(doc.context);
      if (st.ref) this.loose.add(st.ref);
      dict.delete(N.of('Filter')); dict.delete(N.of('DecodeParms')); dict.delete(N.of('Length')); dict.delete(N.of('PieceInfo'));
      const next = doc.context.flateStream(splice(st.bytes, splices.get(s) ?? []));
      for (const [k, v] of dict.entries()) if (!next.dict.has(k)) next.dict.set(k, v);
      next.dict.set(N.of('Resources'), res(s));
      const name = register(st.parent, 'XObject', doc.context.register(next)), op = m.streams[st.parent].ops[st.parentOp];
      add(st.parent, { s: op.s, e: op.e, text: `/${esc(name)} Do` });
    }
    let body = splice(m.streams[0].bytes, splices.get(0) ?? []);
    if (atEnd.length) {
      let depth = 0;
      for (const o of m.streams[0].ops) { if (o.op === 'q') depth++; else if (o.op === 'Q' && depth) depth--; }
      const head = 'q\n', tail = `\n${'Q '.repeat(depth + 1)}\nq\n${atEnd.join('\n')}\nQ\n`, t = new TextEncoder();
      const next = new Uint8Array(head.length + body.length + tail.length);
      next.set(t.encode(head)); next.set(body, head.length); next.set(t.encode(tail), head.length + body.length);
      body = next;
    }
    page.node.set(N.of('Contents'), doc.context.register(doc.context.flateStream(body)));
    if (resOf.has(0)) page.node.set(N.of('Resources'), res(0));
    // Old small pictures of the page, and a design program's own copy of it, would keep the old words.
    page.node.delete(N.of('Thumb')); page.node.delete(N.of('PieceInfo'));
  }
  private async writePicture(m: PageModel, e: PictureEdit, add: (s: number, x: Splice) => void, register: (s: number, kind: string, o: PDFObject) => string) {
    const q = m.pictures[e.n];
    if (!q) return;
    const op = m.streams[q.stream].ops[q.op], src = () => new TextDecoder('latin1').decode(m.streams[q.stream].bytes.subarray(op.s, op.e));
    if (q.ref && (e.del || e.src)) this.loose.add(q.ref);
    if (e.del) return add(q.stream, { s: op.s, e: op.e, text: '' });
    const back = inv(q.ctm);
    if (!back) return;
    const [x0, y0, x1, y1] = e.m ?? pictureBox(q.ctm);
    let to: M6 = [x1 - x0, 0, 0, y1 - y0, x0, y0], draw = src();
    if (e.src && this.assets.picture) {
      const pic = await this.assets.picture(e.src);
      const im = /png/.test(pic.type) ? await this.doc.embedPng(pic.bytes) : await this.doc.embedJpg(pic.bytes);
      await im.embed();
      const k = Math.min((x1 - x0) / im.width, (y1 - y0) / im.height), w = im.width * k, h = im.height * k;
      to = [w, 0, 0, h, x0 + (x1 - x0 - w) / 2, y0 + (y1 - y0 - h) / 2];
      draw = `/${register(q.stream, 'XObject', im.ref)} Do`;
    } else if (!e.m) return;
    else if (q.ctm[0] < 0 || q.ctm[3] < 0) to = [q.ctm[0] < 0 ? -to[0] : to[0], 0, 0, q.ctm[3] < 0 ? -to[3] : to[3], q.ctm[0] < 0 ? x1 : x0, q.ctm[3] < 0 ? y1 : y0]; // drawn the other way up
    add(q.stream, { s: op.s, e: op.e, text: `q ${mul(to, back).map(num6).join(' ')} cm ${draw} Q` });
  }
  private cleanStructure(pg: Page, marks: Set<number>) {
    const { PDFName: N, PDFDict: D, PDFArray: A, PDFNumber: Nu } = this.lib, ctx = this.doc.context;
    const root = this.doc.catalog.lookup(N.of('StructTreeRoot'));
    if (!(root instanceof D)) return;
    const tree = root.lookup(N.of('ParentTree'));
    const find = (node: unknown, key: number): unknown => {
      if (!(node instanceof D)) return undefined;
      const nums = node.lookup(N.of('Nums')), kids = node.lookup(N.of('Kids'));
      if (nums instanceof A) for (let i = 0; i + 1 < nums.size(); i += 2) { const k = nums.lookup(i); if (k instanceof Nu && k.asNumber() === key) return nums.lookup(i + 1); }
      if (kids instanceof A) for (let i = 0; i < kids.size(); i++) { const r = find(kids.lookup(i), key); if (r) return r; }
      return undefined;
    };
    for (const x of marks) {
      const mk = pg.model.marks[x];
      if (mk.mcid < 0) continue;
      const st = pg.model.streams[mk.stream], dict = st.id === 0 ? this.doc.getPage(pg.n).node : (st.obj as PDFRawStream).dict;
      const key = dict.lookup(N.of('StructParents'));
      const list = key instanceof Nu ? find(tree, key.asNumber()) : undefined;
      let el = list instanceof A && mk.mcid < list.size() ? list.lookup(mk.mcid) : undefined;
      for (let up = 0; el instanceof D && up < 40; up++) { el.delete(N.of('ActualText')); const p = el.get(N.of('P')); el = p ? ctx.lookup(p) : undefined; }
    }
  }
  // Our fonts, holding only the letters used.
  private async writeOurs() {
    const { PDFName: N, PDFHexString: Hx } = this.lib, ctx = this.doc.context;
    for (const pr of this.ours.values()) {
      const f = await pr;
      if (!f.ref) continue;
      const gids = [...f.ids.keys()], { bytes, gid } = subsetTrueType(f.ttf, gids), t = f.ttf;
      let sum = 0;
      for (const b of bytes) sum = (sum * 31 + b) >>> 0;
      const tag = Array.from({ length: 6 }, (_, k) => String.fromCharCode(65 + (Math.floor(sum / 26 ** k) % 26))).join('');
      const name = `${tag}+${f.ship.label.replace(/\s/g, '')}${['-Regular', '-Bold', '-Italic', '-BoldItalic'][f.style]}`, k = 1000 / t.upm;
      // Our codes run from 1 in the order used; the font's own numbering comes from the subset.
      const map = new Uint8Array((gids.length + 1) * 2);
      gids.forEach((g, i) => { const to = gid(g); map[(i + 1) * 2] = to >> 8; map[(i + 1) * 2 + 1] = to & 255; });
      const u = (s: string) => Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('');
      const rows = gids.map((g, i) => `<${(i + 1).toString(16).padStart(4, '0')}> <${u(f.used.get(g)!)}>`), chunks: string[] = [];
      for (let i = 0; i < rows.length; i += 100) chunks.push(`${Math.min(100, rows.length - i)} beginbfchar\n${rows.slice(i, i + 100).join('\n')}\nendbfchar`);
      const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n${chunks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
      const fd = ctx.register(ctx.obj({ Type: 'FontDescriptor', FontName: name, Flags: f.ship.kind === 'mono' ? 5 : f.ship.kind === 'serif' ? 6 : 4, FontBBox: [-500, -300, 1500, 1000], ItalicAngle: f.style & 2 ? -12 : 0, Ascent: Math.round(t.ascent * k), Descent: Math.round(t.descent * k), CapHeight: 700, StemV: f.style & 1 ? 140 : 80, FontFile2: ctx.register(ctx.flateStream(bytes, { Length1: bytes.length })) }));
      const cid = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: name, CIDSystemInfo: { Registry: Hx.fromText('Adobe') as never, Ordering: Hx.fromText('Identity') as never, Supplement: 0 }, FontDescriptor: fd, DW: 1000, W: [1, gids.map((g) => +(t.width(g) * k).toFixed(3))], CIDToGIDMap: ctx.register(ctx.flateStream(map)) }));
      ctx.assign(f.ref, ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: name, Encoding: 'Identity-H', DescendantFonts: [cid], ToUnicode: ctx.register(ctx.flateStream(cmap)) }));
    }
    void N;
  }
  // Words, lines and boxes on top of the pages, where the page as shown has them.
  async stamp(stamps: Stamp[]): Promise<void> {
    const { PDFName: N } = this.lib, karla = shipped('karla')!;
    for (const n of new Set(stamps.map((s) => s.page))) {
      if (n < 0 || n >= this.count) continue;
      const page = this.doc.getPage(n), b = page.getCropBox(), r = ((page.getRotation().angle % 360) + 360) % 360, W = r % 180 ? b.height : b.width, H = r % 180 ? b.width : b.height, out: string[] = [];
      // From the page as shown (up from its bottom left) to the page's own numbers.
      const m = r === 90 ? [0, 1, -1, 0, b.x + b.width, b.y] : r === 180 ? [-1, 0, 0, -1, b.x + b.width, b.y + b.height] : r === 270 ? [0, -1, 1, 0, b.x, b.y + b.height] : [1, 0, 0, 1, b.x, b.y];
      void W;
      for (const s of stamps.filter((x) => x.page === n)) {
        if (!('t' in s)) {
          const { x, w, h } = s, y = H - s.y - h, q = Math.min(s.r ?? 0, w / 2, h / 2), k = q * 0.448, p = (...v: number[]) => v.map(num).join(' ');
          out.push(q ? `${hexRg(s.c)} ${p(x + q, y)} m ${p(x + w - q, y)} l ${p(x + w - k, y, x + w, y + k, x + w, y + q)} c ${p(x + w, y + h - q)} l ${p(x + w, y + h - k, x + w - k, y + h, x + w - q, y + h)} c ${p(x + q, y + h)} l ${p(x + k, y + h, x, y + h - k, x, y + h - q)} c ${p(x, y + q)} l ${p(x, y + k, x + k, y, x + q, y)} c h f` : `${hexRg(s.c)} ${p(x, y, w, h)} re f`);
          continue;
        }
        const f = await this.loadOurs(karla, s.bold ? 1 : 0), u = f.ttf.unicode();
        f.ref ??= this.doc.context.nextRef();
        const ids = [...s.t.normalize('NFC')].map((ch) => { const gid = u.get(ch.codePointAt(0)!) ?? 0; if (!f.ids.has(gid)) { f.ids.set(gid, f.ids.size + 1); f.used.set(gid, ch); } return gid; });
        const w = ids.reduce((k, g) => k + f.ttf.width(g), 0) / f.ttf.upm * s.size, x = s.x - (s.al === 'right' ? w : s.al === 'center' ? w / 2 : 0);
        page.node.normalize();
        const res = page.node.Resources()!, fonts = (res.lookup(N.of('Font')) as PDFDict | undefined) ?? (() => { const d = this.doc.context.obj({}) as PDFDict; res.set(N.of('Font'), d); return d; })(), name = s.bold ? 'EltKb' : 'EltK';
        fonts.set(N.of(name), f.ref);
        out.push(`BT /${name} ${num(s.size)} Tf ${hexRg(s.c)} 1 0 0 1 ${num(x)} ${num(H - s.y)} Tm <${ids.map((g) => f.ids.get(g)!.toString(16).padStart(4, '0')).join('')}> Tj ET`);
      }
      page.node.normalize(); // what was there before can't move or colour what comes now
      page.node.addContentStream(this.doc.context.register(this.doc.context.flateStream(`q ${m.map(num).join(' ')} cm ${out.join('\n')} Q`)));
    }
    await this.writeOurs();
  }
  // The file, without anything no page uses any more (the old pages' instructions among it).
  async save(): Promise<Uint8Array> {
    for (let k = 0; k < 6; k++) { sweep(this.lib, this.doc); if (!prune(this.lib, this.doc, this.loose)) break; }
    return this.doc.save({ addDefaultPage: false, updateFieldAppearances: false, objectsPerTick: Infinity });
  }
}
// Why a block can't be changed safely, or '' when it can. One letter we can't read is enough.
function lockOf(text: string, font: PdfFont): Block['locked'] {
  if (font.vertical) return 'vertical';
  if (/[\ufffd\u0000-\u0008]/.test(text) || (text.match(/[\ue000-\uf8ff]/g)?.length ?? 0) > 0.3 * text.length) return 'unreadable';
  if (/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(text)) return 'rtl';
  if (/[\u0900-\u109f\u1780-\u17ff\u1a20-\u1aaf\ua8e0-\ua8ff]/.test(text)) return 'script'; // letters that change shape together
  return '';
}
const plain = (n: string) => n.toLowerCase().replace(/[^a-z]/g, '');
const COPIED = new WeakSet<object>();

// Only the latest change to each block, of the present original.
export function current(edits: PdfEdit[], page: number): PdfEdit[] {
  const by = new Map<string, PdfEdit>();
  for (const e of edits) if (e.page === page) { const h = by.get(e.id); if (!h || (e.at ?? 0) >= (h.at ?? 0)) by.set(e.id, e); }
  return [...by.values()];
}
// A page's list of pictures goes on naming one after the page stops drawing it. Take those names out.
function prune(lib: Lib, doc: PDFDocument, loose: Set<PDFRef>): boolean {
  if (!loose.size) return false;
  const { PDFName: N, PDFDict: D, PDFRawStream: S, PDFArray: A } = lib, ctx = doc.context, used = new Map<PDFDict, Set<string>>(), anywhere = new Set<string>();
  const look = (res: unknown, parts: PDFObject[]) => {
    const xo = res instanceof D ? res.lookup(N.of('XObject')) : undefined;
    let names = anywhere;
    if (res instanceof D) { if (!(xo instanceof D)) return; if (!used.has(xo)) used.set(xo, new Set()); names = used.get(xo)!; }
    for (const p of parts) if (p instanceof S) for (const o of parseContent(lib.decodePDFRawStream(p).decode())) if (o.op === 'Do' && isName(o.args[0])) names.add(o.args[0].n);
  };
  for (const page of doc.getPages()) {
    const c = page.node.lookup(N.of('Contents'));
    look(page.node.Resources(), c instanceof A ? c.asArray().map((x) => ctx.lookup(x)!) : c ? [c] : []);
  }
  for (const [, o] of ctx.enumerateIndirectObjects()) {
    if (o instanceof S && (o.dict.get(N.of('Subtype')) === N.of('Form') || o.dict.has(N.of('PatternType')))) look(o.dict.lookup(N.of('Resources')), [o]);
    else if (o instanceof D && o.get(N.of('Subtype')) === N.of('Type3')) { const cp = o.lookup(N.of('CharProcs')); look(o.lookup(N.of('Resources')), cp instanceof D ? cp.values().map((x) => ctx.lookup(x)!) : []); }
  }
  let any = false;
  for (const [xo, names] of used) for (const [k, v] of xo.entries()) if (loose.has(v as PDFRef) && !names.has(k.decodeText()) && !anywhere.has(k.decodeText())) { xo.delete(k); any = true; }
  return any;
}
export function sweep(lib: Lib, doc: PDFDocument) {
  const ctx = doc.context, seen = new Set<PDFRef>(), todo: PDFObject[] = [];
  const t = ctx.trailerInfo;
  for (const o of [t.Root, t.Info, t.ID, t.Encrypt]) if (o) todo.push(o);
  while (todo.length) {
    const o = todo.pop()!;
    if (o instanceof lib.PDFRef) { if (seen.has(o)) continue; seen.add(o); const v = ctx.lookup(o); if (v) todo.push(v); }
    else if (o instanceof lib.PDFDict) for (const [, v] of o.entries()) todo.push(v);
    else if (o instanceof lib.PDFArray) todo.push(...o.asArray());
    else if (o instanceof lib.PDFStream) todo.push(o.dict);
  }
  for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref)) ctx.delete(ref);
}

// Just over 15 mm: a gap someone can write in. 1.5 mm: how clear the next thing stays of a line added to a paragraph.
const MIN_GAP = 42.6, CLEAR = (1.5 * 72) / 25.4;
export const pictureBox = (m: M6): [number, number, number, number] => { const p = [at(m, 0, 0), at(m, 1, 0), at(m, 0, 1), at(m, 1, 1)], x = p.map((q) => q[0]), y = p.map((q) => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
const hexRg = (h: string) => { const v = parseInt(h.slice(1), 16) || 0; return `${num(((v >> 16) & 255) / 255)} ${num(((v >> 8) & 255) / 255)} ${num((v & 255) / 255)} rg`; };
const num6 = (v: number) => { const s = v.toFixed(8).replace(/\.?0+$/, ''); return s === '-0' || s === '' ? '0' : s; };
const esc = (n: string) => n.replace(/[^A-Za-z0-9_.+-]/g, (c) => '#' + c.charCodeAt(0).toString(16).padStart(2, '0'));
const styleKey = (r: EditRun) => [r.s, r.b, r.i, r.z, r.c, r.f, !!r.u, r.r, r.k, r.gw].join('|');
// From the page's own numbers to the page as shown.
const asShown = (b: Box, W: number, H: number, r: number, x: number, y: number): [number, number] => { const fx = (x - b.x0) / W, fy = 1 - (y - b.y0) / H; return r === 90 ? [1 - fy, fx] : r === 180 ? [1 - fx, 1 - fy] : r === 270 ? [fy, 1 - fx] : [fx, fy]; };
const styled = (runs: EditRun[]) => runs.flatMap((r) => { const k = styleKey(r); return Array.from({ length: r.t.length }, (_, i) => r.t[i] + '\u0001' + k); });
const sameRuns = (a: EditRun[], b: EditRun[]) => { const x = styled(a), y = styled(b); return x.length === y.length && x.every((v, i) => v === y[i]); };
function tidy(runs: EditRun[]): EditRun[] {
  const out: EditRun[] = [];
  for (const r of runs) {
    const t = r.t.replace(/\r/g, '').replace(/\u00a0/g, ' ').normalize('NFC');
    if (!t) continue;
    const l = out[out.length - 1];
    if (l && styleKey(l) === styleKey(r)) l.t += t; else out.push({ ...r, t });
  }
  return out;
}
function blankOf(n: number, id: string, base: number, pg: Page, p: Para): TextEdit { return { k: 'text', id, page: n, base, g: [], runs: [], from: 0, to: 0, al: 'left', lead: p.lead, ind: 0, ang: pg.dirs.get(p)!, u: 0, v: 0, w: 1e6 }; }
// A centred title may use the room either side of it.
function grow(e: TextEdit, m: PageModel, p: Para, ang: number) {
  if (ang !== 0) return;
  const b = m.view.box, mid = (p.lines[0].u0 + p.lines[0].u1) / 2, half = p.align === 'center' ? Math.max(e.w / 2, Math.min(mid - b.x0, b.x1 - mid) * 0.86) : e.w / 2;
  if (p.align === 'center') { e.u = mid - half; e.w = half * 2; }
}
export { rgbHex };
// A copy to give away: the pages asked for, in a file of their own. Nothing else of the first file
// comes along: not its other pages, its outline, its details or a second copy of its words.
export async function finish(lib: Lib, bytes: Uint8Array, keep: number[] | null, stamps: Stamp[], assets: Assets): Promise<Uint8Array> {
  let doc = await lib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, parseSpeed: Infinity, throwOnInvalidObject: false });
  if (keep) {
    const out = await lib.PDFDocument.create({ updateMetadata: false }), N = lib.PDFName.of.bind(lib.PDFName);
    // A link to another page would bring that page along with it. Links to the web stay.
    for (const n of keep) {
      const node = doc.getPage(n).node, all = node.lookup(N('Annots'));
      if (!(all instanceof lib.PDFArray)) continue;
      const stay = all.asArray().filter((a) => { const d = doc.context.lookup(a); if (!(d instanceof lib.PDFDict)) return false; ['P', 'Parent', 'Popup', 'IRT', 'StructParent'].forEach((k) => d.delete(N(k))); const act = d.lookup(N('A')); return !d.has(N('Dest')) && (!act || (act instanceof lib.PDFDict && act.lookup(N('S')) === N('URI') && !act.has(N('Next')))); });
      node.set(N('Annots'), doc.context.obj(stay));
    }
    (await out.copyPages(doc, keep)).forEach((p) => { ['StructParents', 'PieceInfo', 'Thumb', 'Metadata'].forEach((k) => p.node.delete(lib.PDFName.of(k))); out.addPage(p); });
    doc = out;
  }
  const ed = new PdfEditor(lib, doc, assets);
  await ed.stamp(stamps);
  return ed.save();
}
