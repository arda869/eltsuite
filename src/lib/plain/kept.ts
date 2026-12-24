import type { Attrs, Node } from './types';
import { eq, plainNode, sameNode, wholeNode } from './same';

// A picture, a recording, a drawing or a setting with no everyday form can’t be written as text. An element that has
// one is written with “kept: 7f3k2a”, a short code made from the element itself. When the text comes back to the same
// lesson (or to this device), the code finds the element again, and what was changed in the words is put into it.

/** The code of an element: the same element has the same code everywhere, also after it is copied with new ids. */
export function keptCode(n: Node): string {
  const text = wholeNode(n);
  let a = 2166136261, b = 5381;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) ^ c) >>> 0; }
  return ((a >>> 0) * 4096 + (b & 4095)).toString(36).padStart(9, '0').slice(-9);
}
/** Looks for the element with this code in some content. */
export function findKept(nodes: (Node | null | undefined)[], code: string): Node | null {
  for (const n of nodes) {
    if (!n) continue;
    if (n.type && n.type !== 'doc' && n.type !== 'paragraph' && n.type !== 'text' && keptCode(n) === code) return n;
    const inside = n.content ? findKept(n.content, code) : null;
    if (inside) return inside;
  }
  return null;
}

/** The codes in a text. */
export const codesIn = (text: string) => [...new Set([...text.matchAll(/kept\s*:\s*([0-9a-z]{9})\b/gi)].map((m) => m[1].toLowerCase()))];
// What was copied as text since the page was opened, so it can be pasted in another lesson too.
const lately = new Map<string, { space: string; node: Node }>();
export function remember(space: string, content: Node[], text: string) {
  for (const code of codesIn(text)) {
    const node = findKept(content, code);
    if (!node) continue;
    lately.delete(code); lately.set(code, { space, node });
    if (lately.size > 300) lately.delete(lately.keys().next().value!);
  }
}
export const remembered = (code: string) => lately.get(code);

const isObject = (v: unknown): v is Attrs => !!v && typeof v === 'object' && !Array.isArray(v);
const alike = (a: unknown, b: unknown): boolean => (isObject(a) && isObject(b) && a.type && b.type ? sameNode(a, b) : eq(a, b));

/** What was changed between `before` and `after`, put into `full`, which has more than the text could say. */
export function threeWay(before: unknown, after: unknown, full: unknown): unknown {
  if (alike(before, after)) return full;
  if (isObject(before) && isObject(after) && isObject(full) && (before.type === undefined || (before.type === after.type && before.type === full.type))) {
    const out: Attrs = {};
    for (const key of new Set([...Object.keys(full), ...Object.keys(before), ...Object.keys(after)])) {
      if (key === 'id' || key === 'activityItemId' || key === 'docKey') { if (full[key] !== undefined) out[key] = full[key]; continue; }
      const value = threeWay(before[key], after[key], full[key]);
      if (value !== undefined) out[key] = value;
    }
    // Formatting kept beside a field’s plain words goes when the words change.
    if (isObject(out.richWords) && isObject(after)) for (const key of Object.keys(out.richWords)) { const [name, n] = key.split('.'), a = n === undefined ? before[name] : before[name]?.[n], b = n === undefined ? after[name] : after[name]?.[n]; if (a !== undefined && !eq(a, b)) { out.richWords = { ...out.richWords }; delete out.richWords[key]; } }
    return out;
  }
  if (Array.isArray(before) && Array.isArray(after) && Array.isArray(full) && before.length === full.length) {
    // Lines that stayed the same show which of the others were changed, added or taken out.
    const n = before.length, m = after.length, run: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) run[i][j] = alike(before[i], after[j]) ? run[i + 1][j + 1] + 1 : Math.max(run[i + 1][j], run[i][j + 1]);
    const out: unknown[] = [];
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && alike(before[i], after[j])) { out.push(full[i]); i++; j++; continue; }
      let p = i, q = j;
      while (p < n && q < m && !alike(before[p], after[q])) { if (run[p + 1][q] >= run[p][q + 1]) p++; else q++; }
      if (p >= n || q >= m) { p = n; q = m; }
      for (let k = 0; k < q - j; k++) out.push(k < p - i ? threeWay(before[i + k], after[j + k], full[i + k]) : after[j + k]);
      i = p; j = q;
    }
    return out;
  }
  return after;
}
/** Set by read.ts and write.ts, which need each other here: how an element reads back from its own text. */
export const again: { read: (n: Node) => Node[] } = { read: () => [] };

/** The element behind a code, with the changes made in its text. */
export function merged(old: Node, now: Node[]): Node {
  const was = again.read(old);
  if (was.length !== 1 || now.length !== 1 || was[0].type !== now[0].type) return old;
  // Another kind of element behind the same name (a picture still to be made): the element itself stays.
  if (was[0].type !== old.type) return old;
  return eq(plainNode(was[0]), plainNode(now[0])) ? old : (threeWay(was[0], now[0], old) as Node);
}
