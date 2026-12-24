// Which pieces go on which slide, and how large. A task that fits one slide has the largest text that lets it;
// a longer one is cut where a reader would pause: between questions, paragraphs, or a text and its questions.
import { BODY, LEAST, type El, type Theme } from './deck';
import type { Mode } from './text';
import { drawStack, gapH as gapOf, stackH, type At, type Unit } from './pieces';

export type Page = { units: Unit[]; size: number; /** The words over a picture that has more words beside it. */ over?: Unit[]; aside?: Unit; /** How wide the picture beside the words is. */ wide?: number };

const own = (u: Unit, size: number) => Math.min(size, u.most ?? size);

/** The pieces cut to what a slide can hold, at this size. */
function cutUp(units: Unit[], size: number, w: number, h: number): Unit[] | null {
  const out: Unit[] = [];
  const queue = [...units];
  let guard = 0;
  while (queue.length) {
    const u = queue.shift()!;
    // What stays with this piece is on the slide above it.
    let room = h, next = u;
    for (let i = out.length - 1; i >= 0 && out[i].keep && !next.page; i--) { room -= out[i].h(own(out[i], size), w) + gapOf(next, size); next = out[i]; }
    if (u.h(own(u, size), w) <= room + 0.01) { out.push(u); continue; }
    const two = guard++ < 60 ? u.split?.(own(u, size), w, room) : null;
    // Too much to keep together: this piece starts a slide of its own.
    if (!two && room < h && out.length) { out[out.length - 1] = { ...out[out.length - 1], keep: false }; queue.unshift(u); continue; }
    if (!two) return null;
    out.push(two[0]);
    queue.unshift({ ...two[1], page: undefined });
  }
  return out;
}

/** The best places to start a new slide: as few slides as it takes, evenly filled, cut at good places. */
function share(units: Unit[], size: number, w: number, h: number): Unit[][] | null {
  const n = units.length, best: { cost: number; from: number }[] = [{ cost: 0, from: 0 }];
  const hs = units.map((u) => u.h(own(u, size), w)), gs = units.map((u) => gapOf(u, size));
  for (let end = 1; end <= n; end++) {
    best[end] = { cost: Infinity, from: 0 };
    let used = 0;
    for (let from = end - 1; from >= 0; from--) {
      used += hs[from] + (from < end - 1 ? gs[from + 1] : 0);
      if (used > h + 0.01) break;
      // Something with a slide to itself, or that starts one, is never in the middle.
      const some = units.slice(from, end);
      if (some.length > 1 && some.some((u) => u.alone)) continue;
      if (some.slice(1).some((u) => u.page)) break;
      if (end < n && units[end - 1].keep && !units[end].page) continue;
      const next = units[end], good = !next || next.page || next.alone || next.seam || (units[end - 1].kind === 'reading' && next.kind !== 'reading');
      const cost = best[from].cost + 1 + Math.pow(1 - used / h, 2) * 0.9 - (good ? 0.35 : 0);
      if (cost < best[end].cost) best[end] = { cost, from };
    }
  }
  if (!Number.isFinite(best[n].cost)) return null;
  const out: Unit[][] = [];
  for (let end = n; end > 0; end = best[end].from) out.unshift(units.slice(best[end].from, end));
  return out;
}

const LADDER = [28, 26, 24, 22, BODY];
export function pagesOf(all: Unit[], w: number, h: number, th: Theme): Page[] {
  if (!all.length) return [];
  // The space to write in is there as long as the task still fits its slides with it.
  if (all.some((u) => u.spare)) { const some = all.filter((u) => !u.spare), without = some.length ? pagesOf(some, w, h, th) : [], full = pagesOf(all.filter((u) => !u.instead).map((u) => ({ ...u, spare: false })), w, h, th); return without.length && full.length > without.length ? without : full; }
  // The questions on a text come after it, on slides of their own.
  const q = all.findIndex((u, i) => i > 0 && u.kind === 'question' && !u.alone), before = all.slice(0, Math.max(0, q));
  if (q > 0 && !all[q].page && before.filter((u) => u.kind === 'reading').length > 1) all = all.map((u, i) => (i === q ? { ...u, page: true } : u));
  const chars = all.reduce((n, u) => n + (u.chars ?? 40), 0), forced = all.some((u, i) => i && (u.page || u.alone)) || (all[0].alone && all.length > 1);
  // A few words are a little larger; Dense has more on a slide.
  const top = th.space < 1 ? (chars < 160 ? 26 : 22) : chars < 220 ? 28 : chars < 460 ? 26 : 24;
  const pics = all.filter((u) => u.kind === 'picture'), k = pics.length === 1 ? all.indexOf(pics[0]) : 0;
  // A line of words before the picture stands over it, as in the lesson.
  const lead = k > 0 && !forced && all.slice(0, k).every((u) => u.paras) && stackH(all.slice(0, k), 24, w) <= 0.95 ? all.slice(0, k) : null;
  if (lead && k < all.length - 1) {
    const [head, ...more] = pagesOf(all.slice(k), w, h - stackH([...lead, pics[0]], 26, w) + pics[0].h(26, w), th);
    if (head?.aside && !more.length) return [{ ...head, size: Math.min(head.size, 26), over: lead }];
  }
  // A picture stands beside the words, on each slide they need.
  const one = pics.length === 1 && pics[0].aside && all.length > 1 && !forced && !(lead && k === all.length - 1) ? pics[0] : null, aside = one && { ...one, aside: { ...one.aside!, left: one.aside!.left ?? all[0] === one } };
  if (aside && one) {
    const rest = all.filter((u) => u !== one), beside = (share: number) => Math.min(w * share, Math.max(w * 0.28, h * aside.aside!.ratio)), aw = beside(0.44), tw = w - aw - 0.45;
    // A few words leave more room for the picture.
    for (const share of [0.62, 0.54]) { const wide = beside(share), narrow = w - wide - 0.45; if (chars < 260 && wide > aw && rest.every((u) => u.paras) && stackH(rest, 28, narrow) <= h * 0.75) return [{ units: rest, size: 28, aside, wide }]; }
    const size = LADDER.find((s) => s <= Math.min(top, 28) && stackH(rest, s, tw) <= h);
    if (size) return [{ units: rest, size, aside }];
    // A text runs on: its picture is beside the start of it, and the rest has the whole slide.
    const first = rest.some((u) => u.kind === 'question') ? null : besideStart(rest, tw, w, h);
    if (first) return first.map((p, i) => (i ? p : { ...p, aside }));
    const pages = split(rest, tw, h, top);
    if (pages && pages.length <= 3) return pages.map((p) => ({ ...p, aside }));
  }
  if (!forced) { const size = LADDER.find((s) => s <= top && stackH(all, s, w) <= h);
    // A rule and its questions are better on a slide each than small on one.
    const cut = size && size < 22 && th.space === 1 && q > 0 && before.some((u) => u.stands) && before.every((u) => u.stands || (u.paras && u.kind !== 'question')) && all.length - q > 2;
    // Nor is a long text.
    const larger = size && size < 22 && th.space === 1 && chars > 600 && all.every((u) => u.paras && u.kind !== 'question') ? split(all, w, h, top) : null;
    if (larger) return larger;
    if (size && !cut) return [{ units: all, size }];
    if (cut) return pagesOf(all.map((u, i) => (i === q ? { ...u, page: true } : u)), w, h, th);
  }
  // Parts that start a slide are laid out on their own, so a short one can be large.
  const parts: Unit[][] = [];
  all.forEach((u, i) => { if (!i || u.page || u.alone || all[i - 1].alone) parts.push([u]); else parts[parts.length - 1].push(u); });
  // A line of words before a card stands over the first one.
  if (parts.length > 1 && !parts[0][0].alone && parts[1][0].alone && parts[0].every((u) => u.paras) && stackH(parts[0], 24, w) <= 1.1) {
    const both = [...parts[0], parts[1][0]], size = LADDER.find((s) => s <= top && stackH(both, s, w) <= h);
    if (size) { const more = parts[2] ? pagesOf(parts.slice(2).flat(), w, h, th) : [], s = Math.min(size, ...more.map((p) => p.size)); return [{ units: both, size: s }, ...more.map((p) => ({ ...p, size: s }))]; }
  }
  if (parts.length > 1) {
    const pages = parts.map((p) => ({ card: !!p[0].alone, pages: pagesOf(p.map((u) => ({ ...u, page: undefined, alone: undefined })), w, h, th) }));
    // One size for the whole task, and one for its cards.
    const least = (card: boolean) => Math.min(...pages.filter((p) => p.card === card).flatMap((p) => p.pages.map((x) => x.size)));
    return pages.flatMap((p) => p.pages.map((x) => ({ ...x, size: Math.min(x.size, least(p.card)) })));
  }
  return split(all, w, h, top) ?? all.map((u) => ({ units: [u], size: LEAST }));
}
function besideStart(units: Unit[], narrow: number, w: number, h: number): Page[] | null {
  for (const size of [24, 22, BODY]) {
    const cut = cutUp(units, size, narrow, h);
    if (!cut) continue;
    let n = 0;
    while (n < cut.length && stackH(cut.slice(0, n + 1), size, narrow) <= h) n++;
    // Every slide is worth its place: the last lines take some of the text before them with them.
    for (; n > 0 && stackH(cut.slice(0, n), size, narrow) > h * 0.45; n--) {
      if (cut[n - 1].keep) continue;
      const rest = cut.slice(n), pages = rest.length ? share(rest, size, w, h) : [];
      if (pages?.every((p) => stackH(p, size, w) > h * 0.35)) return [{ units: cut.slice(0, n), size }, ...pages.map((p) => ({ units: p, size }))];
    }
  }
  return null;
}
function split(units: Unit[], w: number, h: number, top: number): Page[] | null {
  let best: { pages: Unit[][]; size: number; cost: number } | null = null;
  for (const size of [26, 24, 22, BODY, LEAST]) {
    if (size > top) continue;
    if (size === LEAST && best) break;
    const cut = cutUp(units, size, w, h), pages = cut && share(cut, size, w, h);
    if (!pages) continue;
    const cost = pages.length + Math.max(0, 24 - size) * 0.32;
    if (!best || cost < best.cost - 0.01) best = { pages, size, cost };
  }
  // Room to spare on every slide: the text is larger on all of them, so a task has one size.
  return best && best.pages.map((some) => ({ units: some, size: LADDER.find((s) => s <= top && s > best!.size && best!.pages.every((x) => stackH(x, s, w) <= h)) ?? best!.size }));
}

/** A page as things on a slide, from the top as in the lesson. Room that is left goes to its pictures. */
export function drawPage(p: Page, at: At, mode: Mode, th: Theme): El[] {
  let box = at;
  const out: El[] = [];
  if (p.over) {
    out.push(...drawStack(p.over, p.size, at, mode, th));
    const used = stackH([...p.over, p.aside!], p.size, at.w) - p.aside!.h(own(p.aside!, p.size), at.w);
    at = box = { ...at, y: at.y + used, h: at.h - used };
  }
  if (p.aside) {
    const { ratio, left } = p.aside.aside!, w = p.wide ?? Math.min(at.w * 0.44, Math.max(at.w * 0.28, at.h * ratio)), h = Math.min(at.h, p.aside.grow?.(w) ?? at.h, w / ratio + 0.5);
    box = { ...at, x: at.x + (left ? w + 0.45 : 0), w: at.w - w - 0.45 };
    out.push(...p.aside.draw(p.size, { x: left ? at.x : at.x + at.w - w, y: at.y, w, h }, mode));
  }
  let left = Math.max(0, box.h - stackH(p.units, p.size, box.w));
  const grown = new Map<Unit, number>(), able = p.units.filter((u) => u.grow);
  able.forEach((u, i) => { const h = u.h(own(u, p.size), box.w), more = Math.max(0, Math.min(left / (able.length - i), u.grow!(box.w) - h)); grown.set(u, h + more); left -= more; });
  return [...drawStack(p.units, p.size, box, mode, th, grown), ...out];
}
