import { load, mutate, serverTime, subscribe } from './store';

// In-memory (localStorage) Firestore stand-in for screenshots and multi-tab tests.
type Data = Record<string, unknown>;
const KEY = 'mockfs';
const all = () => load<Record<string, Data>>(KEY, {});

export class Timestamp {
  constructor(public seconds: number, public nanoseconds = 0) {}
  static now() { return Timestamp.fromMillis(Date.now()); }
  static fromMillis(ms: number) { return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6); }
  static fromDate(d: Date) { return Timestamp.fromMillis(d.getTime()); }
  toMillis() { return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6); }
  toDate() { return new Date(this.toMillis()); }
  // As in Firebase: read as a number it is seconds since the year 1, never milliseconds, so use toMillis().
  valueOf() { return `${String(this.seconds + 62135596800).padStart(12, '0')}.${String(this.nanoseconds).padStart(9, '0')}`; }
}
const SENT = '__op';
export const serverTimestamp = () => ({ [SENT]: 'ts' });
export const arrayUnion = (...v: unknown[]) => ({ [SENT]: 'union', v });
export const arrayRemove = (...v: unknown[]) => ({ [SENT]: 'remove', v });
export const increment = (n: number) => ({ [SENT]: 'inc', n });
export const deleteField = () => ({ [SENT]: 'del' });

function revive(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(revive);
  if (v && typeof v === 'object') {
    const o = v as Data;
    if ('__ts' in o) return Timestamp.fromMillis(o.__ts as number);
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, revive(x)]));
  }
  return v;
}
function freeze(v: unknown): unknown {
  if (v instanceof Timestamp) return { __ts: v.toMillis() };
  if (v && typeof v === 'object' && (v as Data)[SENT] === 'ts') return { __ts: serverTime() }; // inside a map, as Firestore allows
  if (Array.isArray(v)) return v.map(freeze);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Data).filter(([, x]) => x !== undefined).map(([k, x]) => [k, freeze(x)]));
  return v;
}
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function apply(prev: unknown, v: unknown): unknown {
  if (v && typeof v === 'object' && SENT in (v as Data)) {
    const s = v as Data;
    if (s[SENT] === 'ts') return { __ts: serverTime() };
    if (s[SENT] === 'union') return [...(Array.isArray(prev) ? prev : []), ...(s.v as unknown[]).map(freeze).filter((x) => !(Array.isArray(prev) && prev.some((p) => eq(p, x))))];
    if (s[SENT] === 'remove') return (Array.isArray(prev) ? prev : []).filter((p) => !(s.v as unknown[]).some((x) => eq(freeze(x), p)));
    if (s[SENT] === 'inc') return ((prev as number) ?? 0) + (s.n as number);
  }
  return freeze(v);
}
function mergeInto(target: Data, patch: Data, deep: boolean) {
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (v && typeof v === 'object' && (v as Data)[SENT] === 'del') { delete target[k]; continue; }
    if (deep && v && typeof v === 'object' && !Array.isArray(v) && !(SENT in (v as Data)) && !(v instanceof Timestamp)) {
      const t = (target[k] && typeof target[k] === 'object' && !Array.isArray(target[k]) ? target[k] : {}) as Data;
      target[k] = t;
      mergeInto(t, v as Data, true);
    } else target[k] = apply(target[k], v);
  }
}
function setPath(target: Data, dotted: string, v: unknown) {
  const ks = dotted.split('.');
  let cur = target;
  for (const k of ks.slice(0, -1)) cur = (cur[k] && typeof cur[k] === 'object' ? cur[k] : (cur[k] = {})) as Data;
  const last = ks[ks.length - 1];
  if (v && typeof v === 'object' && (v as Data)[SENT] === 'del') delete cur[last];
  else if (v && typeof v === 'object' && !Array.isArray(v) && !(SENT in (v as Data)) && !(v instanceof Timestamp)) { cur[last] = {}; mergeInto(cur[last] as Data, v as Data, true); }
  else cur[last] = apply(cur[last], v);
}

type DocRef = { type: 'document'; path: string; id: string; parent: CollRef; firestore: unknown };
type CollRef = { type: 'collection'; path: string; id: string };
type Q = { type: 'query'; path: string; cons: Constraint[] };
type Constraint = { kind: 'where'; f: string; op: string; v: unknown } | { kind: 'orderBy'; f: string; dir: 'asc' | 'desc' } | { kind: 'limit'; n: number };
const auto = () => Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 10);
const mkDoc = (path: string): DocRef => ({ type: 'document', path, id: path.split('/').pop()!, parent: mkColl(path.split('/').slice(0, -1).join('/')), firestore: {} });
const mkColl = (path: string): CollRef => ({ type: 'collection', path, id: path.split('/').pop()! });
const base = (x: unknown) => (x && typeof x === 'object' && 'path' in (x as Data) ? (x as { path: string }).path : '');

export function doc(parent: unknown, ...segs: string[]): DocRef {
  const b = base(parent);
  if (!segs.length) return mkDoc(b + '/' + auto());
  return mkDoc([b, ...segs].filter(Boolean).join('/'));
}
export function collection(parent: unknown, ...segs: string[]): CollRef {
  return mkColl([base(parent), ...segs].filter(Boolean).join('/'));
}
export const where = (f: string, op: string, v: unknown): Constraint => ({ kind: 'where', f, op, v });
export const orderBy = (f: string, dir: 'asc' | 'desc' = 'asc'): Constraint => ({ kind: 'orderBy', f, dir });
export const limit = (n: number): Constraint => ({ kind: 'limit', n });
export const query = (c: CollRef | Q, ...cons: Constraint[]): Q => ({ type: 'query', path: c.path, cons: [...('cons' in c ? c.cons : []), ...cons] });

const field = (d: Data, f: string) => f.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Data)[k] : undefined), d);
const cmpVal = (x: unknown) => (x && typeof x === 'object' && '__ts' in (x as Data) ? (x as Data).__ts : x) as number | string;
function match(d: Data, c: Constraint) {
  if (c.kind !== 'where') return true;
  const x = field(d, c.f);
  const v = freeze(c.v);
  switch (c.op) {
    case '==': return eq(x, v);
    case '!=': return x !== undefined && !eq(x, v);
    case 'in': return (v as unknown[]).some((y) => eq(y, x));
    case 'array-contains': return Array.isArray(x) && x.some((y) => eq(y, v));
    case 'array-contains-any': return Array.isArray(x) && x.some((y) => (v as unknown[]).some((z) => eq(y, z)));
    case '<': return cmpVal(x) < cmpVal(v);
    case '<=': return cmpVal(x) <= cmpVal(v);
    case '>': return cmpVal(x) > cmpVal(v);
    case '>=': return cmpVal(x) >= cmpVal(v);
  }
  return true;
}
// As the real database does it: a write made without a connection shows here at once, but its promise waits until the
// connection is back. For a test that sets 'mockfs-queue' in the tab and turns the connection off; 'refuse' then
// turns the new documents down when it is back.
const queued = new Set<string>();
const queues = () => !navigator.onLine && !!sessionStorage.getItem('mockfs-queue');
async function sent(paths: string[], made: string[]) {
  if (!paths.some((p) => queued.has(p))) return;
  await new Promise((r) => window.addEventListener('online', r, { once: true }));
  await new Promise((r) => setTimeout(r, 50));
  const refuse = sessionStorage.getItem('mockfs-queue') === 'refuse';
  paths.forEach((p) => queued.delete(p));
  mutate(KEY, (s) => { if (refuse) made.forEach((p) => delete s[p]); });
  if (refuse) throw Object.assign(new Error('permission-denied'), { code: 'permission-denied' });
}
// Somebody who has agreed to AI, as most people have; `mockAiAsk` in localStorage starts them without an answer.
const kept = (path: string): Data | undefined => all()[path] ?? (path.startsWith('aiAgreements/') && globalThis.localStorage?.getItem('mockAiAsk') !== 'on' ? { answer: 'yes', v: 1 } : undefined);
const snapDoc = (path: string, d?: Data) => ({
  id: path.split('/').pop()!,
  ref: mkDoc(path),
  exists: () => !!d,
  data: () => (d ? (revive(JSON.parse(JSON.stringify(d))) as Data) : undefined),
  get: (f: string) => (d ? revive(field(d, f)) : undefined),
  metadata: { hasPendingWrites: queued.has(path), fromCache: false },
});
function runQuery(q: Q | CollRef) {
  const store = all();
  const depth = q.path.split('/').length + 1;
  let docs = Object.entries(store).filter(([p]) => p.startsWith(q.path + '/') && p.split('/').length === depth);
  const cons = 'cons' in q ? q.cons : [];
  for (const c of cons) docs = docs.filter(([, d]) => match(d, c));
  for (const c of [...cons].reverse()) if (c.kind === 'orderBy') docs.sort(([, a], [, b]) => { const x = cmpVal(field(a, c.f)); const y = cmpVal(field(b, c.f)); return (x > y ? 1 : x < y ? -1 : 0) * (c.dir === 'desc' ? -1 : 1); });
  const lim = cons.find((c) => c.kind === 'limit') as { n: number } | undefined;
  if (lim) docs = docs.slice(0, lim.n);
  const list = docs.map(([p, d]) => snapDoc(p, d));
  return { docs: list, empty: !list.length, size: list.length, forEach: (f: (d: unknown) => void) => list.forEach(f), metadata: { hasPendingWrites: false, fromCache: false }, docChanges: () => [] };
}

// A slow connection, for measuring (test/save-times.mjs): sessionStorage['mockfs-net'] = {"kbps":2000,"rtt":200}. Everything sent shares
// one line of that width, and every answer takes a round trip. A sound's pieces are weighed and not stored: this browser has no room for them.
let lineFree = 0;
export const netLog: { path: string; bytes: number; at: number }[] = [];
async function overNet(path: string, d?: Data): Promise<Data | undefined> {
  const net = globalThis.sessionStorage?.getItem('mockfs-net');
  if (!net) return d;
  const { kbps, rtt } = JSON.parse(net) as { kbps: number; rtt: number }, bytes = d ? JSON.stringify(d).length : 200, now = performance.now();
  lineFree = Math.max(now, lineFree) + (bytes * 8) / kbps;
  await new Promise((r) => setTimeout(r, lineFree + rtt - now));
  netLog.push({ path, bytes, at: performance.now() });
  return d && typeof d.data === 'string' && d.data.length > 1000 ? { ...d, data: '' } : d;
}

// Explicit, per-tab faults used only by the isolated browser test backend.
// 'mockfs-lag' in the tab: how long a trip to the database takes, in ms. Every trip is then counted in __trips. As with the
// real one, a document this tab has written outside a transaction is on the device already.
const near = new Set<string>(), lag = () => Number(sessionStorage.getItem('mockfs-lag') || 0);
async function trip(op: string, path: string) {
  if (!lag()) return;
  ((globalThis as { __trips?: { op: string; path: string; at: number }[] }).__trips ??= []).push({ op, path, at: Math.round(performance.now()) });
  await new Promise((r) => setTimeout(r, lag()));
}
async function beforeOperation(op: string, path: string, far = true, server = false) {
  if (far) await trip(op, path);
  const faults = JSON.parse(sessionStorage.getItem('mockfs-faults') || '[]') as { op: string; path: string; count: number; delay?: number; code?: string; hold?: boolean; /** Only for a page, as the rules are: our own server still reads it (quiz-admin.ts). */ rules?: boolean }[];
  const fault = faults.find((f) => f.op === op && !(f.rules && server) && path.startsWith(f.path) && f.count > 0);
  if (!fault) return;
  fault.count--;
  sessionStorage.setItem('mockfs-faults', JSON.stringify(faults));
  // Held until the test lets it go: 'mockfs-held' is there while it waits, and the test takes it away.
  if (fault.hold) { sessionStorage.setItem('mockfs-held', path); while (sessionStorage.getItem('mockfs-held')) await new Promise((r) => setTimeout(r, 20)); }
  if (fault.delay) await new Promise((r) => setTimeout(r, fault.delay));
  if (fault.code) throw Object.assign(new Error(fault.code), { code: fault.code });
}
export async function getDoc(r: DocRef, server = false) { await beforeOperation('get', r.path, true, server); await overNet(r.path); return snapDoc(r.path, kept(r.path)); }
export async function getDocs(q: Q | CollRef, server = false) { await beforeOperation('query', q.path, true, server); await overNet(q.path); return runQuery(q); }
export const getCountFromServer = async (q: Q | CollRef) => { const count = (await getDocs(q)).size; return { data: () => ({ count }) }; };
export const getDocFromServer = (r: DocRef) => getDoc(r);
// Nothing of a list is on this device yet, as on a teacher's first day.
export const getDocsFromCache = async (_q: Q | CollRef) => ({ docs: [] as ReturnType<typeof snapDoc>[], empty: true, size: 0 });
// 'mockfs-device' in the tab: this device has been here before and has a copy of everything, as the real database keeps one.
// A listener then tells what it has at once, and again after its trip only when that differs (or when metadata is asked for).
const onDevice = () => !!sessionStorage.getItem('mockfs-device');
export const getDocFromCache = async (r: DocRef) => {
  if (r.path.startsWith('users/') && !onDevice()) throw Object.assign(new Error('Failed to get document from cache.'), { code: 'unavailable' });
  return snapDoc(r.path, all()[r.path]);
};
// As the real one: a second listener to the same thing shares the first one's trip, and what has come already it hears at once.
const shared = new Map<string, { n: number; trip: Promise<void> }>();
export function onSnapshot(target: DocRef | Q | CollRef, ...args: unknown[]) {
  const fns = args.filter((a) => typeof a === 'function') as ((s: unknown) => void)[];
  const next = fns[0];
  const onError = fns[1];
  // What a page listens to, for tests of what a large class costs.
  ((globalThis as { __listens?: string[] }).__listens ??= []).push(target.path);
  let last = '';
  let ready = false;
  let active = true;
  const wantsAll = args.some((a) => !!a && typeof a === 'object' && !!(a as { includeMetadataChanges?: boolean }).includeMetadataChanges);
  if (onDevice()) setTimeout(() => {
    if (!active || ready) return;
    const s = target.type === 'document' ? snapDoc(target.path, kept(target.path)) : runQuery(target);
    if (target.type === 'document' ? !(s as ReturnType<typeof snapDoc>).exists() : (s as ReturnType<typeof runQuery>).empty) return;
    if (!wantsAll) last = keyOf(s);
    next({ ...s, metadata: { ...s.metadata, fromCache: true } });
  }, 0);
  const keyOf = (s: unknown) => target.type === 'document' ? JSON.stringify(kept(target.path) ?? null) : JSON.stringify((s as ReturnType<typeof runQuery>).docs.map((d) => [d.id, d.data(), d.metadata.hasPendingWrites]));
  const fire = () => {
    if (!ready || !active) return;
    const s = target.type === 'document' ? snapDoc(target.path, kept(target.path)) : runQuery(target);
    const key = keyOf(s);
    if (key === last) return;
    last = key;
    next(s);
  };
  const same = target.type + target.path + JSON.stringify('cons' in target ? freeze(target.cons) : ''), line = lag() ? shared.get(same) ?? { n: 0, trip: trip('listen', target.path) } : null;
  if (line) { line.n++; shared.set(same, line); if (target.type === 'document' && near.has(target.path)) line.trip = Promise.resolve(); }
  setTimeout(() => { if (!active) return; void (line?.trip ?? Promise.resolve()).then(() => beforeOperation(target.type === 'collection' && target.path === 'orgs' ? 'listen-orgs-all' : 'listen', target.path, false))
    .then(() => {
      // The rules let a learner look only at an exam of their own that has started, and a refused listener never tells again.
      if (target.type === 'document' && /\/examRuns\//.test(target.path) && !all()[target.path]) throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
      // Nor does somebody who can only view a file read its comments.
      const file = target.type !== 'document' && /^(sharedDocs\/[^/]+)\/comments$/.exec(target.path)?.[1], f = file ? (all()[file] as { owner?: string; members?: Record<string, { role: string }> } | undefined) : undefined, me = sessionStorage.getItem('mockuid') ?? '';
      if (f && f.owner !== me && f.members?.[me]?.role === 'view') throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
      ready = true; fire();
    })
    .catch((error) => { if (active) onError?.(error); }); }, 0);
  const unsubscribe = subscribe(fire, KEY, target.path + ('cons' in target ? ' ' + JSON.stringify(freeze(target.cons)) : ''));
  return () => { if (active && line && !--line.n) shared.delete(same); active = false; unsubscribe(); };
}

function write(ops: ((s: Record<string, Data>) => void)[]) {
  const keys = (s: Record<string, Data>) => Object.keys(s).filter((k) => k.endsWith('/private/key'));
  const classesOf = (s: Record<string, Data>) => new Map(Object.keys(s).filter((k) => /^classes\/[^/]+$/.test(k)).map((k) => [k, { said: [s[k].status, s[k].name, JSON.stringify([s[k].messaging ?? null])].join(), teachers: [String(s[k].teacherId ?? ''), ...Object.keys((s[k].coTeachers as Data) ?? {})] }]));
  const asked = (s: Record<string, Data>) => Object.keys(s).filter((k) => /^classes\/[^/]+\/(surveyResponses|items)\/[^/]+$/.test(k));
  let told: [string, Data, boolean][] = [];
  let changed: string[] = [], spoken: string[] = [], shut: [string, string[]][] = [];
  mutate(KEY, (s) => {
    const all = s as Record<string, Data>, before = new Map(keys(all).map((k) => [k, JSON.stringify(all[k])]));
    const was = classesOf(all), had = new Map(asked(all).map((k) => [k, all[k]]));
    ops.forEach((o) => o(all));
    const now = classesOf(all);
    shut = [...was].filter(([k, v]) => JSON.stringify(now.get(k)) !== JSON.stringify(v)).map(([k, v]) => [k.slice(8), v.teachers]);
    told = [...asked(all).filter((k) => k.includes('/surveyResponses/') && JSON.stringify(had.get(k)) !== JSON.stringify(all[k])).map((k): [string, Data, boolean] => [k, all[k], false]), ...[...had].filter(([k]) => k.includes('/items/') && !all[k]).map(([k, v]): [string, Data, boolean] => [k, v, true])];
    changed = keys(all).filter((k) => JSON.stringify(all[k]) !== before.get(k));
    // A voice note nobody has written down yet (voice.ts).
    spoken = Object.keys(all).filter((k) => /^chats\/[^/]+\/msgs\//.test(k) && all[k].voice && !all[k.replace('/msgs/', '/voice/')]);
  });
  // The server hears that a quick question was answered, or that something beside the lessons was deleted.
  const beside = '/test/mock/beside.ts';
  if (told.length) void import(/* @vite-ignore */ beside).then((m) => told.forEach(([k, d, gone]) => (gone ? m.itemGone(k, d) : m.answered(k, d))), () => {});
  const voice = '/test/mock/voice.ts';
  if (spoken.length) void import(/* @vite-ignore */ voice).then((m) => spoken.forEach(m.noteSent), () => {});
  // The server hears that a class was archived, deleted, restored or renamed (functions/messaging/class-chat.js).
  const classes = '/test/mock/class-shut.ts';
  if (shut.length) void import(/* @vite-ignore */ classes).then((m) => shut.forEach(([id, teachers]) => m.classChanged(id, teachers)), () => {});
  // The server hears that an answer key has changed (functions/learning/remark.js).
  const remark = '/test/mock/remark.ts'; // by address, so that unit tests that bundle this file leave the server's code out
  if (changed.length) void import(/* @vite-ignore */ remark).then((m) => changed.forEach(m.keyWritten), () => {});
}
/** The real database turns down the whole save when any part of it is undefined. Checked for learners' answers. */
const refuseUndefined = (v: unknown, at: string): void => {
  if (v === undefined) throw Object.assign(new Error(`Function setDoc() called with invalid data. Unsupported field value: undefined (${at})`), { code: 'invalid-argument' });
  if (Array.isArray(v)) v.forEach((x, i) => refuseUndefined(x, `${at}.${i}`));
  else if (v && Object.getPrototypeOf(v) === Object.prototype) for (const [k, x] of Object.entries(v)) refuseUndefined(x, `${at}.${k}`);
};
type SetOptions = { merge?: boolean; mergeFields?: (string | FieldPath)[] };
const setOp = (r: DocRef, d: Data, opt?: SetOptions) => (s: Record<string, Data>) => {
  if (r.path.includes('/answers/')) refuseUndefined(d, '');
  if (opt?.mergeFields) {
    const t = JSON.parse(JSON.stringify(s[r.path] ?? {})) as Data;
    for (const f of opt.mergeFields) {
      const parts = typeof f === 'string' ? f.split('.') : f.parts, last = parts[parts.length - 1];
      let to = t, from: unknown = d;
      for (const k of parts.slice(0, -1)) { to = (to[k] && typeof to[k] === 'object' ? to[k] : (to[k] = {})) as Data; from = (from as Data)?.[k]; }
      const v = (from as Data)?.[last];
      if (v === undefined) throw new Error(`Field '${parts.join('.')}' is specified in your field mask but missing from your input data.`);
      delete to[last];
      mergeInto(to, { [last]: v }, false);
    }
    s[r.path] = t;
    return;
  }
  const t: Data = opt?.merge ? { ...(s[r.path] ?? {}) } : {};
  mergeInto(t, d, !!opt?.merge);
  s[r.path] = t;
};
const updOp = (r: DocRef, d: Data) => (s: Record<string, Data>) => {
  if (!s[r.path]) throw Object.assign(new Error('No document to update: ' + r.path), { code: 'not-found' });
  const t = { ...s[r.path] };
  for (const [k, v] of Object.entries(d)) setPath(t, k, v);
  s[r.path] = t;
};
const delOp = (r: DocRef) => (s: Record<string, Data>) => void delete s[r.path];
export async function setDoc(r: DocRef, d: Data, opt?: SetOptions) { await beforeOperation('set', r.path); d = (await overNet(r.path, d))!; if (queues()) queued.add(r.path); write([setOp(r, d, opt)]); await sent([r.path], [r.path]); }
export class FieldPath { parts: string[]; constructor(...parts: string[]) { this.parts = parts; } }
export async function updateDoc(r: DocRef, d: Data | FieldPath, value?: unknown) {
  if (d instanceof FieldPath) d = { [d.parts.join('.')]: value };
  await beforeOperation('update', r.path); write([updOp(r, d)]); }
export async function deleteDoc(r: DocRef) { await beforeOperation('delete', r.path); write([delOp(r)]); }
export async function addDoc(c: CollRef, d: Data) { const r = doc(c); await beforeOperation('add', r.path); d = (await overNet(r.path, d))!; write([setOp(r, d)]); return r; }
export function writeBatch() {
  const ops: ((s: Record<string, Data>) => void)[] = [];
  let firstPath = '';
  const paths: string[] = [], made: string[] = [];
  const b = {
    set: (r: DocRef, d: Data, o?: { merge?: boolean }) => (firstPath ||= r.path, paths.push(r.path), made.push(r.path), ops.push(setOp(r, d, o)), b),
    update: (r: DocRef, d: Data) => (firstPath ||= r.path, paths.push(r.path), ops.push(updOp(r, d)), b),
    delete: (r: DocRef) => (firstPath ||= r.path, ops.push(delOp(r)), b),
    commit: async () => { await beforeOperation('batch', firstPath); paths.forEach((p) => near.add(p)); if (queues()) paths.forEach((p) => queued.add(p)); write(ops); await sent(paths, made); },
  };
  return b;
}
export async function runTransaction<T>(_db: unknown, fn: (t: unknown) => Promise<T>) {
  await beforeOperation('transaction', '', false);
  for (let turn = 1; ; turn++) {
    const ops: ((s: Record<string, Data>) => void)[] = [], sets: string[] = [], paths: string[] = [], read = new Map<string, string>();
    const get = async (r: DocRef) => { const s = await getDoc(r); read.set(r.path, JSON.stringify(all()[r.path] ?? null)); return s; };
    const t = { get, set: (r: DocRef, d: Data, o?: SetOptions) => (sets.push(r.path), paths.push(r.path), ops.push(setOp(r, d, o)), t), update: (r: DocRef, d: Data) => (paths.push(r.path), ops.push(updOp(r, d)), t), delete: (r: DocRef) => (paths.push(r.path), ops.push(delOp(r)), t) };
    const out = await fn(t);
    for (const path of sets) await beforeOperation('set', path, false);
    if (paths.length) await beforeOperation('batch', paths[0]);
    // As in the real database: what was read has changed since, so it is done again from the start.
    const stale = () => [...read].some(([path, was]) => JSON.stringify(all()[path] ?? null) !== was);
    if (paths.length && turn < 5 && stale()) continue;
    write(ops);
    if (paths.length) await beforeOperation('answer', paths[0], false); // done, and the connection went before it was said
    return out;
  }
}
export const initializeFirestore = () => ({});
export const getFirestore = () => ({});
export const persistentLocalCache = () => ({});
export const persistentMultipleTabManager = () => ({});
export const memoryLocalCache = () => ({});
export const enableNetwork = async () => {};
export const disableNetwork = async () => {};
export type DocumentData = Data;
export type DocumentReference = DocRef;
/** Everything here is written at once. */
export const waitForPendingWrites = async () => {};
// Work that was being marked again when the last page closed (remark.ts).
if (typeof window !== 'undefined' && /"remarking":\{"/.test(localStorage.getItem('mockfs') ?? '')) { const remark = '/test/mock/remark.ts'; window.setTimeout(() => void import(/* @vite-ignore */ remark).then((m) => m.goOn(), () => {}), 0); }
