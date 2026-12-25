// The app's own code in Node, with the database stand-in the browser tests use (test/mock/firestore.ts): for checks
// that need no screen. `contents` says what to export; fs is the stand-in, put and get write and read a document,
// faults makes reads or writes fail as in the browser (see mockfs-faults).
import { mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), clear: () => m.clear() }; };

export async function appCode(contents) {
  globalThis.localStorage = box(); globalThis.sessionStorage = box();
  globalThis.window ??= Object.assign(new EventTarget(), { localStorage, sessionStorage, location: { search: '', href: 'http://localhost/', origin: 'http://localhost' } });
  globalThis.location ??= window.location;
  const dir = await mkdtemp(join(process.cwd(), 'test/.app-code-'));
  try {
    await build({
      stdin: { contents: contents + "\nexport * as fs from './test/mock/firestore';", resolveDir: process.cwd(), loader: 'ts' },
      outfile: join(dir, 'app.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error', external: ['jsdom', 'react', 'react-dom', 'react-router-dom', 'firebase/app', 'firebase/auth', 'firebase/database', 'firebase/functions'], loader: { '.css': 'empty' }, jsx: 'automatic',
      define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}' },
      plugins: [{ name: 'stand-ins', setup(b) {
        b.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: resolve('test/mock/firestore.ts') }));
        b.onResolve({ filter: /(^|\/)firebase$/ }, (a) => a.path.startsWith('.') ? { path: 'firebase', namespace: 'stand-in' } : null);
        b.onLoad({ filter: /.*/, namespace: 'stand-in' }, () => ({ contents: 'export const db = {}, auth = {}, app = {}, rtdb = {}, googleProvider = {};', loader: 'js' }));
      } }],
    });
    const app = await import(pathToFileURL(join(dir, 'app.mjs')));
    const { fs } = app;
    return {
      ...app,
      put: (path, data) => fs.setDoc(fs.doc({}, path), data),
      get: async (path) => (await fs.getDoc(fs.doc({}, path))).data(),
      faults: (...list) => sessionStorage.setItem('mockfs-faults', JSON.stringify(list)),
    };
  } finally { await rm(dir, { recursive: true, force: true }); }
}
