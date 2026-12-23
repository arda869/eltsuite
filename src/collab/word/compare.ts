import type { JSONContent } from '@tiptap/react';

// Two documents set against each other: one new document with what went as suggested deletions and what came as
// suggested additions. Accept them all and it is the newer one; reject them all and it is the older one's words.
// It works on what the documents hold (JSON), so neither of them is touched.

export type Compared = { doc: JSONContent; added: number; removed: number; /** Changes that aren't words: they are as in the newer document. */ other: number };
type Author = { by: string; name: string; color: string };
const TEXT = new Set(['paragraph', 'heading']), HOLD = new Set(['doc', 'bulletList', 'orderedList', 'listItem', 'taskList', 'taskItem', 'blockquote', 'docSection', 'textBox', 'table', 'tableRow', 'tableCell', 'tableHeader']);
const MOST = 1500; // how many changes in one run of words are worth following before it is simply replaced

/** A document with its suggestions as if accepted, and no comments. */
export function settled(n: JSONContent): JSONContent {
  const marks = n.marks?.filter((m) => !['comment', 'suggestIns', 'suggestDel'].includes(m.type)), content = n.content?.filter((c) => !c.marks?.some((m) => m.type === 'suggestDel')).map(settled);
  const { marks: _m, content: _c, ...rest } = n; void [_m, _c];
  return { ...rest, ...(marks?.length ? { marks } : {}), ...(content ? { content } : {}) };
}
const words = (n: JSONContent): string => n.text ?? (n.content ?? []).map(words).join(TEXT.has(n.type ?? '') ? '' : ' ');

/** The longest run of things both lists share, in order (Myers): pairs of places. */
export function shared(a: string[], b: string[]): [number, number][] {
  const out: [number, number][] = [];
  let s = 0, ea = a.length, eb = b.length;
  while (s < ea && s < eb && a[s] === b[s]) { out.push([s, s]); s++; }
  const tail: [number, number][] = [];
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; tail.unshift([ea, eb]); }
  const n = ea - s, m = eb - s;
  if (n && m) {
    const most = Math.min(n + m, MOST), v = new Int32Array(2 * most + 3), steps: Int32Array[] = [], mid = most + 1;
    let found = -1;
    for (let d = 0; d <= most && found < 0; d++) {
      steps.push(v.slice());
      for (let k = -d; k <= d; k += 2) {
        let x = k === -d || (k !== d && v[mid + k - 1] < v[mid + k + 1]) ? v[mid + k + 1] : v[mid + k - 1] + 1, y = x - k;
        while (x < n && y < m && a[s + x] === b[s + y]) { x++; y++; }
        v[mid + k] = x;
        if (x >= n && y >= m) { found = d; break; }
      }
    }
    const back: [number, number][] = [];
    for (let d = found, x = n, y = m; d > 0 || (found >= 0 && x > 0 && y > 0); d--) {
      const w = steps[Math.max(0, d)], k = x - y, up = d > 0 && (k === -d || (k !== d && w[mid + k - 1] < w[mid + k + 1])), px = d > 0 ? (up ? w[mid + k + 1] : w[mid + k - 1]) : 0, py = d > 0 ? px - (up ? k + 1 : k - 1) : 0;
      while (x > px && y > py) { x--; y--; back.push([s + x, s + y]); }
      if (d <= 0) break;
      x = px; y = py;
    }
    out.push(...back.reverse());
  }
  return [...out, ...tail];
}

export function compareDocs(older: JSONContent, newer: JSONContent, me: Author): Compared {
  let added = 0, removed = 0, other = 0;
  // Shared text marks words only, so a picture or a note that came is there without a mark, and one that went isn’t.
  const solid = (n: JSONContent, kind: 'suggestIns' | 'suggestDel') => { if (n.type === 'text') return false; other++; return kind === 'suggestDel'; };
  const mark = (n: JSONContent, kind: 'suggestIns' | 'suggestDel', block = false): JSONContent => n.type !== 'text' ? n : ({ ...n, marks: [...(n.marks ?? []), { type: kind, attrs: { ...me, ...(block ? { block: true } : {}) } }] });
  // A whole paragraph (or list, or table) that came or went: its words are marked, and go with their paragraph.
  const whole = (n: JSONContent, kind: 'suggestIns' | 'suggestDel'): JSONContent | null => {
    if (TEXT.has(n.type ?? '')) {
      const kept = (n.content ?? []).filter((c) => !solid(c, kind));
      if (kept.length) { if (kept.some((c) => c.type === 'text')) { if (kind === 'suggestIns') added++; else removed++; } return { ...n, content: kept.map((c) => mark(c, kind, true)) }; }
      return kind === 'suggestIns' ? n : null;
    }
    if (HOLD.has(n.type ?? '')) {
      const kids = (n.content ?? []).map((c) => whole(c, kind) ?? (n.type === 'tableCell' || n.type === 'tableHeader' || n.type === 'listItem' || n.type === 'taskItem' ? { type: 'paragraph' } : null)).filter((c): c is JSONContent => !!c);
      return kids.length || kind === 'suggestIns' ? { ...n, content: kids } : null;
    }
    other++;
    return kind === 'suggestIns' ? n : null;
  };

  // Words in a paragraph, a word at a time.
  type Bit = { key: string; node: JSONContent };
  const bits = (n: JSONContent): Bit[] => (n.content ?? []).flatMap((c) => (c.type === 'text' ? (c.text!.match(/[\p{L}\p{N}\p{M}]+|\s+|[^\p{L}\p{N}\p{M}\s]/gu) ?? []).map((text) => ({ key: text, node: { ...c, text } })) : [{ key: '\u0000' + JSON.stringify([c.type, c.attrs]), node: c }]));
  const inline = (a: JSONContent, b: JSONContent): JSONContent => {
    const x = bits(a), y = bits(b);
    let same = shared(x.map((t) => t.key), y.map((t) => t.key));
    // A space or a comma that happens to match between two changes isn’t worth a break in them.
    same = same.filter(([i, j], k) => {
      if (/[\p{L}\p{N}\u0000]/u.test(x[i].key)) return true;
      const p = same[k - 1], q = same[k + 1], edge = (e: [number, number] | undefined, by: number) => !e || (e[0] === i + by && e[1] === j + by);
      return (p ? edge(p, -1) : i === 0 && j === 0) || (q ? edge(q, 1) : i === x.length - 1 && j === y.length - 1);
    });
    const out: JSONContent[] = [];
    const push = (n: JSONContent) => { const last = out[out.length - 1]; if (last?.type === 'text' && n.type === 'text' && JSON.stringify(last.marks ?? []) === JSON.stringify(n.marks ?? [])) last.text += n.text!; else out.push({ ...n }); };
    let i = 0, j = 0, looks = false;
    for (const [p, q] of [...same, [x.length, y.length] as [number, number]]) {
      if (x.slice(i, p).some((t) => t.node.type === 'text')) removed++;
      if (y.slice(j, q).some((t) => t.node.type === 'text')) added++;
      for (; i < p; i++) if (!solid(x[i].node, 'suggestDel')) push(mark(x[i].node, 'suggestDel'));
      for (; j < q; j++) if (!solid(y[j].node, 'suggestIns')) push(mark(y[j].node, 'suggestIns'));
      if (p < x.length && q < y.length) { if (JSON.stringify(x[p].node.marks ?? []) !== JSON.stringify(y[q].node.marks ?? [])) looks = true; push(y[q].node); i = p + 1; j = q + 1; }
    }
    if (looks || a.type !== b.type || JSON.stringify(a.attrs) !== JSON.stringify(b.attrs)) other++;
    const { content: _c, ...rest } = b; void _c;
    return { ...rest, ...(out.length ? { content: out } : {}) };
  };

  const bags = new WeakMap<JSONContent, Map<string, number>>();
  const bag = (n: JSONContent) => { let m = bags.get(n); if (!m) { m = new Map(); for (const w of words(n).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) m.set(w, (m.get(w) ?? 0) + 1); bags.set(n, m); } return m; };
  // How alike two blocks are, 0 to 1; 0 for ones that can't be set against each other.
  const alike = (a: JSONContent, b: JSONContent): number => {
    const cell = (t?: string) => (t === 'tableHeader' ? 'tableCell' : t);
    if (cell(a.type) !== cell(b.type) && !(TEXT.has(a.type ?? '') && TEXT.has(b.type ?? ''))) return 0;
    if (!TEXT.has(a.type ?? '') && !HOLD.has(a.type ?? '')) return 0;
    const x = bag(a), y = bag(b), n = [...x.values()].reduce((s, v) => s + v, 0), m = [...y.values()].reduce((s, v) => s + v, 0);
    if (!n || !m) return n === m ? 0.6 : 0;
    let both = 0; for (const [w, c] of x) both += Math.min(c, y.get(w) ?? 0);
    const same = (2 * both) / (n + m);
    // Lists, tables and boxes with anything in common are the same one, changed: what is in them is set against each other.
    return both && HOLD.has(a.type ?? '') && !/Item|Row|Cell|Header/.test(a.type!) ? 0.35 + 0.65 * same : same;
  };
  // Blocks that stayed are found first; between them, the likest pair up in order.
  const blocks = (a: JSONContent[], b: JSONContent[]): JSONContent[] => {
    const out: JSONContent[] = [], add = (n: JSONContent | null) => { if (n) out.push(n); };
    let i = 0, j = 0;
    const between = (p: number, q: number) => {
      const x = a.slice(i, p), y = b.slice(j, q), W = y.length + 1, best = new Float64Array((x.length + 1) * W), sim = x.length * y.length <= 40000 ? x.map((s) => y.map((t) => alike(s, t))) : null;
      const like = (s: number, t: number) => (sim ? sim[s][t] : s === t ? alike(x[s], y[t]) : 0);
      for (let s = x.length - 1; s >= 0; s--) for (let t = y.length - 1; t >= 0; t--) { const v = like(s, t); best[s * W + t] = Math.max(best[(s + 1) * W + t], best[s * W + t + 1], v >= 0.35 ? v + best[(s + 1) * W + t + 1] : 0); }
      let s = 0, t = 0;
      while (s < x.length || t < y.length) {
        const v = s < x.length && t < y.length ? like(s, t) : 0;
        if (v >= 0.35 && best[s * W + t] === v + best[(s + 1) * W + t + 1]) { add(pair(x[s++], y[t++])); }
        else if (s < x.length && (t >= y.length || best[(s + 1) * W + t] >= best[s * W + t + 1])) add(whole(x[s++], 'suggestDel'));
        else add(whole(y[t++], 'suggestIns'));
      }
      i = p; j = q;
    };
    for (const [p, q] of shared(a.map((n) => JSON.stringify(n)), b.map((n) => JSON.stringify(n)))) { between(p, q); out.push(b[q]); i = p + 1; j = q + 1; }
    between(a.length, b.length);
    return out;
  };
  const span = (n: JSONContent) => (n.content ?? []).map((r) => (r.content ?? []).map((c) => `${c.attrs?.colspan ?? 1}x${c.attrs?.rowspan ?? 1}`).join());
  const pair = (a: JSONContent, b: JSONContent): JSONContent => {
    if (TEXT.has(b.type ?? '')) return inline(a, b);
    if (JSON.stringify(a.attrs) !== JSON.stringify(b.attrs)) other++;
    if (b.type === 'tableRow') return { ...b, content: (b.content ?? []).map((c, i) => (a.content?.[i] ? pair(a.content[i], c) : whole(c, 'suggestIns')!)) };
    if (b.type === 'table') {
      const x = span(a), y = span(b), simple = (s: string[]) => new Set(s).size === 1 && !/[2-9]|1\d/.test(s[0]);
      // Rows can come and go in a plain table; one with merged cells has to have kept its shape.
      if (x.join('|') === y.join('|')) return { ...b, content: b.content!.map((r, i) => pair(a.content![i], r)) };
      if (!(simple(x) && simple(y) && x[0] === y[0])) { other++; return b; }
    }
    return { ...b, content: blocks(a.content ?? [], b.content ?? []) };
  };
  const doc = { type: 'doc', content: blocks(settled(older).content ?? [], settled(newer).content ?? []) };
  return { doc: { ...doc, content: doc.content.length ? doc.content : [{ type: 'paragraph' }] }, added, removed, other };
}
