// Reading a page's own instructions (a PDF content stream), keeping where each one starts and ends
// in the bytes. Changing a few letters then means replacing exactly those bytes: everything else on
// the page stays byte for byte as its maker saved it.

export type Name = { n: string };
export type Dict = { raw: string; d: Map<string, Arg> };
export type Arg = number | Name | Uint8Array | Arg[] | Dict | string;
export type Op = { op: string; args: Arg[]; s: number; e: number };

const WS = new Uint8Array(256), DELIM = new Uint8Array(256);
for (const c of [0, 9, 10, 12, 13, 32]) WS[c] = 1;
for (const c of '()<>[]{}/%') DELIM[c.charCodeAt(0)] = 1;
const hex = (c: number) => (c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1);
export const latin1 = (b: Uint8Array, s = 0, e = b.length) => {
  let out = '';
  for (let i = s; i < e; i += 0x8000) out += String.fromCharCode(...b.subarray(i, Math.min(e, i + 0x8000)));
  return out;
};
export const bytesOf = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
export const isName = (a: unknown): a is Name => !!a && typeof a === 'object' && typeof (a as Name).n === 'string';
export const isDict = (a: unknown): a is Dict => !!a && typeof a === 'object' && (a as Dict).d instanceof Map;

export function parseContent(b: Uint8Array): Op[] {
  const ops: Op[] = [];
  let i = 0;
  const skip = () => {
    for (;;) {
      while (i < b.length && WS[b[i]]) i++;
      if (b[i] !== 37) return;
      while (i < b.length && b[i] !== 10 && b[i] !== 13) i++;
    }
  };
  const literal = (): Uint8Array => {
    const out: number[] = [];
    let depth = 1;
    i++;
    while (i < b.length) {
      let c = b[i++];
      if (c === 92) {
        c = b[i++];
        if (c >= 48 && c <= 55) {
          let v = c - 48;
          for (let k = 0; k < 2 && b[i] >= 48 && b[i] <= 55; k++) v = v * 8 + b[i++] - 48;
          out.push(v & 255);
        } else if (c === 13) { if (b[i] === 10) i++; }
        else if (c !== 10) out.push(c === 110 ? 10 : c === 114 ? 13 : c === 116 ? 9 : c === 98 ? 8 : c === 102 ? 12 : c);
        continue;
      }
      if (c === 40) depth++;
      if (c === 41 && --depth === 0) break;
      out.push(c);
    }
    return Uint8Array.from(out);
  };
  const hexString = (): Uint8Array => {
    const out: number[] = [];
    let hi = -1;
    i++;
    while (i < b.length && b[i] !== 62) {
      const v = hex(b[i++]);
      if (v < 0) continue;
      if (hi < 0) hi = v; else { out.push(hi * 16 + v); hi = -1; }
    }
    i++;
    if (hi >= 0) out.push(hi * 16);
    return Uint8Array.from(out);
  };
  const word = () => {
    const s = i;
    while (i < b.length && !WS[b[i]] && !DELIM[b[i]]) i++;
    if (i === s) i++; // a stray delimiter: step over it
    return latin1(b, s, i);
  };
  const name = (): Name => {
    i++;
    const s = i;
    while (i < b.length && !WS[b[i]] && !DELIM[b[i]]) i++;
    return { n: latin1(b, s, i).replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))) };
  };
  // One operand, or an operator as { op }.
  const read = (): Arg | { op: string } | null => {
    skip();
    if (i >= b.length) return null;
    const c = b[i];
    if (c === 40) return literal();
    if (c === 47) return name();
    if (c === 60) {
      if (b[i + 1] !== 60) return hexString();
      const s = i;
      i += 2;
      const d = new Map<string, Arg>();
      for (;;) {
        skip();
        if (i >= b.length) break;
        if (b[i] === 62) { i += 2; break; }
        const k = read(), v = read();
        if (!isName(k) || v === null) break;
        d.set(k.n, typeof v === 'object' && 'op' in v ? (v as { op: string }).op : (v as Arg));
        // An indirect reference (12 0 R) inside a property list.
        if (typeof v === 'number') { const at = i; const m = /^\s*(\d+)\s+R/.exec(latin1(b, i, Math.min(b.length, i + 20))); if (m) { i = at + m[0].length; d.set(k.n, `${v} ${m[1]} R`); } }
      }
      return { raw: latin1(b, s, i), d };
    }
    if (c === 91) {
      i++;
      const out: Arg[] = [];
      for (;;) {
        skip();
        if (i >= b.length) break;
        if (b[i] === 93) { i++; break; }
        const v = read();
        if (v === null) break;
        out.push(typeof v === 'object' && 'op' in v ? (v as { op: string }).op : (v as Arg));
      }
      return out;
    }
    if ((c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46) {
      const w = word();
      const v = parseFloat(w.replace(/^([+-])[+-]+/, '$1'));
      return Number.isFinite(v) ? v : 0;
    }
    return { op: word() };
  };
  let args: Arg[] = [], start = -1;
  while (i < b.length) {
    skip();
    if (i >= b.length) break;
    const at = i;
    const v = read();
    if (v === null) break;
    if (start < 0) start = at;
    if (typeof v !== 'object' || !('op' in v)) { args.push(v as Arg); continue; }
    const op = (v as { op: string }).op;
    if (op === 'true' || op === 'false' || op === 'null') { args.push(op); continue; }
    if (op === 'BI') {
      // A picture written into the page itself: from BI to its EI, taken whole.
      while (i < b.length && !(b[i] === 73 && b[i + 1] === 68 && WS[b[i + 2]] && (WS[b[i - 1]] || DELIM[b[i - 1]]))) i++;
      i += 3;
      for (; i < b.length; i++) {
        if (b[i] !== 69 || b[i + 1] !== 73 || !WS[b[i - 1]] || !(i + 2 >= b.length || WS[b[i + 2]])) continue;
        let plain = true;
        for (let k = i + 2; k < Math.min(b.length, i + 14); k++) if (b[k] > 126 || (b[k] < 32 && !WS[b[k]])) plain = false;
        if (plain) break;
      }
      i = Math.min(b.length, i + 2);
    }
    ops.push({ op, args, s: start, e: i });
    args = [];
    start = -1;
  }
  return ops;
}

// Numbers as PDF writes them: short, never in exponent form.
export const num = (v: number) => {
  if (!Number.isFinite(v)) return '0';
  const s = v.toFixed(5).replace(/\.?0+$/, '');
  return s === '-0' || s === '' ? '0' : s;
};
export const hexOf = (b: ArrayLike<number>) => '<' + Array.from(b, (c) => c.toString(16).padStart(2, '0')).join('') + '>';

export type Splice = { s: number; e: number; text: string };
// The bytes with some parts replaced. Splices never overlap; at one place they go in the order given.
export function splice(b: Uint8Array, list: Splice[]): Uint8Array {
  const order = list.map((x, k) => ({ ...x, k })).sort((a, c) => a.s - c.s || a.e - c.e || a.k - c.k);
  const parts: Uint8Array[] = [];
  let at = 0;
  for (const x of order) {
    if (x.s < at) throw new Error('Two changes to the same part of a page.');
    parts.push(b.subarray(at, x.s), bytesOf(x.text));
    at = x.e;
  }
  parts.push(b.subarray(at));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

export type M6 = [number, number, number, number, number, number];
export const I6: M6 = [1, 0, 0, 1, 0, 0];
// a, then b (PDF's row vectors).
export const mul = (a: M6, b: M6): M6 => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
export const inv = (m: M6): M6 | null => {
  const d = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(d) < 1e-12) return null;
  return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d];
};
export const at = (m: M6, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
