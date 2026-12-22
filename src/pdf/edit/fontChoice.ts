// Which font draws changed words. The page's own font whenever it has the letters; then another part
// of the same family in the file; then the closest open font we ship, for the whole paragraph, so a
// word is never made of two fonts.
import type { Family } from './fonts';

export type Shipped = { key: string; label: string; kind: Family; like: RegExp; files: [string, string?, string?, string?]; licence: string }; // regular, bold, italic, bold italic
export const SHIPPED: Shipped[] = [
  { key: 'carlito', label: 'Carlito', kind: 'sans', like: /calibri|carlito/, files: ['edit/Carlito-Regular.ttf', 'edit/Carlito-Bold.ttf', 'edit/Carlito-Italic.ttf', 'edit/Carlito-BoldItalic.ttf'], licence: 'OFL 1.1' },
  { key: 'caladea', label: 'Caladea', kind: 'serif', like: /cambria|caladea/, files: ['edit/Caladea-Regular.ttf', 'edit/Caladea-Bold.ttf', 'edit/Caladea-Italic.ttf', 'edit/Caladea-BoldItalic.ttf'], licence: 'OFL 1.1' },
  { key: 'karla', label: 'Karla', kind: 'sans', like: /karla/, files: ['Karla-Regular.ttf', 'edit/Karla-Bold.ttf'], licence: 'OFL 1.1' },
  { key: 'fraunces', label: 'Fraunces', kind: 'serif', like: /fraunces/, files: ['Fraunces-Regular.ttf', 'edit/Fraunces-Bold.ttf'], licence: 'OFL 1.1' },
  { key: 'atkinson', label: 'Atkinson Hyperlegible', kind: 'sans', like: /atkinson/, files: ['atkinson/Regular.ttf', 'atkinson/Bold.ttf', 'atkinson/Italic.ttf'], licence: 'OFL 1.1' },
  { key: 'sans', label: 'Liberation Sans', kind: 'sans', like: /arial|helvetica|liberationsans/, files: ['liberation/LiberationSans-Regular.ttf', 'liberation/LiberationSans-Bold.ttf', 'liberation/LiberationSans-Italic.ttf', 'liberation/LiberationSans-BoldItalic.ttf'], licence: 'OFL 1.1' },
  { key: 'serif', label: 'Liberation Serif', kind: 'serif', like: /times|liberationserif/, files: ['edit/LiberationSerif-Regular.ttf', 'edit/LiberationSerif-Bold.ttf', 'edit/LiberationSerif-Italic.ttf', 'edit/LiberationSerif-BoldItalic.ttf'], licence: 'OFL 1.1' },
  { key: 'mono', label: 'Liberation Mono', kind: 'mono', like: /courier|liberationmono/, files: ['edit/LiberationMono-Regular.ttf', 'edit/LiberationMono-Bold.ttf', 'edit/LiberationMono-Italic.ttf', 'edit/LiberationMono-BoldItalic.ttf'], licence: 'OFL 1.1' },
  { key: 'dejavu', label: 'DejaVu Sans', kind: 'sans', like: /dejavu|bitstreamvera/, files: ['edit/DejaVuSans.ttf', 'edit/DejaVuSans-Bold.ttf'], licence: 'Bitstream Vera (permissive)' },
];
export const shipped = (key: string) => SHIPPED.find((s) => s.key === key);

// Our fonts, closest first: the same design under another name, then the same kind, then the one
// with the most letters (phonetic symbols, Greek, Cyrillic).
export function closest(name: string, kind: Family): Shipped[] {
  const n = name.toLowerCase().replace(/[^a-z]/g, '');
  const of = (k: string) => shipped(k)!;
  const twin = SHIPPED.filter((s) => s.like.test(n));
  const rest = kind === 'serif' ? [of('serif'), of('sans')] : kind === 'mono' ? [of('mono'), of('sans')] : [of('sans'), of('serif')];
  return [...new Set([...twin, ...rest, of('dejavu')])];
}

export type Want = { text: string; bold: boolean; italic: boolean };
export type Candidate = { missing: (text: string) => string[]; bold: boolean; italic: boolean };
// For each part of the paragraph, a font already in the file; null when any part has none.
export function fromFile<T extends Candidate>(parts: { want: Want; own: T | null; family: T[] }[]): T[] | null {
  const out: T[] = [];
  for (const { want, own, family } of parts) {
    const right = (f: T) => f.bold === want.bold && f.italic === want.italic;
    const f = [own && right(own) ? own : null, ...family.filter(right)].find((x) => x && !x.missing(want.text).length);
    if (!f) return null;
    out.push(f);
  }
  return out;
}
// Ours, for the whole paragraph: the closest that has every letter. `missing` says what none has.
export function fromOurs<S>(list: S[], text: string, missing: (s: S, text: string) => string[]): { font: S | null; missing: string[] } {
  let least: string[] | null = null;
  for (const s of list) { const m = missing(s, text); if (!m.length) return { font: s, missing: [] }; if (!least || m.length < least.length) least = m; }
  return { font: null, missing: least ?? [] };
}
