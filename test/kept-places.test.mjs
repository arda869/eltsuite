// A learner's answer is saved as a place in a list. Whatever the teacher does to the list afterwards, the answer
// means what it meant (src/lib/keptPlaces.ts): on screen, in reports and in the server's marking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as server from '../functions/learning/question-core.js';

const bundle = await build({ stdin: { contents: ['pack', 'questions', 'keptPlaces', 'questionNumbers', 'questionNames'].map((m) => `export * from './src/lib/${m}.ts'`).join('\n'), resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'neutral', format: 'esm', write: false, logLevel: 'error' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const plain = (x) => JSON.parse(JSON.stringify(x));
const doc = (...content) => ({ type: 'doc', content });
const q = (type, attrs, content) => ({ type, attrs: { id: 'q1', ...attrs }, ...(content ? { content } : {}) });
const pq = (kind, data) => q('pq', { kind, data });

/** A task saved again and again, as the editor does, with the answers it had. */
const taskOf = (node) => {
  const at = m.splitKey(doc(node));
  return { ...at, save(next) { Object.assign(this, plain(m.splitKey(doc(next), false, this.content))); return this; } };
};
/** What a saved answer says now, and how it scores: here, on the server and in the shown places. */
const read = (t, r) => {
  const content = m.shownContent(t.content), key = m.shownKey(t.key), said = m.shownAnswers(t.content, { q1: r }).q1;
  const score = m.scoreQuestion(t.key.q1, r);
  assert.deepEqual(server.scoreQuestion(t.key.q1, r), score, 'the server marks it the same');
  assert.deepEqual(m.scoreQuestion(key.q1, said), score, 'and so does the page');
  return { a: content.content[0].attrs, node: content.content[0], key: key.q1, said, score, answered: server.isAnswered(server.standing(t.content, { q1: r }).q1) };
};
const choice = (options, correct, more = {}) => q('choice', { options, correct, multi: Array.isArray(correct), display: 'dropdown', ...more });

test('an option taken out, added or moved leaves the answers to the others as they were', () => {
  for (const type of ['choice', 'mcq']) for (const display of ['dropdown', 'radio', 'letters']) {
    // Answers saved before any of this: 0 is “since”, 1 is “for”, 2 is “ago”.
    const t = taskOf({ ...choice(['since', 'for', 'ago'], 1, { display }), type });
    assert.equal(t.content.content[0].attrs.kept, undefined, 'a task as it is first saved has nothing new in it');
    const saved = { since: 0, for: 1, ago: 2 }, says = (r) => { const x = read(t, r); return x.answered ? x.a.options[x.said] : null; };
    t.save({ ...choice(['for', 'ago'], 0, { display }), type });
    assert.deepEqual(Object.values(saved).map(says), [null, 'for', 'ago']);
    assert.equal(read(t, 1).score.got, 1); assert.equal(read(t, 2).score.got, 0); assert.equal(read(t, 0).score.got, 0);
    t.save({ ...choice(['ago', 'yet', 'for'], 2, { display }), type });
    assert.deepEqual(Object.values(saved).map(says), [null, 'for', 'ago'], 'moved, with a new one between');
    assert.equal(read(t, 1).score.got, 1);
    // An older page draws the saved list, and what it saves is a place in that list.
    assert.equal(says(t.content.content[0].attrs.options.indexOf('yet')), 'yet');
    t.save({ ...choice(['ago', 'yet', 'for', 'since'], 2, { display }), type });
    assert.deepEqual(Object.values(saved).map(says), ['since', 'for', 'ago'], 'brought back, with its answers');
    assert.equal(t.key.q1.kept.cols.n, 4);
  }
});

test('an option put another way keeps its answers; one cleared and written again is a new one', () => {
  const t = taskOf(choice(['sinse', 'for', 'ago'], 0));
  t.save(choice(['since', 'for', 'ago'], 0));
  assert.equal(read(t, 0).score.got, 1);
  assert.equal(t.content.content[0].attrs.kept, undefined, 'nothing moved, so nothing is written');
  t.save(choice(['since', '', 'ago'], 0));
  assert.equal(read(t, 1).answered, false);
  t.save(choice(['since', 'yet', 'ago'], 0));
  assert.equal(read(t, 1).answered, false);
  assert.equal(read(t, 2).a.options[read(t, 2).said], 'ago');
  // Another word typed over an option, or one taken out and another added, between two saves.
  t.save(choice(['since', 'yet', 'now'], 0));
  assert.deepEqual([read(t, 2).answered, read(t, 0).score.got], [false, 1]);
  const sorted = (a, b) => pq('categorise', { cats: [{ name: 'Animals', items: a }, { name: 'Food', items: b }] });
  const c = taskOf(sorted(['cat', 'dog'], ['egg'])), right = c.key.q1.k.map;
  c.save(sorted(['dog', 'owl'], ['egg']));
  assert.deepEqual(read(c, right).score, { got: 2, max: 3 }, 'nobody has sorted the owl yet');
  const l = taskOf(pq('label', { image: 'x', points: [{ x: 1, y: 2, label: 'arm' }, { x: 3, y: 4, label: 'leg' }], extras: [] })), named = l.key.q1.k.map;
  l.save(pq('label', { image: 'x', points: [{ x: 70, y: 80, label: 'arm' }, { x: 3, y: 4, label: 'leg' }], extras: [] }));
  assert.equal(read(l, named).score.got, 2, 'a point that was dragged');
});

test('true or false with “Not given” added, several answers, feedback for each option and formatted words', () => {
  const tf = taskOf(choice(['True', 'False'], 1, { display: 'truefalse' }));
  tf.save(choice(['True', 'Not given', 'False'], 2, { display: 'tfng' }));
  assert.equal(read(tf, 1).score.got, 1);
  const rich = (w) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: w }] }] });
  const t = taskOf(choice(['a cat', 'a dog', 'a car'], [0, 1], { optFeedback: ['Yes', 'Yes, a dog', 'No'], richWords: { 'options.2': rich('car') } }));
  t.save(choice(['a dog', 'a car', 'a cow'], [0, 2], { optFeedback: ['Yes, a dog', 'No', ''], richWords: { 'options.1': rich('car') } }));
  const x = read(t, [0, 1, 2]);
  assert.deepEqual(x.said.map((i) => x.a.options[i]), ['a dog', 'a car']);
  assert.deepEqual(x.said.map((i) => x.key.optFb[i]), ['Yes, a dog', 'No']);
  assert.deepEqual(Object.keys(x.a.richWords), ['options.1']);
  assert.deepEqual(plain(m.mergeKey(t.content, t.key)).content[0].attrs.optFeedback, ['Yes, a dog', 'No', '']);
  assert.equal(read(t, [0]).answered, false, 'the only option chosen has gone');
});

// Every other kind: answers by what they mean, then many changes one after another.
const KINDS = {
  match: { node: (d) => q('match', { pairs: d.rows.map((r) => ({ left: r, right: 'R' + r })), extras: ['Rx'] }), lists: (a) => [a.left, a.right] },
  matching: { node: (d) => pq('matching', { options: ['A', 'B', 'C'], names: ['Ann', 'Ben', 'Cat'], statements: d.rows.map((r, i) => ({ text: r, answer: (r.charCodeAt(0) + i * 0) % 3 })) }), lists: (a) => [a.data.statements, a.data.options] },
  categorise: { node: (d) => pq('categorise', { cats: [0, 1].map((c) => ({ name: 'cat' + c, items: d.rows.filter((r) => r.charCodeAt(0) % 2 === c) })) }), lists: (a) => [a.data.items, a.data.cats] },
  label: { node: (d) => pq('label', { image: 'x', points: d.rows.map((r) => ({ x: r.charCodeAt(0), y: 5, label: 'L' + r })), extras: ['Lx'] }), lists: (a) => [a.data.points.map((p) => p.x), a.data.labels] },
  gapped: { node: (d) => pq('gapped', { text: d.rows.map((r, i) => `Now the story of ${r} goes on. {{${i + 1}}} And then ${r} went home again.`).join('\n\n'), removed: d.rows.map((r) => 'S' + r), extras: ['Sx'] }), lists: (a) => [a.data.text.split('\n\n').map((p) => /story of (\w)/.exec(p)[1]), a.data.options] },
};
const shuffled = (list, next) => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('matching, sorting, labels and gapped texts: rows and choices taken out, added and moved', () => {
  for (const [kind, { node, lists }] of Object.entries(KINDS)) for (let run = 1; run <= 12; run++) {
    const next = random(run * 7919), pool = [...'abcdefghijklmnop'];
    let rows = pool.splice(0, 5);
    const t = taskOf(node({ rows }));
    const [left, right] = lists(t.content.content[0].attrs), chosen = left.map((_, i) => (i + run) % right.length);
    const meant = Object.fromEntries(left.map((l, i) => [JSON.stringify(l), right[chosen[i]]]));
    for (let step = 0; step < 5; step++) {
      const what = next();
      rows = what < 0.4 && rows.length > 2 ? rows.filter((_, i) => i !== Math.floor(next() * rows.length)) : what < 0.7 ? [...rows.slice(0, 1), pool.shift(), ...rows.slice(1)] : shuffled(rows, next);
      // One row at a time, as a teacher does.
      t.save(node({ rows }));
      const now = read(t, chosen), [l, r] = lists(now.a);
      assert.equal(now.said.length, l.length, kind);
      l.forEach((x, i) => {
        const was = meant[JSON.stringify(x)];
        if (was === undefined) assert.equal(now.said[i], -1, `${kind}: a new row has no answer`);
        else assert.equal(now.said[i] < 0 ? undefined : r[now.said[i]], r.includes(was) ? was : undefined, `${kind}: “${x}” still says ${was}`);
      });
      const want = m.splitKey(doc(node({ rows })));
      assert.deepEqual(plain(m.mergeKey(t.content, t.key)), plain(m.mergeKey(want.content, want.key)), `${kind}: the teacher's task comes back whole`);
      assert.equal(m.scoreQuestion(m.shownKey(t.key).q1, m.answerFromKey(m.shownKey(t.key).q1.kind === 'pack' ? m.shownKey(t.key).q1 : { t: 'matching', k: m.shownKey(t.key).q1 })).got, rows.length, `${kind}: the right answers are right`);
      // What the page saves reads back as what was chosen.
      const back = m.turner(t.content), full = l.map((_, i) => i % r.length);
      if (back) assert.deepEqual(m.shownAnswers(t.content, { q1: back('q1', full, 'stored') }).q1, full);
    }
  }
});

test('sentences to order, odd one out, sound-alikes, tapped words', () => {
  const s = taskOf(pq('sentences', { items: ['one', 'two', 'three', 'four'] })), shown = s.content.content[0].attrs.data.items;
  const right = ['one', 'two', 'three', 'four'].map((w) => shown.indexOf(w));
  s.save(pq('sentences', { items: ['one', 'three', 'four'] }));
  assert.deepEqual(read(s, right).score, { got: 3, max: 3 });
  s.save(pq('sentences', { items: ['one', 'three', 'three and a half', 'four'] }));
  const x = read(s, right);
  assert.deepEqual(x.said.map((i) => x.a.data.items[i]), ['one', 'three', 'four', 'three and a half']);

  const o = taskOf(pq('odd', { words: ['cat', 'dog', 'car', 'cow'], odd: 2, reason: true })), at = (w) => ({ pick: o.content.content[0].attrs.data.words.indexOf(w), reason: 'why' });
  const cat = at('cat'), dog = at('dog'), car = at('car');
  o.save(pq('odd', { words: ['dog', 'car', 'cow'], odd: 1, reason: true }));
  o.save(pq('odd', { words: ['dog', 'cow', 'hen', 'car'], odd: 3, reason: true }));
  assert.equal(read(o, car).score.got, 1);
  assert.equal(read(o, dog).a.data.words[read(o, dog).said.pick], 'dog');
  assert.deepEqual([read(o, cat).answered, read(o, cat).said.reason], [false, 'why']);

  const items = [{ say: 'ship', options: ['ship', 'sheep'] }, { say: 'bed', options: ['bed', 'bad'] }], p = taskOf(pq('pairs', { items }));
  const heard = p.content.content[0].attrs.data.items.map((it) => it.options.indexOf(it.say));
  p.save(pq('pairs', { items: [{ say: 'bed', options: ['bed', 'bad', 'bid'] }] }));
  assert.deepEqual(read(p, heard).score, { got: 1, max: 1 });

  const h = taskOf(pq('highlight', { instruction: '', text: 'She {{goes}} to work and he {{stays}} at home.', penalty: true })), tap = (w) => h.content.content[0].attrs.data.toks.indexOf(w);
  const taps = [tap('goes'), tap('stays'), tap('work')];
  h.save(pq('highlight', { instruction: '', text: 'Every day she {{goes}} to work and he {{stays}} at home.', penalty: true }));
  h.save(pq('highlight', { instruction: '', text: 'Every day she {{goes}} to work and he often {{stays}} at home.', penalty: true }));
  const y = read(h, taps);
  assert.deepEqual(y.said.map((i) => y.a.data.toks[i]), ['goes', 'stays', 'work']);
  assert.deepEqual(y.score, { got: 1, max: 2 });
  const f = taskOf(pq('fix', { sentence: 'She go to school', wrong: 'go', fixes: ['goes'] }));
  f.save(pq('fix', { sentence: 'Every day she go to school', wrong: 'go', fixes: ['goes'] }));
  assert.equal(read(f, { pick: [1], fix: 'goes' }).score.got, 2);
});

const card = (title, id) => ({ type: 'pickCard', attrs: { title }, content: [{ type: 'paragraph', content: id ? [{ type: 'gap', attrs: { id, answers: ['x'] } }] : [{ type: 'text', text: title }] }] });
test('cards, boxes and the wheel: the cards drawn stay the cards drawn, with their questions', () => {
  const t = taskOf(q('randomPick', { mode: 'cards' }, [card('Travel'), card('Food', 'g1'), card('Work', 'g2')])), drawn = { h: [1, 0], b: [1] };
  t.save(q('randomPick', { mode: 'cards' }, [card('Food', 'g1'), card('Sport'), card('Work', 'g2')]));
  const now = m.shownAnswers(t.content, { q1: drawn }).q1, cards = m.shownContent(t.content).content[0].content;
  assert.deepEqual(now.h.map((i) => cards[i].attrs.title), ['Food']);
  assert.deepEqual(server.questionIds(t.content, { q1: drawn }).map((x) => x.id), ['g1'], 'only the questions on the cards drawn are counted');
  assert.deepEqual(m.mergeKey(t.content, t.key).content[0].content.map((c) => c.attrs.title), ['Food', 'Sport', 'Work']);
  assert.deepEqual(m.questionIds(t.content).map((x) => x.id), ['g1', 'g2']);
});

test('a survey and a reflection: a choice taken out leaves the other answers, and results shown to the class', () => {
  const survey = (options, points) => q('survey', { questions: [{ id: 's', type: 'single', prompt: 'Which?', options, ...(points ? { points } : {}) }, { id: 'r', type: 'rank', prompt: 'Order', options }] });
  const t = taskOf(survey(['Films', '', 'Food', 'Work'], [5, 0, 6, 7])); // answers are places among the choices with words
  t.save(survey(['Food', 'Work', 'Sport'], [6, 7, 8]));
  const qs = t.content.content[0].attrs.questions, shown = m.shownQuestions(qs), says = (a) => m.surveyAnswers(qs, a, 'shown');
  assert.deepEqual([shown[0].options, shown[0].points], [['Food', 'Work', 'Sport'], [6, 7, 8]]);
  assert.deepEqual(says({ s: 1, r: [2, 0, 1] }), { s: 0, r: [1, 0] });
  assert.equal(says({ s: 0 }).s, null, 'it can be chosen again');
  assert.deepEqual(m.surveyAnswers(qs, says({ s: 2 }), 'stored'), { s: 2 });
  assert.deepEqual(m.surveyCounts(qs, m.surveyCounts(qs, { s: { counts: [1, 2, 3], n: 6 } }, 'stored'), 'shown').s.counts, [1, 2, 3]);
  assert.deepEqual(m.mergeKey(t.content, t.key).content[0].attrs.questions[0].options, ['Food', 'Work', 'Sport']);
  const reflect = (options) => q('reflect', { items: [{ id: 'c', type: 'choice', prompt: '', options }, { id: 'k', type: 'checklist', prompt: '', options }] });
  const f = taskOf(reflect(['Well', 'So-so', 'Badly']));
  f.save(reflect(['So-so', 'Badly']));
  assert.deepEqual(read(f, { ratings: { c: 2, k: [0, 1] } }).said.ratings, { c: 1, k: [0] });
  assert.equal(m.isAnswered(m.standing(f.content, { q1: { ratings: { c: 0 } } }).q1), false);
});

test('numbers and “answered” count what is shown', () => {
  const t = taskOf(KINDS.match.node({ rows: ['a', 'b', 'c'] }));
  t.save(KINDS.match.node({ rows: ['b', 'c'] }));
  assert.equal(server.questionIds(t.content)[0].rows, 2);
  assert.equal(m.rowsOf(t.content.content[0]), 2);
  const all = m.splitKey(doc(KINDS.match.node({ rows: ['a', 'b', 'c'] }))).key.q1.map;
  assert.deepEqual(m.answeredOf(t.content, { q1: all }), { answered: 2, of: 2 });
  assert.deepEqual(m.answeredOf(taskOf(choice(['since', 'for'], 1)).save(choice(['for', 'ago'], 0)).content, { q1: 0 }), { answered: 0, of: 1 });
});

test('a learners’ copy read again, as the marking window and the group rooms do, keeps its places', () => {
  const nodes = [choice(['for', 'ago'], 0), ...Object.values(KINDS).map((k) => k.node({ rows: ['b', 'c', 'q'] })), pq('odd', { words: ['dog', 'cow'], odd: 1 }), pq('sentences', { items: ['two', 'one', 'three'] })];
  const before = [choice(['since', 'for', 'ago'], 1), ...Object.values(KINDS).map((k) => k.node({ rows: ['a', 'b', 'c'] })), pq('odd', { words: ['cat', 'dog', 'cow'], odd: 2 }), pq('sentences', { items: ['one', 'two', 'three', 'four'] })];
  nodes.forEach((node, i) => {
    const t = taskOf(before[i]).save(node);
    assert.ok(t.content.content[0].attrs.kept, node.type);
    assert.deepEqual(plain(m.openCopy(t.content, t.key, true)), plain({ content: t.content, key: t.key }), node.attrs.kind ?? node.type);
    const first = plain(m.splitKey(doc(before[i])));
    assert.deepEqual(plain(m.openCopy(first.content, first.key, true)), { content: first.content, key: first.key }, 'and one never changed');
    assert.deepEqual(plain(m.openCopy(doc(before[i]), {}, true).content), first.content, 'a lesson file holds the teacher’s own copy');
  });
});

test('the server: an exam handed in, trying again, and the learning report count such an answer as none', async () => {
  const { resultOf } = await import('../functions/learning/assessment.js');
  const t = taskOf(choice(['since', 'for', 'ago'], 1));
  t.save(choice(['ago', 'for'], 1));
  const writing = { type: 'writing', attrs: { id: 'w', points: 10 } }, paper = { content: doc(...t.content.content, writing), key: { ...t.key, w: { kind: 'writing', model: '' } }, sharedPicks: {} };
  const of = (responses) => { const { score, total, toMark, blank } = resultOf(paper, responses, {}, true); return { score, total, toMark, blank }; };
  assert.deepEqual(of({ q1: 1, w: 'Here.' }), { score: 1, total: 1, toMark: ['w'], blank: undefined });
  assert.deepEqual(of({ q1: 0 }), of({}), 'handed in with only that answer is the same as handed in empty');
  assert.deepEqual(of({}), { score: 0, total: 1, toMark: [], blank: { w: 10 } });
});

test('an answer key the AI fills in for a task as it is shown is saved in the places kept', () => {
  const t = taskOf(choice(['since', 'for', 'ago'], 1));
  t.save(choice(['ago', 'for'], 1));
  const shown = m.shownContent(t.content).content[0].attrs.options;
  assert.deepEqual(shown, ['ago', 'for']);
  const made = m.storedEntry({ kind: 'mcq', correct: shown.indexOf('ago') }, t.key.q1);
  assert.equal(m.scoreQuestion(made, 2).got, 1); assert.equal(m.scoreQuestion(made, 1).got, 0);
});

test('a part taken out, another answer changed, and Undo: the part comes back with its answer', () => {
  /** What is saved when a learner changes the answer they see into `next(it)`. */
  const change = (t, saved, next) => { const turn = m.turner(t.content); return turn('q1', next(turn('q1', saved, 'shown')), 'stored', saved); };
  const shown = (t, saved) => m.shownAnswers(t.content, { q1: saved }).q1;
  const match = (...left) => q('match', { pairs: left.map((l) => ({ left: l, right: l.toUpperCase() })), extras: [] });
  const t = taskOf(match('hot', 'early', 'cheap')), right = (w) => t.content.content[0].attrs.right.indexOf(w);
  const saved = [right('HOT'), right('EARLY'), -1];
  t.save(match('hot', 'cheap'));
  const after = change(t, saved, (r) => [r[0], r[0]]);
  assert.equal(server.scoreQuestion(t.key.q1, after).got, 1, 'the one taken out counts for nothing meanwhile');
  assert.deepEqual(m.standing(t.content, { q1: after }).q1[1], -1);
  t.save(match('hot', 'early', 'cheap'));
  assert.deepEqual(shown(t, after).map((i) => m.shownContent(t.content).content[0].attrs.right[i]), ['HOT', 'EARLY', 'HOT']);

  const several = taskOf(choice(['apple', 'carrot', 'pear'], [0, 2]));
  several.save(choice(['carrot', 'pear'], [1]));
  const picked = change(several, [0, 1], (r) => [...r, 1]);
  assert.equal(read(several, picked).said.length, 2);
  several.save(choice(['apple', 'carrot', 'pear'], [0, 2]));
  assert.deepEqual([...shown(several, picked)].sort(), [0, 1, 2]);

  const lines = ['One.', 'Two.', 'Three.'], order = taskOf(pq('sentences', { items: lines })), words = (r) => shown(order, r).map((i) => m.shownContent(order.content).content[0].attrs.data.items[i]);
  const at = (w) => order.content.content[0].attrs.data.items.indexOf(w), put = ['Two.', 'One.', 'Three.'].map(at);
  order.save(pq('sentences', { items: ['Two.', 'Three.'] }));
  const swapped = change(order, put, (r) => [...r].reverse());
  assert.deepEqual(words(swapped), ['Three.', 'Two.']);
  order.save(pq('sentences', { items: lines }));
  assert.deepEqual(words(swapped), ['Three.', 'Two.', 'One.']);
});

test('what a learner has picked up goes with its words when the list changes', () => {
  assert.equal(m.heldAt({ i: 1, words: 'chair' }, ['apple', 'chair']), 1);
  assert.equal(m.heldAt({ i: 1, words: 'chair' }, ['grape', 'pen', 'chair']), 2);
  assert.equal(m.heldAt({ i: 1, words: 'chair' }, ['chair']), 0);
  assert.equal(m.heldAt({ i: 1, words: 'chair' }, ['apple', 'idea']), null, 'it was taken out: nothing is held');
  assert.equal(m.heldAt({ i: 2, words: 'chair' }, ['chair', 'apple', 'chair']), 2, 'two the same: the one that was picked');
});

test('a right answer read before the task changed is shown on the option it means', () => {
  const t = taskOf(choice(['since', 'for', 'ago'], 1)), early = plain(t.key);
  t.save(choice(['ago', 'for'], 1));
  assert.equal(m.shownContent(t.content).content[0].attrs.options[m.shownKeyOf(t.content, early).q1.correct], 'for');
  assert.deepEqual(m.shownKeyOf(t.content, t.key), m.shownKey(t.key));
});
