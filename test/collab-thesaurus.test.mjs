// Synonyms (src/collab/thesaurus), without a browser: word forms both ways, a and an, and what the files hold.
// Run: node test/collab-thesaurus.test.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { build } from 'esbuild';
const load = async (f) => { const r = await build({ entryPoints: [f], bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent' }); return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')); };
const { inForm, basesOf, caseLike, articleFor } = await load('src/collab/thesaurus/forms.ts');
for (const [w, form, pos, want] of [['stroll', 'ed', 'v', 'strolled'], ['stop', 'ing', 'v', 'stopping'], ['travel', 'ed', 'v', 'travelled'], ['visit', 'ing', 'v', 'visiting'], ['make', 'ing', 'v', 'making'], ['agree', 'ing', 'v', 'agreeing'], ['lie', 'ing', 'v', 'lying'], ['try', 'ed', 'v', 'tried'], ['write', 'en', 'v', 'written'], ['go', 's', 'v', 'goes'], ['set off', 'ing', 'v', 'setting off'], ['give up', 'ed', 'v', 'gave up'], ['open', 'ing', 'v', 'opening'], ['enter', 'ed', 'v', 'entered'], ['show', 'ing', 'v', 'showing'],
  ['child', 'pl', 'n', 'children'], ['city', 's', 'n', 'cities'], ['art teacher', 's', 'n', 'art teachers'], ['point of view', 's', 'n', 'points of view'], ['woman', 's', 'n', 'women'], ['big', 'er', 'a', 'bigger'], ['happy', 'est', 'a', 'happiest'], ['cheerful', 'er', 'a', 'more cheerful'], ['good', 'est', 'a', 'best'], ['large', 'er', 'a', 'larger']]) assert.equal(inForm(w, form, pos), want, w + ' ' + form);
const has = (w, base, form) => assert.ok(basesOf(w).some((b) => b.base === base && b.form === form), `${w} → ${base}: ${JSON.stringify(basesOf(w))}`);
has('walked', 'walk', 'ed'); has('said', 'say', 'ed'); has('making', 'make', 'ing'); has('stopped', 'stop', 'ed'); has('happier', 'happy', 'er'); has('children', 'child', 'pl'); has('books', 'book', 's'); has('written', 'write', 'en'); has('cities', 'city', 's'); has('better', 'good', 'er'); has('happy', 'happy', '');
assert.ok(!basesOf('glass').some((b) => b.base === 'glas')); assert.ok(!basesOf('bed').some((b) => b.base === 'b'));
assert.equal(caseLike('Big', 'large'), 'Large'); assert.equal(caseLike('BIG', 'large'), 'LARGE'); assert.equal(caseLike('big', 'large'), 'large');
assert.deepEqual(['hour', 'university', 'unhappy', 'enormous', 'European', 'big', 'uninteresting'].map(articleFor), ['an', 'a', 'an', 'an', 'a', 'a', 'an']);
// The files: small, British, with their licence, and nothing coarse.
const { bucketOf } = await load('src/collab/thesaurus/bucket.js');
const names = readdirSync('public/thesaurus').filter((f) => f.endsWith('.json')); assert.equal(names.length, 256);
for (const n of names) assert.ok(statSync('public/thesaurus/' + n).size < 40_000, n);
assert.match(readFileSync('public/thesaurus/wordnet-license', 'utf8'), /Princeton University/);
const row = (w) => JSON.parse(readFileSync(`public/thesaurus/${bucketOf(w)}.json`, 'utf8'))[w];
assert.ok(row('big')[0][2].includes('large')); assert.ok(row('happy')[0][4].includes('unhappy')); assert.ok(JSON.stringify(row('important')).includes('significant'));
const all = JSON.stringify(names.map((n) => JSON.parse(readFileSync('public/thesaurus/' + n, 'utf8')))); for (const w of ['fuck', 'shit', 'nigger', 'whore', 'bitch', 'faggot', 'slut', 'cunt', 'negro', 'spastic', 'cripple', 'retard']) assert.ok(!all.includes(`"${w}"`), w);
assert.ok(!/"favorable"[^:]/.test(all) && all.includes('"favourable"'));
console.log('collab thesaurus: OK');
