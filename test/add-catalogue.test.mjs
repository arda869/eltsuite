import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { writeFile, unlink, readFile } from 'node:fs/promises';

// The Add window's catalogue and search (SOW-016): one place for each thing, short lines, and a
// search that knows teachers' words.
const built = await build({ stdin: { contents: "export * from './src/editor/addCatalogue.ts'; export * from './src/editor/addSearch.ts'; export * from './src/lib/taskName.ts'; export { ACTIVITY_LABELS } from './src/communicative/model.ts'; export { miniName } from './src/minigames/model.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false });
const target = new URL('./.add-catalogue.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const cat = await import(target.href);
await unlink(target);
const { ADD_GROUPS, ADD_CARDS, ADD_GOTO, realKinds, startKinds, isStartAs, searchAdds, addName, cardOfKey, everyday, titleFromActivity, ACTIVITY_LABELS, miniName } = cat;

test('the groups, and Teacher development set apart', () => {
  assert.equal(ADD_GROUPS.length, 12);
  assert.equal(ADD_GROUPS.at(-1).id, 'teacher');
});

// Teacher development holds lesson cards and document cards; no window shows more than twelve, except the
// minigames: the owner chose eighteen, all alike and shown together.
const DOC_ONLY = /^(studio-|block-|h[123]$|text$|checklist$|divider$|cite$|reflist$)/;
test('no group holds more than twelve cards in a lesson or a document', () => {
  for (const g of ADD_GROUPS) {
    const most = g.id === 'minigames' ? 18 : 12;
    const cards = ADD_CARDS.filter((c) => c.group === g.id);
    const lesson = cards.filter((c) => c.kinds.some((k) => !k.key || !DOC_ONLY.test(k.key))).length;
    const doc = cards.filter((c) => g.id !== 'teacher' || c.kinds.some((k) => DOC_ONLY.test(k.key ?? ''))).length;
    assert.ok(lesson <= most, `${g.name} has ${lesson} cards in a lesson`);
    assert.ok(doc <= most, `${g.name} has ${doc} cards in a document`);
  }
});

test('every thing has one place: a card or a kind, never two', () => {
  const seen = new Map();
  for (const c of ADD_CARDS)
    for (const k of c.kinds) {
      if (!k.key || k.partOf || k.coming) continue;
      assert.ok(!seen.has(k.key), `${k.key} is in ${seen.get(k.key)} and ${c.name}`);
      seen.set(k.key, c.name);
    }
});

test('names are sentence case, lines are short and plain', () => {
  for (const c of ADD_CARDS) {
    assert.ok(c.line.length <= 60, `${c.name}: “${c.line}” is ${c.line.length} characters`);
    assert.match(c.name, /^[A-Z0-9“]/, c.name);
    for (const t of [c.name, c.line, ...c.kinds.map((k) => k.name + ' ' + k.line)]) {
      assert.ok(!/!/.test(t), `no exclamation marks: ${t}`);
      assert.ok(!/\bstudents?\b|\busers?\b/i.test(t), `teachers and learners: ${t}`);
      assert.ok(!/\bcreate\b/i.test(t), `make, not create: ${t}`);
    }
  }
});

test('every card has at least three search words', () => {
  for (const c of ADD_CARDS) {
    if (!realKinds(c).length) continue;
    const words = new Set([...c.words, ...c.old, ...c.kinds.flatMap((k) => k.words ?? [])]);
    assert.ok(words.size >= 3, `${c.name} has ${words.size} search words`);
  }
});

test('everyday cards are the eight from the design', () => {
  assert.deepEqual(everyday('lesson').map((c) => c.name), ['Gap', 'Multiple choice', 'Matching', 'Reading text', 'Picture', 'Sound or video', 'Speaking prompt', 'Find someone who']);
});

const all = new Set(ADD_CARDS.flatMap((c) => realKinds(c).map((k) => k.key)));
const has = (k) => all.has(k);
const first = (q, o = {}) => {
  const h = searchAdds(q, { has, ...o }).hits[0];
  return h?.type === 'goto' ? 'Go to ' + h.goto.name : h ? (h.kind ? `${h.card.name} · ${h.kind.name.toLowerCase()}` : h.card.name) : '';
};

test('search finds things by teachers’ words', () => {
  assert.equal(first('cloze'), 'Gap');
  assert.equal(first('gap fill'), 'Gap');
  assert.equal(first('listen'), 'Sound or video');
  assert.equal(first('word bank'), 'Gap · with a word bank');
  assert.equal(first('speaking in pairs'), 'Speaking prompt');
  assert.equal(first('photo'), 'Picture');
  assert.equal(first('text box'), 'Reading text');
  assert.equal(first('callout'), 'Information box');
  assert.equal(first('/table'), 'Table');
  assert.equal(first('hangman'), 'Word bridge');
  assert.equal(first('quiz game'), 'Top prize');
  assert.equal(first('quiz show'), 'Top prize');
});

// The very name typed comes first, whatever else it matches: “Put in order” is not “Order and rank · put
// a story in order”. A name two things share (“Studio form”) may be either of them.
const nameOf = (h) => (h?.type === 'goto' ? h.goto.name : h?.kind ? h.kind.name : h?.card.name);
const allKeys = new Set(ADD_CARDS.flatMap((c) => c.kinds.map((k) => k.key).filter(Boolean)));
const hitsFor = (q) => searchAdds(q, { has: (k) => allKeys.has(k) }).hits;
test('typing the name of any card or kind finds it first', () => {
  assert.equal(first('put in order'), 'Put in order');
  assert.equal(first('Put in or'), 'Put in order');
  const wrong = [];
  for (const c of ADD_CARDS) {
    if (!realKinds(c).length) continue;
    if (nameOf(hitsFor(c.name)[0]) !== c.name) wrong.push(`${c.name}: ${nameOf(hitsFor(c.name)[0])}`);
    for (const k of [...realKinds(c), ...startKinds(c)])
      for (const q of [k.name, addName(k.key), k.name.toLowerCase()]) {
        const h = hitsFor(q)[0];
        const same = h && (h.key === k.key || nameOf(h).toLowerCase() === k.name.toLowerCase());
        // “Match” is a way to use flashcards, but whoever types it wants Matching: it is pinned.
        if (!same && q.toLowerCase() !== 'match') wrong.push(`${q}: ${nameOf(h)}`);
      }
  }
  assert.deepEqual(wrong, []);
});

test('“sound” finds a recording first, then the sounds of English; “sounds” is the card of that name', () => {
  assert.deepEqual(hitsFor('sound').slice(0, 2).map(nameOf), ['Sound or video', 'Sounds']);
  assert.equal(nameOf(hitsFor('sounds')[0]), 'Sounds');
});

test('after the very name come names that start with the words, then the rest', () => {
  for (const c of ADD_CARDS) {
    if (!realKinds(c).length || c.name.length < 6) continue;
    const typed = c.name.slice(0, -2).trim();
    const at = hitsFor(typed).findIndex((h) => h.type === 'card' && !h.kind && h.card === c);
    const ahead = hitsFor(typed).slice(0, Math.max(0, at)).filter((h) => !nameOf(h).toLowerCase().startsWith(typed.toLowerCase()));
    assert.ok(at >= 0, `“${typed}” finds ${c.name}`);
    assert.deepEqual(ahead.map(nameOf), [], `“${typed}” puts ${c.name} before things that only mention it`);
  }
});

test('search says why something matched', () => {
  const h = searchAdds('cloze', { has }).hits[0];
  assert.ok(h.also && /cloze/i.test(h.also));
});

test('a kind’s own name finds that kind first, so Enter adds what was asked for', () => {
  for (const [q, key] of [['Word snake', 'pq-snake'], ['Multiple matching', 'pq-matching'], ['Calendar question', 'calendar-q'], ['Word search', 'pq-wordsearch'], ['Set the time', 'clock']]) assert.equal(hitsFor(q)[0]?.key, key, q);
});
test('one typo is forgiven, and nothing found says so', () => {
  const r = searchAdds('crosword', { has });
  assert.equal(r.didYouMean, 'crossword');
  assert.equal(r.hits[0]?.card?.name, 'Crossword');
  assert.equal(searchAdds('kahoot', { has }).hits.length, 0);
});

test('when nothing has every word, the nearest are listed, best first', () => {
  const near = searchAdds('listening questions, pairs', { has });
  assert.equal(near.nearest, true);
  assert.ok(near.hits.length > 1 && near.hits.length <= 12);
  // Whatever has two of the words comes before anything with one.
  const counts = near.hits.map((h) => near.words.filter((w) => searchAdds(w, { has }).hits.some((x) => x.key === h.key)).length);
  assert.deepEqual(counts, [...counts].sort((a, b) => b - a), counts.join());
  assert.ok(counts[0] > 1);
  // What has them all is found as before, alone, and one word nothing has still finds nothing.
  const full = searchAdds('board game', { has });
  assert.equal(full.nearest, undefined); assert.equal(full.hits[0].card.name, 'Board game');
  assert.equal(searchAdds('zzyzx qwfp', { has }).hits.length, 0);
});

test('a communicative activity’s line says what learners do in it', () => {
  const line = (key) => { const c = cardOfKey(key); return `${c.line} ${c.kinds.find((k) => k.key === key).line}`; };
  // A survey is answered by each learner and the class’s results are shown; only the paper sheet is asked round.
  assert.doesNotMatch(line('activity-survey'), /ask the class|count the answers/); assert.match(line('activity-survey'), /results/);
  assert.match(cardOfKey('activity-survey').onPaper, /ask/);
  // An opinion line is drawn on the screen: a learner chooses a place on it.
  assert.doesNotMatch(line('activity-opinion'), /stand between/); assert.match(line('activity-opinion'), /place on a line/);
  assert.equal(ACTIVITY_LABELS.survey, cardOfKey('activity-survey').name);
});

test('an activity names a task nobody has named', () => {
  const doc = (...content) => ({ type: 'doc', content }), p = { type: 'paragraph' }, act = (kind) => ({ type: 'communicativeActivity', attrs: { kind } });
  for (const t of ['', 'New task', 'Learner task']) assert.equal(titleFromActivity(t, doc(p), doc(act('bingo'), p)), 'Bingo');
  assert.equal(titleFromActivity('New task', doc(p), doc({ type: 'miniGame', attrs: { mini: { game: 'noughts' } } })), miniName('noughts'));
  assert.equal(titleFromActivity('Our game', doc(p), doc(act('bingo'))), undefined, 'a title the teacher typed is kept');
  assert.equal(titleFromActivity('', doc(act('bingo')), doc(act('bingo'), act('snap'))), undefined, 'a title cleared later stays cleared');
  // The name the site gave goes with the game: another game, another name.
  const mini = (game) => ({ type: 'miniGame', attrs: { mini: { game } } });
  assert.equal(titleFromActivity(miniName('popup'), doc(mini('popup')), doc(mini('noughts'))), miniName('noughts'));
  assert.equal(titleFromActivity(miniName('popup'), doc(mini('popup')), doc(p)), 'New task', 'taken out, the task waits for a name again');
  assert.equal(titleFromActivity('New task', doc(p), doc(mini('ladder'))), miniName('ladder'));
  assert.equal(titleFromActivity('Our game', doc(mini('popup')), doc(mini('noughts'))), undefined, 'a title the teacher typed is kept');
  assert.equal(titleFromActivity('Our game', doc(mini('popup')), doc(p)), undefined);
  assert.equal(titleFromActivity(miniName('popup'), doc(mini('popup')), doc(mini('popup'), mini('noughts'))), undefined, 'the first one names it');
  assert.equal(titleFromActivity('New task', doc(p), doc(act('speaking'))), undefined, 'a timer is a tool');
});

test('Go to rows come only where the host offers them', () => {
  assert.equal(first('notes', { goto: ['teacher-s-notes'] }), 'Go to Teacher’s notes');
  assert.notEqual(first('notes'), 'Go to Teacher’s notes');
  assert.ok(ADD_GOTO.every((g) => g.line.length <= 80));
});

test('a kind’s name reads as the card, then the kind', () => {
  assert.equal(addName('drop'), 'Gap · with a word bank');
  assert.equal(addName('gap'), 'Gap');
  assert.equal(cardOfKey('notgiven')?.name, 'Multiple choice');
  assert.equal(addName('wordform'), 'Gap · word formation');
  assert.equal(addName('calendar-pair'), 'Calendar · find a time together');
});

test('the AI catalogue still lists every element', async () => {
  const src = await readFile(new URL('../src/editor/elementAbout.ts', import.meta.url), 'utf8');
  assert.match(src, /export const ABOUT: Record<string, string> = \{/);
});

// Look-alikes that make the same element are one entry: a new one offers “Start as” in its bar, and
// search still finds each old name, going straight to that way of starting.
test('ways to start an element are no entries of their own, and search finds every old name', () => {
  const keys = new Set(ADD_CARDS.flatMap((c) => c.kinds.map((k) => k.key).filter(Boolean)));
  const any = (q) => { const h = searchAdds(q, { has: (k) => keys.has(k) }).hits; return h.map((x) => x.key); };
  for (const [key, start] of [['lettergap', 'gap'], ['wordform', 'gap'], ['truefalse', 'radio'], ['notgiven', 'radio'], ['calendar-q', 'calendar'], ['calendar-pair', 'calendar'], ['clock', 'clock-show'], ['panels-bubbles', 'panels'], ['b-aims', 'info'], ['b-tip', 'info'], ['flash-flip', 'flashdeck'], ['flash-test', 'flashdeck']]) {
    assert.ok(isStartAs(key), `${key} starts ${start}`);
    assert.equal(cardOfKey(key), cardOfKey(start), `${key} is on the card of ${start}`);
    assert.ok(!realKinds(cardOfKey(key)).some((k) => k.key === key), `${key} is not an entry of its own`);
    assert.ok(startKinds(cardOfKey(key)).some((k) => k.key === key));
  }
  for (const [q, key] of [['word formation', 'wordform'], ['letter gaps', 'lettergap'], ['true or false', 'truefalse'], ['not given', 'notgiven'], ['find a time together', 'calendar-pair'], ['set the time', 'clock'], ['speech bubbles', 'panels-bubbles'], ['lesson aims', 'b-aims'], ['grammar box', 'info'], ['remember', 'info'], ['watch out', 'b-watch']])
    assert.ok(any(q).slice(0, 3).includes(key), `“${q}” finds ${key}: ${any(q).slice(0, 4)}`);
  assert.ok(!cardOfKey('flash-race').kinds.find((k) => k.key === 'flash-race').startAs, 'the race stays its own kind');
});

// Owner, December: Cue cards sit once, under Communicative activities; the timer is a card of its own outside
// them; case conference is no longer offered; maze, logic grid and form sit with the communicative activities.
test('Cue cards once, Timer on its own, and no case conference', () => {
  const holders = ADD_CARDS.filter((c) => c.name === 'Cue cards' || c.kinds.some((k) => k.name === 'Cue cards'));
  assert.deepEqual(holders.map((c) => [c.id, c.group]), [['role-cards', 'communicative']]);
  assert.equal(cardOfKey('cuecards'), undefined, 'the older Cue cards element is still offered');
  for (const q of ['cue cards', 'role cards', 'information cards']) assert.equal(first(q), 'Cue cards', q);
  for (const q of ['information gap', 'info gap']) assert.equal(searchAdds(q, { has: () => true }).hits[0]?.key, 'activity-cue-pair', q);
  // Role play is also a dialogue and an AI conversation: Cue cards is among what it finds.
  assert.ok(searchAdds('role play', { has: () => true }).hits.some((h) => h.type === 'card' && h.key === 'activity-cue'), 'role play');
  const timer = cardOfKey('activity-speaking');
  assert.deepEqual([timer?.name, timer?.who], ['Timer', '']);
  assert.notEqual(timer?.group, 'communicative');
  assert.ok(!timer?.words.some((w) => /communicative/.test(w)));
  for (const q of ['timer', 'countdown', 'stopwatch', 'timed talk']) assert.equal(first(q), 'Timer', q);
  assert.ok(!cardOfKey('speaking-prompt') && !ADD_CARDS.find((c) => c.id === 'speaking-prompt').kinds.some((k) => /timer|cue cards/i.test(k.name)));
  assert.ok(!JSON.stringify(ADD_CARDS).match(/caseConference|case conference/i));
  for (const key of ['activity-languageMaze', 'activity-logicGrid', 'activity-formFill']) assert.equal(cardOfKey(key)?.group, 'communicative', key);
});

test('the teacher’s own minigames are found by their names, among what can be added', () => {
  const own = [{ id: 'a', title: 'Travel words' }, { id: 'b', title: 'Short stories' }, { id: 'c', title: 'Gap year' }, { id: 'd', title: 'Élan' }];
  const find = (q) => cat.withOwnGames(searchAdds(q, { has: () => true }), own, q), ids = (q) => find(q).hits.flatMap((h) => (h.type === 'own' ? [h.own.id] : []));
  assert.deepEqual(ids('travel words'), ['a']);
  assert.equal(find('travel words').hits[0].own?.id, 'a');
  assert.deepEqual(ids('stories'), ['b']);
  assert.deepEqual(ids('elan'), ['d']);
  assert.deepEqual(ids('avel'), []);
  // What Enter adds for an element's own name stays the same.
  assert.equal(find('gap').hits[0].key, searchAdds('gap', { has: () => true }).hits[0].key);
  assert.ok(ids('gap').includes('c'));
  // Without games, nothing changes.
  const bare = searchAdds('gap', { has: () => true });
  assert.equal(cat.withOwnGames(bare, [], 'gap'), bare);
});

test('Writing is found by “short answer”, “open” and “question”', () => {
  for (const q of ['short answer', 'open', 'open question', 'question']) assert.ok(hitsFor(q).some((h) => h.type === 'card' && h.card.id === 'writing'), q);
  assert.equal(hitsFor('short answer')[0].card?.id, 'writing');
});
