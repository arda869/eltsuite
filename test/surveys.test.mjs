// The Surveys app's model and results (functions/surveys/model.js, results.js): conditions, checks, answers, and the promise
// that an anonymous survey never shows fewer than five people, however its views are added up or taken away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aboutOf, boardForm, boardOf, cleanBoard, looksFor, readBoard, sharedView } from '../functions/surveys/board.js';
import { binsOf, brokenRules, choicesOf, cleanAnswer, cleanAnswers, cleanSurvey, forAnswerer, pathOf, questionsOf, readySurvey, refused, reorder, resultFor, sameAs, sameShape, summarise, unreachable } from '../functions/surveys/model.js';
import { FEWEST, csv, csvCell, cut, fits, groupBy, groupedView, inPlainWords, openView, release, totalsTable, wholeView } from '../functions/surveys/results.js';

const q = (id, type, more = {}) => ({ id, type, prompt: `About ${id}?`, ...(['single', 'multi', 'rank'].includes(type) ? { options: ['A', 'B', 'C'] } : {}), ...more });
const survey = (questions, more = {}) => cleanSurvey({ sections: [{ id: 's1', title: '', text: '', questions }], ...more });
const when = (id, is, a) => ({ rules: [{ q: id, is, ...(a === undefined ? {} : { a }) }] });

test('every kind of question takes its own answers and nothing else', () => {
  const ok = [['scale', 4], ['nps', 10], ['yesno', 1], ['emoji', 0], ['thumbs', 2], ['single', 2], ['multi', [0, 2]], ['rank', [2, 0, 1]], ['number', 3.5], ['date', '2026-02-28'], ['text', 'Hello'], ['short', 'Hi']];
  for (const [t, v] of ok) assert.deepEqual(cleanAnswer(questionsOf(survey([q('x', t)]))[0], v), v, t);
  const bad = [['scale', 5], ['nps', 11], ['yesno', 2], ['single', 3], ['single', '1'], ['multi', [7]], ['multi', []], ['rank', [0, 0, 1]], ['rank', [0, 1]], ['number', NaN], ['number', '4'], ['date', '2026-02-30'], ['date', '1/2/2026'], ['text', '   '], ['text', 5], ['short', {}]];
  for (const [t, v] of bad) assert.equal(cleanAnswer(questionsOf(survey([q('x', t)]))[0], v), undefined, `${t} ${v}`);
  const grid = questionsOf(survey([q('g', 'grid', { options: ['No', 'Yes'], rows: ['One', 'Two'] })]))[0];
  assert.deepEqual(cleanAnswer(grid, [1]), [1, -1]);
  assert.equal(cleanAnswer(grid, [5, 'x']), undefined);
  assert.equal(cleanAnswer({ ...q('n', 'number'), least: 1, most: 9 }, 10), undefined);
  assert.equal(cleanAnswer(q('o', 'single', { other: true }), 3), 3, '“Other” is the place after the last choice');
  assert.equal(cleanAnswer(q('t', 'short'), 'x'.repeat(5000)).length, 200);
});

test('what was sent for questions this person was never asked is not kept', () => {
  const s = survey([q('a', 'yesno'), q('b', 'text', { showIf: when('a', 'is', 1) }), q('c', 'scale', { needed: true })]);
  assert.deepEqual(cleanAnswers(s, { a: 0, b: 'secret', c: 2, z: 1 }).answers, { a: 0, c: 2 });
  assert.deepEqual(cleanAnswers(s, { a: 1, b: 'why' }), { answers: { a: 1, b: 'why' }, missing: ['c'], asked: questionsOf(s) });
  const o = survey([q('a', 'single', { other: true })]);
  assert.deepEqual(cleanAnswers(o, { a: 3, 'a:other': ' On the bus ' }).answers, { a: 3, 'a:other': 'On the bus' });
  assert.deepEqual(cleanAnswers(o, { a: 1, 'a:other': 'left over' }).answers, { a: 1 });
});

test('conditions: all, any, amounts, answered, and sections that are skipped', () => {
  const s = cleanSurvey({ sections: [
    { id: 's1', questions: [q('a', 'scale'), q('m', 'multi'), q('n', 'number')], next: [{ when: when('a', 'under', 3), to: 's3' }, { when: when('n', 'over', 100), to: 'end' }] },
    { id: 's2', questions: [q('b', 'text')] },
    { id: 's3', questions: [q('c', 'text', { showIf: { any: true, rules: [{ q: 'm', is: 'is', a: 1 }, { q: 'a', is: 'over', a: 4 }] } }), q('d', 'text', { showIf: when('b', 'none') })] },
  ] });
  const ids = a => pathOf(s, a).questions.map(x => x.id).join('');
  assert.equal(ids({ a: 0 }), 'amnd');
  assert.equal(ids({ a: 4, b: 'x' }), 'amnbc');
  assert.equal(ids({ a: 3, m: [1] }), 'amnbcd');
  assert.equal(ids({ a: 3, n: 101 }), 'amn');
  // An answer given before going back and choosing another way counts for nothing.
  assert.equal(ids({ a: 0, b: 'x' }), 'amnd');
});

test('questions nobody can reach are found, and rules that can’t work', () => {
  const never = survey([q('a', 'yesno'), q('b', 'text', { showIf: { rules: [{ q: 'a', is: 'is', a: 0 }, { q: 'a', is: 'is', a: 1 }] } })]);
  assert.deepEqual(unreachable(never), { ids: ['b'], sure: true });
  const jumped = cleanSurvey({ sections: [{ id: 's1', questions: [q('a', 'single', { needed: true })], next: [{ when: when('a', 'any'), to: 's3' }] }, { id: 's2', questions: [q('b', 'text')] }, { id: 's3', questions: [q('c', 'text')] }] });
  assert.deepEqual(unreachable(jumped).ids, ['b']);
  const optional = structuredClone(jumped); optional.sections[0].questions[0].needed = false;
  assert.deepEqual(unreachable(optional).ids, []);
  const far = survey([q('a', 'number', { least: 1, most: 10 }), q('b', 'text', { showIf: when('a', 'over', 10) }), q('c', 'text', { showIf: when('a', 'over', 9) })]);
  assert.deepEqual(unreachable(far).ids, ['b']);
  assert.deepEqual(brokenRules(survey([q('a', 'text', { showIf: when('b', 'any') }), q('b', 'yesno')])), [{ question: 'a' }]);
  assert.deepEqual(brokenRules(cleanSurvey({ sections: [{ id: 's1', questions: [q('a', 'yesno')], next: [{ when: when('a', 'any'), to: 's1' }] }] })), [{ section: 's1' }]);
  const many = survey([...Array.from({ length: 14 }, (_, i) => q('k' + i, 'multi')), q('z', 'text', { showIf: { rules: [{ q: 'k0', is: 'is', a: 0 }, { q: 'k0', is: 'not', a: 0 }] } }), ...Array.from({ length: 13 }, (_, i) => q('y' + i, 'text', { showIf: when('k' + (i + 1), 'is', 1) }))]);
  const t = Date.now(); assert.equal(unreachable(many, 3000).sure, false); assert.ok(Date.now() - t < 2000, 'it gives up in good time');
});

test('choices can move or go: points, pictures and rules follow the same choice', () => {
  const s = survey([q('a', 'single', { points: [5, 6, 7] }), q('b', 'text', { showIf: when('a', 'is', 2) }), q('c', 'text', { showIf: when('a', 'is', 0) })]), out = reorder(s, 'a', [2, 1]), [a, b, c] = questionsOf(out);
  assert.deepEqual([a.options, a.points], [['C', 'B'], [7, 6]]);
  assert.deepEqual(b.showIf.rules[0].a, 0);
  assert.equal(c.showIf, undefined, 'a rule about a choice that has gone, goes');
  const blank = readySurvey(survey([q('a', 'single', { options: ['A', ' ', 'C'] }), q('b', 'text', { showIf: when('a', 'is', 2) }), q('e', 'single', { options: ['Only one', ''] }), q('w', 'text', { prompt: ' ' })]));
  assert.deepEqual(questionsOf(blank).map(x => x.id), ['a', 'b']);
  assert.equal(questionsOf(blank)[1].showIf.rules[0].a, 1);
});

test('a survey never asks for passwords or bank details, and an anonymous one never asks who they are', () => {
  const why = (prompt, type = 'short', more = {}) => refused(survey([q('a', type, { prompt })], more)).map(x => x.why);
  for (const p of ['What’s your password?', 'Type your pass word', 'Your PIN', 'Card number and CVV', 'What is your bank account?', 'Enter the one-time code', '¿Cuál es tu contraseña?', 'Votre mot de passe', 'Dein Passwort', 'Şifreniz nedir?', 'Ваш пароль']) assert.deepEqual(why(p), ['secret'], p);
  for (const p of ['How do you use your phone to learn English?', 'Write a word you learned today', 'Scrivi una parola nuova', 'What would you put on a pin board?', 'What did you spend money on last week?']) assert.deepEqual(why(p, 'text', { anonymous: true }), [], p);
  assert.deepEqual(why('Do you use a password manager?', 'yesno'), [], 'a choice can’t collect one');
  assert.deepEqual(why('What’s your full name?', 'short', { anonymous: true }), ['who']);
  assert.deepEqual(why('What’s your full name?'), []);
  assert.deepEqual(refused(survey([q('a', 'text', { prompt: 'Write it here' })], { intro: 'Please confirm your password below.' })).map(x => x.why), ['secret']);
});

test('somebody answering gets the questions and nothing about how they are marked', () => {
  const s = survey([q('a', 'single', { points: [1, 2, 3] })], { score: { on: true, show: true, profiles: [{ id: 'p', from: 1, to: 2, name: 'The planner', text: 'You plan.' }] } });
  const out = JSON.stringify(forAnswerer(s));
  assert.ok(!/points|profiles|planner|score/.test(out), out);
  assert.deepEqual(resultFor(s, { a: 1 }), { score: 2, name: 'The planner', text: 'You plan.' });
  assert.equal(resultFor({ ...s, score: { ...s.score, show: false } }, { a: 1 }), null);
  assert.ok(sameShape(s, survey([q('a', 'single', { prompt: 'New words?' })])));
  assert.ok(!sameShape(s, survey([q('a', 'single', { options: ['A', 'B'] })])));
  assert.notEqual(sameAs(questionsOf(s)[0]), sameAs(q('a', 'single', { prompt: 'New words?' })));
});

test('counts, columns for numbers, and a spreadsheet that runs nothing', () => {
  assert.deepEqual(binsOf([1, 2, 2, 3]).map(b => b.n), [1, 2, 1]);
  assert.ok(binsOf([0, 1000, 73, 512]).length <= 10);
  assert.equal(binsOf([5]).reduce((a, b) => a + b.n, 0), 1);
  assert.equal(binsOf([0.1, 0.25, 0.9]).reduce((a, b) => a + b.n, 0), 3);
  const s = survey([q('n', 'nps'), q('g', 'grid', { options: ['No', 'Yes'], rows: ['One', 'Two'] }), q('d', 'date'), q('m', 'multi', { other: true })]);
  const rows = [{ answers: { n: 10, g: [1, 0], d: '2026-01-05', m: [0, 3], 'm:other': 'Songs' } }, { answers: { n: 6, g: [1, -1], d: '2026-02-01' } }], r = summarise(questionsOf(s), rows);
  assert.equal(r.n.mean, 8); assert.deepEqual(r.g.rows.map(x => x.counts), [[0, 2], [1, 0]]); assert.deepEqual(r.d.months, [{ m: '2026-01', n: 1 }, { m: '2026-02', n: 1 }]); assert.deepEqual(r.m.counts, [1, 0, 0, 1]); assert.deepEqual(r.m.other, ['Songs']);
  assert.equal(inPlainWords(questionsOf(s)[3], rows[0].answers), 'A; Songs');
  for (const v of ['=1+1', '+44', '@SUM(A1)', '-2+3', '\t=1', ' =1', '|x']) assert.match(csvCell(v), /^"?'/, v);
  assert.equal(csvCell('-4.5'), '-4.5'); assert.equal(csv([['a"b', 'c,d']]), '"a""b","c,d"');
});

// ------------------------------------------------------------------ anonymous
const seeded = n => () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; };
const def = survey([q('a', 'single', { points: [1, 2, 3], other: true }), q('b', 'yesno'), q('m', 'multi'), q('s', 'scale'), q('g', 'grid', { options: ['No', 'So so', 'Yes'], rows: ['One', 'Two'] }), q('t', 'text'), q('r', 'rank'), q('n', 'number'), q('c', 'text', { showIf: when('b', 'is', 1) })], { anonymous: true, score: { on: true, show: true, profiles: [{ id: 'x', from: 0, to: 5, name: 'Low', text: '' }, { id: 'y', from: 6, to: 20, name: 'High', text: '' }] } });
const people = (n, rand, skew = 1) => Array.from({ length: n }, (_, i) => {
  const pick = k => Math.min(k - 1, Math.floor(rand() ** skew * k)), some = v => (rand() < 0.12 ? undefined : v), raw = { a: some(pick(4)), b: some(pick(2)), m: [0, 1, 2].filter(() => rand() < 0.5), s: some(pick(5)), g: [pick(3), rand() < 0.1 ? -1 : pick(3)], t: `Only ${i} wrote this`, r: some([1, 0, 2]), n: some(pick(60)), c: `And ${i} this` };
  return { f: ['k1', 'k2', 'k3', 'link'][pick(4)], d: `2026-03-0${1 + pick(9)}`, answers: cleanAnswers(def, raw).answers };
});
const WAYS = ['from', 'day', 'q:a', 'q:b', 'q:s', ...[0, 1, 2].map(i => 'q:m:' + i), 'q:g:0', 'q:g:1'];

test('small choices are put together until five people are hidden, or none', () => {
  assert.deepEqual(release([10, 2, 9, 0]), { shown: [0], hidden: [1, 2], n: 11 });
  assert.deepEqual(release([10, 2, 3, 0]), { shown: [0], hidden: [1, 2], n: 5 });
  assert.deepEqual(release([8, 8]), { shown: [0, 1], hidden: [], n: 0 });
  assert.equal(release([7, 1]), null, 'the one other person would be what is left');
  assert.equal(release([4, 4]), null);
});

test('whatever views are added up or taken away, the answer is never about fewer than five people', () => {
  let splitTwice = 0, splits = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const rand = seeded(seed), rows = people(5 + Math.floor(rand() * 90), rand, 0.6 + rand() * 2), used = [];
    // Somebody tries every way there is, in an order of their own.
    for (const by of [...WAYS].sort(() => rand() - 0.5)) if (fits(def, rows, by, used)) used.push(by);
    splits += used.length; if (used.length > 1) splitTwice++;
    // Every group they saw is a set of people. Any sum of views is the same for two people who are in exactly the same
    // sets, so the smallest set of people any sum can be about is the smallest of these.
    const views = used.map(by => { const v = groupedView(def, rows, by), mine = cut(def, rows, by); v.groups.forEach(g => { assert.ok(g.n >= FEWEST); assert.equal(g.n, mine.filter(x => x === g.key).length); }); return { by, v, mine }; });
    const sets = new Map(); rows.forEach((r, i) => { const k = views.map(x => x.mine[i]).join('|'); sets.set(k, [...(sets.get(k) ?? []), r]); });
    for (const l of sets.values()) { assert.ok(l.length >= FEWEST, `seed ${seed}: ${l.length}`); const known = l.filter(r => r.f !== 'link').length; assert.ok(known === 0 || known >= FEWEST, 'the maker’s own answers through the link don’t make up the five'); }
    const whole = wholeView(def, rows).questions;
    for (const { by, v } of views) for (const x of questionsOf(def)) for (const g of v.groups) {
      const r = g.questions[x.id], lists = r.rows ?? [r];
      assert.ok(!r.texts && !r.other && !r.min && !r.bins, 'nothing written, and no numbers of one person, beside a group');
      lists.forEach((l, i) => {
        if (l.few || l.self || l.together || !l.counts) return;
        // Turned round: a choice few people made never shows how they are spread over the groups.
        const total = (whole[x.id].rows?.[i] ?? whole[x.id]).counts;
        l.counts.forEach((c, k) => assert.ok(c === null || total[k] === 0 || total[k] >= FEWEST, `seed ${seed} ${by} ${x.id} ${k}`));
        if (l.hidden?.length) assert.equal(l.mean, undefined, 'an average would give away what is hidden');
        // Answers from any group, and from what is left of everyone, are none or five and more.
        if (l.n !== undefined) { const n = v.groups.reduce((a, y) => a + ((y.questions[x.id].rows?.[i] ?? y.questions[x.id]).n ?? 0), 0), all = rows.filter(p => (x.type === 'grid' ? p.answers[x.id]?.[i] >= 0 : p.answers[x.id] !== undefined)).length; assert.ok(l.n === 0 || l.n >= FEWEST); assert.ok(all - n === 0 || all - n >= FEWEST, `seed ${seed} ${by} ${x.id}: ${all - n}`); }
      });
    }
  }
  assert.ok(splits > 500 && splitTwice > 20, `the ways really were tried: ${splits}, ${splitTwice}`);
});

test('two overlapping groups that differ by one person: the second is refused', () => {
  // Everyone but one of the 13 in class k1 says yes, and nobody else does.
  const rows = Array.from({ length: 30 }, (_, i) => ({ f: i < 13 ? 'k1' : 'k2', d: '2026-03-01', answers: { b: i > 0 && i < 13 ? 0 : 1, s: i % 5 } }));
  assert.ok(fits(def, rows, 'from') && fits(def, rows, 'q:b'));
  assert.ok(!fits(def, rows, 'q:b', ['from']), 'class k1 without those who said yes is one person');
  assert.ok(!fits(def, rows, 'from', ['q:b']));
});

test('an anonymous round: nothing under five, everyone’s words apart from each other, no smallest or largest number', () => {
  const rand = seeded(7), rows = people(20, rand);
  assert.equal(wholeView(def, rows.slice(0, 4)), null);
  const v = wholeView(def, rows);
  assert.equal(v.questions.n.min, undefined); assert.equal(v.questions.n.max, undefined);
  assert.notDeepEqual(v.questions.t.texts, rows.map(r => r.answers.t), 'not in the order they came');
  assert.deepEqual(wholeView(def, [...rows].reverse()).questions.t.texts, v.questions.t.texts, 'the order says nothing');
  const few = wholeView(def, rows.map((r, i) => ({ ...r, answers: { ...r.answers, c: i < 3 ? 'one of three' : undefined } })));
  assert.deepEqual(few.questions.c, { few: true });
  const lines = totalsTable(def, v).map(l => l.join('|')).join('\n');
  assert.ok(!/k1|2026-03/.test(lines), 'no line says where or when');
  assert.ok(openView(def, rows).questions.n.min !== undefined, 'with names, the smallest shows');
  assert.equal(groupBy(def, 'q:t'), null); assert.equal(groupBy(def, 'q:zzz'), null); assert.equal(groupBy(def, '__proto__'), null);
  assert.equal(choicesOf(questionsOf(def)[0]).length, 4);
});

test('a dashboard: made from the questions, a first row that is full, only what suits a question, and cleaned', () => {
  const b = boardOf(undefined, def); assert.equal(b.auto, true); assert.ok(b.blocks.every(x => x.q !== 'count'), 'how many answered stands over the blocks');
  let row = 0; for (const x of b.blocks) { row += x.w; assert.ok(row <= 4, 'every row is full'); if (row === 4) row = 0; } assert.equal(row, 0);
  for (const x of b.blocks) assert.ok(looksFor(aboutOf(def, x).type).includes(x.show), x.q);
  // It follows the questions until somebody changes its blocks. Then it is theirs, also when it is empty.
  assert.equal(boardOf({ ...b, compare: 'rounds' }, { ...def, sections: [{ ...def.sections[0], questions: questionsOf(def).slice(0, 1) }] }).blocks.filter(x => !['count', 'score'].includes(x.q)).every(x => x.q === questionsOf(def)[0].id), true);
  assert.deepEqual(boardOf({ v: 1, blocks: [], compare: '', where: [] }, def).blocks, []);
  const bad = cleanBoard({ v: 1, blocks: [{ id: 'x y', kind: 'chart', q: 'a' }, { id: 'ok', kind: 'chart', q: '../../users', w: 99, h: -4 }, { id: 't', kind: 'text', text: 'a'.repeat(9000), w: 2, h: 1 }, null], compare: '__proto__', where: [{ by: 'day', from: 'soon' }, { by: 'nobody', keys: [1] }] });
  assert.equal(bad.compare, ''); assert.ok(bad.blocks.every(x => x.w >= 1 && x.w <= 4 && x.h >= 1 && x.h <= 3 && x.q !== '../../users')); assert.equal(bad.blocks.find(x => x.id === 't').text.length, 4000); assert.deepEqual(bad.where, [{ by: 'day' }]);
});

test('rounds: a question whose answers changed is named and not compared', () => {
  const rows = people(12, seeded(3)), q = questionsOf(def)[0], other = { ...def, sections: def.sections.map(s => ({ ...s, questions: s.questions.map(x => (x.id === q.id ? { ...x, options: [...x.options].reverse() } : x)) })) };
  const at = (round, form) => ({ round, form, view: openView(form, rows), why: '', sigs: Object.fromEntries(questionsOf(form).map(x => [x.id, JSON.stringify([x.type, x.options ?? null])])) });
  const r = readBoard({ main: at(2, def), split: null, others: [at(1, other), at(2, def)], by: 'rounds', rounds: [{ n: 1, at: 0, count: 12 }, { n: 2, at: 9e9, count: 12 }], names: {} });
  assert.deepEqual(r.changed[q.id], [1]); assert.equal(r.groups.find(g => g.key === '1').view.questions[q.id], undefined); assert.ok(r.groups.find(g => g.key === '2').view.questions[q.id]);
});

test('a shared dashboard: nothing under five even with names, no words unless they were asked for', () => {
  const rows = people(20, seeded(5)), ids = new Set(questionsOf(def).map(q => q.id));
  assert.equal(sharedView(openView(def, rows.slice(0, 4)), ids, true), null);
  const v = sharedView(openView(def, rows), ids, false); assert.doesNotMatch(JSON.stringify(v), /"texts"|"other"|"min"|"max"/); assert.equal(v.questions.t.kept, true); assert.ok(sharedView(openView(def, rows), ids, true).questions.t.texts.length);
  assert.deepEqual(Object.keys(sharedView(openView(def, rows), new Set(['t']), true).questions), ['t']);
  const form = boardForm({ ...def, intro: 'for the maker' }, new Set(['t'])); assert.equal(questionsOf(form).length, 1); assert.doesNotMatch(JSON.stringify(form), /showIf|points|for the maker/);
});

test('the colours of parts being compared differ in grey, or by their pattern, on a black and white copy', () => {
  const src = readFileSync(new URL('../src/surveys/charts.tsx', import.meta.url), 'utf8'), css = readFileSync(new URL('../src/surveys/charts.css', import.meta.url), 'utf8');
  assert.match(src, /partsOf = \(hex: string\) => \[hex, mix\(hex, '#ffffff', \.55\), mix\(hex, '#000000', \.5\), '#8f8880'\]/);
  const mix = (a, b, k) => '#' + [1, 3, 5].map(i => { const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16); return Math.round(x + (y - x) * k).toString(16).padStart(2, '0'); }).join(''), light = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
  const hatched = i => css.includes(`i[data-part='${i}']`), apart = (a, b) => (Math.max(light(a), light(b)) + .05) / (Math.min(light(a), light(b)) + .05);
  for (const hex of ['#b4502c', '#8c630f', '#99503a', '#75529b', '#3f609c', '#1d7478', '#4d4d4d']) { const colours = [hex, mix(hex, '#ffffff', .55), mix(hex, '#000000', .5), '#8f8880'];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert.ok(apart(colours[i], colours[j]) >= 1.8 || hatched(i) !== hatched(j), `${colours[i]} and ${colours[j]}: ${apart(colours[i], colours[j]).toFixed(2)}`);
  assert.ok(apart(colours[0], colours[1]) >= 1.8, 'the first two, without any pattern'); }
});
