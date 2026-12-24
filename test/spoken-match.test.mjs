// Matching what a learner said to a card and a person: kind to small slips, and never a guess.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const bundle = await build({ entryPoints: ['src/lib/spokenMatch.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { matchSpoken, yesOrNo, spokenWords } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const things = [['Omar', 'bike'], ['Omar', 'camera'], ['Ines', 'bike'], ['Ines', 'umbrella'], ['Theo', 'skateboard']].map(([set, card]) => ({ id: `${set} ${card}`, parts: [set, card] }));
const sure = said => matchSpoken(said, things).sure;
test('the words, said well or nearly', () => {
  assert.equal(sure('do you have Omar’s bike'), 'Omar bike');
  assert.equal(sure('have you got omar bike'), 'Omar bike');
  assert.equal(sure('Robin do you have Ines umbrela please'), 'Ines umbrella');
  assert.equal(sure('do you have Theo skate board'), 'Theo skateboard');
  assert.equal(sure(['do you have a mars bike', 'do you have Omars bike']), 'Omar bike', 'a second version from the browser is read too');
});
test('unsure: the likely ones are shown, and nothing is chosen', () => {
  const bike = matchSpoken('do you have the bike', things); assert.equal(bike.sure, undefined); assert.deepEqual(bike.maybe.sort(), ['Ines bike', 'Omar bike']);
  assert.ok(matchSpoken('do you have Omar', things).maybe.length >= 2);
  for (const nothing of ['', '   ', 'what is the time', 'erm']) assert.deepEqual(matchSpoken(nothing, things), { maybe: [] }, nothing);
});
test('short words one letter apart are not taken for each other', () => {
  const pens = [{ id: 'pen', parts: ['pen'] }, { id: 'pan', parts: ['pan'] }];
  assert.equal(matchSpoken('do you have a pen', pens).sure, 'pen'); assert.equal(matchSpoken('do you have a pan', pens).sure, 'pan'); assert.deepEqual(matchSpoken('do you have ten', pens).maybe, []);
});
test('one, some and any do not matter, plurals do not either', () => {
  const food = ['apples', 'a phone call', 'potatoes', 'the washing-up'].map(x => ({ id: x, parts: [x] }));
  for (const [said, is] of [['have you got an apple', 'apples'], ['do you have phone call', 'a phone call'], ['any potato', 'potatoes'], ['do you have washing up', 'the washing-up']]) assert.equal(matchSpoken(said, food).sure, is);
});
test('yes and no', () => {
  for (const x of ['Yes here you are', 'yeah', 'here you are', 'yes I do', 'Here it is']) assert.equal(yesOrNo(x), 'yes', x);
  for (const x of ['No sorry', 'sorry', 'no I don’t', 'I haven’t']) assert.equal(yesOrNo(x), 'no', x);
  for (const x of ['', 'maybe', 'yes no']) assert.equal(yesOrNo(x), null, x);
  assert.deepEqual(spokenWords('Omar’s 4 Café-bags'), ['omar', 'four', 'cafe', 'bags']);
});
