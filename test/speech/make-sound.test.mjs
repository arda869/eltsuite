// The steps behind Make a listening and Make a song: which lines need a voice, what a change costs and how it is undone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const out = await build({ entryPoints: ['src/lib/makeSound.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'));
let n = 0; const id = () => 'n' + ++n;
const voices = ['marin', 'cedar', 'coral', 'ash'].map((v) => ({ id: v, label: v })), ABOUT = { marin: 'warm, higher', cedar: 'calm, lower', coral: 'bright, higher', ash: 'clear, lower' };
const take = (s = 1) => ({ samples: new Float32Array(24000 * s), rate: 24000, transcript: '' });
const line = (id, speaker, text, more = {}) => ({ id, speaker, text, direction: '', ...more });
const cast = () => ({ way: 'natural', people: m.startPeople(2) });
const lines = [line('1', 'a', 'Hello.'), line('2', 'b', 'Hi.'), line('3', 'a', 'Bye.')];
const made = (ls, c) => new Map(ls.map((l) => [m.keyOf(l, c), take()]));

test('only written lines without a voice are made', () => {
  const c = cast(), takes = made([lines[0]], c);
  assert.deepEqual(m.toMake([...lines, line('4', 'b', '  ')], c, takes).map((l) => l.id), ['2', '3']);
  assert.equal(m.allReady(lines, c, takes), false);
  assert.equal(m.allReady(lines, c, made(lines, c)), true);
  assert.equal(m.allReady([line('4', 'b', '')], c, takes), false);
});
test('changing one line, one voice or how people speak remakes only what it touches', () => {
  const c = cast(), takes = made(lines, c);
  assert.deepEqual(m.toMake([lines[0], { ...lines[1], text: 'Hi there.' }, lines[2]], c, takes).map((l) => l.id), ['2']);
  assert.deepEqual(m.toMake([lines[0], { ...lines[1], direction: 'Whisper.' }, lines[2]], c, takes).map((l) => l.id), ['2']);
  assert.deepEqual(m.toMake(lines, { ...c, people: [c.people[0], { ...c.people[1], voice: 'ash' }] }, takes).map((l) => l.id), ['2']);
  assert.deepEqual(m.toMake(lines, { ...c, way: 'careful' }, takes).map((l) => l.id), ['1', '2', '3']);
  // A name, a pause or a new order costs nothing.
  assert.equal(m.toMake([lines[2], { ...lines[0], gap: 0.6 }, lines[1]], { ...c, people: c.people.map((p) => ({ ...p, name: 'X' })) }, takes).length, 0);
});
test('a change is warned about once voices would go, and going back finds them all', () => {
  const c = cast(), takes = made(lines, c), careful = { ...c, way: 'careful' };
  assert.equal(m.lostVoices(lines, c, careful, takes), 3);
  const kept = m.castToGoBack(lines, undefined, c, careful, takes);
  assert.equal(kept.way, 'natural');
  // A second change still goes back to where the voices are, not to the change before it.
  const both = { way: 'careful', people: [{ ...c.people[0], voice: 'coral', name: 'Guest' }, c.people[1]] };
  const still = m.castToGoBack(lines, kept, careful, both, takes);
  assert.equal(still.way, 'natural');
  const back = m.backTo(both.people, still);
  assert.equal(m.toMake(lines, back, takes).length, 0);
  assert.equal(back.people[0].name, 'Guest', 'a new name stays');
  assert.equal(m.castToGoBack(lines, still, both, back, takes), undefined, 'nothing to win back');
  assert.equal(m.castToGoBack(lines, undefined, c, careful, new Map()), undefined, 'no voices, no warning');
});
test('a script is read with its names, or shared between the people there are', () => {
  const r = m.readScript('Alex: Hello\nSam: Hi\nalex: Bye', m.startPeople(2), voices, id);
  assert.deepEqual(r.people.map((p) => p.name), ['Alex', 'Sam']);
  assert.deepEqual(r.lines.map((l) => l.text), ['Hello', 'Hi', 'Bye']);
  assert.equal(r.lines[0].speaker, r.lines[2].speaker);
  assert.deepEqual(m.readScript('One\nTwo\nThree', m.startPeople(2), voices, id).lines.map((l) => l.speaker), ['a', 'b', 'a']);
  assert.equal(m.readScript('Anna: One', m.startPeople(2), voices, id).people.length, 1);
  assert.match(m.readScript('', m.startPeople(2), voices, id), /first/);
  assert.match(m.readScript(Array(41).fill('x').join('\n'), m.startPeople(2), voices, id), /41 lines/);
  assert.match(m.readScript(Array.from({ length: 9 }, (_, i) => `P${i}: x`).join('\n'), m.startPeople(2), voices, id), /9 people/);
  assert.match(m.readScript('x'.repeat(1201), m.startPeople(2), voices, id), /too long/);
});
test('a draft brings names, voices that suit them and its directions, and leaves what the teacher named', () => {
  const people = m.startPeople(2), d = { lines: [{ speaker: 'a', text: 'Hello.', direction: 'kindly' }, { speaker: 'b', text: 'Mm-hm.', direction: '', begins: 'over' }], people: [{ id: 'a', name: 'Guest', voice: 'lower' }, { id: 'b', name: 'Receptionist', voice: 'lower' }] };
  const r = m.fromDraft(d, people, (v) => ABOUT[v] ?? '', voices, id);
  assert.deepEqual(r.people.map((p) => [p.name, p.voice]), [['Guest', 'cedar'], ['Receptionist', 'ash']]);
  assert.deepEqual(r.lines.map((l) => l.text), ['(kindly) Hello.', 'Mm-hm.']);
  assert.equal(r.lines[1].begins, 'over');
  const kept = m.fromDraft(d, [{ ...people[0], name: 'Mia', voice: 'coral', named: true }, people[1]], (v) => ABOUT[v] ?? '', voices, id);
  assert.deepEqual(kept.people[0], { ...people[0], name: 'Mia', voice: 'coral', named: true });
  // An older server gives lines only.
  assert.deepEqual(m.fromDraft({ lines: d.lines }, people, () => '', voices, id).people.map((p) => p.name), ['Speaker A', 'Speaker B']);
});
test('Enter gives the rest of the line to the next person, and lines move', () => {
  const s = m.splitLine(lines, m.startPeople(2), '1', 2, 3, 'new');
  assert.deepEqual(s.slice(0, 2).map((l) => [l.id, l.speaker, l.text]), [['1', 'a', 'He'], ['new', 'b', 'lo.']]);
  assert.deepEqual(m.moveLine(lines, '3', -1).map((l) => l.id), ['1', '3', '2']);
  assert.equal(m.moveLine(lines, '1', -1), lines);
});
test('what goes on the timeline: words without directions, the chosen pause, and how each line was made', () => {
  const c = { ...cast(), way: 'messy' }, ls = [line('1', 'a', '(laughs) So I said—'), line('2', 'b', 'No!', { begins: 'cuts' }), line('3', 'a', 'Yes.', { gap: 1.2, begins: 'over' })];
  const rows = m.rowsOf(ls, c, made(ls, c));
  assert.equal(rows[0].text, 'So I said—');
  assert.equal(rows[0].ai.words, '(laughs) So I said—');
  assert.equal(rows[2].gap, 1.2);
  assert.equal(rows[2].ai.begins, 'after', 'a pause chosen by the teacher is not an overlap');
  assert.ok(rows.every((r) => r.ai.way === 'messy' && r.take));
  assert.notEqual(m.soundKey(ls, c), m.soundKey(ls.map((l) => ({ ...l, gap: 0 })), c));
});
test('a name for something without one', () => {
  assert.equal(m.nameFrom('A hotel guest asks about breakfast.\nMore', 'Listening'), 'A hotel guest asks about breakfast');
  assert.equal(m.nameFrom('  ', 'Listening'), 'Listening');
  assert.ok(m.nameFrom('word '.repeat(40), 'x').length <= 61);
});
