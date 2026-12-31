// How a survey looks: a saved choice from a short list that never touches a question, an answer or a round.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { ARTS, LOOKS, cleanSurvey, dressed, forAnswerer, sameShape } from '../functions/surveys/model.js';
import { boardForm } from '../functions/surveys/board.js';

const out = await build({ stdin: { contents: `export { READY_SURVEYS } from './src/surveys/readyMade.ts'; export { blankSurvey } from './src/surveys/making.ts'; export { surveyColour } from './src/surveys/colour.ts'; export { sizeOf, titleSize, lookOf } from './src/surveys/look.tsx'; export { THEMES } from './src/lib/themes.ts';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(import.meta.url)});` }, jsx: 'automatic', external: ['react', 'react/jsx-runtime'], loader: { '.css': 'empty', '.woff2': 'empty' }, logLevel: 'error', plugins: [{ name: 'looks', setup(b) { b.onResolve({ filter: /^\.\/look[A-Z]/ }, (a) => ({ path: a.path, external: true })); } }] });
const file = out.outputFiles[0].text.replace(/from\s*"(react(?:\/jsx-runtime)?)"/g, (_, n) => `from "${import.meta.resolve(n)}"`);
const m = await import('data:text/javascript;base64,' + Buffer.from(file).toString('base64'));
const survey = (more = {}) => cleanSurvey({ intro: 'Hello', sections: [{ id: 's1', title: '', text: '', questions: [{ id: 'a', type: 'yesno', prompt: 'Did you enjoy it?' }, { id: 'b', type: 'text', prompt: 'Why?' }] }], ...more });

test('only the looks and pictures we know are kept, and none saved is Professional', () => {
  for (const look of LOOKS) for (const art of ARTS) { const s = survey({ look, art }); assert.equal(s.look, look); assert.equal(s.art, art); }
  for (const bad of ['Paper', 'constructor', '', 'paper"><script>', 3, null, {}, ['paper']]) { const s = survey({ look: bad, art: bad }); assert.ok(!('look' in s) && !('art' in s), String(bad)); }
  assert.equal(m.lookOf(survey()), 'professional');
});
test('a look changes nothing that anybody answers, and can change after answers have come in', () => {
  const was = survey({ colour: 'teal' }), now = survey({ colour: 'plum', look: 'letter', art: 'birds', intro: 'New words', sections: [] }), worn = dressed(was, now);
  assert.deepEqual({ ...worn, colour: 'teal', look: undefined, art: undefined }, { ...was, look: undefined, art: undefined });
  assert.deepEqual([worn.colour, worn.look, worn.art], ['plum', 'letter', 'birds']); assert.ok(sameShape(was, worn));
  // Back to no look at all is what an older survey has.
  const plain = dressed(worn, was); assert.ok(!('look' in plain) && !('art' in plain)); assert.deepEqual(dressed(worn, undefined).sections, was.sections);
});
test('people who answer and people who see a dashboard get the look, and nothing more with it', () => {
  const s = { ...survey({ look: 'bold', art: 'boat' }), secret: 'x' }, seen = forAnswerer(s); assert.deepEqual([seen.look, seen.art], ['bold', 'boat']); assert.ok(!('secret' in seen));
  const board = boardForm(s, new Set(['a'])); assert.deepEqual([board.look, board.art], ['bold', 'boat']); assert.deepEqual(board.sections[0].questions.map((q) => q.id), ['a']); assert.equal(board.intro, '');
});
test('every ready-made survey, and a blank one, starts Professional with a picture of its own', () => {
  assert.deepEqual([m.blankSurvey().look, m.blankSurvey().art], ['professional', 'hills']);
  const arts = m.READY_SURVEYS.map((r) => r.art); assert.ok(arts.every((a) => ARTS.includes(a))); assert.equal(new Set(arts).size, arts.length, 'each has its own');
});
test('white words can be read on every colour, and an older survey keeps the shade it had', () => {
  const light = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
  for (const t of m.THEMES) for (const look of [undefined, ...LOOKS]) assert.ok(1.05 / (light(m.surveyColour(t.key, look)) + .05) >= 4.5, `${t.key} ${look}`);
  assert.notEqual(m.surveyColour('teal'), m.surveyColour('teal', 'professional')); assert.equal(m.surveyColour('teal', 'paper'), m.surveyColour('teal', 'professional'));
});
test('long names and long questions are written smaller', () => {
  assert.deepEqual(['End of course', 'Professional development questionnaire', 'x '.repeat(30), 'x '.repeat(60)].map(m.titleSize), ['short', 'mid', 'long', 'most']);
  const q = (n, k = 2) => [{ prompt: 'x'.repeat(n), options: Array(k).fill('a') }]; assert.deepEqual([q(20), q(60), q(20, 5), q(100), q(20, 8), q(200)].map(m.sizeOf), ['short', 'mid', 'mid', 'long', 'long', 'most']);
});
test('the rules know the same looks and pictures as the server', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), of = (re) => JSON.parse(re.exec(rules)[1].replaceAll("'", '"'));
  assert.deepEqual(of(/get\('look', 'professional'\) in (\[[^\]]+\])/), LOOKS); assert.deepEqual(of(/get\('art', 'hills'\) in (\[[^\]]+\])/), ARTS);
});
