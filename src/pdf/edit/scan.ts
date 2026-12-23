import type { OcrWord } from '../ocr';
import { textOf } from './runs';
import type { Block, Clash, EditRun, ScanEdit, ScanLine } from './types';

// Changing the words of a scanned page. The words are part of a picture, so a change covers the old
// ones with the colour of the paper and writes the new ones on top. Only numbers here, no screen, so
// the engine and the tests use the same. A place is a share of the page as shown; lengths are in points.

export type Size = { w: number; h: number }; // the page as shown, in points
type Placed = OcrWord & { i: number };
const cosin = (deg: number): [number, number] => { const r = (deg * Math.PI) / 180; return [Math.cos(r), Math.sin(r)]; };
const middle = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1] ?? 0;
export const hasWords = (t: string) => /[\p{L}\p{N}]/u.test(t);

// From a line's own measures (along it, and down from the line its letters stand on) to the page, and back.
export const onPage = (l: Pick<ScanLine, 'p' | 'a'>, s: Size, along: number, down: number): [number, number] => { const [c, n] = cosin(l.a); return [l.p[0] + (along * c - down * n) / s.w, l.p[1] + (along * n + down * c) / s.h]; };
export const inLine = (l: Pick<ScanLine, 'p' | 'a'>, s: Size, x: number, y: number): [number, number] => { const [c, n] = cosin(l.a), dx = (x - l.p[0]) * s.w, dy = (y - l.p[1]) * s.h; return [dx * c + dy * n, -dx * n + dy * c]; };

// The words read from a page, line by line. They come in reading order; a line ends where the next word
// isn't beside the last one, or is far from it (another column, or a gap to write in).
export function linesOf(words: OcrWord[], s: Size): OcrWord[][] {
  const out: Placed[][] = [];
  let line: Placed[] = [];
  const end = () => { if (line.some((w) => hasWords(w.t))) out.push(line); line = []; };
  words.forEach((w, i) => {
    if (!hasWords(w.t) && /^[_.\-–—|=~]+$/.test(w.t) && (w.t.length > 2 || /[_|=]/.test(w.t))) return end(); // a line to write on, or the edge of a box
    if (w.t.length > 2 && ((w.w * s.w) / w.t.length < 1 || w.h * s.h < 2.5)) return; // too narrow to be what it says
    // A number in a circle, read as something tall: it stays in the picture.
    const beside = [words[i - 1], words[i + 1]].flatMap((o) => (o && hasWords(o.t) && Math.min(o.y + o.h, w.y + w.h) > Math.max(o.y, w.y) ? [o.h] : []));
    if (w.t.length < 4 && beside.length && w.h > 1.7 * Math.min(...beside)) return end();
    const last = line[line.length - 1];
    if (last) {
      const tall = middle(line.map((x) => x.h)) * s.h, over = Math.min(last.y + last.h, w.y + w.h) - Math.max(last.y, w.y), gap = (w.x - last.x - last.w) * s.w;
      if (over < 0.4 * Math.min(last.h, w.h) || gap > 2.2 * Math.max(tall, w.h * s.h) || gap < -0.6 * tall) end();
    }
    line.push({ ...w, i });
  });
  end();
  return out.map((l) => l.map(({ i: _, ...w }) => w));
}
const boxOf = (ws: OcrWord[]) => { const x = Math.min(...ws.map((w) => w.x)), y = Math.min(...ws.map((w) => w.y)); return { x, y, w: Math.max(...ws.map((w) => w.x + w.w)) - x, h: Math.max(...ws.map((w) => w.y + w.h)) - y }; };

// A line as it can be told from the words alone, before anyone looks at the picture (scanLook.ts does,
// when the line is opened): where it is, roughly how big, and which way it runs. One or two words are
// too few to tell that from, so they lean as the rest of the page does.
export function roughLine(page: number, ws: OcrWord[], s: Size, lean = 0): ScanLine {
  const n = ws.length, mx = ws.map((w) => (w.x + w.w / 2) * s.w), my = ws.map((w) => (w.y + w.h / 2) * s.h), ax = mx.reduce((a, b) => a + b, 0) / n, ay = my.reduce((a, b) => a + b, 0) / n;
  const spread = mx.reduce((k, x) => k + (x - ax) ** 2, 0), slope = n > 3 && spread > 0 ? mx.reduce((k, x, i) => k + (x - ax) * (my[i] - ay), 0) / spread : Math.tan((lean * Math.PI) / 180);
  const b = boxOf(ws), tall = middle(ws.map((w) => w.h * s.h)), a = Math.abs(slope) < 0.012 ? 0 : +((Math.atan(slope) * 180) / Math.PI).toFixed(2);
  const base = (a ? ay + slope * (b.x * s.w - ax) : (b.y + b.h / 2) * s.h) + tall * 0.32, line = { p: [b.x, base / s.h] as [number, number], a };
  return {
    id: `${page}:s${Math.round(b.x * 1000)}-${Math.round(b.y * 1000)}`, page, ...line, w: b.w * s.w, up: tall * 0.95, dn: tall * 0.35, size: tall * 1.25, sx: 1,
    words: ws.map((w) => { const [x] = inLine(line, s, w.x, w.y + w.h / 2); return [w.t, +x.toFixed(1), +(w.w * s.w).toFixed(1)]; }), font: 'sans', bold: false, italic: false, color: '#262420', paper: ['#ffffff'],
    ...(ws.some((w) => (w.c ?? 100) < 60 && /\p{L}{3}/u.test(w.t)) ? { unsure: true } : {}),
  };
}
export const wasOf = (l: ScanLine) => l.words.map((w) => w[0]).join(' ');

// The part of a line that is written again: the words that changed, and what follows them when it no
// longer fits where it was. `from` and `to` count characters of the new words; `tail` is the old word
// the picture goes on from. Null when nothing changed.
export function changedPart(l: ScanLine, runs: EditRun[]): { from: number; to: number; first: number; tail: number | null } | null {
  const now = textOf(runs), old = l.words.map((w) => w[0]), spans = [...now.matchAll(/\S+/g)].map((m) => ({ t: m[0], from: m.index!, to: m.index! + m[0].length }));
  let k = 0;
  const plain = runs.map((r) => ({ to: r.t.length, plain: !r.f && !r.z && !r.c && !r.u && r.b === undefined && r.i === undefined })).map((r) => ({ from: (k += r.to) - r.to, to: k, plain: r.plain }));
  const asWas = (s: { t: string; from: number; to: number }, t: string | undefined) => s.t === t && plain.every((r) => r.plain || r.to <= s.from || r.from >= s.to);
  if (/\n/.test(now.trim())) return { from: 0, to: now.length, first: 0, tail: null };
  let a = 0, z = 0;
  while (a < spans.length && a < old.length && asWas(spans[a], old[a])) a++;
  if (a === spans.length && a === old.length) return null;
  while (z < spans.length - a && z < old.length - a && asWas(spans[spans.length - 1 - z], old[old.length - 1 - z])) z++;
  return { from: spans[a]?.from ?? now.length, to: spans[spans.length - 1 - z]?.to ?? 0, first: a, tail: z ? old.length - z : null };
}

// ---- the words of a page as they are now ---------------------------------------------------------
export const scanEdits = (edits: { k: string }[], page?: number) => (edits as ScanEdit[]).filter((e) => e.k === 'scan' && (page === undefined || e.page === page));
const covers = (e: ScanEdit, s: Size, w: OcrWord) => { const [u, v] = inLine(e.line, s, w.x + w.w / 2, w.y + w.h / 2); return u > e.cover[0] && u < e.cover[1] && v > -e.line.up - 1 && v < e.line.dn + 1; };
// What was read from the picture and still shows.
export const wordsLeft = (words: OcrWord[], edits: ScanEdit[], s: Size): OcrWord[] => (edits.length ? words.filter((w) => !edits.some((e) => covers(e, s, w))) : words);
// The same with the new words in their places, in reading order: to select, search and read aloud.
export function wordsNow(words: OcrWord[], edits: ScanEdit[], s: Size): OcrWord[] {
  if (!edits.length) return words;
  const put = new Map<number, ScanEdit[]>(), gone = new Set<number>(), last: ScanEdit[] = [];
  for (const e of edits) {
    const mine = words.flatMap((w, i) => (covers(e, s, w) ? [i] : []));
    mine.forEach((i) => gone.add(i));
    if (mine.length) put.set(mine[0], [...(put.get(mine[0]) ?? []), e]); else last.push(e);
  }
  return [...words.flatMap((w, i) => [...(put.get(i) ?? []).flatMap((e) => newWords(e, s)), ...(gone.has(i) ? [] : [w])]), ...last.flatMap((e) => newWords(e, s))];
}
function newWords(e: ScanEdit, s: Size): OcrWord[] {
  const text = textOf(e.runs).slice(e.from, e.to), high = e.line.size * (e.fit ?? 1);
  return text.split('\n').flatMap((row, k) => {
    const wide = e.wide[k] ?? 0, n = Math.max(1, row.length);
    return [...row.matchAll(/\S+/g)].map((m) => {
      const u = e.x + e.mx + (m.index! / n) * wide, v = k * e.lead - e.my, c = [[u, v - 0.74 * high], [u + (m[0].length / n) * wide, v + 0.21 * high]].map(([p, q]) => onPage(e.line, s, p, q)), at = (i: 0 | 1) => [Math.min(c[0][i], c[1][i]), Math.abs(c[0][i] - c[1][i])].map((q) => +q.toFixed(4)), [x, w] = at(0), [y, h] = at(1);
      return { t: m[0], x, y, w, h };
    });
  });
}
export const wordsText = (words: OcrWord[]) => words.map((w) => w.t).join(' ');

// A page's words as one text, with the lines changed on it: for search, which has no page to look at.
export const textNow = (text: string, edits: ScanEdit[]) => edits.reduce((t, e) => {
  const was = wasOf(e.line), now = textOf(e.runs), at = was ? t.indexOf(was) : -1;
  return at < 0 ? `${t}\n${now}` : t.slice(0, at) + now + t.slice(at + was.length);
}, edits.length ? text.replace(/\s+/g, ' ') : text);

// ---- as blocks to click and type in (TextLayer.tsx) ----------------------------------------------
const FAMILY: Record<string, [string, Block['styles'][number]['kind']]> = { sans: ['Liberation Sans', 'sans'], serif: ['Liberation Serif', 'serif'], carlito: ['Carlito', 'sans'], caladea: ['Caladea', 'serif'], mono: ['Liberation Mono', 'mono'] };
export const SCAN = -1; // the letter these words look like: none on the page
export const plainRuns = (l: ScanLine): EditRun[] => [{ t: wasOf(l), s: SCAN }];
export function lineBlock(l: ScanLine, s: Size, edit?: ScanEdit): Block {
  const mx = edit?.mx ?? 0, my = edit?.my ?? 0, lead = edit?.lead ?? l.size * 1.25, runs = edit?.runs.length ? edit.runs : plainRuns(l), wide = edit && edit.runs.length ? Math.max(edit.x + (edit.wide[0] ?? 0), edit.tail === null ? 0 : l.w) : l.w, rows = edit?.wide.length || 1;
  const [x, y] = onPage(l, s, mx, -my - l.up), [family, kind] = FAMILY[l.font] ?? FAMILY.sans;
  return {
    id: l.id, page: l.page, g: [], text: textOf(runs), runs, styles: { [SCAN]: { font: family, label: family, key: 'scan-' + l.font, kind, size: l.size, color: l.color, bold: l.bold, italic: l.italic } },
    align: 'left', track: 0, lead, size: l.size, indent: 0, lines: rows, width: l.w, u: 0, view: { x, y, w: wide / s.w, h: (l.up + l.dn + (rows - 1) * lead) / s.h, turn: l.a }, room: 1 - x,
    locked: Math.abs(l.a % 90) > 6 && Math.abs(l.a % 90) < 84 ? 'crooked' : '', scan: l, ...(edit ? { scanEdit: edit } : {}),
  };
}
// The lines of a page to click: those changed, as they are now, and the others as they were read.
export function scanBlocks(page: number, words: OcrWord[], edits: ScanEdit[], s: Size, turn = 0, conf = 100): Block[] {
  // Words are put in lines the way up they were read, and the lines are turned with their page.
  const was = turn % 2 ? { w: s.h, h: s.w } : s, mine = edits.filter((e) => e.page === page), has = (l: ScanLine) => { const [x, y] = onPage(l, s, l.w / 2, -l.up / 2); return mine.some((e) => { const [u, v] = inLine(e.line, s, x, y); return u > 0 && u < e.line.w && v > -e.line.up && v < e.line.dn; }); };
  // On a page read badly, scraps of one or two letters are mostly specks and pictures.
  const rows = linesOf(turnWords(words, -turn), was).filter((ws) => conf >= 50 || ws.some((w) => /\p{L}{3}/u.test(w.t)));
  const lean = middle(rows.filter((ws) => ws.length > 3).map((ws) => roughLine(page, ws, was).a));
  const all = rows.map((ws) => turnLine(roughLine(page, ws, was, lean), turn)).filter((l) => !has(l)), blocks = [...all.map((l) => lineBlock(l, s)), ...mine.filter((e) => e.runs.length).map((e) => lineBlock(e.line, s, e))];
  return blocks.map((b) => (b.scanEdit ? { ...b, clash: scanClash(b.scanEdit, blocks, s) } : b));
}
// Does the changed line now touch another one, or the edge of the page?
export function scanClash(e: ScanEdit, all: Block[], s: Size): Clash {
  if (!e.runs.length) return null;
  const to = Math.max(...e.wide) + e.x + e.mx, up = e.line.size * 0.55 * (e.fit ?? 1), corners = [[e.x + e.mx, 0], [to, 0], [to, (e.wide.length - 1) * e.lead]].map(([u, v]) => onPage(e.line, s, u, v - e.my));
  if (corners.some(([x, y]) => x < -0.002 || x > 1.002 || y < 0 || y > 1)) return 'page';
  for (const b of all) {
    if (b.id === e.id || !b.scan) continue;
    const o = b.scan, oe = b.scanEdit, a = onPage(o, s, oe?.mx ?? 0, -(oe?.my ?? 0) - o.size * 0.25), z = onPage(o, s, b.view.w * s.w + (oe?.mx ?? 0), -(oe?.my ?? 0) - o.size * 0.25), [u0, v0] = inLine(e.line, s, ...a), [u1] = inLine(e.line, s, ...z), v = v0 + e.my;
    if (Math.min(to, Math.max(u0, u1)) - Math.max(e.x + e.mx, Math.min(u0, u1)) < 1) continue;
    if (e.wide.some((_, k) => v > k * e.lead - up && v < k * e.lead + 0.15 * e.line.size)) return 'text';
  }
  return null;
}
// The page was turned a quarter (dir times), and its words with it.
const quarters = (turns: number) => ((turns % 4) + 4) % 4;
export function turnLine(l: ScanLine, turns: number): ScanLine {
  let [x, y] = l.p;
  const n = quarters(turns);
  for (let k = 0; k < n; k++) [x, y] = [1 - y, x];
  return n ? { ...l, p: [x, y], a: (l.a + 90 * n) % 360 } : l;
}
export const turnEdit = (e: ScanEdit, turns: number): ScanEdit => (quarters(turns) ? { ...e, line: turnLine(e.line, turns) } : e);
export function turnWords(words: OcrWord[], turns: number): OcrWord[] {
  const r = (v: number) => +v.toFixed(4);
  let out = words;
  for (let k = quarters(turns); k > 0; k--) out = out.map((w) => ({ ...w, x: r(1 - w.y - w.h), y: w.x, w: w.h, h: w.w }));
  return out;
}
// What was read on a page, for the page once turned. One that was read badly may have been on its side
// all along, so it is left out, to be read again the way it is now.
export const turnRead = <T extends { words: OcrWord[]; conf: number; turn?: number }>(p: T, turns: number): T | null => (p.conf < 60 ? null : { ...p, words: turnWords(p.words, turns), turn: quarters((p.turn ?? 0) + turns) });
