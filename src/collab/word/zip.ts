import { unzipSync, strFromU8 } from 'fflate';

// A Word file comes from anywhere, so it is opened with care: only the parts we read, none too big, and no
// XML that defines entities or a document type (Office files never do). Nothing in it is ever fetched.
const MOST_PART = 60 * 1024 * 1024, MOST_ALL = 220 * 1024 * 1024, MOST_PARTS = 5000, MOST_XML = 40 * 1024 * 1024;
export type Parts = { bytes: (path: string) => Uint8Array | undefined; text: (path: string) => string; xml: (path: string) => Document | null; has: (path: string) => boolean };

export function openZip(data: Uint8Array): Parts {
  let all = 0, count = 0;
  const zip = unzipSync(data, {
    filter: (f) => {
      if (++count > MOST_PARTS) throw new Error('too many parts');
      if (!/^\/?(word|docProps)\//.test(f.name) || f.name.endsWith('/')) return false;
      // A part that opens to hundreds of times its size, or a file that is far too big opened, isn’t a document.
      if (f.originalSize > MOST_PART || (all += f.originalSize) > MOST_ALL) throw new Error('too big');
      return true;
    },
  });
  const files = new Map(Object.entries(zip).map(([k, v]) => [k.replace(/^\//, ''), v]));
  const text = (p: string) => {
    const b = files.get(p);
    if (!b) return '';
    if (b.length > MOST_XML) throw new Error('too big');
    if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) return new TextDecoder(b[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(b);
    return strFromU8(b);
  };
  return {
    has: (p) => files.has(p), bytes: (p) => files.get(p), text,
    xml: (p) => {
      const t = text(p);
      if (!t) return null;
      if (/<!(DOCTYPE|ENTITY)/i.test(t)) throw new Error('not allowed in a Word file');
      const d = new DOMParser().parseFromString(t, 'application/xml');
      return d.getElementsByTagName('parsererror').length ? null : d;
    },
  };
}

export const kids = (el: Element | null | undefined) => (el ? Array.from(el.children) : []);
export const kid = (el: Element | null | undefined, name: string) => kids(el).find((c) => c.nodeName === name) ?? null;
export const all = (el: Element | Document | null | undefined, name: string) => Array.from(el?.getElementsByTagName(name) ?? []);
export const val = (el: Element | null | undefined) => el?.getAttribute('w:val') ?? null;
export const num = (el: Element | null | undefined, name: string): number | undefined => { const v = el?.getAttribute(name); const n = v == null || v === '' ? NaN : Number(/pt$/.test(v) ? parseFloat(v) * 20 : v); return Number.isFinite(n) ? n : undefined; };
export const isOn = (el: Element | null | undefined) => !!el && !['0', 'false', 'none', 'off'].includes(val(el) ?? '');
