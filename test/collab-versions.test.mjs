// Earlier versions of a Collab document: a long tab is kept packed small, older versions still open, and putting one
// back in a tab leaves the other tabs alone. Also: what is kept on the device when two tabs of the browser are offline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const stub = { name: 'stub', setup(b) {
  b.onResolve({ filter: /(^\.|lib)\/firebase$|^firebase\/(database|functions)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ loader: 'js', contents: `
    const s = globalThis.__db, at = (p) => ({ p });
    export const rtdb = {}, db = {}, auth = {}, app = {};
    export const ref = (_, p) => at(p), child = (r, p) => at(r.p + '/' + p), serverTimestamp = () => 1, query = (r) => r, limitToLast = () => 0, orderByChild = () => 0, startAt = () => 0, orderByKey = () => 0, startAfter = () => 0;
    const snap = (v) => ({ val: () => v ?? null, exists: () => v != null, forEach: (f) => Object.entries(v ?? {}).forEach(([k, x]) => f({ key: k, val: () => x })) });
    export const get = async (r) => (s.reads.push(r.p), snap(s.read(r.p)));
    export const push = (r, v) => { const x = at(r.p + '/k' + ++s.n); x.key = 'k' + s.n; return v === undefined ? x : Object.assign(set(x, v).then(() => x), x); };
    export const set = async (r, v) => { if (s.offline) await new Promise(() => {}); s.write(r.p, v); };
    export const update = async (r, v) => { for (const [k, x] of Object.entries(v)) s.write(r.p + '/' + k, x); };
    export const remove = async (r) => s.write(r.p, null);
    export const functions = {}, getFunctions = () => ({}), httpsCallable = () => async () => ({ data: { status: 'ok' } });
    export const runTransaction = async () => ({ committed: true });
    export const onValue = () => () => {}, onChildAdded = () => () => {}, onChildChanged = () => () => {}, onChildRemoved = () => () => {}, onDisconnect = () => ({ remove: async () => {}, set: async () => {} });
  ` }));
} };
const make = async (from, out) => { await build({ entryPoints: [from], bundle: true, outfile: `node_modules/.cache/${out}`, format: 'esm', platform: 'node', external: ['react', 'yjs', 'y-protocols', 'y-prosemirror', 'fflate', '@tiptap/*'], plugins: [stub], logLevel: 'silent' }); return import(new URL(`../node_modules/.cache/${out}`, import.meta.url)); };
const store = new Map();
globalThis.localStorage = new Proxy({}, { get: (_, k) => ({ getItem: (x) => store.get(x) ?? null, setItem: (x, v) => void store.set(x, String(v)), removeItem: (x) => void store.delete(x) })[k] ?? store.get(k), ownKeys: () => [...store.keys()], getOwnPropertyDescriptor: (_, k) => (store.has(k) ? { value: store.get(k), enumerable: true, configurable: true } : undefined) });
globalThis.window = Object.assign(new EventTarget(), { setTimeout, clearTimeout, setInterval, clearInterval, location: { href: '' } });
const data = new Map();
globalThis.__db = { n: 0, offline: false, reads: [], write: (p, v) => (v === null ? data.delete(p) : data.set(p, v)), read: (p) => { if (data.has(p)) return data.get(p); const under = [...data].filter(([k]) => k.startsWith(p + '/')); return under.length ? Object.fromEntries(under.map(([k, v]) => [k.slice(p.length + 1), v])) : null; } };
const V = await make('src/collab/versions.ts', 'collab-versions-test.mjs'), P = await make('src/collab/provider.ts', 'collab-provider-test.mjs');
const Y = await import('yjs');
const { Schema } = await import('@tiptap/pm/model');
const schema = new Schema({ nodes: { doc: { content: 'paragraph+' }, paragraph: { content: 'text*', group: 'block' }, text: {} } });
const text = (...lines) => ({ type: 'doc', content: lines.map((t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })) });

test('a short version is kept as it always was, a long one packed, and both open again', () => {
  const short = JSON.stringify(text('Aims')), long = JSON.stringify(text(...Array.from({ length: 9000 }, (_, i) => `Line ${i} of a long handbook, “with curly quotes” and İ ş ğ 😀.`)));
  assert.equal(V.packVersion(short), short);
  assert.ok(long.length > V.VERSION_MAX);
  const kept = V.packVersion(long);
  assert.ok(kept.length <= V.VERSION_MAX);
  assert.deepEqual(V.readVersion(kept), JSON.parse(long));
  assert.deepEqual(V.readVersion(short), text('Aims'));
});
test('when there is no room for it even packed, that is said, not hidden', () => {
  let s = ''; let n = 7; while (s.length < 1_600_000) { n = (n * 48271) % 2147483647; s += n.toString(36); }
  assert.equal(V.packVersion(JSON.stringify(text(s))), null);
});
test('putting a version back in one tab leaves the others', () => {
  const doc = new Y.Doc();
  V.putTabText(doc, 'default', schema, text('First')); V.putTabText(doc, 'b', schema, text('Second'));
  V.putTabText(doc, 'default', schema, text('Older', 'first'));
  assert.deepEqual(V.tabText(doc, 'default').content.map((p) => p.content[0].text), ['Older', 'first']);
  assert.deepEqual(V.tabText(doc, 'b').content.map((p) => p.content[0].text), ['Second']);
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const open = () => { const doc = new Y.Doc(), p = new P.RtdbProvider('doc1', doc, 'teacher1'); return { doc, p, say: (w) => doc.getText('t').insert(0, w) }; };
test('two tabs of the browser writing offline: neither takes the other’s words off the device', async () => {
  __db.offline = true;
  const a = open(), b = open();
  await wait(50);
  a.say('ALPHA '); b.say('BETA ');
  await wait(1500);
  a.say('MORE ');
  await wait(1500);
  // Both are closed without having saved.
  __db.offline = false;
  const kept = () => { const d = new Y.Doc(); for (const [k, v] of store) if (k.startsWith('ll.collabDraft')) Y.applyUpdate(d, P.unb64(v)); return d.getText('t').toString(); };
  for (const w of ['ALPHA', 'BETA', 'MORE']) assert.ok(kept().includes(w), `${w} is on the device`);
  const c = open();
  await wait(2500);
  for (const w of ['ALPHA', 'BETA', 'MORE']) assert.ok(c.doc.getText('t').toString().includes(w), `${w} is back in the document`);
  const saved = new Y.Doc(); for (const [k, v] of data) if (k.includes('/u/')) Y.applyUpdate(saved, P.unb64(v.u));
  for (const w of ['ALPHA', 'BETA', 'MORE']) assert.ok(saved.getText('t').toString().includes(w), `${w} is saved`);
  assert.equal([...store.keys()].filter((k) => k.startsWith('ll.collabDraft')).length, 0, 'nothing is left on the device once it is saved');
  process.exitCode = process.exitCode ?? 0;
});
test('a snapshot made while a document opens can’t hide the changes folded into it', async () => {
  // Both are asked for at once; the snapshot’s time is read after the changes have come, and a newer snapshot is put in as well.
  const words = (w) => { const d = new Y.Doc(), t = new Y.XmlText(); t.insert(0, w); const e = new Y.XmlElement('paragraph'); e.insert(0, [t]); d.getXmlFragment('default').insert(0, [e]); return P.b64(Y.encodeStateAsUpdate(d)); };
  const at = 'collab/folded/', was = __db.read; data.set(at + 'snap/s', words('Old words')); data.set(at + 'snap/at', 1); data.set(at + 'u/k1', { u: words('Just typed'), by: 'ben' });
  // The moment the changes are read, they have been folded away into a new snapshot.
  __db.read = (p) => { if (p === 'collab/folded/u') { data.delete(at + 'u/k1'); data.set(at + 'snap/s', words('Just typed')); data.set(at + 'snap/at', 2); } return was(p); };
  __db.reads.length = 0; const doc = new Y.Doc(), p = new P.RtdbProvider('folded', doc, 'ana', false); await wait(200); __db.read = was;
  const u = __db.reads.indexOf('collab/folded/u'), time = __db.reads.indexOf('collab/folded/snap/at'); assert.ok(u >= 0 && u < time, 'its time is read after the changes');
  assert.match(doc.getXmlFragment('default').toString(), /Just typed/); p.destroy();
});
// Whatever happened above, the file ends: what a document keeps going would hold it open.
test.after(() => { setTimeout(() => process.exit(process.exitCode ?? 0), 300).unref(); });

test('a text about to change is kept first, once, and never an empty one', () => {
  const words = (t) => JSON.stringify({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] }), now = 10_000_000, old = { content: words('Yesterday'), at: now - 86_400_000 };
  assert.equal(V.keepFirst(words('Yesterday and a little more'), old, false, now), true, 'what was written after the last version');
  assert.equal(V.keepFirst(words('Yesterday'), old, false, now), false, 'the list has it already');
  assert.equal(V.keepFirst(words('First'), undefined, false, now), true, 'no version yet');
  const long = words('word '.repeat(60_000)); assert.equal(V.sameText(V.packVersion(long), long), true, 'a long one is packed, and still the same');
  for (const empty of [{ type: 'doc' }, { type: 'doc', content: [] }, { type: 'doc', content: [{ type: 'paragraph' }] }]) assert.equal(V.keepFirst(JSON.stringify(empty), undefined, false, now), false);
  // Thirty people who open one document at once don't each fill the list.
  assert.equal(V.keepFirst(words('B'), { content: words('A'), at: now - 60_000 }, true, now), false);
  assert.equal(V.keepFirst(words('B'), { content: words('A'), at: now - 60_000 }, false, now), true, 'somebody on their own loses nothing');
  assert.equal(V.keepFirst(words('B'), { content: words('A'), at: now - 400_000 }, true, now), true);
});
