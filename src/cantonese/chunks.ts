import { isHan } from '../../functions/cantonese/jyutping.js';

// Where a long phrase may go on to the next line: between its chunks, never inside one (“good” from “hot” in 好熱, or a particle
// from what it belongs to). The browser knows the words; the small lists know what leans on what in spoken Cantonese.
// Free of browser code beyond that (test/cantonese/plan.test.mjs).

const ONWARD = new Set([...'好唔都太幾咁最冇再仲喺同畀將把係邊呢嗰第一二兩三四五六七八九十半幾每']), BACK = new Set([...'呀啊啦喇嘞囉喎嘅咗緊過住到完吖呢㗎啩吓吧嗎咩嘢度先']);
let words: Intl.Segmenter | null | undefined;
/** The characters a line may begin with, by their place among the characters of the phrase. */
export function chunksOf(text: string): Set<number> {
  const out = new Set<number>();
  words ??= typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-Hant-HK', { granularity: 'word' }) : null;
  const parts = words ? [...words.segment(text)].map((s) => s.segment) : [...text];
  let i = 0, last = '', mark = false;
  for (const part of parts) {
    const han = [...part].filter(isHan);
    if (!han.length) { mark = true; continue; }
    if (i && (mark || (!ONWARD.has(last) && !BACK.has(han[0])))) out.add(i);
    i += han.length; last = han.at(-1)!; mark = false;
  }
  return out;
}

/** Widths on `count` lines, as even as they can be. cost: what it costs to begin a line with i. → where each line ends. */
export function splitRows(widths: number[], count: number, most: number, cost: (i: number) => number): number[] {
  const n = widths.length, share = widths.reduce((s, w) => s + w, 0) / count, best = Array.from({ length: count + 1 }, () => new Array<number>(n + 1).fill(Infinity)), from = best.map((r) => r.map(() => 0));
  best[0][0] = 0;
  for (let k = 1; k <= count; k++) for (let e = k; e <= n; e++) for (let b = e - 1, w = 0; b >= k - 1; b--) {
    w += widths[b];
    const v = best[k - 1][b] + ((w - share) / share) ** 2 + (w > most ? 50 * (w / most) : 0) + (b ? cost(b) : 0);
    if (v < best[k][e]) { best[k][e] = v; from[k][e] = b; }
  }
  const ends: number[] = [];
  for (let k = count, e = n; k > 0; k--) { ends.unshift(e); e = from[k][e]; }
  return ends;
}
