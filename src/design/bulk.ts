import type { DPage, El } from './model';
import { bounds, isLine } from './geometry';
import { coverCrop } from './resize';
import { wordsHeight, type Measure } from './textFit';

// Making in bulk (D05): a table (pasted, or a CSV file) fills a template page once per row. Columns
// are tied to named text and picture fields on the template. Each card remembers its row's name, so
// making again only adds the rows not made yet: cards already made, and perhaps changed by hand, are
// never written over, and one row's words never go on another row's card.

export type Table = { head: string[]; rows: string[][] };
export type Field = { id: string; kind: 'text' | 'picture'; name: string };
export type Binding = Record<string, string>; // the template thing's id → the column heading
export type RowState = 'ready' | 'attention' | 'made';
export type RowReview = { row: number; key: string; state: RowState; reasons: string[] };
export type Picture = { img: string; iw: number; ih: number };

// ------------------------------------------------------------------ reading a table

// Commas, semicolons or tabs (a table pasted from a spreadsheet), with "quoted" cells that may hold
// any of those and line breaks. A cell is only ever text: one starting with = stays as it is.
export function parseTable(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const first = src.split('\n').find((l) => l.trim()) ?? '';
  const sep = first.includes('\t') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let wasQuoted = false;
  const endCell = () => {
    row.push(wasQuoted ? cell : cell.trim());
    cell = '';
    wasQuoted = false;
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && !cell.trim()) (quoted = true), (wasQuoted = true), (cell = '');
    else if (ch === sep) endCell();
    else if (ch === '\n') (endCell(), rows.push(row), (row = []));
    else cell += ch;
  }
  if (cell || row.length || wasQuoted) (endCell(), rows.push(row));
  while (rows.length && rows[rows.length - 1].every((c) => !c.trim())) rows.pop();
  return rows;
}

// The first row names the columns; every other row is one card.
export function toTable(cells: string[][]): Table {
  const seen = new Map<string, number>();
  const head = (cells[0] ?? []).map((h, i) => {
    const base = h.trim() || `Column ${i + 1}`;
    const n = (seen.get(base.toLowerCase()) ?? 0) + 1;
    seen.set(base.toLowerCase(), n);
    return n > 1 ? `${base} (${n})` : base;
  });
  const rows = cells.slice(1).filter((r) => r.some((c) => c.trim())).map((r) => head.map((_, i) => r[i] ?? ''));
  return { head, rows };
}

// ------------------------------------------------------------------ fields

const wordy = (e: El) => e.t === 'text' || e.t === 'label' || (e.t === 'shape' && !isLine(e.shape) && !!e.text);
// The things on a template a column can fill: words and picture frames, in the order they look.
export function fieldsOf(template: El[]): Field[] {
  return template
    .filter((e) => !e.hidden && (wordy(e) || e.t === 'image'))
    .map((e) => ({ e, b: bounds([e]) }))
    .sort((a, b) => a.b.y - b.b.y || a.b.x - b.b.x)
    .map(({ e }) => ({ id: e.id, kind: e.t === 'image' ? 'picture' : 'text', name: e.field || e.name || (e.t === 'image' ? 'Picture' : (e.text ?? '').split('\n')[0].slice(0, 40) || 'Text') }));
}

const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
// Columns tied to fields by name: a field the teacher named, then the thing's name, then the first
// column that sounds like pictures for the first picture frame.
export function autoBind(fields: Field[], template: El[], head: string[]): Binding {
  const out: Binding = {};
  const byId = new Map(template.map((e) => [e.id, e]));
  for (const f of fields) {
    const e = byId.get(f.id);
    const col = head.find((h) => same(h, e?.field)) ?? head.find((h) => same(h, e?.name));
    if (col) out[f.id] = col;
  }
  const pic = fields.find((f) => f.kind === 'picture' && !out[f.id]);
  const picCol = head.find((h) => /^(picture|image|photo|pic|img)s?\b/i.test(h.trim()));
  if (pic && picCol && !Object.values(out).includes(picCol)) out[pic.id] = picCol;
  return out;
}

// The column that names each card: the first column tied to words.
export function keyColumn(fields: Field[], binding: Binding) {
  const f = fields.find((x) => x.kind === 'text' && binding[x.id]);
  return f ? binding[f.id] : '';
}

// The same word however it was typed: accents composed, spaces tidied, capitals ignored.
export const keyOf = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-GB');

// A picture cell names a picture the teacher added ("owl.jpg", or just "owl"), or is a web link.
export const isLink = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());
export const pictureKey = (s: string) => s.trim().toLowerCase().replace(/\.(png|jpe?g|gif|webp|svg|avif)$/i, '');

// ------------------------------------------------------------------ checking the rows

export function reviewRows(table: Table, fields: Field[], binding: Binding, o: { key: string; picture: (cell: string) => 'ok' | 'missing'; made: Set<string>; clip?: (row: number) => string[] }): RowReview[] {
  const k = table.head.indexOf(o.key);
  const first = new Map<string, number>();
  return table.rows.map((r, row) => {
    const key = k >= 0 ? keyOf(r[k] ?? '') : '';
    const reasons: string[] = [];
    if (k < 0) reasons.push('Choose the column that names each card.');
    else if (!key) reasons.push(`The “${o.key}” cell is empty.`);
    else if (first.has(key)) reasons.push(`Same “${o.key}” as row ${first.get(key)! + 1}. Change one of them.`);
    else first.set(key, row);
    if (!reasons.length && o.made.has(key)) return { row, key, state: 'made', reasons: [] };
    for (const f of fields) {
      const col = binding[f.id];
      if (!col || col === o.key) continue;
      const cell = (r[table.head.indexOf(col)] ?? '').trim();
      if (!cell) reasons.push(`The “${col}” cell is empty.`);
      else if (f.kind === 'picture' && o.picture(cell) === 'missing') reasons.push(`We can’t find the picture “${cell}”. Add it, or change the cell.`);
    }
    if (!reasons.length && o.clip) {
      const cut = o.clip(row);
      if (cut.length) reasons.push(`The words won’t fit: “${cut[0].length > 40 ? cut[0].slice(0, 40) + '…' : cut[0]}” would be cut off.`);
    }
    return { row, key, state: reasons.length ? 'attention' : 'ready', reasons };
  });
}

// The row with the most words in the columns used: the one most likely not to fit.
export function longestRow(table: Table, binding: Binding): number {
  const cols = [...new Set(Object.values(binding))].map((c) => table.head.indexOf(c)).filter((i) => i >= 0);
  let best = -1;
  let most = -1;
  table.rows.forEach((r, i) => {
    const n = cols.reduce((s, c) => s + (r[c] ?? '').trim().length, 0);
    if (n > most) (most = n), (best = i);
  });
  return best;
}

// ------------------------------------------------------------------ making a card

// One row's card: the template page and everything on it, with new ids, the row's words in the text
// fields and its picture in the picture frames.
export function rowPage(template: DPage, els: El[], table: Table, row: number, binding: Binding, o: { newId: () => string; picture: (cell: string) => Picture | null; measure: Measure; key: string }): { page: DPage; els: El[] } {
  const r = table.rows[row];
  const cell = (col: string) => (r[table.head.indexOf(col)] ?? '').trim();
  const name = o.key ? cell(o.key) : '';
  const pid = o.newId();
  const { id: _id, bulk: _bulk, name: _name, ...rest } = structuredClone(template);
  const page: DPage = { ...rest, id: pid, order: template.order, name: name || undefined, bulk: { from: template.id, key: keyOf(name), row } };
  if (!page.name) delete page.name;
  const groups = new Map<string, string>();
  const out = els
    .filter((e) => e.page === template.id)
    .map((source) => {
      const e = structuredClone(source) as El;
      e.id = o.newId();
      e.page = pid;
      delete e.field;
      if (e.group) {
        if (!groups.has(e.group)) groups.set(e.group, o.newId());
        e.group = groups.get(e.group);
      }
      const col = binding[source.id];
      if (col && source.t === 'image') {
        const pic = o.picture(cell(col));
        if (pic) {
          Object.assign(e, { img: pic.img, iw: pic.iw, ih: pic.ih });
          delete e.crop;
          const crop = coverCrop({ ...e }, e.w, e.h);
          if (crop) e.crop = crop;
          if (!source.alt) e.alt = name || undefined;
        }
      } else if (col) {
        e.text = cell(col);
        if (e.t === 'text') e.h = wordsHeight(e, e.w, o.measure);
      }
      return JSON.parse(JSON.stringify(e)) as El;
    });
  return { page, els: out };
}

// Every page's place once cards are added: the template's cards follow it in their rows' order, and
// every other page keeps its place.
export function bulkOrder(pages: DPage[], templateId: string, rowOf: (p: DPage) => number): string[] {
  const sorted = [...pages].sort((a, b) => a.order - b.order);
  const set = sorted.filter((p) => p.bulk?.from === templateId).sort((a, b) => rowOf(a) - rowOf(b));
  const rest = sorted.filter((p) => p.bulk?.from !== templateId);
  const at = rest.findIndex((p) => p.id === templateId);
  return at < 0 ? [...rest, ...set].map((p) => p.id) : [...rest.slice(0, at + 1), ...set, ...rest.slice(at + 1)].map((p) => p.id);
}
