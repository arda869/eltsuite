import type { DPage, El } from './model';

// Layers and pages (D07), with no drawing or saving: finding things on a page, moving one up or down
// the layers, moving and copying pages chosen in the overview. Checked in Node.

const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Things whose name has every word searched for, accents and capitals ignored.
export function findLayers<T extends El>(list: T[], query: string, nameOf: (e: T) => string): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((e) => {
    const n = fold(nameOf(e) + ' ' + (e.text ?? ''));
    return words.every((w) => n.includes(w));
  });
}

// The new layer numbers (z) after one thing moves `dir` places up (towards the front) or down.
// `here` is the page's things, back to front. Returns only what changes.
export function moveLayer(here: El[], id: string, dir: number): Record<string, Partial<El>> {
  const order = [...here];
  const i = order.findIndex((e) => e.id === id);
  if (i < 0) return {};
  const j = Math.max(0, Math.min(order.length - 1, i + dir));
  if (i === j) return {};
  const [x] = order.splice(i, 1);
  order.splice(j, 0, x);
  const out: Record<string, Partial<El>> = {};
  order.forEach((e, k) => e.z !== k + 1 && (out[e.id] = { z: k + 1 }));
  return out;
}

// Pages chosen in the overview moved together: one place earlier (-1) or later (+1), or to a place
// (`to`: the index the first of them should have). The others keep their order around them.
export function movePages(pages: DPage[], chosen: string[], how: { dir: -1 | 1 } | { to: number }): string[] {
  const ids = pages.map((p) => p.id);
  const pick = new Set(chosen);
  if (!pick.size) return ids;
  if ('to' in how) {
    const moving = ids.filter((id) => pick.has(id));
    const rest = ids.filter((id) => !pick.has(id));
    const at = Math.max(0, Math.min(rest.length, how.to));
    return [...rest.slice(0, at), ...moving, ...rest.slice(at)];
  }
  const out = [...ids];
  if (how.dir < 0) {
    for (let i = 1; i < out.length; i++) if (pick.has(out[i]) && !pick.has(out[i - 1])) [out[i - 1], out[i]] = [out[i], out[i - 1]];
  } else {
    for (let i = out.length - 2; i >= 0; i--) if (pick.has(out[i]) && !pick.has(out[i + 1])) [out[i], out[i + 1]] = [out[i + 1], out[i]];
  }
  return out;
}

// Copies of the pages chosen, each straight after the last of them, with new ids for every page,
// thing and group. A copy is its own: unlocking or changing it leaves the original as it is.
export function copyPages(pages: DPage[], els: El[], chosen: string[], newId: () => string): { pages: DPage[]; els: El[]; order: string[] } {
  const pick = pages.filter((p) => chosen.includes(p.id));
  const ids = new Map<string, string>();
  const outPages: DPage[] = pick.map((p) => {
    const id = newId();
    ids.set(p.id, id);
    const { bulk: _bulk, ...rest } = structuredClone(p);
    return { ...rest, id } as DPage;
  });
  const outEls: El[] = [];
  for (const p of pick) {
    const groups = new Map<string, string>();
    for (const e of els.filter((x) => x.page === p.id)) {
      const c = structuredClone(e);
      c.id = newId();
      c.page = ids.get(p.id)!;
      if (c.group) {
        if (!groups.has(c.group)) groups.set(c.group, newId());
        c.group = groups.get(c.group);
      }
      outEls.push(c);
    }
  }
  const last = Math.max(...pick.map((p) => pages.indexOf(p)));
  const order = pages.map((p) => p.id);
  order.splice(last + 1, 0, ...outPages.map((p) => p.id));
  outPages.forEach((p) => (p.order = order.indexOf(p.id)));
  return { pages: outPages, els: outEls, order };
}
