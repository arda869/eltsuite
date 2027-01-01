// What a Collab document keeps on the device when it can't be saved: the words read back from a change alone, one copy
// for each document and person, and nothing taken away before it is saved or the person is done with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const stub = { name: 'stub', setup(b) {
  b.onResolve({ filter: /(^\.|lib)\/firebase$|^firebase\/(database|functions)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ loader: 'js', contents: `
    const s = globalThis.__db, at = (p) => ({ p }), no = () => Object.assign(Error('PERMISSION_DENIED: Permission denied'), { code: 'PERMISSION_DENIED' });
    export const rtdb = {}, app = {}, ref = (_, p) => at(p), serverTimestamp = () => 1;
    const snap = (v) => ({ val: () => v ?? null });
    const read = (from, p) => { const kids = [...from].filter(([k]) => k.startsWith(p + '/')); return snap(kids.length ? Object.fromEntries(kids.map(([k, v]) => [k.slice(p.length + 1), v])) : from.get(p)); };
    export const get = async (r) => { if (s.closed) throw no(); if (s.slow) { const was = new Map(s.data); await new Promise((f) => setTimeout(f, s.slow)); return read(was, r.p); } return read(s.data, r.p); };
    export const push = (r) => { const key = 'k' + ++s.n; return { p: r.p + '/' + key, key }; };
    export const set = async (r, v) => { if (!r.p.includes('/u/')) return; s.tries++; if (s.atOnce) s.data.set(r.p, v); if (s.wait) await s.wait; if (s.denied || s.closed) { s.data.delete(r.p); throw no(); } s.data.set(r.p, v); };
    export const update = async () => {}, remove = async () => {}, runTransaction = async () => ({ committed: true }), getFunctions = () => ({});
    export const httpsCallable = () => async ({ update }) => ({ data: { status: s.suggest(update) } });
    export const onValue = () => () => {}, onChildAdded = () => () => {}, onChildChanged = () => () => {}, onChildRemoved = () => () => {}, onDisconnect = () => ({ remove: async () => {} });
  ` }));
} };
const store = new Map(), events = new EventTarget(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: (k) => void store.delete(k) };
globalThis.localStorage = new Proxy(storage, { ownKeys: () => [...store.keys()], getOwnPropertyDescriptor: (_, k) => (store.has(k) ? { enumerable: true, configurable: true, value: store.get(k) } : undefined) });
globalThis.window = Object.assign(events, { setTimeout, clearTimeout }); console.error = () => {};
globalThis.__db = { data: new Map(), n: 0, tries: 0, suggest: () => 'ok' };
const out = await build({ stdin: { contents: "export * from './src/collab/refused.ts'; export * from './src/collab/provider.ts'; export * as Y from 'yjs';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stub], logLevel: 'error', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(process.cwd() + '/x.js');" } });
const K = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64')), { Y } = K;
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), s = globalThis.__db;
const fresh = () => { store.clear(); s.data.clear(); Object.assign(s, { denied: false, closed: false, wait: null, tries: 0, suggest: () => 'ok' }); };
const para = (doc, words) => { const p = new Y.XmlElement('paragraph'), t = new Y.XmlText(); if (words) t.insert(0, words); p.insert(0, [t]); doc.getXmlFragment('default').push([p]); return t; };
const open = async (key = 'd', suggests = false) => { const doc = new Y.Doc(), p = new K.RtdbProvider(key, doc, 'ana', true, !suggests, suggests); await wait(20); return { doc, p }; };
const copies = () => [...store.keys()].filter((k) => k.startsWith('ll.collabDraft'));
const line = (doc) => doc.getXmlFragment('default').toArray().map((p) => p.get(0).toString());

test('the words in a change, without the document', () => {
  const doc = new Y.Doc(), a = para(doc, 'We leave at nine.'), before = Y.encodeStateVector(doc);
  a.insert(8, ' early'); a.insert(14, ' please'); a.delete(15, 1); a.format(8, 6, { bold: true }); a.insert(14, ' on time');
  const b = para(doc, ''); for (const c of 'Bring hats') b.insert(b.length, c, { bold: true }); b.insert(0, 'Please. ');
  const u = Y.encodeStateAsUpdate(doc, before), words = K.wordsLeft(u).split('\n');
  assert.deepEqual(words, [' early on time lease', 'Please. Bring hats']);
  assert.equal(K.changesText(u), true); assert.equal(K.isIn(doc, u), true);
  const was = new Y.Doc(); para(was, 'x'); assert.equal(K.isIn(was, u), false);
});
test('who is writing is not a change to the text, and a deletion is', () => {
  const doc = new Y.Doc(); new Y.PermanentUserData(doc).setUserMapping(doc, doc.clientID, 'ana');
  assert.equal(K.changesText(Y.encodeStateAsUpdate(doc)), false);
  const t = para(doc, 'Some words'), v = Y.encodeStateVector(doc); t.delete(0, 4);
  assert.equal(K.wordsLeft(Y.encodeStateAsUpdate(doc, v)), ''); assert.equal(K.changesText(Y.encodeStateAsUpdate(doc, v)), true);
});
test('closed again and again without saving: one copy, with everything in it', async () => {
  fresh(); s.wait = new Promise(() => {});
  for (const w of ['One', 'Two', 'Three']) { const { doc, p } = await open(); para(doc, w); await wait(150); p.destroy(); assert.equal(copies().length, 1, w); }
  assert.deepEqual(K.wordsLeft(K.unb64(K.draftsOf('d', 'ana')[0].text)).split('\n'), ['One', 'Two', 'Three']);
  s.wait = null; const { doc, p } = await open(); await wait(150);
  assert.deepEqual(line(doc), ['One', 'Two', 'Three']); assert.equal(copies().length, 0); assert.equal(p.saveStatus, 'saved'); p.destroy();
});
test('left on the device and sent before the text has come: the page has it too', async () => {
  fresh(); s.wait = new Promise(() => {}); const a = await open(); para(a.doc, 'Offline words'); await wait(150); a.p.destroy(); s.wait = null;
  s.slow = 400; const b = await open(); para(b.doc, 'And more'); await wait(1200); s.slow = 0;
  assert.ok(line(b.doc).includes('Offline words')); assert.equal(copies().length, 0); b.p.destroy();
});
test('a page that has closed doesn’t put back what the next one has taken over', async () => {
  fresh(); let no; s.wait = new Promise((_, r) => { no = r; });
  const a = await open(); para(a.doc, 'Mine'); await wait(150); a.p.destroy();
  s.wait = null; const b = await open(); await wait(150); assert.equal(copies().length, 0);
  no(Error('gone')); await wait(50); assert.equal(copies().length, 0); b.p.destroy();
});
test('typed as the page closes, while an earlier change is on its way: both are saved', async () => {
  fresh(); let go; s.wait = new Promise((r) => { go = r; });
  const { doc, p } = await open(), t = para(doc, 'One'); await wait(150); t.insert(3, ' two'); p.destroy(); s.wait = null; go(); await wait(100);
  assert.equal(copies().length, 0); const now = new Y.Doc(); Y.applyUpdate(now, await K.readState('d')); assert.deepEqual(line(now), ['One two']);
});
test('a change the database shows before it has answered isn’t in the text until it is taken', async () => {
  for (const denied of [true, false]) {
    fresh(); s.atOnce = true; let go; s.wait = new Promise((r) => { go = r; });
    const a = await open(); para(a.doc, 'Not yet'); await wait(150); a.p.destroy();
    const doc = new Y.Doc(), look = new K.RtdbProvider('d', doc, 'ana', false); await wait(50); assert.deepEqual(line(doc), []);
    s.denied = denied; go(); await wait(50); assert.deepEqual(line(doc), denied ? [] : ['Not yet']); assert.equal(copies().length, denied ? 1 : 0); look.destroy(); s.atOnce = false;
  }
});
test('refused: kept until they are done with it, and a copy written since stays', async () => {
  fresh(); s.denied = true; const { doc, p } = await open(), t = para(doc, 'Hello'); await wait(150); assert.equal(p.saveStatus, 'error'); p.destroy(); await wait(50);
  const shown = K.draftsOf('d', 'ana'); assert.equal(shown.length, 1);
  store.set(shown[0].at, 'AAA='); K.forgetDrafts(shown); assert.equal(copies().length, 1);
  store.set(shown[0].at, shown[0].text); K.forgetDrafts(shown); assert.equal(copies().length, 0); void t;
});
test('no longer theirs to open: said once, not tried for ever', async () => {
  fresh(); const { doc, p } = await open(); s.closed = true; para(doc, 'Hello'); await wait(2400); assert.equal(p.saveStatus, 'closed'); assert.equal(copies().length, 1); p.destroy();
});
test('left from when they could edit, sent when they can only suggest: put right first, and what a suggestion can’t hold is given back', async () => {
  fresh(); s.wait = new Promise(() => {}); const a = await open(); para(a.doc, 'Plain words'); para(a.doc, 'In a table'); await wait(150); a.p.destroy();
  s.wait = null; s.suggest = (u) => { const d = new Y.Doc(); Y.applyUpdate(d, K.unb64(u)); return JSON.stringify(d.getXmlFragment('default').toArray().map((x) => x.get(0).toDelta())).includes('suggestIns') ? 'ok' : 'refused'; };
  s.data.set('collab/d/u/first', { u: K.b64(Y.encodeStateAsUpdate(new Y.Doc())), by: 'x' });
  const b = await open('d', true); b.p.mend = () => { const f = b.doc.getXmlFragment('default'); f.delete(1, 1); f.get(0).get(0).format(0, 11, { suggestIns: { by: 'ana' } }); return Y.encodeStateAsUpdate(b.doc); };
  await wait(2400); assert.equal(b.p.saveStatus, 'saved'); assert.equal(copies().length, 0); assert.equal(K.refusedWords('d', 'ana'), 'In a table');
  assert.equal([...s.data.keys()].filter((k) => k.includes('/u/')).length, 1, 'never written as plain text'); b.p.destroy();
});
test.after(() => setTimeout(() => process.exit(process.exitCode ?? 0), 100).unref());
test('the text comes in one trip, and changes folded together while it comes are in it', async () => {
  const words = (w) => { const d = new Y.Doc(); para(d, w); return K.b64(Y.encodeStateAsUpdate(d)); }, at = 'collab/d/';
  for (const had of ['Old words', '']) {
    fresh(); if (had) { s.data.set(at + 'snap/s', words(had)); s.data.set(at + 'snap/at', 1); }
    s.slow = 100; const doc = new Y.Doc(), p = new K.RtdbProvider('d', doc, 'ana', false); let came = 0; const began = Date.now(); p.whenSynced(() => { came = Date.now() - began; });
    await wait(30); s.data.set(at + 'snap/s', words('New words')); s.data.set(at + 'snap/at', 2); // someone folds the document
    await wait(450); s.slow = 0;
    assert.deepEqual(line(doc).sort(), ['New words', ...(had ? [had] : [])]);
    if (had) assert.ok(came < 190, `one trip of 100 ms, not two (${came})`);
    p.destroy();
  }
});
