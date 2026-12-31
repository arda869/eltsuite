// The choice about news and tips waits for the account its form signed in, and for nobody else (src/lib/newsAtSignUp.ts).
import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const js = ts.transpileModule(readFileSync('src/lib/newsAtSignUp.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
let n = 0;
/** The page opened again: what was in memory is gone, what the tab keeps isn't. */
const page = () => import(`data:text/javascript,${encodeURIComponent(js)}//${n++}`);
const kept = new Map();
globalThis.sessionStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
beforeEach(() => kept.clear());
const as = (uid) => async () => ({ user: { uid } }), on = (x) => x && [x.on, x.from];

test('yes and no reach their own account only', async () => {
  for (const say of [true, false]) { const m = await page(); await m.withNews(say, as('a')); assert.equal(await m.newsFor('b'), null); assert.deepEqual(on(await m.newsFor('a')), [say, 'signup']); }
});
test('the profile can be asked for before the sign-in has answered, or after a reload', async () => {
  const m = await page(); let answer; const signIn = m.withNews(true, () => new Promise((r) => { answer = r; })), early = m.newsFor('a'); answer({ user: { uid: 'a' } }); assert.deepEqual(on(await early), [true, 'signup']); await signIn;
  const again = await page(); assert.deepEqual(on(await again.newsFor('a')), [true, 'signup']); assert.equal(await again.newsFor('b'), null);
});
test('a closed window, another way in or a newer press leaves nothing of the old one', async () => {
  const m = await page(); await assert.rejects(m.withNews(true, async () => { throw Error('closed'); })); assert.equal(await m.newsFor('a'), null); assert.equal(kept.size, 0);
  await m.withNews(true, as('a')); m.forgetNews(); assert.equal(await m.newsFor('a'), null); assert.equal(kept.size, 0);
  let slow; const first = m.withNews(true, () => new Promise((r) => { slow = r; })); await m.withNews(false, as('a')); slow({ user: { uid: 'a' } }); await first; assert.deepEqual(on(await m.newsFor('a')), [false, 'signup']); assert.equal(JSON.parse([...kept.values()][0]).on, false);
});
test('nothing kept, or something broken, is no choice', async () => {
  const m = await page(); assert.equal(await m.newsFor('a'), null);
  for (const x of ['{', 'null', '{"uid":"a","on":"yes","at":1}', '{"uid":"a","on":true}']) { kept.set('ll.newsChoice', x); assert.equal(await m.newsFor('a'), null, x); }
});
