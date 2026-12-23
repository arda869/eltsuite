// A table of people for a mail merge: pasted from a spreadsheet (tabs) or read from a CSV file. The first row names
// the columns. It stays in this browser: nothing here is saved or sent.
export type People = { fields: string[]; rows: Record<string, string>[]; cut?: number };
export const MOST = 200;
export const cleanName = (s: unknown) => String(s ?? '').replace(/[«»\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

function cells(text: string, sep: string): string[][] {
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) { rows[rows.length - 1].push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows[rows.length - 1].push(cell);
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}
const count = (line: string, c: string) => line.replace(/"[^"]*"/g, '').split(c).length;

export function readTable(raw: string): People | null {
  const text = raw.replace(/^\uFEFF/, '');
  const head = text.split(/\r\n?|\n/).find((l) => l.trim()) ?? '';
  const sep = head.includes('\t') ? '\t' : count(head, ';') > count(head, ',') ? ';' : ',';
  const [names, ...rest] = cells(text, sep);
  if (!names || !rest.length) return null;
  const wide = Math.max(names.length, ...rest.map((r) => r.length)), fields: string[] = [], keep: number[] = [];
  for (let i = 0; i < Math.min(wide, 60); i++) {
    if (!names[i] && !rest.some((r) => r[i])) continue;
    const want = cleanName(names[i]) || `Column ${i + 1}`;
    let name = want;
    for (let n = 2; fields.some((f) => same(f, name)); n++) name = `${want} ${n}`;
    fields.push(name); keep.push(i);
  }
  return { fields, rows: rest.slice(0, MOST).map((r) => Object.fromEntries(keep.map((i, k) => [fields[k], (r[i] ?? '').slice(0, 2000)]))), ...(rest.length > MOST ? { cut: rest.length - MOST } : {}) };
}
/** A file's words: UTF-8, or the older Windows letters a spreadsheet may save. */
export function readBytes(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}
// “First name”, “first_name” and “FirstName” are the same field.
const plain = (s: string) => s.toLocaleLowerCase('en').replace(/[\s_-]+/g, '');
export const same = (a: string, b: string) => plain(a) === plain(b);
export const valueOf = (row: Record<string, string>, field: string): string | undefined => { const k = Object.keys(row).find((f) => same(f, field)); return k === undefined ? undefined : row[k]; };
