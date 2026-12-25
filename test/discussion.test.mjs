// The class discussion: the names classmates see, and how many replies there are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

globalThis.__calls = [];
const stub = { name: 'stub', setup(b) {
  b.onResolve({ filter: /^firebase\/|[\\/]firebase$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ loader: 'js', contents: `const f = (n) => (...a) => { if (n === 'updateDoc' || n === 'deleteDoc') globalThis.__calls.push([n, a[0], a[1]]); return n === 'doc' || n === 'collection' ? a.filter((x) => typeof x === 'string').concat(Array.isArray(a[0]) ? a[0] : []).join('/') : n === 'increment' ? { add: a[0] } : Promise.resolve({}); };
    export const db = {}, app = {}, auth = {}, rtdb = {}, storage = {}; ${'addDoc arrayRemove arrayUnion collection deleteDoc deleteField doc increment onSnapshot orderBy query serverTimestamp updateDoc where getDoc getDocs setDoc runTransaction writeBatch getFunctions httpsCallable Timestamp limit startAfter documentId'.split(' ').map((n) => `export const ${n} = f('${n}');`).join('')}` }));
} };
const out = await build({ stdin: { contents: "export * from './src/lib/discussion.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stub], logLevel: 'error', banner: { js: `import { createRequire } from 'module'; const require = createRequire('${import.meta.url}');` } });
const D = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const c = { profile: { names: 'first' }, nicknames: { m: 'Mimi' } }, mia = { by: 'mia', byName: 'Mia Chan', learnerId: 'm', teacher: false };
const leo = { uid: 'leo', name: 'Leo Park', learnerId: 'l', teacher: false }, ann = { uid: 'ann', name: 'Ann Lee', teacher: true };

test('classmates see the name the class shows, the teacher the full one', () => {
  assert.equal(D.writer(mia, leo, c), 'Mia'); assert.equal(D.writer(mia, ann, c), 'Mia Chan');
  assert.equal(D.writer(mia, leo, { ...c, profile: { names: 'nick' } }), 'Mimi'); assert.equal(D.writer(mia, leo, {}), 'Mia Chan');
  assert.equal(D.writer({ by: 'ann', byName: 'Ann Lee', teacher: true }, leo, c), 'Your teacher'); assert.equal(D.writer({ ...mia, by: 'leo' }, leo, c), 'You');
  assert.equal(D.nameInNotice(leo, 'm', c), 'Leo'); assert.equal(D.nameInNotice(leo, 'teacher', c), 'Leo Park');
  assert.match(readFileSync('src/pages/LearnerDiscussion.tsx', 'utf8'), /name: shownName\(m\.name, m\.id, c\)/, 'the @ list too');
});
test('deleting a reply takes one off the count, unless it was never counted', async () => {
  const counted = () => globalThis.__calls.splice(0).filter((x) => x[0] === 'updateDoc').map((x) => x[2].replyCount?.add);
  await D.deletePost('c', 't', { id: 'p', approved: true }); assert.deepEqual(counted(), [-1]);
  await D.deletePost('c', 't', { id: 'p', approved: false }); assert.deepEqual(counted(), []);
});
