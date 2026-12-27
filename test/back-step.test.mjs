// The phone's Back closes what is open over the page, one at a time, and never leaves a step that does nothing (src/lib/backStep.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// A browser's history, small: Back changes the step first, and says so a moment later.
let at = 0, list = [{ state: { idx: 0 }, url: '/classes' }, { state: { idx: 1 }, url: '/class/a' }], heard = [];
at = 1;
globalThis.location = { get href() { return list[at].url; } };
globalThis.history = {
  get state() { return list[at].state; },
  pushState(state, _, url) { list = [...list.slice(0, at + 1), { state, url: url || list[at].url }]; at++; },
  replaceState(state, _, url) { list[at] = { state, url: url || list[at].url }; },
  back() { go(-1); },
};
const go = (n) => setTimeout(() => { at += n; let stop = false; const e = { state: list[at].state, timeStamp: performance.now(), stopImmediatePropagation: () => { stop = true; } }; for (const f of heard) if (!stop) f(e); }, 1);
const win = { addEventListener: (k, f) => { if (k === 'popstate') heard.push(f); }, setTimeout, clearTimeout };
globalThis.window = win;
const bundle = await build({ stdin: { contents: `export { moved, over } from './src/lib/backStep.ts'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false, logLevel: 'error' });
const mod = { exports: {} }; new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(mod, mod.exports, (await import('node:module')).createRequire(import.meta.url));
const { moved, over } = mod.exports;
delete globalThis.window; globalThis.window = win;
let pages = 0; heard.push(() => pages++); // the router, after ours
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), back = async () => { history.back(); await wait(30); };
const start = () => { list = [{ state: { idx: 0 }, url: '/classes' }, { state: { idx: 1 }, url: '/classes' }]; at = 0; history.pushState({ idx: 1 }, '', '/class/a'); pages = 0; };

test('Back closes the top one, and the next Back the one under it', () => {
  assert.deepEqual(moved(2, 1, 2), { close: [2], on: false });
  assert.deepEqual(moved(1, 0, 1), { close: [1], on: false });
});
test('a step whose window was closed with its button is passed over, to the page before', () => {
  assert.deepEqual(moved(1, 0, 0), { close: [], on: true });
  assert.deepEqual(moved(2, 1, 0), { close: [], on: true });
});
test('one still open is closed, also when the one over it left its step', () => {
  assert.deepEqual(moved(2, 1, 1), { close: [1], on: false });
  assert.deepEqual(moved(3, 0, 2), { close: [2, 1], on: false });
});
test('Forward opens and closes nothing', () => {
  assert.deepEqual(moved(0, 1, 0), { close: [], on: false });
  assert.deepEqual(moved(1, 2, 1), { close: [], on: false });
});
test('in a browser: a sheet over writing closes alone, then the writing, then the page is left', async () => {
  start(); const said = [];
  const w = over(() => { said.push('writing'); w(); }), s = over(() => { said.push('sheet'); s(); });
  await back(); assert.deepEqual(said, ['sheet']); await back(); assert.deepEqual(said, ['sheet', 'writing']);
  assert.equal(location.href, '/class/a'); assert.equal(pages, 0, 'the page hears nothing of it');
  await wait(320); await back(); assert.equal(location.href, '/classes'); assert.equal(pages, 1);
});
test('in a browser: a window that asks first is still open, and the next Back asks again', async () => {
  start(); let asked = 0; const off = over(() => asked++);
  await back(); await wait(320); await back(); assert.equal(asked, 2); assert.equal(location.href, '/class/a');
  off(); await wait(320); await back(); assert.equal(location.href, '/classes', 'its steps do nothing once it has gone');
});
test('in a browser: closed with its button and the next one opened at once (the next picture), Back closes only that', async () => {
  start(); const said = []; over(() => said.push('one'))(); const two = over(() => { said.push('two'); two(); });
  await back(); assert.deepEqual(said, ['two']); assert.equal(location.href, '/class/a');
  await wait(320); await back(); assert.equal(location.href, '/classes');
});
