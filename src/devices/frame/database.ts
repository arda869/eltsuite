import type { Line } from '../line';

// The Realtime Database for a device, asked of the desk.
type Ref = { path: string; key: string | null; last?: number; toString: () => string };
type Val = { key: string | null; val: () => unknown; exists: () => boolean; child: (p: string) => Val; forEach: (f: (s: Val) => void) => void; size: number };
const mk = (path: string, last?: number): Ref => ({ path, key: path.split('/').pop() || null, last, toString: () => path });
const under = (a: string, b: string) => [a, b].filter(Boolean).join('/').replace(/\/+/g, '/').replace(/^\/|\/$/g, '');
const valOf = (key: string | null, json: string): Val => {
  const v = JSON.parse(json) as unknown, kids = Object.entries(v && typeof v === 'object' ? v : {});
  return { key, val: () => JSON.parse(json) as unknown, exists: () => v !== null, size: kids.length, child: (p) => valOf(p.split('/').pop()!, JSON.stringify(p.split('/').reduce<unknown>((o, k) => (o as Record<string, unknown> | null)?.[k], v) ?? null)), forEach: (f) => kids.forEach(([k, x]) => void f(valOf(k, JSON.stringify(x)))) };
};
let made = 0;

export function databaseFor(line: Line) {
  const shown = (r: Ref, json: string) => {
    if (!r.last) return json;
    const v = JSON.parse(json) as Record<string, unknown> | null;
    return JSON.stringify(v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-r.last)) : v);
  };
  const put = (puts: [string, unknown][]) => line.treePut(JSON.stringify(puts.map(([p, v]) => [p, v === undefined ? null : v])));
  const many = (r: Ref, v: Record<string, unknown>): [string, unknown][] => Object.entries(v).map(([k, x]) => [under(r.path, k), x]);
  const set = async (r: Ref, v: unknown) => put([[r.path, v]]);
  const children = (kind: 'added' | 'changed' | 'removed') => (r: Ref, f: (s: Val) => void) => {
    let was: Record<string, string> = {}, first = true;
    return line.treeWatch(r.path, (json) => {
      const now = Object.fromEntries(Object.entries((JSON.parse(shown(r, json)) ?? {}) as Record<string, unknown>).map(([k, v]) => [k, JSON.stringify(v)])), old = was;
      const begin = first;
      was = now;
      first = false;
      if (kind === 'removed') for (const k of Object.keys(old)) { if (!(k in now)) f(valOf(k, old[k])); }
      else for (const k of Object.keys(now).sort()) if (kind === 'added' ? !(k in old) : !begin && k in old && old[k] !== now[k]) f(valOf(k, now[k]));
    });
  };
  return {
    getDatabase: () => ({ type: 'database' }),
    ref: (_db: unknown, path = '') => mk(under('', path)),
    query: (r: Ref, ...how: { last?: number }[]) => mk(r.path, how.find((h) => h.last)?.last),
    limitToLast: (last: number) => ({ last }),
    serverTimestamp: () => ({ '.sv': 'timestamp' }),
    get: async (r: Ref) => valOf(r.key, shown(r, line.treeGet(r.path))),
    onValue: (r: Ref, f: (s: Val) => void) => {
      let last: string | null = null;
      return line.treeWatch(r.path, (json) => { const now = shown(r, json); if (now !== last) { last = now; f(valOf(r.key, now)); } });
    },
    onChildAdded: children('added'), onChildChanged: children('changed'), onChildRemoved: children('removed'),
    set, remove: (r: Ref) => set(r, null),
    update: async (r: Ref, v: Record<string, unknown>) => put(many(r, v)),
    push: (r: Ref, v?: unknown) => {
      const child = mk(under(r.path, '-' + line.now().toString(36).padStart(9, '0') + (made++).toString(36).padStart(4, '0') + Math.random().toString(36).slice(2, 7)));
      const done = v === undefined ? Promise.resolve() : set(child, v);
      return Object.assign(child, { then: (a: (r: Ref) => unknown, b?: (e: unknown) => unknown) => done.then(() => a(mk(child.path)), b) });
    },
    runTransaction: async (r: Ref, f: (now: unknown) => unknown) => {
      const next = line.treeTurn(r.path, (json) => { const v = f(JSON.parse(json)); return v === undefined ? undefined : JSON.stringify(v); });
      return { committed: next !== undefined, snapshot: valOf(r.key, line.treeGet(r.path)) };
    },
    onDisconnect: (r: Ref) => {
      const later = async (puts: [string, unknown][]) => line.treeLast(r.path, JSON.stringify(puts));
      return { set: (v: unknown) => later([[r.path, v]]), remove: () => later([[r.path, null]]), update: (v: Record<string, unknown>) => later(many(r, v)), cancel: async () => line.treeLast(r.path, null) };
    },
  };
}
