// The app's sessions, with a small store in place of Firestore, for the tests that run without a browser.
import { build } from 'esbuild';

process.env.TZ = 'Europe/London';
// The real module, with a small store in place of Firestore.
const fake = `
export const S = globalThis.__store;
const GONE = Symbol.for('gone');
export const deleteField = () => GONE;
export const collection = (_d, ...p) => ({ path: p.join('/') });
let n = 0;
export const doc = (a, ...p) => { const path = a?.path ? [a.path, ...(p.length ? p : ['new' + ++n])].join('/') : p.join('/'); return { path, id: path.split('/').pop() }; };
export const getDoc = async (r) => ({ exists: () => r.path in S, data: () => S[r.path] && structuredClone(S[r.path]) });
export const getDocs = async (c) => ({ docs: Object.entries(S).filter(([k]) => k.startsWith(c.path + '/') && !k.slice(c.path.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => structuredClone(v) })) });
export const writeBatch = () => { const ops = []; return {
  set: (r, d) => ops.push(() => { S[r.path] = structuredClone(d); }),
  update: (r, d) => ops.push(() => { if (!S[r.path]) throw Error('no ' + r.path); for (const [k, v] of Object.entries(d)) if (v === GONE) delete S[r.path][k]; else S[r.path][k] = structuredClone(v); }),
  delete: (r) => ops.push(() => { delete S[r.path]; }),
  commit: async () => { if (globalThis.__refuse?.()) throw Object.assign(Error('refused'), { code: 'unavailable' }); ops.forEach((f) => f()); } }; };
export const onSnapshot = () => () => {}, query = () => ({}), where = () => ({}), limit = () => ({}), setDoc = async () => {}, updateDoc = async () => {};`;
export const S = (globalThis.__store = {});
const { outputFiles } = await build({
  stdin: { contents: "export * from './src/lib/sessions'; export * from './src/lib/series'; export * from './src/lib/repeat'; export { eventFor } from './src/lib/gcal'; export * from './src/lib/holidays'; export * from './src/lib/scopeWords'; export { shownItems } from './src/lib/lessonOpen';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node', external: ['react'],
  plugins: [{ name: 'fakes', setup(b) {
    b.onResolve({ filter: /^firebase\/firestore$|\/firebase$|discovery\/store$|\/proxy$/ }, (a) => ({ path: a.path, namespace: 'fake' }));
    b.onLoad({ filter: /.*/, namespace: 'fake' }, (a) => ({ contents: a.path === 'firebase/firestore' ? fake : a.path.endsWith('store') ? 'export const noteFeature = () => {};' : a.path.endsWith('proxy') ? 'export const isSupportTab = () => false;' : 'export const db = {}, auth = { currentUser: null };' }));
  } }],
});
// Beside the project, so React is found.
const { writeFileSync, rmSync } = await import('node:fs');
const file = new URL(`./.sessions-${process.pid}.bundle.mjs`, import.meta.url);
writeFileSync(file, outputFiles[0].text);
export const m = await import(file.href).finally(() => rmSync(file));
