import type { GapBox, PageWords, ViewBox, WordBlock } from '../edit/types';

// The exercises on a page, found from its words: a bold line that starts with a number begins one, and
// what comes after it in the same column belongs to it. Only names and places, no screen.
export type Exercise = { key: string; page: number; name: string; title: string; n: string; blocks: WordBlock[]; view: ViewBox; gaps: GapBox[]; /** All of the page, to fit the screen. */ whole?: true };
const cap = (v: number) => Math.max(0, Math.min(1, v));
const around = (list: ViewBox[]): ViewBox => { const x = Math.min(...list.map((v) => v.x)), y = Math.min(...list.map((v) => v.y)); return { x, y, w: Math.max(...list.map((v) => v.x + v.w)) - x, h: Math.max(...list.map((v) => v.y + v.h)) - y, turn: 0 }; };
const clean = (t: string) => t.replace(/[\u00ad\ufffc]/g, '').replace(/\s+/g, ' ').trim();
const STARTS = /^\(?(\d{1,2}|[A-H])[.):]?$/;

export function exercisesOf(p: PageWords): Exercise[] {
  const heads = p.blocks.filter((b) => (b.bold && STARTS.test(b.marker.trim())) || (b.bold && /^(exercise|activity|task|part|übung|aufgabe)\s+\d+/i.test(b.text)));
  const across = (a: ViewBox, b: ViewBox) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const mine = new Map<WordBlock, WordBlock[]>(heads.map((h) => [h, [h]])), rest: WordBlock[] = [];
  // How wide a head's column is: up to the next head beside it.
  const col = (h: WordBlock): ViewBox => { const right = Math.min(1, ...heads.filter((o) => o.view.x > h.view.x + 0.15).map((o) => o.view.x - 0.03)); return { ...h.view, w: Math.max(h.view.w, right - h.view.x) }; };
  for (const b of p.blocks) {
    if (mine.has(b)) continue;
    const over = heads.filter((h) => h.view.y <= b.view.y + 0.004 && across(col(h), b.view) > Math.min(0.02, b.view.w / 2)).sort((x, y) => y.view.y - x.view.y || y.view.x - x.view.x)[0];
    if (over && !(b.view.y > 0.93 && b.size < over.size * 0.85)) mine.get(over)!.push(b); else rest.push(b);
  }
  const order = (list: WordBlock[]) => list.sort((a, b) => a.view.y - b.view.y || a.view.x - b.view.x);
  const out = heads.map((h, k): Exercise => {
    const blocks = [h, ...order(mine.get(h)!.filter((b) => b !== h))], n = h.marker.trim().replace(/[().:]/g, '') || /\d+/.exec(h.text)?.[0] || String(k + 1);
    return { key: h.id, page: p.page, n, name: `Exercise ${n}`, title: clean(h.text), blocks, view: around(blocks.map((b) => b.view)), gaps: gapsIn(blocks) };
  });
  const left = order(rest).filter((b) => b.gaps.length);
  if (!out.length && p.blocks.length) out.push({ key: `p${p.page}`, page: p.page, n: '', name: `Page ${p.page + 1}`, title: titleOf(p), blocks: order([...p.blocks]), view: around(p.blocks.map((b) => b.view)), gaps: gapsIn(order([...p.blocks])) });
  else if (left.length) out.push({ key: `p${p.page}`, page: p.page, n: '', name: `Page ${p.page + 1}`, title: '', blocks: left, view: around(left.map((b) => b.view)), gaps: gapsIn(left) });
  return out.map((e) => { const v = e.view, x = cap(v.x - 0.035), y = cap(v.y - 0.012); const last = v.y + v.h, under = p.blocks.filter((b) => !e.blocks.includes(b) && b.view.y > last - 0.004 && across(b.view, v) > 0).map((b) => b.view.y - 0.004);
    return { ...e, view: { x, y, w: cap(v.x + v.w + 0.02) - x, h: Math.max(last, Math.min(cap(last + 0.012), ...under)) - y, turn: 0 } }; });
}
/** What Show in class shows. On a page whose words run sideways there are no lines to find an exercise by, so it is shown whole. */
export function toShowOf(list: Exercise[]): Exercise[] {
  const sideways = new Set<number>();
  for (const p of new Set(list.map((e) => e.page))) { const all = list.filter((e) => e.page === p).flatMap((e) => e.blocks); if (all.filter((b) => Math.abs(b.view.turn) > 20).length * 2 > all.length) sideways.add(p); }
  const out: Exercise[] = [];
  for (const e of list) {
    if (!sideways.has(e.page)) { out.push(e); continue; }
    const on = out.find((x) => x.page === e.page);
    if (on) { on.blocks = [...on.blocks, ...e.blocks]; on.gaps = [...on.gaps, ...e.gaps]; }
    else out.push({ ...e, key: `p${e.page}`, n: '', name: `Page ${e.page + 1}`, title: '', whole: true, view: { x: 0, y: 0, w: 1, h: 1, turn: 0 } });
  }
  return out;
}
const gapsIn = (blocks: WordBlock[]) => blocks.flatMap((b) => [...b.gaps].sort((x, y) => x.from - y.from));
// What a page is about: its biggest words.
export function titleOf(p: PageWords): string {
  const big = p.blocks.filter((b) => b.text.trim().length > 1).sort((a, b) => b.size - a.size || Number(b.bold) - Number(a.bold) || a.view.y - b.view.y)[0];
  return big ? clean(big.text).slice(0, 60) : '';
}
export const isTeachersPage = (title: string) => /\b(teacher[’']?s?[’']?\s+(notes?|guide|page|copy)|answer\s*key|answers|key)\b/i.test(title);
// The words of a word box, once each: as they come mixed up (the same for everyone who opens it), or A to Z.
export function boxWords(gaps: { answer: string }[], order: 'mixed' | 'az'): string[] {
  const words = [...new Set(gaps.map((g) => clean(g.answer)))], az = [...words].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  if (order === 'az' || words.length < 3) return az;
  const h = (w: string) => [...w].reduce((n, c) => (Math.imul(n, 33) ^ c.codePointAt(0)!) >>> 0, 5381);
  const out = [...words].sort((a, b) => h(a) - h(b) || a.localeCompare(b));
  // Never in the order of the gaps, and not A to Z either when it can be helped.
  const turns = out.map((_, k) => [...out.slice(k), ...out.slice(0, k)]), not = (o: string[], l: string[]) => o.some((w, i) => w !== l[i]);
  return turns.find((o) => not(o, words) && not(o, az)) ?? turns.find((o) => not(o, words)) ?? out;
}
