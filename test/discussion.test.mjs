// The class discussion: the names classmates see, and how many replies there are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

globalThis.__calls = [];
const stub = { name: 'stub', setup(b) {
  b.onResolve({ filter: /^firebase\/|[\\/]firebase$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ loader: 'js', contents: `const f = (n) => (...a) => { if (n === 'updateDoc' || n === 'deleteDoc') globalThis.__calls.push([n, a[0], a[1]]); return n === 'doc' || n === 'collection' ? a.filter((x) => typeof x === 'string').concat(Array.isArray(a[0]) ? a[0] : []).join('/') : n === 'increment' ? { add: a[0] } : Promise.resolve({}); };
    export const db = {}, app = {}, auth = {}, rtdb = {}, storage = {}; ${'onValue ref addDoc arrayRemove arrayUnion collection deleteDoc deleteField doc increment onSnapshot orderBy query serverTimestamp updateDoc where getDoc getDocFromServer getDocs setDoc runTransaction writeBatch getFunctions httpsCallable Timestamp limit startAfter documentId'.split(' ').map((n) => `export const ${n} = f('${n}');`).join('')}` }));
} };
const out = await build({ stdin: { contents: "export * from './src/lib/discussion.ts'; export { didWhat, repliedIn, TAGGED_THERE } from './src/lib/notices.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stub], logLevel: 'error', banner: { js: `import { createRequire } from 'module'; const require = createRequire('${import.meta.url}');` } });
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
test('when the teacher reads posts first, a reply a learner changes waits for them again', async () => {
  const edit = async (me, approval, body) => { await D.editPost('c', { discussion: { approval } }, me, 't', { id: 'p', body: 'old', approved: true }, body); return globalThis.__calls.splice(0).map((x) => x[2].approved ?? x[2].replyCount?.add ?? null); };
  assert.deepEqual(await edit(leo, true, 'new'), [false, -1]); assert.deepEqual(await edit(leo, true, 'old'), [null]);
  assert.deepEqual(await edit(leo, false, 'new'), [null]); assert.deepEqual(await edit(ann, true, 'new'), [null]);
});
test('while a post waits for the teacher, no classmate gets a notice with its words; they do once it is approved', () => {
  const people = [{ uid: 'mia', learnerId: 'm' }, { uid: 'leo', learnerId: 'l' }, { uid: 'ann' }], to = (when) => D.whoToTell(['l_m', 'ann', 'mia', 'leo', 'gone'], leo, people, c, when).map((x) => [x.to, x.fromName]);
  assert.deepEqual(to('now'), [['m', 'Leo'], ['teacher', 'Leo Park']]); assert.deepEqual(to('waits'), [['teacher', 'Leo Park']]); assert.deepEqual(to('later'), [['m', 'Leo']]);
});
test('a reply is only called a tag when somebody is named in it', () => {
  assert.equal(D.didWhat({ itemId: 'disc', what: D.repliedIn('Your best meal') }), 'replied');
  assert.equal(D.didWhat({ itemId: 'disc', what: D.TAGGED_THERE }), 'tagged you');
  assert.equal(D.didWhat({ itemId: 'lesson1', what: 'in a comment' }), 'tagged you');
});
