import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMANDS, KEPT, PLACES, SCREENS, SHORTCUTS, choices, comboFrom, isBrowserKey, isLetterKey, keysOf, leftToBrowser, whyNot } from '../src/lib/shortcutTable.ts';

const all = Object.entries(SHORTCUTS), macs = [false, true];
const keys = (id, mac) => [...keysOf(id, mac), ...(SHORTCUTS[id].also ?? [])];
const press = (key, code, mods = '') => ({ key, code, ctrlKey: mods.includes('c'), metaKey: mods.includes('m'), altKey: mods.includes('a'), shiftKey: mods.includes('s') });

test('two things never share a key in one place', () => {
  for (const mac of macs) for (const [screen, places] of Object.entries(SCREENS)) {
    const has = new Map();
    for (const [id, s] of all) if (s.places.some((p) => places.includes(p))) for (const k of keys(id, mac)) {
      assert.ok(!has.has(k), `${k} is both ${has.get(k)} and ${id} in ${screen}`);
      has.set(k, id);
    }
  }
  for (const place of Object.keys(PLACES)) for (const mac of macs) {
    const list = all.filter(([, s]) => s.places.includes(place)).flatMap(([id]) => keys(id, mac));
    assert.equal(new Set(list).size, list.length, place);
  }
});
test('every place is on a screen that is checked, or is writing', () => {
  const on = new Set(Object.values(SCREENS).flat());
  for (const p of Object.keys(PLACES)) assert.ok(on.has(p) || p === 'writing' || p === 'chats', p);
  for (const [id, s] of all) for (const p of s.places) assert.ok(PLACES[p], id + ' ' + p);
});
test('never Ctrl+Alt, and no browser key that is not on the short list', () => {
  for (const mac of macs) for (const [id] of all) for (const k of keys(id, mac)) {
    assert.ok(!(k.includes('Alt') && /Mod|Ctrl/.test(k)) , `${id} ${k}`);
    assert.ok(!isBrowserKey(k, mac) || KEPT.has(k), `${id} takes ${k} from the browser`);
  }
  assert.deepEqual([...KEPT].sort(), ['Mod+B', 'Mod+F', 'Mod+I', 'Mod+K', 'Mod+P', 'Mod+S', 'Mod+U']);
});
test('what shows or plays more to a class needs Shift, and learners have letters only in cards, games and players', () => {
  const free = ['flashcards', 'games', 'player'];
  for (const [id, s] of all) {
    if (s.toClass === 'more') for (const k of s.keys) assert.match(k, /^Shift\+[A-Z]$/, id);
    if (s.all && id !== 'shortcuts' && s.places.some((p) => !free.includes(p))) for (const k of s.keys) if (isLetterKey(k) && !s.listed) assert.ok(s.places.some((p) => free.includes(p)), `${id} ${k}`);
  }
  // F in class is the teacher’s; the rest of teaching has only the arrows, H and Shift+R.
  assert.deepEqual(all.filter(([, s]) => s.places.includes('teaching')).flatMap(([, s]) => s.keys).sort(), ['F', 'H', 'Left', 'PageDown', 'PageUp', 'Right', 'Shift+R']);
});
test('the letters are the ones on the person’s keyboard', () => {
  const is = (e, combo, mac = false) => assert.equal(comboFrom(e, mac), combo, JSON.stringify(e));
  is(press('z', 'KeyY', 'c'), 'Mod+Z'); is(press('y', 'KeyZ', 'c'), 'Mod+Y'); // German
  is(press('-', 'Slash', 'c'), 'Mod+-'); is(press('-', 'Slash'), '-'); // German: − is where / is in English
  is(press('?', 'Minus', 's'), '?'); is(press('?', 'Slash', 's'), '?');
  is(press('ı', 'KeyI', 'c'), 'Mod+I'); is(press('i', 'Quote', 'c'), 'Mod+I'); is(press('İ', 'Quote', 's'), 'Shift+I'); // Turkish
  is(press('?', 'Minus', 's'), '?'); is(press('ş', 'Semicolon'), 'Ş');
  is(press('q', 'KeyA', 'c'), 'Mod+Q'); is(press('&', 'Digit1'), '1'); is(press('1', 'Digit1', 's'), '1'); // French
  is(press('&', 'Digit7', 'cs'), 'Mod+Shift+7'); is(press('/', 'Digit7', 'cs'), 'Mod+Shift+7'); is(press('/', 'Digit7', 's'), '/');
  is(press('п', 'KeyG'), 'G'); is(press('λ', 'KeyK', 'c'), 'Mod+K'); is(press('؟', 'Slash', 's'), '?'); // Cyrillic, Greek, Arabic
  is(press('k', 'KeyK', 'm'), 'Mod+K', true); is(press('ArrowUp', 'ArrowUp', 'cm'), 'Ctrl+Mod+Up', true); is(press('k', 'KeyK', 'm'), 'Win+K');
  is(press('S', 'KeyS'), 'S'); is(press(' ', 'Space', 's'), 'Shift+Space');
  is({ ...press('g', 'KeyG'), isComposing: true }, ''); is({ ...press('g', 'KeyG'), keyCode: 229 }, ''); is(press('Dead', 'Quote'), '');
  is({ ...press('@', 'KeyQ', 'ca'), getModifierState: (k) => k === 'AltGraph' }, '');
});
test('browser keys go to the browser', () => {
  for (const k of ['Mod+D', 'Mod+E', 'Mod+H', 'Mod+R', 'Mod+W', 'Mod+T', 'Mod+N', 'Mod+Shift+B', 'Mod+Shift+C', 'Mod+Shift+R', 'Mod+Shift+S', 'Mod+Shift+P', 'Mod+-', 'Mod+Alt+M']) assert.ok(leftToBrowser(k, false), k);
  for (const k of ['Mod+S', 'Mod+Shift+V', 'Mod+Shift+Z', 'Mod+Y', 'Mod+Enter', 'Mod+Shift+7', 'G']) assert.ok(!leftToBrowser(k, false), k);
  assert.ok(leftToBrowser('Mod+Y', true));
});
test('what people chose still means the same', () => {
  const one = choices({}, false);
  assert.equal(one.combo.search, 'Mod+K'); assert.equal(one.letter['go-files'], 'F'); assert.deepEqual(one.stopped, []);
  // Their own second letter, now in the list; ours gives way.
  const two = choices({ 'go-files': 'G C', 'new-doc': 'Mod+J', search: 'Mod+Shift+Y', 'go-home': 'Alt+H', 'copy-suite-script': 'Alt+C' }, false);
  assert.equal(two.letter['go-files'], 'C'); assert.notEqual(two.letter['go-classes'], 'C');
  assert.equal(two.combo['go-home'], 'Alt+H'); assert.equal(two.combo['copy-suite-script'], 'Alt+C');
  assert.deepEqual(two.stopped.map((x) => x.id).sort(), ['new-doc', 'search']);
  assert.equal(two.combo.search, 'Mod+K'); assert.equal(two.letter['new-doc'], 'D');
  for (const g of ['Go to', 'New']) { const l = COMMANDS.filter((c) => c.group === g).map((c) => two.letter[c.id]); assert.equal(new Set(l).size, l.length); }
  assert.equal(whyNot('J', false), 'letter'); assert.equal(whyNot('Mod+Alt+J', false), 'typing'); assert.equal(whyNot('Mod+D', false), 'browser'); assert.equal(whyNot('Mod+Z', false), 'ours'); assert.equal(whyNot('Alt+J', false), '');
});
