// How good predictive typing is, measured by writing letter by letter. Run: node test/predict-measure.mjs [--tune] [--misses]
//  (a) the first day, on our real prepared lessons, which are never in the bank: with no lessons, 5 and 20 made already.
//      Some of these lessons were looked at to set the numbers (--first shows those); the rest never were, and only they count;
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
  const out = await build({ stdin: { contents: "export * from './src/predict/engine.ts'; export * from './src/predict/bank.ts'; export * from './src/predict/cut.ts'; export * from './src/predict/reading.ts'; export * from './src/predict/words.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', write: false });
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
/** Our prepared lessons whose words were looked at while the predictor and its bank were made. Every other one is the
 *  untouched set: nothing in it may be read, printed or used to set a number. Chosen by script, from what had been shown. */
export const LOOKED_AT = '002 003 004 006 007 008 009 010 011 013 014 016 017 018 019 020 024 028 040 043 052 054 058 060'.split(' ');
const linesOf = (n) => (!n ? [] : n.type === 'paragraph' || n.type === 'heading' ? [(n.content ?? []).map((c) => c.text ?? '\uFFFC').join('')] : (n.content ?? []).flatMap(linesOf));
/** The prepared lessons as a teacher would have written them: each thing once, though a task’s versions repeat it. */
export function lessons(untouched) {
  return readdirSync('resource-hub/prepared').filter((f) => f.endsWith('.json') && LOOKED_AT.includes(f.slice(22, 25)) !== untouched).map((f) => {
    const { lesson } = JSON.parse(readFileSync('resource-hub/prepared/' + f, 'utf8')), had = new Set(), out = [];
    const add = (text, ctx) => { const t = (text ?? '').trim(); if (t && !had.has(t.toLowerCase())) { had.add(t.toLowerCase()); out.push({ text: t, ctx }); } };
    for (const t of lesson.tasks) {
      add(t.title, { kind: 'title' }); add(t.instructions, { kind: 'instruction', prev: t.title });
      for (const l of linesOf(t.content)) add(l, { kind: 'text' });
    }
    return Object.assign(out, { tasks: lesson.tasks });
  });
}
/** A teacher’s first day with predictive typing: `before` lessons of theirs are read as the app reads them
 *  (src/predict/reading.ts), then each lesson in turn is written from nothing, and learnt from as it is written. */
export function firstDay({ Predictor: P, tasksToRead }, set, before, draws = before ? 4 : 1) {
  const heads = tally(), lines = tally(); let r = 11;
  const next = (n) => (r = (r * 48271) % 2147483647) % n;
  for (let d = 0; d < draws; d++) set.forEach((lesson, i) => {
    const p = new P(), others = set.filter((_, j) => j !== i);
    for (let n = 0; n < before; n++) for (const x of tasksToRead(others.splice(next(others.length), 1)[0].tasks)) p.read(x.text, x.ctx, x.all);
    for (const x of lesson) { write(p, x.text, x.ctx, x.ctx.kind === 'text' ? lines : heads); p.learn(x.text, x.ctx); }
  });
  return { heads, lines };
}
export const tally = () => ({ texts: 0, letters: 0, typed: 0, saved: 0, shown: 0, right: 0, withOne: 0, words: 0, long: 0, longRight: 0, ms: [], misses: [], hits: [] });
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
    if (live) { s.shown--; if (/\s\S/.test(live.o.text.trim())) s.long--; s.words -= live.o.text.trim().split(/\s+/).length; s.misses.pop(); }
    s.shown++; any = true; s.words += o.text.trim().split(/\s+/).length;
    const right = text.startsWith(o.text, at) && !/^[\p{L}\p{N}]/u.test(text[at + o.text.length] ?? '');
    const long = /\s\S/.test(o.text.trim()); if (long) s.long++;
    if (right) { s.right++; if (long) s.longRight++; s.saved += o.text.length - 1; at += o.text.length; p.took(o); live = null; s.hits.push([before, o.text, o.sure]); }
    else { live = { o, left: o.text }; s.misses.push([before, o.text, text.slice(at, at + 40), o.sure]); }
  }
  if (any) s.withOne++;
}
const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '–');
const at = (l, q) => [...l].sort((a, b) => a - b)[Math.floor(l.length * q)]?.toFixed(3) ?? '–';
export const line = (name, s) => `${name.padEnd(44)} texts ${String(s.texts).padStart(4)}  with one ${pct(s.withOne, s.texts).padStart(4)}  shown ${String(s.shown).padStart(4)}  right ${pct(s.right, s.shown).padStart(4)}  letters saved ${pct(s.saved, s.letters).padStart(4)}  ms ${at(s.ms, 0.5)} / ${at(s.ms, 0.95)}\n${'   of those, two words or more'.padEnd(44)} shown ${String(s.long).padStart(26)}  right ${pct(s.longRight, s.long).padStart(4)} (${s.longRight})`;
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

const firstDays = (all, set, show, misses) => { for (const n of [0, 5, 20]) { const s = firstDay(all, set, n); show(`${n} lessons already: titles, instructions`, s.heads, misses); show(`${n} lessons already: lines in the tasks`, s.lines, misses); } };

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const all = await engine(), { Predictor, TUNE, MOST } = all, held = heldOut(), half = (n) => held.filter((_, i) => i % 2 === n);
  const show = (say, s, misses) => { console.log(line(say, s)); if (misses) for (const m of s.misses.slice(0, 25)) console.log('      ✗', m.map((x) => (typeof x === 'number' ? x.toFixed(2) : JSON.stringify(x.slice(-46)))).join('  ')); };
  if (process.argv.includes('--first')) { console.log('For setting the numbers: the lessons looked at'); firstDays(all, lessons(false), show, process.argv.includes('--misses')); }
  else if (process.argv.includes('--tune')) {
    console.log('For setting the numbers: half the prepared lessons, and the first two simulated teachers');
    for (const sure of [TUNE.sure]) {
      TUNE.sure = sure; console.log('sure', sure); show('  day one (tuning half)', dayOne(Predictor, half(0)));
      for (const [n, s] of Object.entries(teachers(Predictor, TEACHERS.slice(0, 2), [1, 2, 3, 4]))) show(`  simulated, after ${n} tasks`, s, process.argv.includes('--misses') && sure === 0.7);
    }
  } else {
    const misses = process.argv.includes('--misses');
    const sealed = lessons(true);
    console.log(`(a) The first day, on ${sealed.length} prepared lessons that were never looked at: each written from nothing by a teacher with`);
    firstDays(all, sealed, show, false); // never with their misses: that would be looking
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
