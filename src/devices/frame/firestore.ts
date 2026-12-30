import { FieldPath, Timestamp } from 'firebase/firestore';
import type { Line } from '../line';
import { freeze, revive, type Cond, type Op, type Row } from '../plain';

// Firestore for a device: the same functions, asked of the desk. Only what src uses is here; anything else is refused.

type Doc = { type: 'document'; id: string; path: string; parent: Col; firestore: object };
type Col = { type: 'collection'; id: string; path: string; parent: Doc | null; firestore: object };
type Query = { type: 'query'; path: string; conds: Cond[]; firestore: object };
type Next = (s: unknown) => void;

const DB = { type: 'firestore' };
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[b % 62]).join('');
const mkDoc = (path: string): Doc => ({ type: 'document', id: path.slice(path.lastIndexOf('/') + 1), path, get parent() { return mkCol(path.slice(0, path.lastIndexOf('/'))); }, firestore: DB });
const mkCol = (path: string): Col => ({ type: 'collection', id: path.slice(path.lastIndexOf('/') + 1), path, get parent() { return path.includes('/') ? mkDoc(path.slice(0, path.lastIndexOf('/'))) : null; }, firestore: DB });
const under = (parent: { path?: string }, rest: string[]) => [parent.path, ...rest].filter(Boolean).join('/').replace(/\/+/g, '/');
const time = (ms: number) => Timestamp.fromMillis(ms);
const parts = (f: unknown): string[] => {
  if (typeof f === 'string') return f.split('.');
  const o = f as { parts?: string[]; _internalPath?: { segments?: string[]; toArray?: () => string[] } };
  return o.parts ?? o._internalPath?.segments ?? o._internalPath?.toArray?.() ?? [];
};
const error = (code: string) => Object.assign(new Error(code === 'permission-denied' ? 'Missing or insufficient permissions.' : code), { code, name: 'FirebaseError' });
const META = { hasPendingWrites: false, fromCache: false };

export function firestoreFor(line: Line) {
  const snap = (path: string, row: Row | null) => {
    const data = () => (row ? (revive(row, time) as Row) : undefined);
    return { id: path.slice(path.lastIndexOf('/') + 1), ref: mkDoc(path), exists: () => !!row, data, get: (f: unknown) => parts(f).reduce<unknown>((o, k) => (o as Row | undefined)?.[k], data()), metadata: META };
  };
  const many = (json: string, was = new Map<string, string>()) => {
    const rows = JSON.parse(json) as [string, Row][], docs = rows.map(([p, r]) => snap(p, r));
    const changes = () => [
      ...docs.flatMap((d, i) => { const now = JSON.stringify(rows[i][1]), old = was.get(rows[i][0]); return old === now ? [] : [{ type: old === undefined ? 'added' : 'modified', doc: d, oldIndex: -1, newIndex: i }]; }),
      ...[...was].filter(([p]) => !rows.some(([q]) => q === p)).map(([p, r]) => ({ type: 'removed', doc: snap(p, JSON.parse(r) as Row), oldIndex: 0, newIndex: -1 })),
    ];
    return { docs, empty: !docs.length, size: docs.length, forEach: (f: Next) => docs.forEach(f), metadata: META, docChanges: changes };
  };
  const said = <T,>(p: Promise<T>) => p.catch((e: { code?: string; message?: string }) => { throw Object.assign(error(e.code ?? 'unavailable'), { message: e.message }); });
  const getDoc = async (r: Doc) => snap(r.path, JSON.parse(await said(line.get(r.path))) as Row | null);
  const conds = (q: Query | Col) => ('conds' in q ? q.conds : []);
  const getDocs = async (q: Query | Col) => many(await said(line.list(q.path, JSON.stringify(conds(q)))));

  const setOp = (r: Doc, d: Row, o?: { merge?: boolean; mergeFields?: unknown[] }): Op => ({ k: 'set', p: r.path, d: freeze(d) as Row, ...(o?.merge ? { merge: true } : {}), ...(o?.mergeFields ? { only: o.mergeFields.map(parts) } : {}) });
  const updateOp = (r: Doc, d: unknown, rest: unknown[]): Op => {
    const f: [string[], unknown][] = [];
    if (typeof d === 'string' || d instanceof FieldPath) { const all = [d, ...rest]; for (let i = 0; i < all.length; i += 2) f.push([parts(all[i]), freeze(all[i + 1])]); }
    else for (const [k, v] of Object.entries(d as Row)) f.push([k.split('.'), freeze(v, k)]);
    return { k: 'update', p: r.path, f };
  };
  const commit = (ops: Op[], read: [string, number][] = []) => said(line.commit(JSON.stringify(ops), JSON.stringify(read)));
  /** A batch, and what a transaction writes. */
  const writer = (ops: Op[]) => {
    const w = {
      set: (r: Doc, d: Row, o?: { merge?: boolean }) => { ops.push(setOp(r, d, o)); return w; },
      update: (r: Doc, d: unknown, ...rest: unknown[]) => { ops.push(updateOp(r, d, rest)); return w; },
      delete: (r: Doc) => { ops.push({ k: 'delete', p: r.path }); return w; },
    };
    return w;
  };

  return {
    initializeFirestore: () => DB, persistentLocalCache: () => ({}), persistentMultipleTabManager: () => ({}), memoryLocalCache: () => ({}),
    waitForPendingWrites: async () => {},
    doc: (parent: { path?: string; type?: string }, ...rest: string[]) => mkDoc(parent.type === 'collection' && !rest.length ? `${parent.path}/${newId()}` : under(parent, rest)),
    collection: (parent: { path?: string }, ...rest: string[]) => mkCol(under(parent, rest)),
    query: (q: Query | Col, ...more: Cond[]): Query => ({ type: 'query', path: q.path, conds: [...conds(q), ...more], firestore: DB }),
    where: (f: unknown, how: string, v: unknown): Cond => ({ w: [parts(f), how, freeze(v)] }),
    orderBy: (f: unknown, way: 'asc' | 'desc' = 'asc'): Cond => ({ o: [parts(f), way] }),
    limit: (n: number): Cond => ({ l: n }),
    serverTimestamp: () => ({ __op: 'ts' }), deleteField: () => ({ __op: 'del' }), increment: (n: number) => ({ __op: 'inc', n }),
    arrayUnion: (...v: unknown[]) => ({ __op: 'union', v }), arrayRemove: (...v: unknown[]) => ({ __op: 'remove', v }),
    getDoc, getDocs, getDocFromServer: getDoc, getDocFromCache: getDoc, getDocsFromCache: getDocs,
    getCountFromServer: async (q: Query | Col) => { const count = (await getDocs(q)).size; return { data: () => ({ count }) }; },
    onSnapshot: (target: Doc | Query | Col, ...a: unknown[]) => {
      // With settings first or not, and with functions or one object with them.
      const args = a.filter((x) => typeof x === 'function' || typeof (x as { next?: unknown })?.next === 'function');
      const [next, failed] = (typeof args[0] === 'function' ? args : [(args[0] as { next: Next }).next, (args[0] as { error?: Next }).error]) as [Next, Next | undefined];
      let was = new Map<string, string>();
      return line.watch(target.path, target.type === 'document' ? null : JSON.stringify(conds(target)), (json) => {
        if (target.type === 'document') return next(snap(target.path, JSON.parse(json) as Row | null));
        const s = many(json, was);
        s.docChanges = ((c) => () => c)(s.docChanges());
        was = new Map((JSON.parse(json) as [string, Row][]).map(([p, r]) => [p, JSON.stringify(r)]));
        next(s);
      }, (code) => failed?.(error(code)));
    },
    setDoc: async (r: Doc, d: Row, o?: { merge?: boolean; mergeFields?: unknown[] }) => { await commit([setOp(r, d, o)]); },
    updateDoc: async (r: Doc, d: unknown, ...rest: unknown[]) => { await commit([updateOp(r, d, rest)]); },
    deleteDoc: async (r: Doc) => { await commit([{ k: 'delete', p: r.path }]); },
    addDoc: async (c: Col, d: Row) => { const r = mkDoc(`${c.path}/${newId()}`); await commit([setOp(r, d)]); return r; },
    writeBatch: () => { const ops: Op[] = []; return Object.assign(writer(ops), { commit: async () => { await commit(ops); } }); },
    runTransaction: async <T,>(_db: unknown, f: (tx: unknown) => Promise<T>): Promise<T> => {
      for (let turn = 0; ; turn++) {
        const ops: Op[] = [], read: [string, number][] = [];
        const got = await f(Object.assign(writer(ops), { get: async (r: Doc) => { const s = await getDoc(r); read.push([r.path, line.time(r.path)]); return s; } }));
        if (await commit(ops, read)) return got;
        if (turn === 6) throw error('aborted');
      }
    },
  };
}
