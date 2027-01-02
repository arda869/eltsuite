// How good the typo fixer is, on words and sentences it was not made from (test/typos/).
//   node test/typo-measure.mjs            the report, old and new
//   node test/typo-measure.mjs --misses   also every wrong fix and false alarm
// test/typos.test.mjs holds it to the least it must do.
import { existsSync, readFileSync } from 'node:fs';
import { fixData, formsOf } from '../src/spelling/fixData.ts';
import { Fixer } from '../src/spelling/fixEngine.ts';
import { wordBefore } from '../src/spelling/fixText.ts';

const file = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), rows = (f) => file(f).split('\n').filter((l) => l && !l.startsWith('#'));
let data = null;
export const dataFor = (v = 'en-GB') => fixData(file(`public/spelling/${v}.aff`), file(`public/spelling/${v}.dic`), file('public/typos/en.txt'));
export const fixer = (v) => new Fixer(v ? dataFor(v) : (data ??= dataFor()));
/** The words it knew before the fixer was made, kept here to measure against. The app no longer has them. */
const KNEW = { teh: 'the', adn: 'and', hte: 'the', thier: 'their', recieve: 'receive', recieved: 'received', becuase: 'because', beacuse: 'because', seperate: 'separate', definately: 'definitely', occured: 'occurred', untill: 'until', wich: 'which', woudl: 'would', shoudl: 'should', coudl: 'could', langauge: 'language', exmaple: 'example', studnet: 'student', studnets: 'students', teachre: 'teacher' };
const typoCorrection = (word) => { const fixed = KNEW[word.toLowerCase()]; if (!fixed) return null; return word === word.toUpperCase() ? fixed.toUpperCase() : /^[A-Z]/.test(word) ? fixed[0].toUpperCase() + fixed.slice(1) : fixed; };
/** Those words, on Space. */
export const oldFixer = { find: ({ word, end }) => { const text = !end || end === ' ' ? typoCorrection(word) : null; return text ? { text } : null; } };

/** Types a line a key at a time, and gives the line and every fix. */
export function type(f, line) {
  let s = ''; const fixes = [];
  for (const c of line + '\n') {
    if (/[\s.,?!;:)”’"]/.test(c)) {
      const at = wordBefore(s), out = at && f.find({ ...at.ask, end: c === '\n' ? 'Enter' : c });
      if (out) { const from = out.join ? at.joinFrom : at.from; fixes.push({ was: s.slice(from, at.to), text: out.text }); s = s.slice(0, from) + out.text + s.slice(at.to); }
    }
    s += c;
  }
  return { text: s.trimEnd(), fixes };
}
// ------------------------------------------------------------------ slips of the fingers
const NEAR = { q: 'wa', w: 'qes', e: 'wrd', r: 'etf', t: 'ryg', y: 'tuh', u: 'yij', i: 'uok', o: 'ipl', p: 'o', a: 'sq', s: 'adw', d: 'sfe', f: 'dgr', g: 'fht', h: 'gjy', j: 'hku', k: 'jli', l: 'ko', z: 'xa', x: 'zcs', c: 'xvd', v: 'cbf', b: 'vng', n: 'bmh', m: 'nj' };
export const chance = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** One slip in a word, as fingers make them: letters swapped, missed, doubled, the key beside, or an extra key. */
export function slip(w, r) {
  const kind = r(), i = 1 + Math.floor(r() * (w.length - 1)), c = w[i], near = NEAR[c] ?? 'e';
  if (kind < 0.36) { const j = r() < 0.12 ? 0 : Math.min(i, w.length - 2); return w.slice(0, j) + w[j + 1] + w[j] + w.slice(j + 2); }
  if (kind < 0.6) return w.slice(0, i) + w.slice(i + 1);
  if (kind < 0.78) return w.slice(0, i) + near[Math.floor(r() * near.length)] + w.slice(i + 1);
  if (kind < 0.9) return w.slice(0, i) + c + w.slice(i);
  return w.slice(0, i) + near[Math.floor(r() * near.length)] + w.slice(i);
}
/** Every word of four letters or more, and some of three, slipped once: [the words before it, the slip, the word]. */
export function slips(lines, seed, real) {
  const r = chance(seed), out = [];
  for (const line of lines) {
    const words = line.split(/\s+/); let before = [];
    for (const raw of words) {
      const w = /^[A-Za-z']+/.exec(raw)?.[0] ?? '';
      if (w.length > 2 && /^[a-z]+$/.test(w)) { const s = slip(w, r); if (s !== w && !real(s)) out.push([before, s, w]); }
      before = /[.?!:]$/.test(raw) ? [] : [...before, w || raw];
    }
  }
  return out;
}
export function tally(f, set, ok = (got, want) => got.toLowerCase() === want.toLowerCase()) {
  const t = { of: 0, right: 0, wrong: 0, missed: 0, bad: [] };
  for (const [before, typed, want] of set) {
    const out = f.find({ word: typed, before, end: ' ' }); t.of++;
    if (!out) t.missed++; else if (!out.join && ok(out.text, want)) t.right++; else { t.wrong++; t.bad.push(`${before.slice(-2).join(' ')} [${typed}] → ${out.text} (${want})`); }
  }
  return t;
}
export function alarms(f, lines) {
  const t = { words: 0, alarms: 0, bad: [] };
  for (const l of lines) { const { fixes } = type(f, l); t.words += l.split(/\s+/).length; t.alarms += fixes.length; for (const x of fixes) t.bad.push(`${x.was} → ${x.text}  (${l})`); }
  return t;
}
export const misspellings = () => rows('test/typos/misspellings.txt').map((l) => l.split(' ')).map(([typed, ...want]) => [['the'], typed, want.join(' ')]);
export const sentences = () => rows('test/typos/sentences.txt');
export const texts = (f) => rows(`test/typos/${f}.txt`);
export const realIn = (d) => (w) => d.real.has(w);
export { rows };

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const show = process.argv.includes('--misses'), f = fixer(), pc = (a, b) => (b ? ((a / b) * 100).toFixed(1) + '%' : '–');
  const slipped = [1, 2, 3, 4, 5].flatMap((s) => slips(sentences(), s, realIn(dataFor())));
  for (const [name, x] of [['old', oldFixer], ['new', f]]) {
    console.log('\n' + name);
    for (const [what, set] of [['real misspellings', existsSync(new URL('./typos/misspellings.txt', import.meta.url)) ? misspellings() : []], ['slips of the fingers', slipped]]) {
      const t = tally(x, set); console.log(`  ${what}: ${t.of}, right ${t.right} (${pc(t.right, t.of)}), wrong ${t.wrong}, missed ${t.missed}; of its fixes ${pc(t.right, t.right + t.wrong)} right`);
      if (show) console.log(t.bad.map((b) => '      ' + b).join('\n'));
    }
    for (const what of ['sentences', 'names', 'turkish', 'other']) { const t = alarms(x, texts(what)); console.log(`  ${what}: ${t.words} words, ${t.alarms} false alarms`); if (show || t.alarms < 12) console.log(t.bad.map((b) => '      ' + b).join('\n')); }
  }
}
