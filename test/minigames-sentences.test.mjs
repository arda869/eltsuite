// Sentence train, Bug hunt and Echo cave: orders, mistakes, times and room on a small phone.
// Run: node --test test/minigames-sentences.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export * from './src/minigames/sentences.ts'; export { mixUps } from './src/minigames/english.ts'; export { playShape } from './src/minigames/playPlan.ts'; export { lookOf } from './src/minigames/model.ts'", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node' });
const S = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const line = (w, names, caps) => S.lineOf({ w, c: '' }, names, caps);
const hunt = (c, w) => S.huntOf({ w, c });
/** Couples these words one after another: where the learners are, or null when one can't come next. */
const go = (l, words, p = 0) => { for (const w of words) { const used = S.trainOf(l, p), car = l.cars.findIndex((c, i) => c === w && !used.includes(i)); const next = car < 0 ? null : S.couple(l, p, car); if (next === null) return null; p = next; } return p; };

test('punctuation comes off a word and what belongs to it stays', () => {
  for (const [a, b] of [['home.', 'home'], ['“Hello,”', 'Hello'], ['don’t', 'don’t'], ['7', '7'], ['a.m.', 'a.m.'], ['a.m.,', 'a.m.'], ['(late)?', 'late'], ['well-known', 'well-known'], ['£5.50.', '£5.50'], ['students’', 'students’'], ['‘yes’', 'yes'], ['Mr.', 'Mr'], ['été,', 'été']]) assert.equal(S.bare(a), b, a);
  assert.deepEqual(S.tokensOf('  He came – late. '), ['He', 'came –', 'late.']);
});

test('a capital at the start does not give the first word away, and names keep theirs', () => {
  assert.deepEqual(line('My sister often gets up late.').cars, ['my', 'sister', 'often', 'gets', 'up', 'late']);
  assert.deepEqual(line('I’ve seen it.').cars, ['I’ve', 'seen', 'it']);
  assert.deepEqual(line('Monday is a school day.').cars[0], 'Monday');
  assert.deepEqual(line('Stop. Wait for Ana.').cars, ['stop', 'wait', 'for', 'Ana']);
  const items = [{ w: 'Mia likes tea.', c: '' }, { w: 'Yesterday Mia was ill.', c: '' }];
  assert.equal(S.lineOf(items[0], S.namesIn(items)).cars[0], 'Mia');
  assert.equal(line('Mia likes tea.', new Set(), true).cars[0], 'Mia', 'the teacher keeps the capitals');
  assert.equal(line('BBC news is on.').cars[0], 'BBC');
});

test('only the next word couples, and the sentence reads as it was written', () => {
  const l = line('Often, she gets up late.');
  assert.equal(go(l, ['she']), null);
  const p = go(l, ['often', 'she']);
  assert.equal(S.coupled(p), 2); assert.equal(S.textOf(l, p), 'Often, she');
  assert.equal(S.tried(l, p, l.cars.indexOf('late')), 'often she late');
  const all = go(l, ['gets', 'up', 'late'], p);
  assert.ok(S.complete(l, all)); assert.ok(all > p); assert.equal(S.textOf(l, all), 'Often, she gets up late.');
  assert.equal(S.endOf(l), '.'); assert.equal(S.endOf(line('Are you ready?')), '?');
});

test('another order the teacher gives is right too, and the two are not mixed', () => {
  const l = line('She often gets up late. / Often she gets up late.');
  assert.equal(l.ways.length, 2); assert.equal(l.cars.length, 5);
  for (const words of [['she', 'often', 'gets', 'up', 'late'], ['often', 'she', 'gets', 'up', 'late']]) assert.ok(S.complete(l, go(l, words)), words.join(' '));
  assert.equal(S.textOf(l, go(l, ['often', 'she'])), 'Often she');
  assert.equal(go(l, ['gets']), null); assert.equal(go(l, ['often', 'gets']), null);
  assert.equal(line('I like tea. / I like coffee.').ways.length, 1, 'other words are not another order');
});

test('two carriages with the same word are the same', () => {
  const l = line('The dog saw the cat.');
  const [a, b] = l.cars.map((c, i) => (c === 'the' ? i : -1)).filter((i) => i >= 0);
  assert.equal(S.couple(l, 0, a), S.couple(l, 0, b));
  assert.ok(S.complete(l, go(l, ['the', 'dog', 'saw', 'the', 'cat'])));
  assert.ok(S.complete(line('Well, well, well.'), go(line('Well, well, well.'), ['well', 'well', 'well'])));
});

test('the loose carriages are the same for everyone and never in order already', () => {
  const l = line('We go home.');
  for (let k = 0; k < 60; k++) { const o = S.looseOf(l, 's' + k); assert.deepEqual(o, S.looseOf(l, 's' + k)); assert.notEqual(o.map((i) => l.cars[i]).join(' '), 'we go home'); assert.deepEqual([...o].sort(), [0, 1, 2]); }
});

test('the train waits longer for a longer sentence', () => {
  assert.ok(S.trainLeaves(12) > S.trainLeaves(4)); assert.ok(S.trainLeaves(3) >= 30);
});

test('mistakes are found: a wrong word, a missing one and an extra one', () => {
  const kinds = (c, w) => hunt(c, w).bugs.map((b) => [b.kind, b.at, b.put]);
  assert.deepEqual(kinds('She go to school every days.', 'She goes to school every day.'), [['wrong', [1], ['goes']], ['wrong', [5], ['day.']]]);
  assert.deepEqual(kinds('I go school.', 'I go to school.'), [['missing', [2, 1], ['to']]]);
  assert.deepEqual(kinds('She is more taller than me.', 'She is taller than me.'), [['extra', [2], []]]);
  assert.deepEqual(kinds('Is raining today.', 'It is raining today.'), [['missing', [0], ['It']]]);
  assert.deepEqual(kinds('He is go home.', 'He goes home.'), [['extra', [1], []], ['wrong', [2], ['goes']]]);
  assert.deepEqual(kinds('She go school.', 'She goes to school.'), [['wrong', [1], ['goes']], ['missing', [2], ['to']]]);
  assert.deepEqual(kinds('We had big homeworks.', 'We had a lot of homework.'), [['wrong', [2, 3], ['a', 'lot', 'of', 'homework.']]], 'words that are nothing like each other change together');
  assert.deepEqual(kinds('It cost much money.', 'It cost a lot of money.'), [['wrong', [2], ['a', 'lot', 'of']]]);
  assert.deepEqual(kinds('i like it', 'I like it.'), [['wrong', [0], ['I']]]);
  assert.deepEqual(kinds('He doesn\'t know', 'He doesn’t know.'), [], 'a different apostrophe is no mistake');
  assert.deepEqual(kinds('I waited him.', 'I waited for him.'), [['missing', [2, 1], ['for']]]);
});

test('mending every mistake, in any order, gives the correct sentence', () => {
  const pairs = [['She go to school every days.', 'She goes to school every day.'], ['I go school by the bus.', 'I go to school by bus.'], ['Is raining today', 'It is raining today.'], ['The my brother live in London since two years.', 'My brother has lived in London for two years.'], ['He is go home', 'He goes home.'], ['She go school', 'She goes to school.'], ['We had big homeworks', 'We had a lot of homework.'], ['I am agree', 'I agree.'], ['Always I drink tea', 'I always drink tea.']];
  for (const [c, w] of pairs) {
    const h = hunt(c, w), all = (1 << h.bugs.length) - 1;
    assert.ok(!S.allMended(h, 0) && S.allMended(h, all));
    const words = S.wordsNow(h, all).map((x) => S.bare(x.text)).join(' ');
    assert.equal(words, S.tokensOf(w).map(S.bare).join(' '), c);
    for (let m = 0; m <= all; m++) assert.equal(new Set(S.wordsNow(h, m).map((x) => x.id)).size, S.wordsNow(h, m).length);
    assert.equal(S.wordsNow(h, 0).map((x) => x.text).join(' '), S.tokensOf(c).join(' '), 'nothing changes before it is mended');
  }
});

test('each mistake offers the right answer once, with others that differ from it and from the mistake', () => {
  const pairs = [['She go home.', 'She goes home.'], ['I go school.', 'I go to school.'], ['She is more taller.', 'She is taller.'], ['I visited to Rome.', 'I visited Rome.'], ['He is an doctor.', 'He is a doctor.'], ['I have two cat.', 'I have two cats.'], ['They likes tea.', 'They like tea.'], ['He run quick.', 'He runs quickly.'], ['Xyz blorp it.', 'Xyz flurb it.'], ['She cans swim.', 'She can swim.'], ['I am interesting in art.', 'I am interested in art.'], ['Go she home?', 'Does she go home?']];
  for (const [c, w] of pairs) hunt(c, w).bugs.forEach((b, k) => {
    const h = hunt(c, w), list = S.mends(h, k, 'seed');
    assert.equal(list.filter((o) => o.ok).length, 1, c); assert.ok(list.length >= 3 && list.length <= 4, `${c}: ${list.map((o) => o.text)}`);
    assert.equal(new Set(list.map((o) => o.text.toLowerCase())).size, list.length);
    assert.ok(!list.some((o) => o.text === S.bare(h.words[b.from] ?? '') && b.kind === 'wrong'), c);
  });
  assert.ok(S.mends(hunt('I go school.', 'I go to school.'), 0, 's').some((o) => o.text === 'to school' && o.ok));
  const places = new Set(Array.from({ length: 12 }, (_, i) => S.mends(hunt('She go home.', 'She goes home.'), 0, 's' + i).findIndex((o) => o.ok)));
  assert.ok(places.size > 2, 'the right one is not always in the same place');
});

test('other forms of a word are spelt right', () => {
  for (const [r, x, no] of [['visited', 'visit', 'visitting'], ['likes', 'like', 'likeing'], ['watches', 'watch', 'watche'], ['liked', '', 'lik'], ['stopped', '', 'stopp'], ['cities', 'city', 'citi'], ['shopped', 'shop', 'shoped'], ['houses', 'house', 'hous']]) assert.ok(!S.mixUps(r, x).includes(no), `${r}: ${S.mixUps(r, x)}`);
  assert.ok(S.mixUps('goes', 'go').includes('went')); assert.ok(S.mixUps('on', 'in').includes('at')); assert.ok(!S.mixUps('on', 'in').includes('in'));
});

test('a bug alone does not say where a mistake is, and a wrong catch moves only that bug', () => {
  const h = hunt('She go to school every days by bus.', 'She goes to school every day by bus.');
  const a = S.crawlers(h, 0, [], 'x');
  assert.ok(a.filter((c) => c.mistake < 0).length >= a.filter((c) => c.mistake >= 0).length);
  assert.deepEqual(a, S.crawlers(h, 0, [], 'x'), 'the same for everyone');
  for (const c of a) assert.equal(S.bugOn(h, c.word), c.mistake);
  const woken = a.find((c) => c.mistake < 0), b = S.crawlers(h, 0, [S.bare(h.words[woken.word])], 'x');
  for (const c of b) { const was = a.find((o) => o.id === c.id); if (c.id === woken.id) { assert.notEqual(c.word, was.word); assert.equal(S.bugOn(h, c.word), -1); } else assert.equal(c.word, was.word); }
  assert.equal(S.crawlers(h, 1, [], 'x').filter((c) => c.mistake === 0).length, 0, 'a caught bug has gone');
  assert.ok(S.crawlers(hunt('I go school.', 'I go to school.'), 0, [], 'x').length >= 2);
  assert.deepEqual(S.crawlers(h, 0, ['go → goed'], 'x'), a, 'a wrong word chosen moves no bug');
  for (let g = 0; g < 60; g += 0.7) { const c = S.crawl('m0', 'x', g); assert.ok(Math.abs(c.x) <= 1 && Math.abs(c.y) <= 1); }
});

test('the words in the bubbles fade, and an echo of them comes round again', () => {
  const n = 6; assert.equal(S.echoAt(-1, 0, n), 0); assert.equal(S.echoAt(2, 3, n), 1);
  const gone = S.staysFor(n) + 2; assert.equal(S.echoAt(gone, 0, n), 0);
  for (let i = 0; i < 12; i++) { let most = 0; for (let t = gone; t < gone + 14; t += 0.1) most = Math.max(most, S.echoAt(t, i, 12)); assert.ok(most > 0.6, 'bubble ' + i); }
  for (const [v, n] of [[{ heard: 2 }, 2], [null, 0], ['x', 0], [{}, 0]]) assert.equal(S.timesHeard(v), n);
});

test('on the smallest phone every word is a full target in three rows, large enough to read', () => {
  for (const s of ['My younger sister often goes to the cinema with friends on Saturdays.', 'Unfortunately, the international restaurant near our university was completely full yesterday evening.', 'I am a boy.', 'If I had known about the meeting, I would have come.']) {
    const words = line(s).cars, l = S.layOut(words, { w: 0.96, rows: 3 });
    assert.ok(words.length <= S.MOST_WORDS); assert.ok(l.rows.length <= 3, s); assert.deepEqual(l.rows.flat(), words.map((_, i) => i));
    for (const r of l.rows) assert.ok(r.reduce((n, i) => n + l.wide[i], 0) <= 0.961, s);
    assert.ok(l.wide.every((w) => w * 320 >= 43.9), s); assert.ok(l.size * 320 >= 12, `${s}: ${l.size * 320}`);
  }
  assert.ok(S.layOut(['internationalisation', ...Array(11).fill('extraordinarily')], { w: 0.96, rows: 3 }).rows.length <= 3);
});

const NONE = { top: 0, right: 0, bottom: 0, left: 0 }, SCREENS = [[1060, 620], [720, 540], [1920, 1080], [1400, 620], [390, 844], [360, 640], [844, 390], [667, 375]];
const shapeAt = (kind, [w, h]) => S.playShape(kind, w, h, NONE, { pic: false }), zonesAt = (kind, size) => shapeAt(kind, size).zones;
test('on every screen the rows of words stand under the scene, apart, and nothing passes the edges', () => {
  // A place is a part of the picture; the picture can stand lower than the screen's top, so what counts is where it is on the screen.
  const on = (kind, [w, h], b, what) => { const f = shapeAt(kind, [w, h]).frame, x = f.x + (b.x - b.w / 2) * f.w, y = f.y + (b.y - b.h / 2) * f.h; assert.ok(x >= -1 && y >= -1 && x + b.w * f.w <= w + 1 && y + b.h * f.h <= h + 1, `${what}: ${[x, y, b.w * f.w, b.h * f.h].map(Math.round)}`); };
  for (const size of SCREENS) for (const most of [2, 3]) {
    const at = `${size}, ${most} rows`, train = S.trainPlan(zonesAt('train', size), true, most), echo = S.echoPlan(zonesAt('echo', size), most), bugs = S.bugsPlan(zonesAt('bugs', size), most);
    for (const [name, p] of [['train', train], ['echo', echo]]) {
      on(name, size, p.board, `${at}: the board of ${name}`); assert.equal(p.foot.length, p.room.rows, at); assert.ok(p.foot[0] <= 1.001 && p.high > 0, `${at}, ${name}`);
      p.foot.slice(1).forEach((y, i) => assert.ok(p.foot[i] - y >= p.high - 0.001, `${at}, ${name}: the rows lie on each other`));
    }
    on('train', size, train.clock, `${at}: the clock`); assert.ok(train.board.x + train.board.w / 2 <= train.clock.x - train.clock.w / 2, `${at}: the board covers the clock`); on('echo', size, echo.hear, `${at}: Listen`);
    assert.ok(bugs.room.rows * bugs.high <= bugs.page.h + 0.001 && bugs.room.w < bugs.page.w && bugs.page.w <= 1, `${at}: the page`); assert.ok(bugs.pick.y[0] - bugs.pick.h / 2 >= bugs.page.top + bugs.page.h - 0.001 && bugs.pick.y[1] + bugs.pick.h / 2 <= 1.001, `${at}: the answers are under the page`); assert.ok(bugs.pick.y[1] - bugs.pick.y[0] >= bugs.pick.h - 0.001 && bugs.pick.dx + bugs.pick.w / 2 <= 0.51, at);
  }
});
test('a short sentence is written larger, and a long one still fits in its rows', () => {
  for (const [size, short, long] of [[[720, 540], 24, 14], [[390, 844], 24, 14], [[1920, 1080], 48, 24]]) {
    const z = zonesAt('train', size), p = S.trainPlan(z, true), type = (s) => { const l = S.layOut(line(s).cars, p.room, p.pad, p.type); assert.ok(l.rows.length <= p.room.rows, `${size}: ${s}`); return l.size * z.px; };
    const a = type('She lives in Rome.'), b = type('My grandparents usually go swimming together before an early Saturday morning breakfast.');
    assert.ok(a >= short && b >= long && (a > b || a > 39), `${size}: ${a} and ${b} px`);
  }
});

test('the teacher reads in plain words what to change', () => {
  const p = (g, w, c = '') => S.lineProblem(g, { w, c });
  const long = 'One two three four five six seven eight nine ten eleven twelve thirteen.';
  assert.match(p('train', long), /13 words. Use up to 12/); assert.match(p('echo', long), /12/); assert.match(p('bugs', long, long), /12/);
  assert.equal(p('train', ''), ''); assert.equal(p('train', 'She sings well.'), ''); assert.match(p('train', 'Hello.'), /two words/);
  assert.match(p('train', 'I like tea. / I like milk.'), /same words/); assert.equal(p('train', 'I often run. / Often I run.'), '');
  assert.match(p('bugs', 'I go.', 'I go.'), /the same/); assert.match(p('bugs', 'I go.'), /with the mistake/); assert.match(p('bugs', '', 'I goes.'), /correct sentence/); assert.equal(p('bugs', 'I go home.', 'I goes home.'), '');
  assert.equal(p('bridge', long), '');
  const items = [{ w: 'She sings well.', c: '' }, { w: long, c: '' }, { w: '', c: '' }];
  assert.equal(S.playableLines('train', items).length, 1); assert.equal(S.playableLines('echo', items).length, 1); assert.equal(S.playableLines('bugs', items).length, 0);
});

// The same games on the rules every game shares.
const R = await (async () => { const b = await build({ stdin: { contents: "export * from './src/minigames/rules.ts'; export { kindOf } from './src/minigames/kinds.ts'; export { saidIn } from './src/minigames/voice.ts'", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', define: { 'import.meta.env': '{}' }, plugins: [{ name: 'media', setup: (x) => { x.onResolve({ filter: /lib\/media$/ }, () => ({ path: 'media', namespace: 'none' })); x.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const audioUrl = async () => ""' })); } }] }); return import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64')); })();
const game = (kind, items, more = {}) => ({ game: kind, title: '', items: items.map(([w, c = '']) => ({ w, c })), settings: { time: 0, lives: 3, shuffle: false, sound: true, ...more } });

test('two people mend different mistakes at the same moment, and both count', () => {
  const start = R.newPlay('s', 0), mia = R.partMended(start, 0, 0, 2), ken = R.partMended(start, 0, 2, 2.1), both = R.mergePlays(start, ken, mia);
  assert.deepEqual([both.a[0].d, both.a[0].p], [5, 2]);
  assert.deepEqual(R.mergePlays(start, mia, both).a[0].d, 5, 'the same one twice is once');
  assert.equal(R.partMended(both, 0, 2, 3), both, 'mended already');
});

test('the teacher sees each sentence, how much is in place and the learner’s wrong versions', () => {
  const g = game('train', [['I often run. / Often I run.', 'A habit'], ['She sings well.']]);
  let play = R.newPlay('s', 0); const l = S.lineIn(g, R.wordsOf(g), 0), often = l.cars.indexOf('often'), p = S.couple(l, 0, often);
  play = R.lettersPlaced(play, 0, p, 1); play = R.answerWrong(g, play, 0, S.tried(l, p, l.cars.indexOf('run')), 2, 'mia');
  const [row, next] = R.rowsOf(g, play);
  assert.equal(row.word, 'I often run.'); assert.equal(row.placed, 1); assert.equal(row.parts, 3); assert.equal(next.word, 'She sings well.');
  assert.deepEqual(row.said, ['often run']);
  play = R.answerRight(g, play, 0, 3); play = R.answerRight(g, play, 1, 8);
  assert.deepEqual(R.resultOf(g, play).missed, ['I often run.']); assert.equal(R.resultOf(g, play).total, 2);
});

test('a finished sentence stays long enough to be read aloud, and one lost never ends the game', () => {
  const g = game('echo', [['We usually have dinner at seven o’clock.'], ['She sings.']]); let play = R.answerRight(g, R.newPlay('s', 0), 0, 10);
  assert.equal(R.momentOf(g, play, 14).i, 0); assert.equal(R.momentOf(g, play, 16).i, 1);
  for (const w of ['a', 'b', 'c']) play = R.answerWrong(g, play, 1, w, 20); assert.ok(play.a[1].x); assert.ok(!play.d); assert.equal(R.currentWord(g, play), 1001, 'it comes back');
  assert.deepEqual(R.saidIn(game('train', [['I often run. / Often I run.']])), ['I often run.']);
});

test('the train waits longer for a longer sentence, and only when the teacher wants it to leave', () => {
  const g = game('train', [['She sings.'], ['My younger sister often gets up late at the weekend.']]), p = R.newPlay('s', 0);
  assert.ok(R.rushEnds(g, p, 1) > R.rushEnds(g, p, 0)); assert.equal(R.rushEnds(game('train', [['She sings.']], { rush: false }), p, 0), null);
  assert.equal(R.rushEnds(game('bugs', [['I am here.', 'I is here.']]), p, 0), null);
});

test('a list that can’t be played says why, and one good sentence is enough to play', () => {
  const says = (k, items) => R.kindOf(k).problem(items.map(([w, c = '']) => ({ w, c })));
  assert.match(says('train', [['Hello.']]), /two words/); assert.equal(says('train', [['Hello.'], ['She sings well.']]), ''); assert.equal(says('echo', [['']]), '');
  assert.match(says('bugs', [['I go.', 'I go.']]), /the same/);
});

test('each look comes from the class unless the teacher chooses', () => {
  for (const game of ['train', 'bugs', 'echo']) {
    assert.equal(S.lookOf({ game }, 'young'), 'young'); assert.equal(S.lookOf({ game }), 'adult');
    assert.equal(S.lookOf({ game, look: 'young' }), 'young'); assert.equal(S.lookOf({ game, look: 'adult' }, 'young'), 'adult'); assert.equal(S.lookOf({ game, look: 'simple' }, 'young'), 'simple');
  }
});

test('a sentence that is heard can be built in another right order too', () => {
  const l = S.lineOf({ w: 'She often reads at home. / At home she often reads.', c: '' });
  assert.equal(go(l, ['at', 'home', 'she', 'often', 'reads']) === null, false); assert.equal(go(l, ['she', 'often', 'reads', 'at', 'home']) === null, false); assert.equal(go(l, ['at', 'she']), null);
});

test('Echo cave keeps a sentence’s clue, so it can be read when the sentence is asked for', () => {
  assert.deepEqual(S.playableLines('echo', [{ w: 'I’m in a hurry.', c: ' You have no time. ' }]), [{ w: 'I’m in a hurry.', c: 'You have no time.' }]);
  assert.deepEqual(S.playableLines('train', [{ w: 'He is late.', c: '' }]), [{ w: 'He is late.', c: '' }]);
});

test('the wrong answers to choose from are English', () => {
  const all = (r, x) => S.mixUps(r, x);
  assert.deepEqual(all('sugar', 'suger'), []); assert.ok(!all('suggest', 'suggests').some((x) => /^(most|more) /.test(x) || x === 'sugger'), 'suggest is taken for an adjective');
  assert.ok(all('biggest', 'bigger').includes('big')); assert.ok(all('easier', 'easyer').includes('easiest'));
  for (const [r, x] of [['forest', 'forrest'], ['interest', 'interests'], ['number', 'numbre'], ['request', 'requests'], ['paper', 'papers'], ['water', 'waters']]) assert.ok(!all(r, x).some((w) => /^(most|more) /.test(w) || /^(for|inter|requ|numb|pap|wat)(er|est)$/.test(w) && w !== r), r + ': ' + all(r, x));
});
test('words in the wrong order are one mistake, put right by an order', () => {
  for (const [right, wrong, put] of [['Never have I seen such a mess.', 'Never I have seen such a mess.', 'have I'], ['I always drink tea.', 'I drink always tea.', 'always drink'], ['Can you tell me where the station is?', 'Can you tell me where is the station?', 'the station is']]) {
    const h = hunt(wrong, right); assert.equal(h.bugs.length, 1, wrong); assert.equal(h.bugs[0].kind, 'wrong');
    const m = S.mends(h, 0, 's'); assert.deepEqual(m.filter((x) => x.ok).map((x) => x.text), [put]); assert.ok(m.length > 1); assert.ok(!m.some((x) => x.text === wrong.split(' ').slice(h.bugs[0].from, h.bugs[0].to).join(' ').replace(/[?.]$/, '')), 'the mistake itself is offered');
  }
  assert.equal(hunt('She go to school and he like it.', 'She goes to school and he likes it.').bugs.length, 2, 'two mistakes stay two');
});
/** The most words a sentence can have, short, long and mixed. */
const FULL = [Array(S.MOST_WORDS).fill('I'), Array(S.MOST_WORDS).fill('grandmothers'), Array.from({ length: S.MOST_WORDS }, (_, i) => (i % 3 ? 'a' : 'photographers')), Array(8).fill('go'), ['Go', 'on']];
test('on a phone, either way up, every word to tap in Sentence train and Echo cave is at least 44 px, and no two meet', () => {
  for (const size of [[360, 640], [360, 800], [375, 667], [375, 812], [640, 360], [800, 360], [667, 375], [812, 375]]) for (const kind of ['train', 'echo']) for (const words of FULL) {
    const most = S.rowsFor([words.join(' ')]), { frame: f, zones: z } = shapeAt(kind, size), p = kind === 'train' ? S.trainPlan(z, true, most) : S.echoPlan(z, most), l = S.layOut(words, p.room, p.pad, p.type), at = `${kind}, ${size}, ${most} rows, ${words.join(' ')}`;
    assert.ok(l.rows.length <= p.room.rows, `${at}: a word has no row`); assert.equal(l.rows.flat().length, words.length, at);
    assert.ok(p.high * f.h >= 44, `${at}: ${p.high * f.h} px high`); assert.ok(l.wide.every((w) => w * f.w >= 44), `${at}: ${Math.min(...l.wide) * f.w} px wide`);
    // Beside each other in a row, and the rows apart: in the train a row stands on its rails, in the cave it is in the middle of its place.
    for (const row of l.rows) assert.ok(row.reduce((n, k) => n + l.wide[k], 0) <= p.room.w + 1e-6, `${at}: a row is too long`);
    const mids = l.rows.map((_, r) => (kind === 'train' ? p.foot[p.foot.length - 1 - r] - p.high / 2 : p.rowY(r, l.rows.length))).sort((a, b) => a - b);
    mids.slice(1).forEach((y, i) => assert.ok(y - mids[i] >= p.high - 1e-6, `${at}: two rows meet`));
    for (const y of mids) assert.ok(f.y + (y - p.high / 2) * f.h >= -1 && f.y + (y + p.high / 2) * f.h <= size[1] + 1, `${at}: off the screen`);
  }
});
test('the whole sentence stands on the wagon, its newest word too, however long it grows', () => {
  for (const size of SCREENS) for (const words of [...FULL, 'My grandparents usually go swimming together before an early Saturday morning breakfast.'.split(' ')]) {
    const { frame: f, zones: z } = shapeAt('train', size), p = S.trainPlan(z, true), b = p.board, small = size[0] < 700 || size[1] < 400, px = words.every((w) => w.length > 9) ? 10 : small ? 12 : 14, rows = Math.floor((b.h * f.h * 0.94) / (px * 1.16));
    for (let n = 1; n <= words.length; n++) {
      const l = S.layOut(words.slice(0, n), { w: b.w * 0.92, rows, least: 0 }, 0.25 * px / f.w, [px / f.w]); assert.ok(l.rows.length <= rows && l.size * f.w >= px - 0.01, `${size}: ${n} words of ${words.join(' ')} in ${rows} rows`);
    }
    assert.ok(f.x + (b.x - b.w / 2) * f.w >= -1 && f.x + (b.x + b.w / 2) * f.w <= size[0] + 1, `${size}: the wagon passes the edge`);
  }
});
