// Schwa knows every thing in the app, and finds it. Run `npm run schwa` after adding an element, a game, an app, a
// menu row, a setting or a shortcut: this test says when what it knows is behind the app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { known } from '../scripts/schwa-known.mjs';
import { ANSWERS } from '../functions/schwa/answers.js';
import { SHORT } from '../functions/schwa/short.js';
import { COVERED, entryOf, KNOWN } from '../functions/schwa/known.js';
import { DATA } from '../functions/schwa/known.data.js';
import { match, related } from '../functions/schwa/match.js';
import { measure, NEW, unknownIds } from './schwa/measure.mjs';

test('what Schwa knows is up to date with the app', async () => {
  assert.equal(readFileSync(new URL('../functions/schwa/known.data.js', import.meta.url), 'utf8'), await known(), 'Run npm run schwa');
});
test('every element, game, app, setting, menu row, shortcut and style has an entry with words in it', () => {
  const ids = [...DATA.add.map(([k]) => `add:${k}`), ...DATA.apps.map(([k]) => `app:${k}`), ...DATA.settings.map(([n]) => `set:${n}`), ...DATA.classSettings.flatMap(([s, rows]) => [`cls:${s}`, ...rows.map((r) => `cls:${s}/${r}`)]), ...DATA.shortcuts.map(([k]) => `key:${k}`), ...DATA.styles.map((s) => `style:${s}`), 'file:kinds', 'import:kinds'];
  for (const id of ids) { const e = entryOf(id); assert.ok(e?.a.length > 10, id); }
  for (const [, at, name] of DATA.menus) { const k = [...at, name].join('/'); assert.ok(entryOf(`menu:${k}`) || [...COVERED].some((c) => c.endsWith(`item:${name}`) || c === `menu:${name}`), k); }
  for (const [k, name] of DATA.games) assert.ok(entryOf(`add:mini-${k}`), name);
  for (const [, label] of DATA.kinds) assert.ok(entryOf('file:kinds').keys.includes(label), label);
  for (const [, label] of DATA.imports) assert.ok(entryOf('import:kinds').keys.includes(label), label);
  assert.equal(new Set([...ANSWERS, ...KNOWN].map((e) => e.id)).size, ANSWERS.length + KNOWN.length, 'an id twice');
});
test('there are at least 250 written answers, and their short words belong to one of them', () => {
  assert.ok(ANSWERS.length >= 250);
  for (const id of Object.keys(SHORT)) assert.ok(ANSWERS.some((a) => a.id === id), id);
});
test('how to add each element is found by its own name', () => {
  const lost = DATA.add.filter(([k]) => !k.includes('/')).filter(([k, , , , , type]) => { const r = match(`how do I add a ${type}`); return !(r.answer ? [`add:${k}`].includes(r.answer.id) || !r.answer.id.startsWith('add:') : r.near.length); }).map(([k]) => k);
  assert.deepEqual(lost, []);
  assert.equal(match('how do I add a timeline').answer?.id, 'add:timeline');
  assert.match(entryOf('add:timeline').a, /press Add to task, type “timeline”/);
});
test('teachers’ questions: few wrong, never “not about ELT Suite”, and the needed fact is among those sent', () => {
  assert.deepEqual(unknownIds(), []);
  const r = measure(), n = measure({ questions: NEW });
  assert.ok(r.all >= 500);
  assert.ok(r.wrong.length < r.all * 0.02, `wrong: ${r.wrong.join('\n')}`);
  assert.ok(n.wrong.length < n.all * 0.02, `wrong, of the newer questions: ${n.wrong.join('\n')}`);
  assert.equal(r.told.length + n.told.length, 0);
  assert.ok(r.found >= r.needed * 0.97 && n.found >= n.needed * 0.97, `not sent: ${[...r.missing, ...n.missing].join('\n')}`);
});
test('a question that goes on from the last one is left to the server, and an answer has related questions', () => {
  for (const q of ['and on paper?', 'how do I delete it?', 'what about learners?']) { assert.equal(match(q, { after: true }).kind, 'near', q); }
  for (const a of ANSWERS) for (const x of related(a.id)) assert.ok(entryOf(x.id) && x.id !== a.id, a.id);
});
