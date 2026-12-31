import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
// What each game's card says about how it can be played, against what the game itself does with one person and with two.
const b = await build({ stdin: { contents: `
  export * from './src/lib/playWays.ts'; export { MINI_GAMES, newMini } from './src/minigames/model.ts'; export { kindOf } from './src/minigames/kinds.ts'; export { rivalNow, versusOf } from './src/minigames/rival.ts';
  export * as r from './src/minigames/rules.ts'; export { sampleSet } from './src/startPages/wordSets.ts'; export { MINI_SETS, setGame } from './src/minigames/sets.ts';
  export { ADD_CARDS } from './src/editor/addCatalogue.ts'; export { CARD_DATA } from './src/editor/addCatalogue.data.ts'; export { KIND_INTERACTION, TIMER_KIND } from './src/communicative/interactionRules.ts'; export { interactionRule } from './src/lib/interaction.ts'; export { TABLE_GAMES } from './src/offline/tableGames.ts';
  export { newCommunicativeActivity } from './src/communicative/newActivity.ts'; export { configFromNode } from './src/communicative/model.ts'; export { initialActivity, transition } from './src/communicative/state.ts';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.css': 'empty', '.webp': 'empty', '.png': 'empty', '.svg': 'empty' }, logLevel: 'silent' });
const m = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64')), { r } = m;
/** Activities with rules but no card: a teacher can't add them from the window. */
const NO_CARD = ['caseConference', 'hangman'];
const one = [{ id: 'mia', name: 'Mia' }], two = [...one, { id: 'leo', name: 'Leo' }];
const gameOf = (k, settings = {}) => { const s = m.MINI_SETS.find((x) => x.game === k), g = s ? m.setGame(s) : { ...m.newMini(k), items: m.sampleSet(k).items }; return { ...g, settings: { ...g.settings, ...settings } }; };
/** Whether something else plays on the other side while these people do nothing. */
const computerPlays = (k, people) => [{}, { computer: true }].some((s) => {
  const g = gameOf(k, s); let p = r.newPlay('seed', 0, null, g);
  for (let at = 0; at < 60; at++) p = r.tidy(g, p, at, 'mia', people);
  const c = r.ctxOf(g, p, 60, 'mia', people), said = c ? (m.kindOf(k).facts?.(c) ?? []).map((f) => f.text).join(' ') : '';
  // Either it has a side of the game, or it answers the same questions and has a score of its own at the end.
  return /computer/i.test(said) || (!!m.versusOf(g, p, people) && m.rivalNow(g, p, { i: 0, from: 0, ended: false }, 90, people)?.mood === 'ready');
});

test('minigames: the ways on the card are the ways the game can be played', () => {
  assert.equal(m.MINI_GAMES.length, 18);
  for (const { k } of m.MINI_GAMES) {
    const ways = m.waysOfMini(k), rules = m.kindOf(k), g = gameOf(k);
    assert.deepEqual([...ways], m.PLAY_WAYS.filter((w) => ways.includes(w)), k + ': always in the same order');
    // A game that is passed round needs somebody to pass it to. Every other one asks one person as it asks several.
    assert.equal(ways.includes('own'), !rules.with, k + ' on their own');
    assert.equal(ways.includes('computer'), computerPlays(k, one), k + ' against the computer');
    assert.ok(!computerPlays(k, two), k + ': no computer when there are two people');
    // Two people share one play: both are asked, and what one does is in the play the other has.
    const p = r.tidy(g, r.newPlay('seed', 0, null, g), 1, 'mia', two), i = r.currentWord(g, p);
    assert.ok(i !== null, k + ' asks nothing');
    const mine = r.answerRight(g, p, i, 2, 'mia'), both = r.mergePlays(p, mine, p);
    assert.equal(ways.includes('groups'), r.markOf(both, i).u === 'mia', k + ' in groups');
  }
});

test('card activities: the computer sits down with one learner, and only then', () => {
  for (const kind of Object.keys(m.TABLE_GAMES)) {
    assert.deepEqual([...m.waysOfActivity(kind)], ['own', 'groups', 'class', 'computer']);
    const seats = (people) => { const c = m.configFromNode(m.newCommunicativeActivity(kind)), s = m.transition(c, m.initialActivity(c, people), { type: 'start' }, { id: 't', teacher: true }, 0); return s.fish ? s.fish.seats : Object.values(s.grid.sides); };
    assert.ok(seats(one).some((x) => x.computer), kind + ' alone'); assert.ok(!seats(two).some((x) => x.computer), kind + ' with two');
  }
});

test('the Add window says the same', () => {
  for (const g of m.MINI_GAMES) assert.deepEqual(m.ADD_CARDS.find((c) => c.id === 'mini-' + g.k).ways, m.waysOfMini(g.k));
  // Every activity in the window: its card and its kinds say what Teach live offers for a task that holds one, and no more.
  const seen = new Set();
  const offered = (key) => { const kind = key.startsWith('activity-') ? key.slice(9) : ''; if (kind) seen.add(kind);
    const { allowed } = m.interactionRule({ type: 'doc', content: kind ? [m.newCommunicativeActivity(kind)] : [] });
    return ['own', 'groups', 'class', 'computer'].filter((w) => (w === 'computer' ? kind in m.TABLE_GAMES : allowed.includes(w))); };
  for (const c of m.ADD_CARDS.filter((c) => c.kinds.some((k) => k.key.startsWith('activity-')))) {
    if (c.id === 'timer') { assert.equal(c.ways, undefined); seen.add(m.TIMER_KIND); continue; }
    const each = c.kinds.map((k) => offered(k.startAs ?? k.key)), all = each.flat();
    c.kinds.forEach((k, i) => assert.deepEqual([...k.ways], each[i], k.key));
    assert.deepEqual([...c.ways].sort(), [...new Set(all)].sort(), c.id); assert.ok(c.ways.length, c.id);
  }
  const missing = Object.keys(m.KIND_INTERACTION).filter((k) => !seen.has(k)); assert.deepEqual(missing, NO_CARD);
  const ways = (id) => m.ADD_CARDS.find((c) => c.id === id).ways.map((w) => m.PLAY_WAY_NAME[w]).join(', ');
  assert.equal(ways('dominoes'), 'On their own, Pairs or groups'); assert.equal(ways('class-survey'), 'Pairs or groups, Whole class'); assert.equal(ways('go-fish'), 'On their own, Pairs or groups, Whole class, Against the computer');
  // Nobody writes an activity's ways a second time. Only a card that isn't an activity names who takes part itself.
  assert.deepEqual(m.CARD_DATA.filter((c) => c.who).map((c) => c.id), ['ai-conversation']); assert.equal(ways('ai-conversation'), 'On their own');
});
