import { Timestamp } from 'firebase/firestore';
import { madeUp, numberOf } from '../desk';
import type { Store } from '../store';
import { freeze, revive, type Cond, type Op, type Row } from '../plain';

// The desk's store in the shape the server's rules know a database by, so the very same rules run here
// (functions/communicative, quiz, learning). It reads and writes the store, never the real database.

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 20);
const time = (ms: number) => Timestamp.fromMillis(ms);
/** The server leaves out what is undefined. */
const clean = (v: unknown): unknown => (Array.isArray(v) ? v.map(clean) : v && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(teamOf(v as Row)).filter(([, x]) => x !== undefined).map(([k, x]) => [k, clean(x)])) : v);
/** A team of two is called by their first names. Made-up learners are told apart by their letter: “Learner A and Learner B”. */
const teamOf = (o: Row): Row => {
  if (typeof o.name !== 'string' || !Array.isArray(o.who) || o.who.length !== 2) return o;
  const who = o.who as unknown[], names = o.name.split(' and ');
  return names.length === 2 ? { ...o, name: names.map((n, i) => { const id = /made-[a-h]$/.exec(String(who[i]))?.[0]; return id && n === 'Learner' ? madeUp(numberOf(id)).name : n; }).join(' and ') } : o;
};
const kept = (v: unknown) => freeze(clean(v)) as Row;

export function adminOf(store: Store): { db: Any; rtdb: Any } {
  const snap = (path: string, row: Row | null) => {
    const data = () => (row ? (revive(row, time) as Row) : undefined);
    return { id: path.split('/').pop()!, ref: doc(path), exists: !!row, data, get: (f: string) => f.split('.').reduce<unknown>((o, k) => (o as Row | undefined)?.[k], data()) };
  };
  const found = (rows: [string, Row][]) => { const docs = rows.map(([p, r]) => snap(p, r)); return { docs, size: docs.length, empty: !docs.length, forEach: (f: (d: unknown) => void) => docs.forEach(f) }; };
  const setOp = (p: string, d: Row, o?: { merge?: boolean; mergeFields?: string[] }): Op => ({ k: 'set', p, d: kept(d), ...(o?.merge ? { merge: true } : {}), ...(o?.mergeFields ? { only: o.mergeFields.map((f) => f.split('.')) } : {}) });
  const updateOp = (p: string, d: Row): Op => ({ k: 'update', p, f: Object.entries(kept(d)).map(([k, v]) => [k.split('.'), v]) });
  const doc = (path: string): Any => ({
    path, id: path.split('/').pop(),
    get parent() { return col(path.slice(0, path.lastIndexOf('/'))); },
    collection: (c: string) => col(`${path}/${c}`),
    get: async () => snap(path, await store.load(path)),
    set: (d: Row, o?: { merge?: boolean }) => store.commit([setOp(path, d, o)]),
    update: (d: Row) => store.commit([updateOp(path, d)]),
    delete: () => store.commit([{ k: 'delete', p: path }]),
    create: async (d: Row) => { if (await store.load(path)) throw Object.assign(new Error('Already exists'), { code: 6 }); return store.commit([setOp(path, d)]); },
  });
  const search = (path: string, conds: Cond[]): Any => ({
    path, isSearch: true,
    where: (f: string, how: string, v: unknown) => search(path, [...conds, { w: [f.split('.'), how, freeze(v)] }]),
    orderBy: (f: string, way: 'asc' | 'desc' = 'asc') => search(path, [...conds, { o: [f.split('.'), way] }]),
    limit: (n: number) => search(path, [...conds, { l: n }]),
    get: async () => { await store.loadList(path, conds); return found(store.list(path, conds)); },
  });
  const col = (path: string): Any => ({ ...search(path, []), get parent() { return path.includes('/') ? doc(path.slice(0, path.lastIndexOf('/'))) : null; }, id: path.split('/').pop(), doc: (id?: string) => doc(`${path}/${id || newId()}`) });
  const batch = () => {
    const ops: Op[] = [];
    const b: Any = {
      set: (r: { path: string }, d: Row, o?: Any) => { ops.push(setOp(r.path, d, o)); return b; },
      create: (r: { path: string }, d: Row) => { ops.push(setOp(r.path, d)); return b; },
      update: (r: { path: string }, d: Row) => { ops.push(updateOp(r.path, d)); return b; },
      delete: (r: { path: string }) => { ops.push({ k: 'delete', p: r.path }); return b; },
      commit: () => store.commit(ops),
    };
    return { b, ops };
  };
  const db = {
    doc, collection: col, batch: () => batch().b,
    getAll: (...refs: Any[]) => Promise.all(refs.map((r) => r.get())),
    runTransaction: async (f: (tx: Any) => Promise<unknown>) => {
      for (let turn = 0; turn < 8; turn++) {
        const { b, ops } = batch(), read: [string, number][] = [];
        const get = async (r: Any) => { const s = await r.get(); if (!r.isSearch) read.push([r.path, store.time(r.path)]); return s; };
        const got = await f({ ...b, get, getAll: (...refs: Any[]) => Promise.all(refs.map(get)) });
        if (await store.commit(ops, read)) return got;
      }
      throw Object.assign(new Error('Try again.'), { code: 'aborted' });
    },
  };
  const at = (path: string): Any => {
    const read = () => { const v = store.treeRead(path); return { val: () => (v === null ? null : (JSON.parse(JSON.stringify(v)) as unknown)), exists: () => v !== null }; };
    return {
      child: (p: string) => at(`${path}/${p}`), get: async () => read(), once: async () => read(),
      set: async (v: unknown) => store.treeWrite([[path, v]]), remove: async () => store.treeWrite([[path, null]]),
      update: async (v: Row) => store.treeWrite(Object.entries(v).map(([k, x]) => [`${path}/${k}`, x])),
      transaction: async (f: (now: unknown) => unknown) => { const v = f(read().val()); if (v !== undefined) store.treeWrite([[path, v]]); return { committed: v !== undefined, snapshot: read() }; },
    };
  };
  return { db, rtdb: { ref: at } };
}
