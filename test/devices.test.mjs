// “As a learner” (src/devices): the devices are real pages that must never reach the real database. These checks fail
// when a new part of the app could: Firebase taken in round src/devices/base, a function that goes past the stand-in,
// the desk using anything of Firebase but reading, a device page that may connect to more than our own files, or the
// words our AI is told among the server's rules that run on the desk. test/devices-ui.mjs watches the app itself.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { deviceLayer, LAYERED } from '../scripts/device-layer.mjs';

const root = path.resolve(import.meta.dirname, '..'), { build } = createRequire(root + '/package.json')('esbuild');
const read = (f) => readFileSync(path.join(root, f), 'utf8');
const files = (dir) => readdirSync(path.join(root, dir), { recursive: true }).map((f) => `${dir}/${f}`).filter((f) => /\.(tsx?|m?js)$/.test(f));
const imports = (code) => [...code.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
const src = files('src').map((f) => ({ f, code: read(f) }));

test('every use of Firebase in the app goes through src/devices/base', () => {
  const layer = deviceLayer(), base = path.join(root, 'src/devices/base') + '/';
  for (const { f, code } of src) for (const id of imports(code)) if (/firebase/.test(id) && !id.startsWith('.')) {
    const part = /^firebase\/([a-z]+)$/.exec(id)?.[1];
    assert.ok(part && LAYERED.includes(part), `${f} takes in “${id}”, which has no stand-in for “As a learner”. Add it to src/devices/base and scripts/device-layer.mjs.`);
    assert.equal(layer.resolveId(id, path.join(root, f)), f.startsWith('src/devices/base/') ? null : `${base}${part}.ts`);
  } else assert.ok(!/node_modules\/@?firebase/.test(id), `${f} takes Firebase in by its folder`);
  for (const config of ['vite.config.ts', 'test/vite.config.ts']) assert.match(read(config), /plugins: \[\s*deviceLayer\(/, `${config} puts the layer first`);
});

test('no page reaches our database or functions by their addresses', () => {
  // Firebase has no function for taking an Apple sign-in back with a code, so the iPhone app asks its address, never on a device.
  const apple = 'src/native/signin.ts';
  assert.match(src.find((x) => x.f === apple).code, /takeBackApple\(user: User\) \{\s*if \(onDevice\) throw/);
  for (const { f, code } of src) if (f !== 'src/lib/firebaseConfig.ts' && f !== apple) assert.doesNotMatch(code, /firestore\.googleapis\.com|cloudfunctions\.net|firebasestorage\.|identitytoolkit|fcm\.googleapis/, f);
});

test('each function of Firebase is refused on a device that has no stand-in', async () => {
  const CLASSES = ['FieldPath', 'Timestamp', 'EmailAuthProvider', 'GoogleAuthProvider', 'OAuthProvider', 'browserPopupRedirectResolver', 'browserSessionPersistence', 'indexedDBLocalPersistence', 'inMemoryPersistence'];
  const { outputFiles } = await build({
    stdin: { contents: LAYERED.map((p) => `export * as ${p} from './${p}';`).join('\n'), resolveDir: path.join(root, 'src/devices/base'), loader: 'ts' },
    bundle: true, write: false, format: 'cjs', platform: 'browser',
  });
  const load = (device) => {
    const m = { exports: {} }, document = { documentElement: { hasAttribute: () => device } };
    new Function('module', 'exports', 'document', 'window', 'navigator', 'self', outputFiles[0].text)(m, m.exports, document, { frameElement: null, addEventListener() {} }, { userAgent: '' }, {});
    return m.exports;
  };
  const here = load(true), page = load(false);
  for (const p of LAYERED) for (const [name, f] of Object.entries(here[p])) {
    if (CLASSES.includes(name)) continue;
    assert.throws(() => f({}, 'classes/x', {}), /Not on a device/, `${p}/${name}`);
    // On every other page it is Firebase's own function, not one wrapped round it.
    assert.doesNotMatch(String(page[p][name]), /Not on a device|stand\b/, `${p}/${name}`);
  }
});

test('the desk only ever reads', () => {
  const READS = new Set(['collection', 'doc', 'getDoc', 'getDocs', 'limit', 'orderBy', 'query', 'Timestamp', 'where']);
  for (const { f, code } of src) if (f.startsWith('src/devices/') && !f.startsWith('src/devices/base/')) for (const id of imports(code)) if (id.startsWith('firebase')) {
    if (/^src\/devices\/(frame|server)\//.test(f)) { for (const [line, names] of code.matchAll(/import ([^;]+) from 'firebase[^']*'/g)) assert.match(names, /^(type .*|\{ (type )?(FieldPath|Timestamp)( as \w+)?(, (FieldPath|Timestamp))* \})$/, `${f}: ${line}`); continue; }
    assert.equal(f, 'src/devices/real.ts', `${f} uses ${id}: only real.ts touches the real database`);
    for (const [, names] of code.matchAll(/import \{([^}]+)\} from 'firebase\/[a-z]+'/g)) for (const n of names.split(',').map((x) => x.trim())) assert.ok(READS.has(n), `real.ts takes in ${n}`);
  }
});

test('the browser itself refuses a device every connection but our own files', () => {
  const html = read('device.html'), policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
  assert.match(html, /<html[^>]* data-device/);
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('type="module"'));
  assert.match(policy, /connect-src 'self' data: blob:;/);
  assert.match(policy, /form-action 'none'/);
  assert.match(policy, /worker-src 'self' blob:/);
  const frame = read('src/devices/Device.tsx');
  assert.match(frame, /sandbox="allow-same-origin allow-scripts allow-forms allow-modals"/);
  for (const what of ['camera', 'microphone', 'display-capture', 'geolocation']) assert.ok(frame.includes(`${what} 'none'`), what);
});

test('what runs of the server on the desk is only its rules', async () => {
  const { metafile } = await build({ entryPoints: [path.join(root, 'src/devices/server/calls.ts')], bundle: true, write: false, metafile: true, format: 'esm', platform: 'browser', splitting: true, outdir: 'x', absWorkingDir: root, loader: { '.svg': 'text' }, plugins: [{ name: 'layer', setup(b) { const l = deviceLayer(); b.onResolve({ filter: /^firebase/ }, (a) => { const path = l.resolveId(a.path, a.importer); return path ? { path } : { path: a.path, external: true }; }); } }] });
  const server = Object.keys(metafile.inputs).filter((f) => f.startsWith('functions/')).sort();
  for (const f of server) assert.doesNotMatch(f, /provider|creation-guidance|models\.js|routing|credentials|secret|mail|link\.js|token|node_modules/, `${f} must not be in the browser`);
  for (const f of server) assert.doesNotMatch(read(f), /defineSecret|process\.env\.[A-Z_]*(KEY|SECRET|TOKEN|PASSWORD)|systemInstruction/, `${f} holds something only the server may know`);
  if (process.env.LIST) for (const f of server) console.log(metafile.inputs[f].bytes, f);
});

test('a learner’s device gets a file’s comments only when they can comment in it, as in firestore.rules', async () => {
  const { outputFiles } = await build({ entryPoints: [path.join(root, 'src/devices/mayRead.ts')], bundle: true, write: false, format: 'esm' });
  const { mayRead } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
  const file = { owner: 't', memberIds: ['ana', 'ben'], members: { ana: { role: 'view' }, ben: { role: 'comment' } } };
  const may = (uid, at) => mayRead({ who: { uid, learnerId: uid, teacher: uid === 't' }, row: () => null, load: async (p) => (p === 'sharedDocs/f' ? file : null), now: 0 }, 'sharedDocs/f' + at, at ? {} : file);
  for (const uid of ['ana', 'ben']) { assert.equal(await may(uid, ''), true); assert.equal(await may(uid, '/tasks/one'), true); assert.equal(await may(uid, '/taskNotes/one'), false); assert.equal(await may(uid, '/private/plan'), false); }
  assert.deepEqual(await Promise.all(['ana', 'ben', 't'].map((uid) => may(uid, '/comments/one'))), [false, true, true]);
});
