// The app says once that a message has reached it (two grey ticks). A message from a device whose clock is ahead has a
// time that hasn't come yet: saying “now” for it was never enough, so the app said it again after each of its own
// writes, and the page kept drawing itself again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const writes = (globalThis.__writes = []);
const stand = { name: 'stand-ins', setup(b) {
  b.onResolve({ filter: /^firebase\/|\/firebase$/ }, () => ({ path: 'firebase', namespace: 'stand-in' }));
  b.onLoad({ filter: /.*/, namespace: 'stand-in' }, () => ({ loader: 'js', contents: `
    const at = (...p) => p.filter((x) => typeof x === 'string').join('/');
    module.exports = new Proxy({ doc: (...p) => at(...p), collection: () => 'chats', updateDoc: async (path, change) => { globalThis.__writes.push(change); } },
      { get: (t, k) => t[k] ?? (k === '__esModule' ? false : () => ({})) });` }));
} };
globalThis.window ??= Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }), location: { search: '' } });
globalThis.location ??= { search: '', pathname: '/' };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document ??= { addEventListener() {}, documentElement: { dataset: {} } };
const built = await build({ stdin: { contents: "export { markGot, markRead } from './src/lib/chat.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'cjs', platform: 'browser', jsx: 'automatic', external: ['react', 'react-dom', 'react/jsx-runtime'], define: { 'import.meta.env': '{}' }, loader: { '.css': 'empty', '.svg': 'dataurl', '.png': 'dataurl', '.woff2': 'dataurl' }, plugins: [stand] });
const { createRequire } = await import('node:module'), mod = { exports: {} };
new Function('module', 'exports', 'require', built.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
const { markGot, markRead } = mod.exports;

/** What the page does: each write changes the chat, and a changed chat is looked at again. */
const turns = (chat, look) => {
  let n = 0;
  for (; n < 20; n++) {
    writes.length = 0; look(chat);
    if (!writes.length) break;
    for (const change of writes) for (const [path, v] of Object.entries(change)) { const [k, who] = path.split('.'); chat = { ...chat, [k]: { ...chat[k], [who]: v } }; }
  }
  return { n, chat };
};
const from = (ahead) => ({ id: 'dm-1', kind: 'dm', members: ['mia', 'arda'], names: {}, roles: { mia: 'learner', arda: 'teacher' }, createdBy: 'arda', at: 1, lastAt: Date.now() + ahead, last: { by: 'arda', name: 'Arda', text: 'Your PDF is ready' } });

test('a new message is said to have arrived once', () => assert.equal(turns(from(-1000), (c) => markGot([c], 'mia')).n, 1));
test('also when its time is still to come', () => {
  const { n, chat } = turns(from(3600_000), (c) => markGot([c], 'mia'));
  assert.equal(n, 1, 'the app keeps saying it');
  writes.length = 0; markGot([{ ...chat, lastAt: chat.lastAt + 1 }], 'mia'); assert.equal(writes.length, 1, 'a newer message is said to have arrived too');
});
test('opening the chat says it arrived, so the app has nothing to add', () => {
  let chat = from(3600_000); writes.length = 0; markRead(chat, 'mia');
  const got = writes[0]['got.mia']; writes.length = 0; markGot([{ ...chat, got: { mia: got } }], 'mia'); assert.equal(writes.length, 0);
});
