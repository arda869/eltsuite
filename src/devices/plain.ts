// Records as the desk keeps them: plain JSON, so they can go between the desk and its devices, which are pages of their
// own. A time is { __ts: ms }. What only the database can work out (its own time, one more, one taken out) is
// { __op: … } until it is written. Nothing here knows about Firebase.
export type Row = Record<string, unknown>;
export type Op =
  | { k: 'set'; p: string; d: Row; merge?: boolean; only?: string[][] }
  | { k: 'update'; p: string; f: [string[], unknown][] }
  | { k: 'delete'; p: string };
export type Cond = { w: [string[], string, unknown] } | { o: [string[], 'asc' | 'desc'] } | { l: number };

const isObject = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v);
const isOp = (v: unknown): v is Row => isObject(v) && '__op' in v;
const isTime = (v: unknown): v is { __ts: number } => isObject(v) && '__ts' in v;
const isPlain = (v: unknown): v is Row => isObject(v) && !isOp(v) && !isTime(v);
export const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  const ks = Object.keys(a);
  return ks.length === Object.keys(b).length && ks.every((k) => k in b && same(a[k], b[k]));
};

/** What a page gives to be written, as plain JSON. As the real database does, it refuses anything undefined. */
export function freeze(v: unknown, at = ''): unknown {
  if (v === undefined) throw Object.assign(new Error(`Unsupported field value: undefined (${at})`), { code: 'invalid-argument' });
  if (Array.isArray(v)) return v.map((x, i) => freeze(x, `${at}.${i}`));
  if (!v || typeof v !== 'object') return typeof v === 'number' && !Number.isFinite(v) ? null : v;
  const o = v as Row & { toMillis?: () => number; toDate?: unknown; getTime?: () => number };
  if (typeof o.toMillis === 'function') return { __ts: o.toMillis() };
  if (typeof o.getTime === 'function') return { __ts: o.getTime() };
  return Object.fromEntries(Object.entries(o).filter(([, x]) => typeof x !== 'function').map(([k, x]) => [k, freeze(x, `${at}.${k}`)]));
}
/** And back, with times as the page's own kind of time. */
export function revive(v: unknown, time: (ms: number) => unknown): unknown {
  if (Array.isArray(v)) return v.map((x) => revive(x, time));
  if (isTime(v)) return time(v.__ts);
  if (isObject(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x, time)]));
  return v;
}

const list = (v: unknown) => (Array.isArray(v) ? v : []);
function worked(was: unknown, v: unknown, now: number): unknown {
  if (Array.isArray(v)) return v.map((x) => worked(undefined, x, now));
  if (isOp(v)) {
    if (v.__op === 'ts') return { __ts: now };
    if (v.__op === 'inc') return (typeof was === 'number' ? was : 0) + Number(v.n);
    if (v.__op === 'union') return [...list(was), ...list(v.v).filter((x, i, all) => !list(was).some((y) => same(x, y)) && all.findIndex((y) => same(x, y)) === i)];
    if (v.__op === 'remove') return list(was).filter((x) => !list(v.v).some((y) => same(x, y)));
    return undefined; // taken out
  }
  if (isPlain(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, worked(undefined, x, now)]).filter(([, x]) => x !== undefined));
  return v;
}
const gone = (v: unknown) => isOp(v) && v.__op === 'del';
function put(to: Row, key: string, v: unknown, now: number) { if (gone(v)) delete to[key]; else to[key] = worked(to[key], v, now); }
/** A copy along the way to the place, so what others hold of the record stays as it was. */
function within(to: Row, path: string[]): Row {
  let at = to;
  for (const k of path) at = at[k] = isPlain(at[k]) ? { ...(at[k] as Row) } : {};
  return at;
}
function mergeIn(to: Row, from: Row, now: number) {
  for (const [k, v] of Object.entries(from)) {
    if (isPlain(v) && Object.keys(v).length) mergeIn(within(to, [k]), v, now);
    else put(to, k, v, now);
  }
}
const at = (v: unknown, path: string[]) => path.reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Row)[k] : undefined), v);

/** The record after one write; null when it is deleted. */
export function written(was: Row | null, op: Op, now: number): Row | null {
  if (op.k === 'delete') return null;
  if (op.k === 'update') {
    if (!was) throw Object.assign(new Error('No document to update: ' + op.p), { code: 'not-found' });
    const to = { ...was };
    for (const [path, v] of op.f) put(within(to, path.slice(0, -1)), path[path.length - 1], v, now);
    return to;
  }
  if (op.only) {
    const to = { ...(was ?? {}) };
    for (const path of op.only) {
      const v = at(op.d, path);
      if (v === undefined) throw Object.assign(new Error(`Field '${path.join('.')}' is not in the data`), { code: 'invalid-argument' });
      put(within(to, path.slice(0, -1)), path[path.length - 1], v, now);
    }
    return to;
  }
  const to: Row = op.merge ? { ...(was ?? {}) } : {};
  mergeIn(to, op.d, now);
  return to;
}

const order = (v: unknown) => (isTime(v) ? v.__ts : v) as number | string;
function fits(row: Row, [path, how, want]: [string[], string, unknown]) {
  const x = at(row, path);
  switch (how) {
    case '==': return same(x, want);
    case '!=': return x !== undefined && !same(x, want);
    case 'in': return list(want).some((y) => same(x, y));
    case 'not-in': return x !== undefined && !list(want).some((y) => same(x, y));
    case 'array-contains': return list(x).some((y) => same(y, want));
    case 'array-contains-any': return list(x).some((y) => list(want).some((z) => same(y, z)));
  }
  if (x === undefined || x === null) return false;
  const a = order(x), b = order(want);
  return how === '<' ? a < b : how === '<=' ? a <= b : how === '>' ? a > b : how === '>=' ? a >= b : false;
}
/** The records a search finds, in its order. */
export function search(rows: [string, Row][], conds: Cond[]): [string, Row][] {
  let out = rows.filter(([, r]) => conds.every((c) => ('w' in c ? fits(r, c.w) : 'o' in c ? at(r, c.o[0]) !== undefined : true)));
  const by = conds.filter((c): c is { o: [string[], 'asc' | 'desc'] } => 'o' in c);
  out.sort(([p, a], [q, b]) => {
    for (const { o: [path, way] } of by) { const x = order(at(a, path)), y = order(at(b, path)); if (x !== y) return (x > y ? 1 : -1) * (way === 'desc' ? -1 : 1); }
    return p < q ? -1 : p > q ? 1 : 0;
  });
  for (const c of conds) if ('l' in c) out = out.slice(0, c.l);
  return out;
}

// ---- the tree of the Realtime Database: a place with nothing in it isn't there

export const steps = (path: string) => path.split('/').filter(Boolean);
export type Tree = { [k: string]: unknown };
export const treeAt = (t: unknown, path: string[]): unknown => (path.length ? at(t, path) : t) ?? null;
const pruned = (v: unknown, now: number, was?: unknown): unknown => {
  if (v === null || v === undefined || (isObject(v) && !Object.keys(v).length) || (Array.isArray(v) && !v.length)) return null;
  if (Array.isArray(v)) return v.map((x) => pruned(x, now));
  if (!isObject(v)) return v;
  if ('.sv' in v) return isObject(v['.sv']) ? (Number(was) || 0) + Number((v['.sv'] as Row).increment) : now;
  if ('__inc' in v) return (Number(was) || 0) + Number(v.__inc);
  const kept = Object.entries(v).map(([k, x]) => [k, pruned(x, now, isObject(was) ? was[k] : undefined)] as const).filter(([, x]) => x !== null);
  return kept.length ? Object.fromEntries(kept) : null;
};
export function treePut(t: Tree, path: string[], v: unknown, now: number): Tree {
  const [k, ...rest] = path;
  const next: unknown = rest.length ? treePut(isObject(t[k]) ? (t[k] as Tree) : {}, rest, v, now) : pruned(v, now, t[k]);
  const { [k]: _was, ...others } = t; // eslint-disable-line @typescript-eslint/no-unused-vars
  return next === null || (isObject(next) && !Object.keys(next).length) ? others : { ...t, [k]: next };
}
