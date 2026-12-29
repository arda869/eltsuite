// How good predictive typing is, measured by writing letter by letter. Run: node test/predict-measure.mjs [--tune] [--misses]
//  (a) day one: only the bank, on the instructions and titles of our prepared lessons, which are never in the bank;
//  (b) SIMULATED teachers (test/predict-teachers.mjs) after 5, 20 and 50 tasks. Nobody real wrote those.
// A suggestion that appears is one suggestion until it is taken, typed over or replaced by a different one. It is right
// when every word it offers, to the letter, is what is written next. A right one is taken with Tab.
import { build } from 'esbuild';
import { readFileSync, readdirSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { TEACHERS, tasksOf } from './predict-teachers.mjs';

const { rest } = await import('data:text/javascript;base64,' + Buffer.from((await build({ entryPoints: ['src/predict/cut.ts'], format: 'esm', write: false })).outputFiles[0].text).toString('base64'));
export async function engine() {
  const out = await build({ stdin: { contents: "export * from './src/predict/engine.ts'; export * from './src/predict/bank.ts'; export * from './src/predict/cut.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', write: false });
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
}
/** The instructions and titles of our prepared lessons, each once. */
export function heldOut() {
  const out = new Map();
  for (const f of readdirSync('resource-hub/prepared').filter((x) => x.endsWith('.json'))) {
    for (const t of JSON.parse(readFileSync('resource-hub/prepared/' + f, 'utf8')).lesson?.tasks ?? []) {
      if (t.instructions?.trim()) out.set(t.instructions.trim(), { text: t.instructions.trim(), kind: 'instruction', from: f });
    }
  }
  return [...out.values()];
}
export const tally = () => ({ texts: 0, letters: 0, typed: 0, saved: 0, shown: 0, right: 0, withOne: 0, words: 0, ms: [], misses: [], hits: [] });
/** Writes one text as a teacher would, taking what is right. */
export function write(p, text, ctx, s) {
  let at = 0, live = null, any = false;
  s.texts++; s.letters += text.length;
  while (at < text.length) {
    s.typed++; at++;
    const before = text.slice(0, at), t = performance.now(), o = p.offer(before, ctx);
    s.ms.push(performance.now() - t);
    // Typing along with a suggestion: it is still the same one.
    if (live) { const left = rest(live.left, text.slice(0, at - 1), before); if (left) live.left = left; else { if (left === null) p.turnedDown(live.o); live = null; } }
    if (!o || (live && !(o.text.length > live.left.length && o.text.startsWith(live.left)))) continue;
    if (live) { s.shown--; s.words -= live.o.text.trim().split(/\s+/).length; s.misses.pop(); }
    s.shown++; any = true; s.words += o.text.trim().split(/\s+/).length;
    const right = text.startsWith(o.text, at) && !/^[\p{L}\p{N}]/u.test(text[at + o.text.length] ?? '');
    if (right) { s.right++; s.saved += o.text.length - 1; at += o.text.length; p.took(o); live = null; s.hits.push([before, o.text, o.sure]); }
    else { live = { o, left: o.text }; s.misses.push([before, o.text, text.slice(at, at + 40), o.sure]); }
  }
  if (any) s.withOne++;
}
const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '–');
const at = (l, q) => [...l].sort((a, b) => a - b)[Math.floor(l.length * q)]?.toFixed(3) ?? '–';
export const line = (name, s) => `${name.padEnd(44)} texts ${String(s.texts).padStart(4)}  with one ${pct(s.withOne, s.texts).padStart(4)}  shown ${String(s.shown).padStart(4)}  right ${pct(s.right, s.shown).padStart(4)}  words each ${(s.words / (s.shown || 1)).toFixed(1)}  letters saved ${pct(s.saved, s.letters).padStart(4)}  ms ${at(s.ms, 0.5)} / ${at(s.ms, 0.95)}`;
const add = (a, b) => { for (const k of Object.keys(a)) if (Array.isArray(a[k])) a[k].push(...b[k]); else a[k] += b[k]; return a; };

export function dayOne(P, list) { const s = tally(); for (const t of list) write(new P(), t.text, { kind: t.kind }, s); return s; }
/** The prepared lessons once more, written one after another by a teacher it learns from. */
export function inOrder(P, list) { const p = new P(), s = tally(); for (const t of list) { write(p, t.text, { kind: t.kind }, s); p.learn(t.text, { kind: t.kind }); } return s; }
/** One simulated teacher, over their first 60 tasks; what they write after 5, 20 and 50 is counted. */
export function teacher(P, who, seed) {
  let clock = Date.UTC(2026, 8, 1); const p = new P(true, () => clock), tasks = tasksOf(who, 60, seed), out = {};
  tasks.forEach((t, i) => {
    const s = tally(); clock += 8 * 3600e3;
    write(p, t.title, { kind: 'title' }, s); p.learn(t.title, { kind: 'title' });
    write(p, t.instruction, { kind: 'instruction', prev: t.title }, s); p.learn(t.instruction, { kind: 'instruction', prev: t.title });
    for (const [n, to] of [[0, 5], [5, 15], [20, 30], [50, 60]]) if (i >= n && i < to) add(out[n] ??= tally(), s);
  });
  return out;
}
export function teachers(P, list, seeds) {
  const all = {};
  for (const who of list) for (const seed of seeds) for (const [n, s] of Object.entries(teacher(P, who, seed))) add(all[n] ??= tally(), s);
  return all;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { Predictor, TUNE, MOST } = await engine(), held = heldOut(), half = (n) => held.filter((_, i) => i % 2 === n);
  const show = (say, s, misses) => { console.log(line(say, s)); if (misses) for (const m of s.misses.slice(0, 25)) console.log('      ✗', m.map((x) => (typeof x === 'number' ? x.toFixed(2) : JSON.stringify(x.slice(-46)))).join('  ')); };
  if (process.argv.includes('--tune')) {
    console.log('For setting the numbers: half the prepared lessons, and the first two simulated teachers');
    for (const sure of [0.5, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]) {
      TUNE.sure = sure; console.log('sure', sure); show('  day one (tuning half)', dayOne(Predictor, half(0)));
      for (const [n, s] of Object.entries(teachers(Predictor, TEACHERS.slice(0, 2), [1, 2, 3, 4]))) show(`  simulated, after ${n} tasks`, s, process.argv.includes('--misses') && sure === 0.7);
    }
  } else {
    const misses = process.argv.includes('--misses');
    console.log(`Threshold ${TUNE.sure}\n(a) Day one, only the bank`);
    show('prepared lessons, the half never tuned on', dayOne(Predictor, half(1)), misses); show('all of them', dayOne(Predictor, held));
    show('all of them, written in order and learnt from', inOrder(Predictor, held), misses);
    console.log('(b) SIMULATED teachers, the two never tuned on, 10 different years each');
    for (const [n, s] of Object.entries(teachers(Predictor, TEACHERS.slice(2), [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]))) show(`after ${n} tasks`, s, misses);
    // A full store: as many sentences as are ever kept.
    const p = new Predictor(), words = 'read listen write match choose find the a your partner answers questions text picture words about in with and then for each of sentences story group use one new idea'.split(' ');
    let r = 7; const next = () => words[(r = (r * 48271) % 2147483647) % words.length];
    while (p.size < MOST) p.learn(Array.from({ length: 11 }, next).join(' ') + '.', { kind: 'instruction' });
    const s = tally(); for (const t of held.slice(0, 40)) write(p, t.text, { kind: 'instruction' }, s);
    console.log(`(c) A full store of ${p.size} sentences: ms per key, middle ${at(s.ms, 0.5)}, 95th percentile ${at(s.ms, 0.95)}, worst ${at(s.ms, 0.9999)}`);
    const t = performance.now(), again = new Predictor(); again.load(p.save()); console.log(`    opened in ${(performance.now() - t).toFixed(0)} ms, ${(JSON.stringify(p.save()).length / 1024).toFixed(0)} KB kept`);
  }
}
