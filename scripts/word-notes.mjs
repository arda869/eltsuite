// Makes public/words: the pronunciation and word class the Flashcards app suggests as a teacher types.
// Run by hand when the lists change: node scripts/word-notes.mjs <pronunciations.csv> <folder of the word class index files>
// The two lists and their licences are named in public/words/licence.txt. Nothing is asked of a service while
// anyone uses the app: these are our own files, one for each first letter.
import { readFileSync, writeFileSync } from 'node:fs';
const [csv, dict] = process.argv.slice(2);
if (!csv || !dict) throw new Error('Give the pronunciation list and the word class folder.');

const VOWEL = /^[ˈˌ]?(?:[aeiouæɑɒɔəɛɜɪʊʌɐ])/;
const ONSETS = new Set('p b t d k g f v θ ð s z ʃ ʒ tʃ dʒ m n h l ɹ j w|p l|p ɹ|p j|b l|b ɹ|b j|t ɹ|t w|t j|d ɹ|d w|d j|k l|k ɹ|k w|k j|g l|g ɹ|g w|f l|f ɹ|f j|v j|θ ɹ|θ w|ʃ ɹ|s p|s t|s k|s m|s n|s l|s w|s f|m j|n j|h j|s p l|s p ɹ|s p j|s t ɹ|s t j|s k ɹ|s k w|s k j'.split('|').flatMap((x, i) => (i ? [x] : x.split(' '))));
const spell = (p) => p.replace(/ɛ/g, 'e').replace(/ɐ/g, 'ʌ').replace(/ɹ/g, 'r').replace(/g/g, 'ɡ');
/** The list marks stress before the vowel; a dictionary marks it before the syllable. */
function written(phones) {
  const vowels = phones.filter((p) => VOWEL.test(p)).length;
  const out = phones.map((p) => p.replace(/[ˈˌ]/, ''));
  if (vowels > 1) phones.forEach((p, i) => {
    const mark = p.match(/[ˈˌ]/)?.[0];
    if (!mark) return;
    let at = i;
    while (at > 0 && !VOWEL.test(phones[at - 1]) && (ONSETS.has(phones.slice(at - 1, i).join(' ')) || at === 1)) at--;
    if (phones.slice(0, at).every((x) => !VOWEL.test(x))) at = 0;
    out[at] = mark + out[at];
  });
  // After the main stress a learner's dictionary leaves the weaker mark out (/ˈdedlaɪn/).
  return out.map(spell).join('').replace(/(ˈ.*)ˌ/g, '$1');
}

const uses = {}; // word → { n, v, a, r }: how often each word class is met
for (const line of readFileSync(`${dict}/index.sense`, 'utf8').split('\n')) {
  const m = line.match(/^([a-z'-]+)%(\d)\S* \d+ \d+ (\d+)/);
  if (!m) continue;
  const c = { 1: 'n', 2: 'v', 3: 'a', 4: 'r', 5: 'a' }[m[2]];
  const u = (uses[m[1]] ??= {});
  u[c] = (u[c] ?? 0) + +m[3] + 0.2;
}
const small = {
  i: 'about above across after against along among around at before behind below beneath beside between beyond by despite down during except for from in inside into like near of off on onto opposite out outside over past since through throughout to towards under until up upon with within without',
  c: 'and but or nor so because although though unless while whereas if whether than',
  p: 'i you he she it we they me him her us them mine yours his hers ours theirs myself yourself himself herself itself ourselves themselves who whom what someone anyone everyone something anything everything nothing nobody somebody anybody everybody none',
  d: 'the a an this that these those my your our their its some any each every no which whose',
};
const fixed = {};
for (const [k, list] of Object.entries(small)) for (const w of list.split(' ')) fixed[w] ??= k;

const files = {};
let n = 0;
for (const line of readFileSync(csv, 'utf8').split('\n')) {
  const m = line.match(/^([A-Z][A-Z'-]*)(\((\d)\))?, (.+)$/);
  if (!m || (m[3] && m[3] !== '1')) continue;
  const w = m[1].toLowerCase();
  if (files[w[0]]?.[w]) continue;
  const u = uses[w] ?? {};
  const all = Object.values(u).reduce((a, b) => a + b, 0);
  const kinds = fixed[w] ?? Object.entries(u).filter(([, x]) => x >= all * 0.06).sort((a, b) => b[1] - a[1]).map(([k]) => k).join('');
  (files[w[0]] ??= {})[w] = written(m[4].trim().split(/\s+/)) + (kinds ? ' ' + kinds : '');
  n++;
}
for (const [l, words] of Object.entries(files)) writeFileSync(`public/words/${l}.json`, JSON.stringify(words));
console.log(`${n} words`);
