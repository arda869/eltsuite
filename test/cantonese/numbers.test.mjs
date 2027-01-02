// Numbers as people say them in Hong Kong. Every case here is written out by hand, so that a rule that changes is seen.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as n from '../../functions/cantonese/numbers.js';
import { readingsOf } from '../../functions/cantonese/readings.js';
import { pairUp, isJyutping } from '../../functions/cantonese/jyutping.js';
import { numberOf, speakPhrase } from '../../functions/cantonese/speak.js';
import { wavOf } from '../../functions/pronunciation/measure.js';
import { memoryDb } from './memory-db.mjs';

const ways = list => list.map(w => `${w.text} ${w.shown}`);
const seeded = (s = 7) => () => (s = (s * 16807) % 2147483647) / 2147483647;
test('whole numbers in full', () => {
  for (const [x, text, j] of [
    [1, '一', 'jat1'], [2, '二', 'ji6'], [5, '五', 'ng5'], [7, '七', 'cat1'], [10, '十', 'sap6'], [11, '十一', 'sap6 jat1'], [14, '十四', 'sap6 sei3'], [20, '二十', 'ji6 sap6'], [28, '二十八', 'ji6 sap6 baat3'], [40, '四十', 'sei3 sap6'], [99, '九十九', 'gau2 sap6 gau2'],
    [100, '一百', 'jat1 baak3'], [101, '一百零一', 'jat1 baak3 ling4 jat1'], [110, '一百一十', 'jat1 baak3 jat1 sap6'], [115, '一百一十五', 'jat1 baak3 jat1 sap6 ng5'], [120, '一百二十', 'jat1 baak3 ji6 sap6'], [200, '二百', 'ji6 baak3'], [209, '二百零九', 'ji6 baak3 ling4 gau2'], [388, '三百八十八', 'saam1 baak3 baat3 sap6 baat3'],
    [1000, '一千', 'jat1 cin1'], [1001, '一千零一', 'jat1 cin1 ling4 jat1'], [1010, '一千零一十', 'jat1 cin1 ling4 jat1 sap6'], [1080, '一千零八十', 'jat1 cin1 ling4 baat3 sap6'], [1100, '一千一百', 'jat1 cin1 jat1 baak3'], [2000, '兩千', 'loeng5 cin1'], [2002, '兩千零二', 'loeng5 cin1 ling4 ji6'], [2220, '兩千二百二十', 'loeng5 cin1 ji6 baak3 ji6 sap6'], [6050, '六千零五十', 'luk6 cin1 ling4 ng5 sap6'], [9990, '九千九百九十', 'gau2 cin1 gau2 baak3 gau2 sap6'],
  ]) { const p = n.inFull(x); assert.deepEqual([p.map(c => c[0]).join(''), p.map(c => c[1]).filter(Boolean).join(' ')], [text, j], String(x)); }
});
test('prices, in every way they are said', () => {
  for (const [cents, ...all] of [
    [10, '一毫 jat1 hou4', '一毫子 jat1 hou4 zi2'], [20, '兩毫 loeng5 hou4', '兩毫子 loeng5 hou4 zi2'], [50, '五毫 ng5 hou4', '五毫子 ng5 hou4 zi2'],
    [100, '一蚊 jat1 man1'], [200, '兩蚊 loeng5 man1'], [800, '八蚊 baat3 man1'], [1000, '十蚊 sap6 man1'], [1200, '十二蚊 sap6 ji6 man1'],
    [2000, '二十蚊 ji6 sap6 man1', '廿蚊 jaa6 man1'], [2200, '二十二蚊 ji6 sap6 ji6 man1', '廿二蚊 jaa6 ji6 man1'], [2800, '二十八蚊 ji6 sap6 baat3 man1', '廿八蚊 jaa6 baat3 man1'], [3000, '三十蚊 saam1 sap6 man1'], [3200, '三十二蚊 saam1 sap6 ji6 man1'],
    [120, '個二 go3 ji6'], [150, '個半 go3 bun3'], [180, '個八 go3 baat3'], [250, '兩個半 loeng5 go3 bun3'], [220, '兩個二 loeng5 go3 ji6'], [320, '三個二 saam1 go3 ji6'], [550, '五個半 ng5 go3 bun3'], [1250, '十二個半 sap6 ji6 go3 bun3'], [2850, '二十八個半 ji6 sap6 baat3 go3 bun3', '廿八個半 jaa6 baat3 go3 bun3'],
    [10000, '一百蚊 jat1 baak3 man1'], [10800, '一百零八蚊 jat1 baak3 ling4 baat3 man1'], [11000, '一百一十蚊 jat1 baak3 jat1 sap6 man1'], [12000, '一百二十蚊 jat1 baak3 ji6 sap6 man1', '百二蚊 baak3 ji6 man1'], [15000, '一百五十蚊 jat1 baak3 ng5 sap6 man1', '百五蚊 baak3 ng5 man1'], [12500, '一百二十五蚊 jat1 baak3 ji6 sap6 ng5 man1'], [35000, '三百五十蚊 saam1 baak3 ng5 sap6 man1'],
    [150000, '一千五百蚊 jat1 cin1 ng5 baak3 man1', '千五蚊 cin1 ng5 man1'], [158000, '一千五百八十蚊 jat1 cin1 ng5 baak3 baat3 sap6 man1'], [200000, '兩千蚊 loeng5 cin1 man1'],
  ]) assert.deepEqual(ways(n.priceWays(cents)), all, String(cents));
  assert.deepEqual(n.priceWays(10050), [], 'over a hundred with cents waits for a speaker');
});
test('times: the hour, a half, 個字 for five minutes, and the number on the clock', () => {
  for (const [h, m, ...all] of [
    [3, 0, '三點 saam1 dim2', '三點鐘 saam1 dim2 zung1'], [2, 0, '兩點 loeng5 dim2', '兩點鐘 loeng5 dim2 zung1'], [12, 30, '十二點半 sap6 ji6 dim2 bun3'],
    [3, 5, '三點一個字 saam1 dim2 jat1 go3 zi6', '三點零五分 saam1 dim2 ling4 ng5 fan1'], [3, 10, '三點兩個字 saam1 dim2 loeng5 go3 zi6', '三點十分 saam1 dim2 sap6 fan1'],
    [3, 15, '三點三個字 saam1 dim2 saam1 go3 zi6', '三點三 saam1 dim2 saam1', '三點十五分 saam1 dim2 sap6 ng5 fan1'], [7, 45, '七點九個字 cat1 dim2 gau2 go3 zi6', '七點九 cat1 dim2 gau2', '七點四十五分 cat1 dim2 sei3 sap6 ng5 fan1'],
    [2, 55, '兩點十一個字 loeng5 dim2 sap6 jat1 go3 zi6', '兩點十一 loeng5 dim2 sap6 jat1', '兩點五十五分 loeng5 dim2 ng5 sap6 ng5 fan1'], [8, 2, '八點零二分 baat3 dim2 ling4 ji6 fan1'], [8, 23, '八點二十三分 baat3 dim2 ji6 sap6 saam1 fan1'],
  ]) assert.deepEqual(ways(n.timeWays(h, m)), all, `${h}:${m}`);
});
test('how many, how long, how heavy', () => {
  const [people, tea, , tickets] = n.THINGS.map(t => t.unit);
  assert.deepEqual(ways(n.countWays(2, people)), ['兩位 loeng5 wai2']); assert.deepEqual(ways(n.countWays(12, tea)), ['十二杯奶茶 sap6 ji6 bui1 naai5 caa4']); assert.deepEqual(ways(n.countWays(24, tickets)), ['二十四張飛 ji6 sap6 sei3 zoeng1 fei1', '廿四張飛 jaa6 sei3 zoeng1 fei1']);
  assert.deepEqual([0.5, 1.5, 2, 2.5].flatMap(x => ways(n.hourWays(x))), ['半個鐘 bun3 go3 zung1', '個半鐘 go3 bun3 zung1', '兩個鐘 loeng5 go3 zung1', '兩個半鐘 loeng5 go3 bun3 zung1']);
  assert.deepEqual([0.5, 1.5, 2, 2.5].flatMap(x => ways(n.weightWays(x))), ['半斤 bun3 gan1', '斤半 gan1 bun3', '兩斤 loeng5 gan1', '兩斤半 loeng5 gan1 bun3']);
});
test('phone numbers one figure at a time, buses as people say them', () => {
  assert.deepEqual(ways(n.phoneWays('92027180')), ['九二零二，七一八零 gau2 ji6 ling4 ji6 cat1 jat1 baat3 ling4']); assert.deepEqual(ways(n.phoneWays('2511')), ['二五一一 ji6 ng5 jat1 jat1']);
  assert.deepEqual(['2', '12', '87', '1A', '23M', '104', '970X'].flatMap(r => ways(n.busWays(r))), ['二 ji6', '十二 sap6 ji6', '八十七 baat3 sap6 cat1', '一A jat1 A', '二十三M ji6 sap6 saam1 M', '一零四 jat1 ling4 sei3', '九七零X gau2 cat1 ling4 X']);
});
test('every reading is one our own list knows, the characters and the syllables fit, and nothing that waits for a speaker is asked', () => {
  const random = seeded(), waits = new Set(n.TO_CHECK.map(x => x.text + x.jyutping)), seen = new Set(), read = new Map();
  for (const x of n.TO_CHECK) assert.ok(isJyutping(x.jyutping) && x.why, x.text);
  for (const kind of n.KINDS) for (let level = 1; level <= n.TOP[kind]; level++) for (let i = 0; i < 400; i++) {
    const q = n.askOne(kind, level, random); seen.add(q.form); for (const x of pairUp(q.text, q.jyutping).pieces) if (x.han) read.set(x.text ?? x.char, (read.get(x.text ?? x.char) ?? new Set()).add(x.jyutping ?? x.syllable)); assert.ok(q.text && isJyutping(q.jyutping) && pairUp(q.text, q.jyutping).fits, JSON.stringify(q)); assert.ok(!waits.has(q.text + q.jyutping), q.text); assert.ok(n.FORMS[q.form], q.form); assert.ok([...q.text].every(c => n.SAID.has(c) || /[A-Z，]/.test(c)), q.text);
    assert.equal(n.readAnswer(kind, q.answer), q.answer); assert.equal(n.readAnswer(kind, n.written({ ...q, unit: '' })), q.answer, 'as it is written');
    const near = n.nearOnes(q, random); assert.equal(near.length, 3, JSON.stringify([q.answer, near])); assert.equal(new Set([...near, q.answer]).size, 4); for (const x of near) assert.equal(n.readAnswer(kind, x), x);
  }
  assert.deepEqual(Object.keys(n.FORMS).filter(f => !seen.has(f)), []);
  assert.deepEqual([...read.entries()].flatMap(([c, all]) => [...all].filter(x => !readingsOf(c).includes(x)).map(x => c + x)), []);
});
test('what is typed is read as people type it', () => {
  assert.deepEqual(['$28.50', '28.5', '1,500', 'HK$ 12', ' .5', 'abc', ''].map(x => n.readAnswer('price', x)), ['28.5', '28.5', '1500', '12', '0.5', '', '']);
  assert.deepEqual(['3:15', '3.15', '315', '15:15', '3', '12', '0:30', '3:75', '1230'].map(x => n.readAnswer('time', x)), ['3:15', '3:15', '3:15', '3:15', '3:00', '12:00', '12:30', '', '12:30']);
  assert.deepEqual([n.readAnswer('phone', '9202 7180'), n.readAnswer('phone', '9202-7180'), n.readAnswer('bus', '23m'), n.readAnswer('bus', '970 x')], ['92027180', '92027180', '23M', '970X']);
  assert.deepEqual([n.written({ kind: 'price', answer: '28.5' }), n.written({ kind: 'price', answer: '1500' }), n.written({ kind: 'phone', answer: '92027180' }), n.written({ kind: 'count', answer: '1.5', unit: 'hours' })], ['$28.50', '$1,500', '9202 7180', '1.5 hours']);
});
test('what is easily heard instead comes first: 1 for 7, and the number on the clock for its minutes', () => {
  const r = seeded(3); assert.ok(n.nearOnes({ kind: 'price', answer: '17' }, r).includes('11')); assert.equal(n.nearOnes({ kind: 'time', answer: '3:15' }, r)[0], '3:03'); assert.ok(n.nearOnes({ kind: 'price', answer: '120' }, r).includes('102')); assert.ok(n.nearOnes({ kind: 'price', answer: '2.5' }, r).includes('25'));
});
test('it starts easy, goes on after four right out of five, and goes back after three wrong out of four', () => {
  const q = { kind: 'price', level: 1, form: 'plain' }; let k; for (const ok of [1, 1, 0, 1]) k = n.afterNumber(k, q, !!ok, 1); assert.equal(k.kinds.price.level, 1); k = n.afterNumber(k, q, true, 2); assert.deepEqual([k.kinds.price.level, k.kinds.price.last, k.kinds.price.seen, k.kinds.price.right], [2, [], 5, 4]);
  k = n.afterNumber(k, q, false); assert.deepEqual(k.kinds.price.last, [], 'an easier one says nothing about this range');
  for (const ok of [0, 1, 0, 0]) k = n.afterNumber(k, { ...q, level: 2, form: 'jaa' }, !!ok); assert.equal(k.kinds.price.level, 1); assert.equal(n.levelIn(k, 'time'), 1); assert.deepEqual(n.hardForms(k)[0], { form: 'jaa', words: n.FORMS.jaa, wrong: 3, of: 4 });
  let top = { kinds: { bus: { level: 4, last: [1, 1, 1, 1], seen: 4, right: 4 } } }; top = n.afterNumber(top, { kind: 'bus', level: 4, form: 'dou' }, true); assert.equal(top.kinds.bus.level, 4); assert.equal(n.afterNumber(undefined, q, false).kinds.price.level, 1);
});
test('a practice has ten, a little of everything, none of them twice, and only easy ones at first', () => {
  for (let s = 1; s < 40; s++) { const plan = n.numbersPlan(undefined, n.KINDS, 10, seeded(s * 99)); assert.equal(plan.length, 10); assert.deepEqual(new Set(plan.map(q => q.kind)).size, 5); assert.ok(plan.every(q => q.level === 1)); assert.equal(new Set(plan.map(q => q.text)).size, 10); }
  assert.ok(n.numbersPlan({ kinds: { price: { level: 3, last: [], seen: 9, right: 8 } } }, ['price'], 10, seeded()).every(q => q.kind === 'price' && q.level <= 3));
});
test('every number that can be asked may be said, each sound is made once, and nothing else goes through', async () => {
  for (const kind of n.KINDS) for (let level = 1; level <= n.TOP[kind]; level++) for (let k = 0; k < 150; k++) { const q = n.askOne(kind, level); assert.equal(numberOf(q).text, q.text, q.jyutping); }
  const db = memoryDb({ 'cantonese/o': { voice: 'google:yue-HK-Standard-A' } }), wav = Buffer.from(wavOf(Float32Array.from({ length: 24000 }, (_, i) => Math.sin(i / 20) * 0.4), 24000)).toString('base64'); let asks = 0;
  const deps = { token: async () => 't', readKey: async () => { throw Object.assign(Error('none'), { details: { credentialStatus: 'missing' } }); }, fetchImpl: async url => { if (!/voices\?/.test(String(url))) asks++; return new Response(JSON.stringify(/voices\?/.test(String(url)) ? { voices: [{ name: 'yue-HK-Standard-A', ssmlGender: 'FEMALE' }, { name: 'yue-HK-Standard-B', ssmlGender: 'MALE' }] } : { audioContent: wav }), { status: 200 }); } };
  const number = { text: '八蚊', jyutping: 'baat3 man1' }, one = await speakPhrase(db, 'o', { number }, deps); assert.equal(one.made, true); assert.equal((await speakPhrase(db, 'o', { number }, deps)).made, false); assert.equal(asks, 1);
  const other = await speakPhrase(db, 'o', { number, second: true }, deps); assert.notEqual(other.sound, one.sound); assert.equal(asks, 2, 'the other voice has its own');
  await assert.rejects(speakPhrase(db, 'o', { number: { text: '你好', jyutping: 'nei5 hou2' } }, deps), { code: 'invalid-argument' }); assert.equal(asks, 2);
});
