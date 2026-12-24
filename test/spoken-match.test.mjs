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

test('other fair names are understood, and never taken from another card', async () => {
  const { build } = await import('esbuild');
  const b = await build({ stdin: { contents: "export * from './src/lib/otherNames.ts'; export * from './src/lib/spokenMatch.ts'; export { FISH_EXAMPLES } from './src/communicative/examples.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
  const n = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64'));
  const hears = (set, said) => { const words = n.FISH_EXAMPLES.find(e => e.id === set).cards.map(c => c.title); return n.matchSpoken(said, words.map(w => ({ id: w, parts: [n.namesFor(w, words)] }))).sure; };
  for (const [set, said, word] of [['food', 'do you have any chips', 'crisps'], ['food', 'do you have any bread', 'toast'], ['food', 'do you have any orange juice', 'juice'], ['food', 'do you have an orange', 'orange'], ['food', 'do you have any peanuts', 'nuts'],
    ['clothes', 'have you got a t-shirt', 'T-shirt'], ['clothes', 'have you got a shirt', 'shirt'], ['clothes', 'do you have a sweater', 'jumper'], ['clothes', 'do you have any glasses', 'sunglasses'], ['classroom', 'do you have an eraser', 'rubber'], ['classroom', 'do you have a pencil', 'pencil'],
    ['classroom', 'do you have any coloured pencils', 'coloured pencils'], ['classroom', 'do you have a notebook', 'notebook'], ['classroom', 'do you have a book', 'book'], ['house', 'do you have a couch', 'sofa'], ['house', 'do you have a tv', 'television'], ['animals', 'do you have a chicken', 'hen']]) assert.equal(hears(set, said), word, said);
  assert.deepEqual(n.namesFor('hen', ['hen', 'chicken']), ['hen'], 'a chicken of its own is only the chicken');
  // Every word of every ready set is understood as itself.
  for (const e of n.FISH_EXAMPLES) for (const c of e.cards) assert.equal(hears(e.id, `do you have ${c.title}`), c.title);
});
