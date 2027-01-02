// The admin SDK's shape over the mock Firestore and Realtime Database, for the quiz service.
import * as fs from './firestore';
import * as rt from './database';

type Data = Record<string, unknown>;
const field = (value: unknown, key: string) => key.split('.').reduce<unknown>((o, k) => (o as Data | undefined)?.[k], value);
const snap = async (path: string) => {
  const s = await fs.getDoc(fs.doc({}, path) as never, true);
  const r = docRef(path);
  return { exists: (s as { exists: () => boolean }).exists(), id: r.id, ref: r, data: () => (s as { data: () => Data | undefined }).data(), get: (key: string) => field((s as { data: () => Data | undefined }).data(), key) };
};
function docRef(path: string): any {
  return {
    path,
    id: path.split('/').pop(),
    get: () => snap(path),
    set: (v: Data, o?: { merge?: boolean; mergeFields?: string[] }) => setDoc(path, v, o),
    update: (v: Data) => fs.updateDoc(fs.doc({}, path) as never, v),
    delete: () => fs.deleteDoc(fs.doc({}, path) as never),
    create: async (v: Data) => {
      if ((await snap(path)).exists) throw Error('Already exists');
      await fs.setDoc(fs.doc({}, path) as never, v);
    },
    collection: (c: string) => colRef(path + '/' + c),
    get parent() { return colRef(path.split('/').slice(0, -1).join('/')); },
    listCollections: async () => [...new Set(Object.keys(JSON.parse(localStorage.getItem('mockfs') ?? '{}')).filter((k) => k.startsWith(path + '/')).map((k) => k.slice(path.length + 1).split('/')[0]))].map((c) => colRef(path + '/' + c)),
  };
}
async function setDoc(path: string, v: Data, o?: { merge?: boolean; mergeFields?: string[] }) {
  const r = fs.doc({}, path) as never;
  if (o?.mergeFields) {
    const patch: Data = {};
    for (const f of o.mergeFields) patch[f] = f.split('.').reduce<unknown>((x, k) => (x as Data)?.[k], v);
    if ((await snap(path)).exists) return fs.updateDoc(r, patch);
    const nested: Data = {};
    for (const [k, x] of Object.entries(patch)) {
      const ks = k.split('.');
      let cur = nested;
      for (const p of ks.slice(0, -1)) cur = (cur[p] ??= {}) as Data;
      cur[ks[ks.length - 1]] = x;
    }
    return fs.setDoc(r, nested);
  }
  return fs.setDoc(r, v, o?.merge ? { merge: true } : undefined);
}
const colRef = (path: string): any => ({
  id: path.split('/').pop(),
  get parent() { return path.includes('/') ? docRef(path.split('/').slice(0, -1).join('/')) : null; },
  doc: (id?: string) => docRef(path + '/' + (id || Math.random().toString(36).slice(2, 12))),
  path,
  add: async (v: Data) => { const r = docRef(path + '/' + Math.random().toString(36).slice(2, 12)); await r.set(v); return r; },
  where: (f: string, op: string, v: unknown) => narrowed(path, [[f, op, v]]),
  orderBy: (f: string, dir?: 'asc' | 'desc') => narrowed(path, [], undefined, [f, dir ?? 'asc']),
  limit: (n: number) => narrowed(path, [], n),
  select: () => colRef(path), // which are there, without what is in them
  get: async () => wrap(await fs.getDocs(fs.collection({}, path) as never, true)),
  // Also those that only have something under them.
  listDocuments: async () => [...new Set(Object.keys(JSON.parse(localStorage.getItem('mockfs') ?? '{}')).filter((k) => k.startsWith(path + '/')).map((k) => k.slice(path.length + 1).split('/')[0]))].map((id) => docRef(path + '/' + id)),
});
const narrowed = (path: string, filters: [string, string, unknown][], most?: number, order?: [string, 'asc' | 'desc']): any => ({
  limit: (n: number) => narrowed(path, filters, n, order),
  orderBy: (f: string, way: 'asc' | 'desc' = 'asc') => narrowed(path, filters, most, [f, way]),
  where: (f: string, op: string, v: unknown) => narrowed(path, [...filters, [f, op, v]], most, order),
  get: async () => wrap(await fs.getDocs(fs.query(fs.collection({}, path) as never, ...([...filters.map(([f, op, v]) => fs.where(f, op, v)), ...(order ? [fs.orderBy(...order)] : []), ...(most ? [fs.limit(most)] : [])] as never[])), true)),
});
const wrap = (s: unknown) => ({ size: (s as { docs: unknown[] }).docs.length, docs: (s as { docs: { id: string; ref: { path: string }; data: () => Data }[] }).docs.map((d) => ({ id: d.id, ref: docRef(d.ref.path), data: () => d.data(), get: (key: string) => field(d.data(), key), exists: true })) });

export const adminDb = {
  getAll: (...refs: {path:string}[]) => Promise.all(refs.map(r=>snap(r.path))),
  doc: docRef,
  collection: colRef,
  // Every collection of this name, wherever it is.
  collectionGroup: (name: string) => ({ where: (f: string, op: '==' | 'array-contains', v: unknown) => ({ get: async () => {
    const docs = await Promise.all(Object.entries(JSON.parse(localStorage.getItem('mockfs') ?? '{}') as Record<string, Data>).filter(([k, d]) => k.split('/').at(-2) === name && k.split('/').length % 2 === 0 && (op === '==' ? field(d, f) === v : (field(d, f) as unknown[] | undefined)?.includes?.(v))).map(([k]) => snap(k)));
    return { docs };
  } }) }),
  recursiveDelete: async (r: { path: string }) => {
    const all = Object.keys(JSON.parse(localStorage.getItem('mockfs') ?? '{}')).filter((k) => k === r.path || k.startsWith(r.path + '/'));
    for (const k of all) await fs.deleteDoc(fs.doc({}, k) as never);
  },
  runTransaction: (fn: (tx: any) => Promise<unknown>) => fs.runTransaction({}, (raw: any) => fn({
    get: (r: { path: string; where?: unknown; id?: string; get?: () => Promise<unknown> }) => (r.where || !r.path ? r.get!() : snap(r.path)), // a document, a collection or a search
    getAll: (...refs: { path: string }[]) => Promise.all(refs.map(r => snap(r.path))),
    delete: (r: { path: string }) => raw.delete(fs.doc({}, r.path)),
    update: (r: { path: string }, v: Data) => raw.update(fs.doc({}, r.path), v),
    set: (r: { path: string }, v: Data, o?: { merge?: boolean }) => raw.set(fs.doc({}, r.path), v, o),
    create: (r: { path: string }, v: Data) => raw.set(fs.doc({}, r.path), v),
  })),
  batch: () => {
    const ops: (() => Promise<unknown>)[] = [];
    return {
      set: (r: { path: string }, v: Data, o?: { merge?: boolean; mergeFields?: string[] }) => ops.push(() => setDoc(r.path, v, o)),
      update: (r: { path: string }, v: Data) => ops.push(() => fs.updateDoc(fs.doc({}, r.path) as never, v)),
      delete: (r: { path: string }) => ops.push(() => fs.deleteDoc(fs.doc({}, r.path) as never)),
      commit: async () => {
        for (const op of ops) await op();
      },
    };
  },
};

const rref = (path: string): any => ({
  child: (c: string) => rref(path + '/' + c),
  get: () => rt.get(rt.ref({}, path)),
  set: async (v: unknown) => {
    if (v && typeof v === 'object' && '__inc' in (v as Data)) {
      const cur = Number((await rt.get(rt.ref({}, path))).val()) || 0;
      return rt.set(rt.ref({}, path), cur + Number((v as Data).__inc));
    }
    return rt.set(rt.ref({}, path), v);
  },
  update: (v: Data) => rt.update(rt.ref({}, path), v),
  remove: () => rt.remove(rt.ref({}, path)),
  transaction: (change: (current: unknown) => unknown) => rt.runTransaction(rt.ref({}, path), change),
});
export const adminRtdb = { ref: rref };
