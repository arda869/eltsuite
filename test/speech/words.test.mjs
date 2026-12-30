// What was said while it is said, and the beginnings for a learner who has gone quiet. node --test test/speech/words.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const b = await build({ stdin: { contents: "export * from './src/speaking/talk/words.ts'; export * from './src/speaking/talk/stuck.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', logLevel: 'error' });
const m = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64'));

test('a partner who is interrupted has said only what was heard', () => {
  const text = 'The park sounds nice, but it might rain later. What about the museum?';
  assert.equal(m.heard(text, 0), '');
  const half = m.heard(text, 1.6); assert.ok(half.endsWith('…') && text.startsWith(half.slice(0, -1)) && half.length < text.length, half);
  assert.equal(m.heard(text, 60), text);
});
test('only finished turns with words in them are saved', () => {
  const turn = (role, text, open = false) => ({ id: text, role, text, at: 1, open });
  assert.deepEqual(m.turnsOf([turn('partner', ' Hi! '), turn('learner', ' '), turn('partner', 'And', true)]), [{ role: 'partner', text: 'Hi!', at: 1 }]);
  assert.equal(m.turnsOf([turn('learner', 'a'.repeat(3000))])[0].text.length, 2000);
});
test('beginnings fit what was just said, and are never a whole answer', () => {
  assert.match(m.starters('Nice. Why do you like it?')[0], /^Because/);
  assert.match(m.starters('It is late. What about the museum?')[0], /^That sounds good/);
  assert.match(m.starters('Do you eat meat?')[0], /^Yes, because/);
  assert.match(m.starters('Hello! What would you like to do?')[0], /^I’d like to/); assert.match(m.starters('What would you like?')[0], /^I’d like…/);
  for (const said of ['', 'I live near the sea.', 'Where shall we meet?', 'Hello! What would you like?']) { const s = m.starters(said); assert.equal(s.length, 3); assert.equal(s[2], 'Sorry, can you say that again?'); }
});
