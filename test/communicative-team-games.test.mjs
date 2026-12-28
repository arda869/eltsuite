// SOW-007, part 2: back to the board, paired crossword and hangman.
// Run with: node --test test/communicative-team-games.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

Error.stackTraceLimit = 0;
const bundle = await build({ stdin: { contents: "export * from './src/communicative/engine.ts'; export * from './src/communicative/results.ts'; export * from './src/communicative/teamGames.ts'; export * from './src/communicative/gameModel.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const { initialActivity, transition, validateActivity, stateForLearner, configForLearner, activityResult, ACTIVITY_KINDS, ACTIVITY_LABELS, PAIR_PERSONAL_COMMANDS, PAIR_REVEAL_LABEL, pairShareBlocked, guesserOrder, crosswordOf, cellsToFill, givenCells, crosswordAnswer, hangmanPattern, letterKey } = m;

const teacher = { id: 'teacher', teacher: true };
const as = id => ({ id, teacher: false });
let clock = 1000;
const act = (c, s, a, actor = teacher) => transition(c, s, a, actor, ++clock);
const start = (c, people) => transition(c, initialActivity(c, people), { type: 'start' }, teacher, clock);
const json = value => JSON.stringify(value);
const people = ['mia', 'leo', 'ana', 'sam'].map(id => ({ id, name: id[0].toUpperCase() + id.slice(1), learnerId: `l-${id}` }));
const teams = people.map((p, n) => ({ ...p, teamId: n % 2 ? 'blue' : 'red' }));

const words = ['umbrella', 'library', 'pharmacy', 'bakery'];
const board = (settings = {}) => ({ id: 'btb', kind: 'backToBoard', instruction: '', items: words.map((title, n) => ({ id: `w${n}`, title })), settings: { mode: 'class', ...settings } });
// A new word waits, covered, until the teacher shows it.
const show = (c, s) => s.board.shown === false ? act(c, s, { type: 'boardShow', at: s.board.at }) : s;
const got = (c, s) => { const t = show(c, s); return act(c, t, { type: 'boardGot', at: t.board.at }); };

test('4.12–4.14 the three games are registered activity kinds with their labels', () => {
  for (const kind of ['backToBoard', 'pairedCrossword', 'hangman']) assert.ok(ACTIVITY_KINDS.includes(kind), kind);
  assert.equal(ACTIVITY_LABELS.backToBoard, 'Back to the board');
  assert.equal(ACTIVITY_LABELS.pairedCrossword, 'Paired crossword');
  assert.equal(ACTIVITY_LABELS.hangman, 'Hangman');
  for (const type of ['cwFill', 'cwDone', 'hangGuess', 'hangSuggest', 'hangNext']) assert.ok(PAIR_PERSONAL_COMMANDS.includes(type), type);
  for (const type of ['boardShow', 'boardGot', 'boardSkip', 'boardGuesser', 'hangShow', 'hangSkip']) assert.ok(!PAIR_PERSONAL_COMMANDS.includes(type), `${type} is the teacher’s`);
  assert.equal(PAIR_REVEAL_LABEL.pairedCrossword, 'Show both halves');
});

test('4.12 back to the board is for the whole class and needs a word on every card', () => {
  assert.deepEqual(validateActivity(board()), []);
  // The way is the task's Interaction now, worked out for the kind, so a way the kind can't be done falls back.
  assert.equal(m.wayOf('backToBoard', 'groups', 'groups'), 'class'); assert.equal(m.settingsForWay('backToBoard', { mode: 'groups' }, 'class').mode, 'class');
  const empty = board(); empty.items[1].title = '';
  assert.ok(validateActivity(empty).some(issue => issue.field === 'items.1'));
});

test('4.12 the guesser never receives the word; everyone else gets only the word on the board now', () => {
  const c = board();
  let s = start(c, people);
  assert.equal(s.board.guesser, 'mia');
  const none = (state, why) => { for (const p of people) for (const word of words) assert.doesNotMatch(json(configForLearner(c, state, p.id)) + json(stateForLearner(c, state, p.id)), new RegExp(word, 'i'), `${why}: ${p.id}’s device has no “${word}”`); };
  for (let n = 0; n < words.length; n++) {
    if (s.board.shown === false) { none(s, 'while the word is covered'); s = act(c, s, { type: 'boardShow', at: n }); }
    const guesser = s.board.guesser;
    const own = configForLearner(c, s, guesser), view = stateForLearner(c, s, guesser);
    assert.deepEqual(own.items, [], 'the guesser has no cards');
    for (const word of words) assert.doesNotMatch(json(own) + json(view), new RegExp(word, 'i'), `the guesser’s device never holds “${word}”`);
    const other = people.find(p => p.id !== guesser).id;
    assert.deepEqual(configForLearner(c, s, other).items.map(i => i.title), [words[n]]);
    s = act(c, s, { type: n % 2 ? 'boardSkip' : 'boardGot', at: n });
  }
  assert.ok(s.board.done);
  // After the last word everyone can see the list again.
  assert.equal(configForLearner(c, s, 'mia').items.length, words.length);
});

test('4.12 a word goes up only when the teacher shows it, so a new guesser never sees their own word', () => {
  const c = board();
  let s = start(c, people);
  assert.equal(s.board.shown, false, 'the first word starts covered, so the teacher can choose who guesses first');
  assert.deepEqual(configForLearner(c, s, 'leo').items, [], 'no explainer has it yet');
  assert.throws(() => act(c, s, { type: 'boardShow', at: 0 }, as('leo')), /teacher/);
  assert.throws(() => act(c, s, { type: 'boardGot', at: 0 }), /Show the word first/);
  // Choosing another guesser while the word is covered costs nothing.
  s = act(c, s, { type: 'boardGuesser', to: 'ana' });
  assert.deepEqual([s.board.guesser, s.board.at, s.board.turns.length, s.board.shown], ['ana', 0, 0, false]);
  s = act(c, s, { type: 'boardShow', at: 0 });
  assert.deepEqual(configForLearner(c, s, 'leo').items.map(i => i.title), [words[0]]);
  assert.deepEqual(configForLearner(c, s, 'ana').items, []);
  // Leo has now seen “umbrella”. Making Leo the guesser skips it, and the next word waits, covered.
  s = act(c, s, { type: 'boardGuesser', to: 'leo' });
  assert.deepEqual(s.board.turns, [{ item: 'w0', guesser: 'ana', team: 'ana', result: 'skipped' }]);
  assert.deepEqual([s.board.guesser, s.board.at, s.board.shown], ['leo', 1, false]);
  for (const p of people) assert.deepEqual(configForLearner(c, s, p.id).items, [], `${p.id} has no word while it is covered`);
  s = act(c, s, { type: 'boardShow', at: 1 });
  assert.deepEqual(configForLearner(c, s, 'leo').items, [], 'the new guesser never gets the new word');
  assert.deepEqual(configForLearner(c, s, 'ana').items.map(i => i.title), [words[1]]);
  // Choosing the learner who is already guessing changes nothing.
  const same = act(c, s, { type: 'boardGuesser', to: 'leo' });
  assert.deepEqual([same.board.at, same.board.shown, same.board.turns.length], [1, true, 1]);
  // A game that was running before words were covered keeps its word showing.
  const older = start(c, people); delete older.board.shown;
  assert.deepEqual(configForLearner(c, older, 'leo').items.map(i => i.title), [words[0]]);
  assert.equal(act(c, older, { type: 'boardGot', at: 0 }).board.scores.mia, 1);
  // Changing the guesser on the last word ends the game.
  let end = start(c, people);
  for (let n = 0; n < words.length - 1; n++) end = got(c, end);
  end = show(c, end);
  end = act(c, end, { type: 'boardGuesser', to: end.board.guesser === 'mia' ? 'leo' : 'mia' });
  assert.ok(end.board.done);
  assert.equal(end.board.turns.at(-1).result, 'skipped');
});

test('4.12 the teacher scores, skips and changes the guesser; learners cannot', () => {
  const c = board();
  let s = show(c, start(c, people));
  assert.throws(() => act(c, s, { type: 'boardGot', at: 0 }, as('leo')), /teacher/);
  assert.throws(() => act(c, s, { type: 'boardGuesser', to: 'leo' }, as('leo')), /teacher/);
  s = act(c, s, { type: 'boardGot', at: 0 });
  assert.deepEqual(s.board.scores, { mia: 1 });
  assert.equal(s.board.guesser, 'leo', 'a word guessed passes the turn on');
  assert.equal(s.board.shown, false, 'and the next word waits until the new guesser has turned away');
  assert.throws(() => act(c, s, { type: 'boardGot', at: 0 }), /moved on/, 'a second click on the same word counts once');
  assert.throws(() => act(c, s, { type: 'boardShow', at: 0 }), /moved on/);
  s = act(c, s, { type: 'boardShow', at: 1 });
  s = act(c, s, { type: 'boardSkip', at: 1 });
  assert.equal(s.board.guesser, 'leo', 'a skip keeps the same guesser');
  assert.equal(s.board.turns[1].result, 'skipped');
  assert.equal(s.board.shown, true, 'the guesser has not moved, so the next word shows straight away');
  s = act(c, s, { type: 'boardGuesser', to: 'sam' });
  assert.equal(s.board.guesser, 'sam');
  s = act(c, s, { type: 'boardGuesser' });
  assert.equal(s.board.guesser, 'mia', 'Next guesser goes round the class');
  assert.throws(() => act(c, s, { type: 'boardGuesser', to: 'nobody' }), /Choose a learner/);
  // The teacher can keep one guesser until they change it. The next word still waits, so they can choose another first.
  const fixed = board({ guesserChange: 'teacher' });
  let t = got(fixed, start(fixed, people));
  assert.equal(t.board.guesser, 'mia');
  assert.equal(t.board.shown, false);
  t = act(fixed, t, { type: 'boardGuesser', to: 'ana' });
  assert.deepEqual([t.board.guesser, t.board.at, t.board.turns.length], ['ana', 1, 1], 'no word is lost');
});

test('4.12 with teams, points go to the guesser’s team and the turn alternates between teams', () => {
  const c = board({ teamScoring: true, teamNames: { red: 'Red', blue: 'Blue' } });
  assert.deepEqual(guesserOrder(teams), ['mia', 'leo', 'ana', 'sam']);
  let s = start(c, teams);
  for (let n = 0; n < 3; n++) s = got(c, s);
  assert.deepEqual(s.board.scores, { red: 2, blue: 1 });
  const result = activityResult(c, s, 'ana');
  assert.ok(result.details.some(d => d.label === 'Team' && d.value === 'Red'));
  assert.ok(result.details.some(d => d.label === 'Points' && d.value === '2'));
});

const cwWords = [['AIRPORT', 'A place where planes land.'], ['TRAIN', 'It runs on rails.'], ['PORT', 'Ships stop here.'], ['TAXI', 'A car you pay to ride in.'], ['RAIL', ''], ['BIKE', 'Two wheels and pedals.']];
const crossword = (settings = {}) => ({ id: 'pcw', kind: 'pairedCrossword', instruction: '', items: cwWords.map(([title, clue], n) => ({ id: `c${n}`, title, clue })), settings: { mode: 'groups', ...settings } });

test('4.13 a paired crossword needs words across and down', () => {
  assert.deepEqual(validateActivity(crossword()), []);
  const flat = { ...crossword(), items: [{ id: 'a', title: 'CAT' }, { id: 'b', title: 'DOG' }] };
  assert.ok(validateActivity(flat).some(issue => /cross each other/.test(issue.message)));
  const twice = crossword(); twice.items[2].title = 'airport';
  assert.ok(validateActivity(twice).some(issue => /each word once/.test(issue.message)));
  // The way is the task's Interaction now, worked out for the kind, so a way the kind can't be done falls back.
  assert.equal(m.wayOf('pairedCrossword', 'own', 'individual'), 'groups'); assert.equal(m.wayOf('pairedCrossword', 'class', 'individual'), 'class');
  const layout = crosswordOf(crossword().items);
  assert.ok(layout.slots.some(x => x.dir === 'across') && layout.slots.some(x => x.dir === 'down'));
});

test('4.13 learner A gets only the across words and B only the down words until the reveal', () => {
  const c = crossword(), pair = people.slice(0, 2);
  let s = start(c, pair);
  assert.deepEqual(s.crossword.roles, { mia: 'a', leo: 'b' });
  const layout = s.crossword, word = id => c.items.find(i => i.id === id).title;
  const across = layout.slots.filter(x => x.dir === 'across').map(x => x.item), down = layout.slots.filter(x => x.dir === 'down').map(x => x.item);
  for (const [who, own, other] of [['mia', across, down], ['leo', down, across]]) {
    const config = configForLearner(c, s, who), view = stateForLearner(c, s, who);
    assert.deepEqual(config.items.map(i => i.id).sort(), [...own].sort());
    const sent = json(config) + json(view);
    for (const id of other) {
      assert.doesNotMatch(json(config), new RegExp(`"${id}"`), 'no card of the other half');
      // The other half's word is never on this device (apart from letters it shares with this learner's own words).
      if (!own.some(x => word(x).includes(word(id)))) assert.doesNotMatch(sent, new RegExp(word(id)));
    }
    for (const [, clue] of cwWords.filter((_, n) => other.includes(`c${n}`))) if (clue) assert.doesNotMatch(sent, new RegExp(clue.replace('.', '\\.')));
    assert.deepEqual(Object.keys(view.crossword.roles), [who], 'a learner gets only their own half');
    assert.deepEqual(view.crossword.partners, pair.map(p => p.id).filter(id => id !== who));
  }
  s = act(c, s, { type: 'reveal' });
  assert.equal(configForLearner(c, s, 'mia').items.length, c.items.length, 'after the reveal both halves show');
});

test('4.13 learners fill only the other half’s squares, and progress counts their partner’s words', () => {
  const c = crossword(), pair = people.slice(0, 2);
  let s = start(c, pair);
  const cw = s.crossword, key = crosswordAnswer(c, cw), open = cellsToFill(cw, 'a');
  const given = givenCells(cw, 'a', Object.fromEntries(c.items.map(i => [i.id, i.title])));
  assert.ok(open.every(k => !(k in given)), 'a learner never types over their own letters');
  const cells = Object.fromEntries(open.map(k => [k, key[k].toLowerCase()]));
  const mine = Object.keys(given)[0];
  s = act(c, s, { type: 'cwFill', cells: { ...cells, [mine]: 'Z', nope: 'Q' } }, as('mia'));
  assert.ok(!('nope' in s.answers.mia) && !(mine in s.answers.mia), 'squares outside the other half are not saved');
  const r = activityResult(c, s, 'mia');
  assert.equal(r.done, cw.slots.filter(x => x.dir === 'down').length);
  assert.equal(r.status, 'finished');
  assert.equal(r.correct, true);
  assert.throws(() => act(c, s, { type: 'cwFill', cells: {} }, teacher), /Only learners/);
  s = act(c, s, { type: 'cwDone' }, as('leo'));
  assert.equal(activityResult(c, s, 'leo').status, 'finished');
  assert.equal(activityResult(c, s, 'leo').correct, false);
});

test('4.13 a learner who joins late takes the half fewer learners have', () => {
  const c = crossword({ mode: 'class' });
  const s = start(c, people.slice(0, 3));
  assert.deepEqual(Object.values(s.crossword.roles), ['a', 'b', 'a']);
  const t = structuredClone(s); t.people.push(people[3]); m.pairJoin(c, t, people[3]);
  assert.equal(t.crossword.roles.sam, 'b');
});

const hangWords = [['airport', 'A place where planes land.'], ['ice cream', 'A cold dessert.'], ['café', '']];
const hangman = (settings = {}) => ({ id: 'hm', kind: 'hangman', instruction: '', items: hangWords.map(([title, clue], n) => ({ id: `h${n}`, title, clue })), settings: { mode: 'class', ...settings } });

test('4.14 hangman letters ignore accents and show spaces from the start', () => {
  assert.equal(letterKey('é'), 'E');
  assert.deepEqual(hangmanPattern('ice cream', ['E']), ['', '', 'e', ' ', '', '', 'e', '', '']);
  assert.deepEqual(validateActivity(hangman()), []);
  assert.ok(validateActivity(hangman({ lives: 2 })).some(issue => issue.field === 'lives'));
  const bad = hangman(); bad.items[0].title = '123';
  assert.ok(validateActivity(bad).some(issue => issue.field === 'items.0'));
});

test('4.14 in class mode learners suggest, the teacher plays a letter, and no device gets the word early', () => {
  const c = hangman();
  let s = start(c, people);
  for (const who of ['mia', 'leo']) {
    const sent = json(configForLearner(c, s, who)) + json(stateForLearner(c, s, who));
    for (const [word] of hangWords) assert.doesNotMatch(sent, new RegExp(word, 'i'));
    assert.match(sent, /A place where planes land/, 'the clue for the word now');
  }
  assert.throws(() => act(c, s, { type: 'hangGuess', letter: 'A', at: 0 }, as('mia')), /Suggest a letter/);
  s = act(c, s, { type: 'hangSuggest', letter: 'a', at: 0 }, as('mia'));
  s = act(c, s, { type: 'hangSuggest', letter: 'z', at: 0 }, as('leo'));
  assert.deepEqual(s.hangman.suggestions, { mia: 'A', leo: 'Z' });
  assert.deepEqual(stateForLearner(c, s, 'mia').hangman.suggestions, { mia: 'A' }, 'a learner sees only their own suggestion');
  s = act(c, s, { type: 'hangGuess', letter: 'A', at: 0 });
  assert.deepEqual(s.hangman.suggestions, {});
  assert.deepEqual(s.hangman.pattern, ['a', '', '', '', '', '', '']);
  s = act(c, s, { type: 'hangGuess', letter: 'Z', at: 0 });
  assert.deepEqual(s.hangman.wrong, ['Z']);
  assert.throws(() => act(c, s, { type: 'hangSuggest', letter: 'Z', at: 0 }, as('mia')), /tried/);
  for (const letter of 'IRPOT') s = act(c, s, { type: 'hangGuess', letter, at: 0 });
  assert.equal(s.hangman.status, 'won');
  assert.equal(configForLearner(c, s, 'mia').items.find(i => i.id === 'h0').title, 'airport', 'a finished word shows');
  assert.throws(() => act(c, s, { type: 'hangNext', at: 0 }, as('mia')), /teacher/);
  s = act(c, s, { type: 'hangNext', at: 0 });
  assert.equal(s.hangman.item, 'h1');
  assert.doesNotMatch(json(configForLearner(c, s, 'mia')), /ice cream/);
});

test('4.14 wrong guesses run out, the teacher can show or skip a word, and every word is recorded', () => {
  const c = hangman({ lives: 3 });
  let s = start(c, people);
  for (const letter of 'XYZ') s = act(c, s, { type: 'hangGuess', letter, at: 0 });
  assert.equal(s.hangman.status, 'lost');
  assert.throws(() => act(c, s, { type: 'hangGuess', letter: 'Q', at: 0 }), /finished/);
  s = act(c, s, { type: 'hangNext', at: 0 });
  s = act(c, s, { type: 'hangShow', at: 1 });
  assert.equal(s.hangman.status, 'shown');
  s = act(c, s, { type: 'hangNext', at: 1 });
  s = act(c, s, { type: 'hangSkip', at: 2 });
  assert.ok(s.hangman.done);
  assert.deepEqual(s.hangman.results.map(r => r.result), ['lost', 'shown', 'skipped']);
  const r = activityResult(c, s, 'mia');
  assert.equal(r.status, 'finished');
  assert.equal(r.done, 3);
});

test('4.14 in groups or on their own, learners play letters and move on themselves', () => {
  for (const mode of ['groups', 'individual']) {
    const c = hangman({ mode });
    let s = start(c, people.slice(0, 2));
    assert.throws(() => act(c, s, { type: 'hangSuggest', letter: 'A', at: 0 }, as('mia')), /Choose a letter/);
    for (const letter of 'AIRPOT') s = act(c, s, { type: 'hangGuess', letter, at: 0 }, as(letter === 'A' ? 'mia' : 'leo'));
    assert.equal(s.hangman.status, 'won');
    s = act(c, s, { type: 'hangNext', at: 0 }, as('mia'));
    const again = act(c, s, { type: 'hangNext', at: 0 }, as('leo'));
    assert.equal(again.hangman.at, 1, 'a second Next word from the group changes nothing');
    s = act(c, s, { type: 'hangGuess', letter: 'E', at: 1 }, as('leo'));
    assert.throws(() => act(c, s, { type: 'hangGuess', letter: 'C', at: 0 }, as('mia')), /word has changed/);
  }
});

test('4.12–4.14 every screen counts all the words, though a learner’s device holds only some of them', () => {
  const c = board();
  let s = start(c, people);
  assert.equal(s.board.total, words.length);
  assert.equal(stateForLearner(c, s, 'mia').board.total, words.length, 'the guesser, who has no cards');
  assert.equal(stateForLearner(c, s, 'leo').board.total, words.length, 'an explainer, who has one');
  const h = hangman();
  s = start(h, people);
  assert.equal(configForLearner(h, s, 'mia').items.length, 1);
  assert.equal(stateForLearner(h, s, 'mia').hangman.total, hangWords.length);
  s = act(h, s, { type: 'hangSkip', at: 0 });
  assert.equal(stateForLearner(h, s, 'mia').hangman.total, hangWords.length, 'and on the next word');
});

test('4.12–4.13 a screen with the word or a half can’t be shared with the class before the reveal', () => {
  const c = board();
  let s = start(c, people);
  assert.equal(pairShareBlocked(c, s, 'leo'), null, 'while the word is covered no screen has it');
  s = show(c, s);
  assert.equal(pairShareBlocked(c, s, 'mia'), null, 'the guesser’s screen has no word, so it can be shared');
  assert.match(pairShareBlocked(c, s, 'leo'), /guesser would see it/);
  s = show(c, act(c, s, { type: 'boardGuesser', to: 'sam' }));
  assert.equal(pairShareBlocked(c, s, 'sam'), null);
  assert.match(pairShareBlocked(c, s, 'leo'), /guesser would see it/);
  s = show(c, act(c, s, { type: 'boardGuesser', to: 'leo' }));
  assert.equal(pairShareBlocked(c, s, 'leo'), null);
  assert.match(pairShareBlocked(c, s, 'mia'), /guesser would see it/);
  while (!s.board.done) s = got(c, s);
  assert.equal(pairShareBlocked(c, s, 'mia'), null, 'after the last word the list is no secret');

  const x = crossword(), pair = people.slice(0, 2);
  s = start(x, pair);
  for (const who of ['mia', 'leo']) assert.match(pairShareBlocked(x, s, who), /half of the crossword/);
  s = act(x, s, { type: 'reveal' });
  for (const who of ['mia', 'leo']) assert.equal(pairShareBlocked(x, s, who), null, 'both halves are out');

  const h = hangman();
  s = start(h, people);
  assert.equal(pairShareBlocked(h, s, 'mia'), null, 'a hangman screen never holds the word');
});

test('4.12–4.14 a reset starts the game again from the first word', () => {
  const c = hangman();
  let s = start(c, people);
  s = act(c, s, { type: 'hangGuess', letter: 'A', at: 0 });
  s = act(c, s, { type: 'reset' });
  assert.equal(s.hangman, undefined);
  s = act(c, s, { type: 'start' });
  assert.deepEqual(s.hangman.guessed, []);
});

test('4.13–4.14 the printed answer key gives the teacher the hangman words and both crossword halves', () => {
  const { gameAnswerKey } = m;
  const hm = hangman(), hk = gameAnswerKey(hm);
  assert.deepEqual(hk.map(k => k.label), ['Words']);
  assert.equal(hk[0].text, hm.items.map((item, n) => `${n + 1} ${item.title}`).join(', '));
  assert.deepEqual(gameAnswerKey({ ...hm, items: hm.items.slice(0, 1) }).map(k => k.label), ['Word']);
  const cw = crossword(), layout = crosswordOf(cw.items), ck = gameAnswerKey(cw);
  assert.deepEqual(ck.map(k => k.label), ['Across (A)', 'Down (B)']);
  for (const slot of layout.slots) {
    const entry = ck[slot.dir === 'across' ? 0 : 1].text, word = cw.items.find(i => i.id === slot.item).title.toUpperCase().replace(/[^A-Z]/g, '');
    assert.ok(entry.includes(`${slot.n} ${word}`), `${slot.n} ${slot.dir} ${word} is in the key`);
  }
  assert.deepEqual(gameAnswerKey(board()), [], 'back to the board prints its own word list instead');
});
