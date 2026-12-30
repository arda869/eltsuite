import { load, mutate, peek, serverSkew, serverTime, subscribe } from './store';
type Ref = { path: string; limit?: number };
export const limitToLast = (limit: number) => ({ limit });
export const query = (r: Ref, ...constraints: { limit?: number }[]) => ({ ...r, ...Object.assign({}, ...constraints) });
const tree = () => load<Record<string, unknown>>('mockrtdb', {});
const parts = (p: string) => p.split('/').filter(Boolean);
function getAt(t: Record<string, unknown>, p: string) {
  let cur: unknown = t;
  for (const k of parts(p)) cur = cur && typeof cur === 'object' ? (cur as Record<string, unknown>)[k] : undefined;
  return cur;
}
function setAt(t: Record<string, unknown>, p: string, v: unknown) {
  const ks = parts(p);
  let cur = t;
  for (const k of ks.slice(0, -1)) cur = (cur[k] && typeof cur[k] === 'object' ? cur[k] : (cur[k] = {})) as Record<string, unknown>;
  if (v === null || v === undefined) delete cur[ks[ks.length - 1]];
  else cur[ks[ks.length - 1]] = JSON.parse(JSON.stringify(v));
}
export const getDatabase = () => ({});
export const ref = (_db: unknown, path = '') => ({ path });
async function beforeWrite(path: string) {
  const faults = JSON.parse(sessionStorage.getItem('mockrtdb-faults') || '[]') as { path: string; count: number; code?: string; delay?: number }[];
  const fault = faults.find(f => path.startsWith(f.path) && f.count > 0);
  if (!fault) return;
  fault.count--;
  sessionStorage.setItem('mockrtdb-faults', JSON.stringify(faults));
  // A slow connection: as the real database does, the page sees its own write at once and hears later whether it was taken.
  if (fault.delay) return { late: fault.delay, code: fault.code };
  if (fault.code) throw Object.assign(new Error(fault.code), { code: fault.code });
}
async function slowly(late: { late: number; code?: string } | undefined, paths: string[], write: (t: Record<string, unknown>) => void) {
  const was = late?.code ? paths.map((p) => [p, getAt(tree(), p) ?? null] as const) : [];
  mutate('mockrtdb', write);
  if (!late) return;
  await new Promise((r) => setTimeout(r, late.late));
  if (!late.code) return;
  mutate('mockrtdb', (t) => was.forEach(([p, v]) => setAt(t, p, v)));
  throw Object.assign(new Error(late.code), { code: late.code });
}
export function onValue(r: Ref, cb: (s: { val: () => unknown; exists: () => boolean }) => void) {
  let last = '';
  const fire = () => {
    // The stand-in is always connected.
    const raw = r.path === '.info/connected' ? true : r.path === '.info/serverTimeOffset' ? serverSkew() : getAt(peek<Record<string, unknown>>('mockrtdb', {}), r.path) ?? null;
    const v = r.limit && raw && typeof raw === 'object' ? Object.fromEntries(Object.entries(raw).slice(-r.limit)) : raw;
    const j = JSON.stringify(v);
    if (j === last) return;
    last = j;
    cb({ val: () => (v === null ? null : JSON.parse(j)), exists: () => v !== null });
  };
  // What it hears of first has made a trip; it hears of changes after that as they come.
  if (!lag()) { setTimeout(fire, 0); return subscribe(fire, 'mockrtdb', 'rtdb:' + r.path); }
  let off = false, stop = () => {};
  void trip(r.path).then(() => { if (!off) { fire(); stop = subscribe(fire, 'mockrtdb', 'rtdb:' + r.path); } });
  return () => { off = true; stop(); };
}
export async function set(r: Ref, v: unknown) {
  await slowly(await beforeWrite(r.path), [r.path], (t) => setAt(t, r.path, v));
}
export async function update(r: Ref, v: Record<string, unknown>) {
  const at = Object.keys(v).map((k) => r.path + '/' + k);
  await slowly(await beforeWrite(at[0] ?? r.path), at, (t) => { for (const [k, x] of Object.entries(v)) setAt(t, r.path + '/' + k, x); });
}
export async function remove(r: Ref) {
  return set(r, null);
}
export const onDisconnect = () => ({ set: async () => {}, remove: async () => {}, update: async () => {}, cancel: async () => {} });
export const serverTimestamp = () => serverTime();
// 'mockrtdb-lag' in the tab: how long a trip to this database takes, in ms, as 'mockfs-lag' for the other one.
const lag = () => Number(sessionStorage.getItem('mockrtdb-lag') || 0);
async function trip(path: string) {
  if (!lag()) return;
  ((globalThis as { __trips?: { op: string; path: string; at: number }[] }).__trips ??= []).push({ op: 'rtdb', path, at: Math.round(performance.now()) });
  await new Promise((r) => setTimeout(r, lag()));
}
export async function get(r: Ref) {
  await trip(r.path);
  const v = getAt(tree(), r.path) ?? null;
  return { val: () => (v === null ? null : JSON.parse(JSON.stringify(v))), exists: () => v !== null };
}

// Lists: push keys, child events and transactions, for the shared documents.
let pushN = 0;
export function push(r: Ref, v?: unknown) {
  const key = Date.now().toString(36) + (pushN++).toString(36).padStart(4, '0') + Math.random().toString(36).slice(2, 6);
  const child = { path: r.path + '/' + key, key };
  if (v !== undefined) void set(child, v);
  return child;
}
type Snap = { key: string | null; val: () => unknown; exists: () => boolean };
function childWatch(r: Ref, kind: 'added' | 'changed' | 'removed', cb: (s: Snap) => void) {
  let last: Record<string, string> = {};
  let first = true;
  const fire = () => {
    const v = (getAt(peek<Record<string, unknown>>('mockrtdb', {}), r.path) ?? {}) as Record<string, unknown>;
    const now: Record<string, string> = {};
    for (const [k, x] of Object.entries(v)) now[k] = JSON.stringify(x);
    for (const k of Object.keys(now).sort()) {
      const snap = { key: k, val: () => JSON.parse(now[k]), exists: () => true };
      if (kind === 'added' && !(k in last)) cb(snap);
      if (kind === 'changed' && !first && k in last && last[k] !== now[k]) cb(snap);
    }
    if (kind === 'removed') for (const k of Object.keys(last)) if (!(k in now)) cb({ key: k, val: () => JSON.parse(last[k]), exists: () => false });
    last = now;
    first = false;
  };
  setTimeout(fire, 0);
  return subscribe(fire, 'mockrtdb', 'rtdb:' + r.path);
}
export const onChildAdded = (r: Ref, cb: (s: Snap) => void) => childWatch(r, 'added', cb);
export const onChildChanged = (r: Ref, cb: (s: Snap) => void) => childWatch(r, 'changed', cb);
export const onChildRemoved = (r: Ref, cb: (s: Snap) => void) => childWatch(r, 'removed', cb);
/** As the real one: when someone else's change comes in at the same moment, the function works out the new
 *  value again from theirs, so both are kept. */
export async function runTransaction(r: Ref, f: (cur: unknown) => unknown) {
  const now = (t: Record<string, unknown>) => { const v = getAt(t, r.path) ?? null; return v === null ? null : JSON.parse(JSON.stringify(v)) as unknown; };
  const cur = now(tree()), first = f(cur);
  if (first === undefined) return { committed: false, snapshot: { val: () => cur } };
  await beforeWrite(r.path);
  let made = false;
  mutate('mockrtdb', (t) => {
    const next = made || JSON.stringify(now(t)) !== JSON.stringify(cur) ? f(now(t)) : first;
    made = true;
    if (next !== undefined) setAt(t, r.path, next);
  });
  return { committed: true, snapshot: { val: () => first } };
}
export type DatabaseReference = Ref;
