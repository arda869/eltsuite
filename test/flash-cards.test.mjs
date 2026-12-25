// What a flashcard asks for, on its own: the words with their marks (src/flash/text.ts), the two sides,
// IPA, the gap in the example, listening and the preview teachers see (src/flash/sides.ts).
// Run: node --test test/flash-cards.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/flash/text.ts'; export * from './src/flash/sides.ts'; export { check } from './src/flash/scoring.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false });
const target = new URL(`./.flash-cards-${process.pid}.mjs`, import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const F = await import(target.href);
await unlink(target);

const look = { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' };
// The fields older sets had: IPA first on the back.
const OLDER = {
  fields: [
    { id: 'word', name: 'Word', type: 'text' }, { id: 'pic', name: 'Picture', type: 'image' }, { id: 'ipa', name: 'Pronunciation', type: 'ipa' },
    { id: 'meaning', name: 'Meaning', type: 'text' }, { id: 'example', name: 'Example', type: 'rich' }, { id: 'audio', name: 'Recording', type: 'audio' },
  ],
  front: ['word', 'pic'], back: ['ipa', 'meaning', 'example', 'audio'], look,
};
const para = (...content) => ({ type: 'doc', content: [{ type: 'paragraph', content }] });
const text = (t, marks) => ({ type: 'text', text: t, ...(marks ? { marks } : {}) });
const card = (f, more = {}) => ({ id: 'c1', order: 0, f, ...more });
const putOff = card({ word: 'put off', ipa: 'ˌpʊt ˈɒf', meaning: 'postpone', example: 'We had to put off the trip.' }, { gap: { field: 'example', text: 'put off', at: 10 } });

// ------------------------------------------------------------------ marks

test('marked words keep their words: what learners type is the plain text', () => {
  const doc = para(text('put', [{ type: 'sstress', attrs: { l: 'strong' } }]), text(' '), text('off', [{ type: 'speechSound', attrs: { k: 'weak' } }]));
  assert.equal(F.plainOf(doc), 'put off');
  assert.ok(F.hasMarks(doc));
  assert.ok(!F.hasMarks(para(text('put off'))));
  // Linking between words is a node, not a mark: it still counts as marked, and adds no letters.
  const linked = para(text('put'), { type: 'plink', attrs: { k: 'link' } }, text(' off'));
  assert.ok(F.hasMarks(linked));
  assert.equal(F.plainOf(linked), 'put off');
  // Word stress gives its syllables; IPA is left out of the words when asked.
  const stressed = para({ type: 'stress', attrs: { syllables: ['re', 'luc', 'tant'], stress: 1 } }, text(' '), { type: 'ipa', attrs: { text: 'rɪˈlʌktənt' } });
  assert.equal(F.plainOf(stressed, { ipa: false }), 'reluctant');
  assert.equal(F.plainOf(stressed), 'reluctant /rɪˈlʌktənt/');
  // Two paragraphs are two lines; pieces of one line run on (they used to break at each mark).
  assert.equal(F.plainOf({ type: 'doc', content: [{ type: 'paragraph', content: [text('a '), text('b', [{ type: 'bold' }])] }, { type: 'paragraph', content: [text('c')] }] }), 'a b\nc');
});

test('a side keeps its marked words for showing, and its plain words for checking', () => {
  const doc = para(text('put', [{ type: 'sstress', attrs: { l: 'strong' } }]), text(' off'));
  const s = F.sidesOf(OLDER, card({ word: doc, meaning: 'postpone' }));
  assert.equal(s.front, 'put off');
  assert.deepEqual(s.frontDoc, doc);
  assert.equal(s.backDoc, undefined, 'plain words have no document to draw');
});

// ------------------------------------------------------------------ IPA is never the answer

test('IPA first on the back never becomes the answer to write', () => {
  const s = F.sidesOf(OLDER, putOff);
  assert.equal(s.back, 'postpone', 'the meaning is the back’s answer, not the IPA');
  assert.equal(s.backField, 'meaning');
  assert.ok(!/ʊ/.test(s.front + s.back), 'IPA is in neither answer');
  // IPA goes with the expression: beside it when it is shown, and only after it is written.
  assert.equal(s.frontIpa, 'ˌpʊt ˈɒf');
  assert.equal(F.promptOf(s, 'front').backIpa, 'ˌpʊt ˈɒf', 'written for the meaning, the IPA comes with the answer');
  assert.equal(F.promptOf(s, 'front').frontIpa, undefined, 'and is not a hint in the prompt');
});

test('a side with only IPA shows it, and has nothing to write', () => {
  const cfg = { fields: [{ id: 'w', name: 'Word', type: 'text' }, { id: 'i', name: 'IPA', type: 'ipa' }], front: ['w'], back: ['i'], look };
  const s = F.sidesOf(cfg, card({ w: 'thought', i: 'θɔːt' }));
  assert.equal(s.back, '');
  assert.equal(s.backIpa, 'θɔːt', 'read the IPA, write the word');
  assert.ok(F.showsFront(F.promptOf(s, 'front')));
  const p = F.previewOf(cfg, card({ w: 'thought', i: 'θɔːt' }), 'test', 'back', true);
  assert.match(p.skipped, /only IPA/, 'asked for the back, the card is left out and the preview says why');
  const q = F.previewOf(cfg, card({ w: 'thought', i: 'θɔːt' }), 'test', 'front', true);
  assert.equal(q.answer, 'thought');
  assert.equal(q.ipa, 'θɔːt');
});

// ------------------------------------------------------------------ what each card asks for

test('the teacher chooses the expression, the meaning and the example', () => {
  const cfg = {
    fields: [{ id: 'm', name: 'Meaning', type: 'text' }, { id: 'x', name: 'Phrase', type: 'text' }, { id: 's', name: 'Sentence', type: 'text' }, { id: 't', name: 'Translation', type: 'text' }],
    front: ['m'], back: ['t', 'x', 's'], look, roles: { target: 'x', meaning: 'm' },
  };
  const r = F.rolesOf(cfg);
  assert.deepEqual([r.target, r.meaning, r.example], ['x', 'm', 's'], 'a field called Sentence is the example');
  const c = card({ m: 'make a reservation', x: 'book a room', s: 'Can I book a room for two nights?', t: 'reservar' });
  const s = F.sidesOf(cfg, c);
  assert.equal(s.back, 'book a room', 'the chosen expression leads its side, before the translation');
  assert.equal(s.frontCue.text, 'Can I ________ for two nights?', 'the meaning side shows the example with a gap');
  // Spell asks for the expression, wherever it is.
  assert.equal(F.targetFirst(cfg, s).front, 'book a room');
  // No example: the teacher can turn it off.
  const none = F.sidesOf({ ...cfg, roles: { ...cfg.roles, example: null } }, c);
  assert.equal(none.frontCue, undefined);
});

test('prompts are made only from what a card has', () => {
  const p = F.previewOf(OLDER, card({ word: 'reluctant' }), 'test', 'back', true);
  assert.equal(p.prompt, 'reluctant');
  assert.match(p.skipped, /no answer/);
  const sides = F.sidesOf(OLDER, card({ pic: 'https://example.org/cat.png', meaning: 'a small animal' }));
  assert.equal(sides.front, '');
  assert.equal(sides.frontPic, 'https://example.org/cat.png');
  assert.ok(F.showsFront(sides), 'a picture is a prompt');
});

// ------------------------------------------------------------------ the gap in the example

test('“put off” hidden in “We had to put off the trip”: learners see the sentence with that gap', () => {
  const s = F.sidesOf(OLDER, putOff);
  const asked = F.promptOf(s, 'front'); // see the back, write the front
  assert.equal(asked.frontCue.text, 'We had to ________ the trip.');
  assert.equal(asked.frontCue.gap, 'put off');
  assert.equal(asked.back, 'put off');
  assert.equal(s.backCue.gap, 'put off');
  // Shown with the expression, the example has it in bold, not hidden.
  const shown = F.sidesOf({ ...OLDER, front: ['word', 'example'], back: ['meaning'] }, putOff);
  assert.equal(shown.frontCue.gap, undefined);
  assert.deepEqual(shown.frontCue.doc.content[0].content.map((n) => [n.text, (n.marks ?? []).map((m) => m.type).join()]), [['We had to ', ''], ['put off', 'bold'], [' the trip.', '']]);
  // Turned over after the expression has been read, the back gives the words back, in bold.
  const back = F.revealed(s.backCue);
  assert.equal(back.text, 'We had to put off the trip.');
  assert.equal(back.gap, undefined);
  assert.deepEqual(back.doc.content[0].content.map((n) => [n.text, (n.marks ?? []).map((m) => m.type).join()]), [['We had to ', ''], ['put off', 'bold'], [' the trip.', '']]);
  assert.equal(F.revealed(undefined), undefined);
});

test('the gap keeps the sentence’s marks and hides the right words when they come twice', () => {
  const ex = para(text('Off we go. We had to put '), text('off', [{ type: 'speechSound', attrs: { k: 'weak' } }]), text(' the '), text('trip', [{ type: 'sstress', attrs: { l: 'strong' } }]), text('.'));
  const line = F.lineOf(ex);
  const at = line.indexOf('put');
  const gap = F.gapFor(ex, 'example', at, at + 'put off'.length);
  assert.deepEqual(gap, { field: 'example', text: 'put off', at });
  const c = card({ word: 'put off', meaning: 'postpone', example: ex }, { gap });
  const cue = F.promptOf(F.sidesOf(OLDER, c), 'front').frontCue;
  assert.equal(cue.text, 'Off we go. We had to ________ the trip.');
  const nodes = cue.doc.content[0].content;
  assert.ok(nodes.some((n) => n.text === 'trip' && n.marks?.[0]?.type === 'sstress'), 'the stress on “trip” is still there');
  assert.ok(!nodes.some((n) => n.marks?.some((m) => m.type === 'speechSound')), 'the hidden words take their marks with them');
  // Words of one word are whole words: “off” is not found inside “offer”.
  assert.equal(F.findWords('We made an offer.', 'off'), null);
  assert.equal(F.findWords('a book, then book a room', 'book a room').start, 13);
});

test('a gap whose words are no longer in the example is not used', () => {
  const changed = { ...putOff, f: { ...putOff.f, example: 'We postponed the trip.' } };
  assert.equal(F.gapOf(changed, 'example'), null);
  assert.equal(F.sidesOf(OLDER, changed).backCue.gap, undefined, 'the sentence shows as it is');
});

test('the expression with a regular ending is found, and hidden as it is written there', () => {
  const at = (line, words) => { const h = F.findForm(line, words); return h && line.slice(h.start, h.end); };
  assert.equal(at('The plane takes off at six.', 'take off'), 'takes off');
  assert.equal(at('We’re planning a trip.', 'plan'), 'planning');
  assert.equal(at('She carried it home.', 'carry'), 'carried');
  assert.equal(at('He watches it.', 'watch'), 'watches');
  assert.equal(at('We are taking off.', 'take off'), 'taking off');
  for (const [line, words] of [['The plane is late.', 'plan'], ['Take care.', 'car'], ['A good card.', 'car'], ['I am staring.', 'star'], ['We set out.', 'put off']]) assert.equal(at(line, words), null, `${words} isn’t in “${line}”`);
  const s = F.promptOf(F.sidesOf(OLDER, card({ word: 'take off', meaning: 'leave the ground', example: 'The plane takes off at six.' })), 'back');
  const cue = s.frontCue ?? s.backCue;
  assert.equal(cue.gap, 'takes off');
  assert.equal(cue.text, 'The plane ________ at six.');
});

test('the words in the gap count as well as the expression', () => {
  const c = card({ word: 'put off', meaning: 'postpone', example: 'We put it off until May.' }, { gap: { field: 'example', text: 'put it off' } });
  const asked = F.promptOf(F.sidesOf(OLDER, c), 'front');
  assert.equal(asked.frontCue.text, 'We ________ until May.');
  assert.deepEqual(F.withGap({ alts: ['postpone it'] }, asked).alts, ['postpone it', 'put it off']);
  assert.deepEqual(F.withGap({ alts: [] }, F.promptOf(F.sidesOf(OLDER, putOff), 'front')).alts, [], 'the same words are not listed twice');
});

test('every way of writing a card’s word counts the words that fill its gap', async () => {
  const c = card({ word: 'put off', meaning: 'postpone', example: 'We put it off until May.' }, { gap: { field: 'example', text: 'put it off' } });
  const s = F.sidesOf(OLDER, c), rule = F.withGap({ alts: [] }, F.promptOf(s, 'front'));
  assert.equal(F.check('put it off', s.front, rule), 'right');
  const { readFile } = await import('node:fs/promises');
  for (const f of ['Modes.tsx', 'Session.tsx']) for (const line of (await readFile(new URL(`../src/flash/${f}`, import.meta.url), 'utf8')).split('\n')) if (/= check\(/.test(line)) assert.match(line, /withGap\(|rule\b/, `${f}: ${line.trim()}`);
});

// ------------------------------------------------------------------ listening

test('listening uses the recording, else a voice, else it is off with a reason', () => {
  const rec = F.sidesOf(OLDER, card({ word: 'put off', audio: 'https://example.org/put-off.mp3' }));
  assert.equal(F.listenOf(rec, false).how, 'recording');
  const plain = F.sidesOf(OLDER, card({ word: 'put off' }));
  assert.equal(F.listenOf(plain, true).how, 'voice');
  const off = F.listenOf(plain, false);
  assert.equal(off.how, 'off');
  assert.match(off.why, /no recording/);
  assert.match(off.why, /no English voice/);
  const set = F.listening(OLDER, [card({ word: 'a' }), { ...card({ word: 'b', audio: 'https://example.org/b.mp3' }), id: 'c2' }], false);
  assert.deepEqual([set.on, set.recorded, set.why], [1, 1, undefined]);
  const none = F.listening(OLDER, [card({ word: 'a' })], false);
  assert.equal(none.on, 0);
  assert.match(none.why, /No card has a recording yet/);
});

// ------------------------------------------------------------------ the preview after copying

test('the preview shows the exact prompt, sound and answer for each way', () => {
  const write = F.previewOf(OLDER, putOff, 'write', 'back', false);
  assert.equal(write.prompt, 'postpone');
  assert.equal(write.cue.text, 'We had to ________ the trip.');
  assert.equal(write.answer, 'put off');
  assert.equal(write.ipa, undefined, 'no IPA hint in the prompt');
  const spell = F.previewOf(OLDER, putOff, 'spell', 'back', true);
  assert.deepEqual([spell.hear.how, spell.hear.text, spell.answer], ['voice', 'put off', 'put off']);
  const spellOff = F.previewOf(OLDER, putOff, 'spell', 'back', false);
  assert.match(spellOff.skipped, /no recording/);
  const alts = F.previewOf(OLDER, { ...putOff, alts: { word: ['postpone'] } }, 'write', 'back', true);
  assert.deepEqual(alts.also, ['postpone']);
  const flip = F.previewOf(OLDER, putOff, 'flashcards', 'back', true);
  assert.deepEqual([flip.prompt, flip.answer, flip.ipa], ['put off', 'postpone', 'ˌpʊt ˈɒf']);
});

test('a Test is made only from cards with something to ask and an answer', () => {
  // Cards with only a front, or only IPA on the back, give a test nothing to ask: no cards are askable,
  // so Test says what it needs instead of scoring 0 of 0.
  const frontOnly = [{ ...card({ word: 'put off' }), id: 'f1' }, { ...card({ word: 'look after' }), id: 'f2', order: 1 }];
  assert.deepEqual(F.askable(OLDER, frontOnly, 'back'), []);
  const ipaOnly = [card({ word: 'put off', ipa: 'ˌpʊt ˈɒf' })];
  assert.deepEqual(F.askable(OLDER, ipaOnly, 'back'), []);
  assert.deepEqual(F.askable(OLDER, [putOff, ...frontOnly], 'back').map((c) => c.id), ['c1']);
  assert.equal(F.askable(OLDER, [putOff], 'front').length, 1, 'asked the other way round, the meaning is shown and the word is the answer');
});
