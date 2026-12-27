// Fast and messy as real talk: the script, who cuts in and who only says “mm”, weak forms, and what is refused.
// node test/speech/messy.test.mjs --show prints two scripts with their times.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BEGINS, NOISE_GAIN, scriptRules, turnGaps, turnPlan } from '../../functions/speech/ways.js';
import { breaksOff, factBetween, factsIn, guessSeconds, isNoise, noiseSpot, sameSpoken, trimTake, weakForms } from '../../functions/speech/talk.js';
import { calmScript, checkMessy, messyEnough, messyInstructions, messyScript, mostLines, rewriteMessy, tidyMessy } from '../../functions/speech/messy.js';
import { mixTurns, putTogether, tracksOf, turnStarts } from '../../functions/speech/way-mix.js';
import { linesFor } from '../../functions/ai/listening-again.js';
import { generateLessonSpeechTake } from '../../functions/ai/media-worker.js';
import { generateSpeech } from '../../functions/speech/provider.js';
import { speechInstructions } from '../../functions/speech/contract.js';
import { askBegins, looseBegins, mediaRequests } from '../../functions/ai/media-contract.js';
import { activitySchema } from '../../functions/ai/activities.js';
import { generationSchema } from '../../functions/ai/contract.js';
import { receptiveInputStandard } from '../../functions/ai/pedagogy.js';
import { taskCreationGuidance } from '../../functions/ai/creation-guidance.js';

const say = (text) => text.trim().split('\n').map((l) => { const [, speaker, words] = /^\s*(\w+): (.+)$/.exec(l); return { speaker, text: words }; });
const FLAT = say(`Ana: Did you go and see the flat on Tuesday?
Sam: Yes, I did. It is near the river, and it has a big kitchen and two bedrooms.
Ana: That sounds nice. How much is the rent?
Sam: It is nine hundred pounds a month, but the bills are extra.
Ana: That is a lot of money. Is the area quiet?
Sam: The street is quiet, but there is a pub on the corner.
Ana: I don’t know if I want to live near a pub.
Sam: We can go together on Friday, because the owner wants to meet both of us.
Ana: I finish work at five, so I can meet you there at six.
Sam: Good. I will bring the keys and some papers.`);
const TRAIN = say(`Maya: I was going to call you about the train.
Leo: The train leaves at half past nine on Friday.
Maya: We can meet at the station before that, I think.
Leo: Good idea.
Maya: Bring your ticket and your passport, please.`);
// Written by hand: what a good one is like.
const IDEAL = [
  ['Ana', 'after', 1, 'So did you go and see it, the flat? On Tuesday?'],
  ['Sam', 'after', 2, 'Yes, I did, yeah. It’s um, it’s near the river, and it has this, er, this really big kitchen and two bedrooms, and you can sort of see the—'],
  ['Ana', 'over', 2, 'Oh, nice.'],
  ['Ana', 'cuts', 3, 'That sounds nice. And how much is the, um, the rent?'],
  ['Sam', 'after', 4, 'Well, it’s nine hundred pounds a month, but the bills are, you know, they’re extra.'],
  ['Ana', 'after', 5, 'Extra? That’s a lot of money. Is it quiet, though, the area?'],
  ['Sam', 'after', 6, 'The street’s quiet, but there’s a— there is a pub on the corner, and at night I suppose it gets a bit—'],
  ['Ana', 'over', 6, 'Mm.'],
  ['Ana', 'cuts', 7, 'A pub? Oh, I don’t know if I want to live near a pub.'],
  ['Sam', 'after', 8, 'No, but we can go together on Friday, because the owner, she wants to meet both of us and, um, show us round and stuff.'],
  ['Ana', 'over', 8, 'Right.'],
  ['Ana', 'after', 9, 'OK. I finish work at five, so I can meet you there at six.'],
  ['Sam', 'after', 10, 'Good. I’ll bring the the keys and, er, some papers.'],
].map(([speaker, begins, from, text]) => ({ speaker, text, begins, from: from - 1 }));
const secondsOf = (lines) => lines.map((l) => guessSeconds(l.text));
const show = (title, lines) => {
  const s = secondsOf(lines), at = turnStarts(s, lines, 'messy'), plan = turnPlan(lines.map((l, i) => ({ ...l, who: l.speaker, seconds: s[i] })), 'messy');
  console.log('\n' + title); lines.forEach((l, i) => console.log(`${at[i].toFixed(1).padStart(5)}–${(at[i] + s[i]).toFixed(1).padEnd(5)} ${{ after: '        ', cuts: 'cuts in ', over: '  (over)' }[plan[i].how]} ${l.speaker}: ${l.text}`));
};
if (process.argv.includes('--show')) { show('CALM', FLAT.map((l) => ({ ...l, begins: 'after' }))); show('MADE IN CODE', messyScript(FLAT)); show('WRITTEN BY HAND', IDEAL); }

test('the writer is told what real talk has, how much, and what stays clear', () => {
  const rules = scriptRules('messy');
  for (const part of [/hesitations/, /change direction/, /cutting in/, /listening noises/, /vague/, /not sentences/, /too many ums sound false/, /once, clearly/, /begins/, /not in rarer words/]) assert.match(rules, part);
  for (const [text, what] of [[receptiveInputStandard, /Do not add fillers mechanically \(when HOW PEOPLE SPEAK/], [taskCreationGuidance, /unless HOW PEOPLE SPEAK/]]) assert.match(text, what);
  assert(messyInstructions.includes(rules));
});

test('facts are numbers, names, days and answers, and nothing else', () => {
  const keys = (text, keep) => factsIn(text, keep).map((f) => f.key);
  assert.deepEqual(keys('The train leaves at half past nine on Friday.'), ['half', 'nine', 'friday']); assert.deepEqual(keys('I’m sure Leo has £4.50. OK?'), ['leo', '4.50']);
  assert.deepEqual(keys('I like that one. We can go.'), []); assert.deepEqual(keys('It’s at one o’clock.'), ['one']); assert.deepEqual(keys('Take the green bag.', ['green bag']), ['green', 'bag']); assert.deepEqual(keys('Breakfast is late.'), ['breakfast']);
});

const turn = (who, text, seconds, begins) => ({ who, text, seconds, ...(begins ? { begins } : {}) });
test('a noise goes inside the other person’s line and pushes nothing back', () => {
  const long = 'We walked along the beach for a while, and then we stopped to eat something in a café';
  const talk = [turn('A', long, 5, 'after'), turn('B', 'Mm.', 0.4, 'over'), turn('A', 'It was lovely.', 1, 'after')], plan = turnPlan(talk, 'messy');
  assert.equal(plan[1].how, 'over'); const at = 5 + plan[1].gap; assert(at >= 2 && at <= 3.75, `between 40% and 75% (${at})`);
  const lines = talk.map((t) => ({ speaker: t.who, text: t.text, begins: t.begins })), starts = turnStarts([5, 0.4, 1], lines, 'messy');
  assert.equal(starts[1], Math.round(at * 24000) / 24000); assert.equal(starts[2], 5.1, 'the speaker goes on as if nobody had spoken');
  assert.deepEqual(turnStarts([5, 1], [lines[0], lines[2]], 'messy'), [0, 5.1]);
  // Two listeners don’t make their noises at once.
  const two = turnPlan([talk[0], talk[1], turn('C', 'Yeah.', 0.4, 'over')], 'messy'); if (two[2].how === 'over') assert(two[2].gap > two[1].gap + 0.4);
  // Too long to be a noise, or by the same person: an ordinary turn.
  assert.equal(turnPlan([talk[0], turn('B', 'I think it was the other one.', 2, 'over')], 'messy')[1].how, 'after'); assert.equal(turnPlan([talk[0], turn('A', 'Mm.', 0.4, 'over')], 'messy')[1].how, 'after');
});
test('nobody speaks over a fact or an answer', () => {
  const text = 'You need to turn left at the bank and go up to the third floor', say2 = (keep) => turnPlan([turn('A', text, 4, 'after'), turn('B', 'Mm.', 0.4, 'over')], 'messy', keep)[1];
  assert.equal(say2([]).how, 'over'); const other = say2(['bank']); if (other.how === 'over') assert(!factBetween(text, 4, ['bank'], 4 + other.gap, 4.4 + other.gap));
  assert.equal(say2(['turn left at the bank and go up to the third']).how, 'after', 'no room is left, so it waits');
  assert.equal(noiseSpot('It costs nine hundred and ninety nine pounds', 3, 0.5), null);
  assert.equal(turnPlan([turn('A', 'The bus is at nine—', 2, 'after'), turn('B', 'We can walk there.', 2, 'cuts')], 'messy')[1].gap, 0.05);
  assert.equal(turnPlan([turn('A', 'We could take the—', 2, 'after'), turn('B', 'Nine! It leaves at nine.', 2, 'cuts')], 'messy')[1].how, 'after');
});
test('somebody who cuts in starts over the end, for 0.7 seconds at most, and the other voice drops away', () => {
  const cut = (a, b, text = 'I was thinking that maybe we—') => turnPlan([turn('A', text, a, 'after'), turn('B', 'No, listen, we can walk.', b, 'cuts')], 'messy')[1];
  assert.deepEqual(cut(4, 3), { gap: -0.7, how: 'cuts', fade: 0.7 }); assert.equal(cut(1, 3).gap, -0.35); assert.equal(cut(4, 0.8).gap, -0.4);
  const early = cut(4, 3, 'I was thinking that maybe we walk.'); assert.deepEqual([early.gap, early.fade], [-0.3, 0], 'a finished line is only joined early');
  const lines = [{ speaker: 'A', text: 'I was thinking that maybe we—', begins: 'after' }, { speaker: 'B', text: 'Mm.', begins: 'over' }, { speaker: 'B', text: 'No, listen, we can walk.', begins: 'cuts' }];
  const take = (s) => { const b = Buffer.alloc(s * 48000); for (let i = 0; i < b.length / 2; i++) b.writeInt16LE(5000, i * 2); return b; }, takes = [take(4), take(0.4), take(2)];
  const seen = []; const { starts, shapes } = putTogether(takes, lines, 'messy', (...x) => { seen.push(x); return mixTurns(...x); });
  assert.deepEqual(shapes, [{ gain: 1, fade: 0.7 }, { gain: NOISE_GAIN, fade: 0 }, { gain: 1, fade: 0 }]); assert(Math.abs(starts[2] - 3.3) < 0.001);
  const pcm = mixTurns(takes, starts, 'natural', shapes), at = (t) => pcm.readInt16LE(Math.round(t * 24000) * 2);
  assert(Math.abs(at(starts[1] + 0.2) - 8000) < 5); assert(at(3.4) > 8000 && at(3.9) < 5400 && at(3.9) > 5000, 'gone by the end'); assert.equal(at(1), 5000);
  // Media Editor gets the same recording: the noise is on the listener’s own track.
  const { project } = tracksOf({ lines, durations: [4, 0.4, 2], starts, shapes, keep: ['walk'], voices: ['x', 'y', 'y'], way: 'messy', classId: 'c', mediaId: 'm' });
  assert.deepEqual(project.tracks[1].clips.map((c) => c.gain), [NOISE_GAIN, 1]); assert.equal(project.tracks[0].clips[0].fadeOut, 0.7); assert.deepEqual(project.lines.map((l) => l.ai.begins), ['after', 'over', 'cuts']); assert.deepEqual(project.keep, ['walk']);
});
test('a recording from before lines said how they start keeps its times', () => {
  const old = [['A', 'Where are you going now?'], ['B', 'To the station, I think, but—'], ['A', 'The station is closed today.'], ['B', 'Oh no.'], ['B', 'Is there a bus instead?'], ['A', 'Yes, there is one at ten.'], ['B', 'Then I’ll take that one.'], ['A', 'I can come with you.']].map(([w, t]) => turn(w, t, 2));
  assert.deepEqual(turnGaps(old, 'messy'), [0, 0.05, -0.4, -0.3, 0.1, 0.05, 0.05, -0.3]);
  for (const way of ['careful', 'natural']) assert.deepEqual(turnGaps(old.map((t) => ({ ...t, begins: 'cuts' })), way), old.map((_, i) => (i ? { careful: 0.7, natural: 0.25 }[way] : 0)));
});

test('the version made in code is messy, keeps every fact, and is not all ums', () => {
  for (const calm of [FLAT, TRAIN]) {
    const made = messyScript(calm); assert.equal(checkMessy(calm, made), ''); assert(messyEnough(made)); assert.deepEqual(messyScript(calm), made, 'the same each time');
    assert(made.some((l) => l.begins === 'over') && made.some((l) => l.begins === 'cuts')); assert(made.length <= mostLines(calm.length)); assert.deepEqual(tidyMessy(made), made);
    const plan = turnPlan(made.map((l) => ({ ...l, who: l.speaker })), 'messy'); made.forEach((l, i) => { if (l.begins !== 'after') assert.equal(plan[i].how, l.begins, l.text); });
    made.forEach((l, i) => l.begins === 'cuts' && assert(breaksOff(made.slice(0, i).findLast((x) => x.begins !== 'over').text)));
  }
  const made = messyScript(FLAT), all = made.map((l) => l.text).join(' ');
  assert.match(all, /you know|or something|and stuff/); assert((all.match(/\b(?:um|er)\b/gi) ?? []).length <= 5); for (const l of made) assert(!/[,—] (?!I\b)[A-Z]/.test(l.text.replace(/Friday|Tuesday/g, '')), 'no capital after a comma: ' + l.text);
  // Short, single and one-speaker talks work too.
  assert.equal(messyScript([{ speaker: 'A', text: 'Hello.' }])[0].text, 'Hello.');
  const alone = messyScript(FLAT.map((l) => ({ ...l, speaker: 'A' }))); assert(alone.every((l) => l.begins === 'after')); assert.equal(checkMessy(FLAT.map((l) => ({ ...l, speaker: 'A' })), alone), '');
  // Answers are kept clear when they are known.
  const keep = ['near the river', 'a big kitchen']; assert.equal(checkMessy(FLAT, messyScript(FLAT, keep), keep), '');
});

const change = (n, more) => IDEAL.map((l, i) => (i === n ? { ...l, ...more } : l));
test('a rewrite that loses, blurs or invents a fact is refused', () => {
  assert.equal(checkMessy(FLAT, IDEAL), ''); assert(messyEnough(IDEAL));
  const no = (lines, why, keep) => assert.match(checkMessy(FLAT, lines, keep), why);
  no(change(4, { text: 'Well, it’s, you know, quite a lot of pounds a month, but the bills are extra.' }), /clearly: nine/);
  no(change(4, { text: 'Well, it’s nine hundred— ten hundred pounds a month, but the bills are extra.' }), /clearly: hundred|wasn’t in the talk: ten/);
  no(change(4, { text: 'Well, it’s about nine hundred pounds a month, but the bills are extra.' }), /clearly: nine/);
  no(change(9, { text: 'No, but the owner wants to meet both of us, so we can go together on Friday—' }), /clearly: Friday/);
  no(change(11, { text: 'OK. I finish work at five or so, so I can meet you there at six-ish.' }), /clearly: five/);
  no(change(1, { text: IDEAL[1].text + ' And Marta liked it.' }), /wasn’t in the talk: Marta/);
  no(change(3, { speaker: 'Jo' }), /speakers/); no(change(3, { text: ' ' }), /empty/); no(change(3, { text: '(laughs) That sounds nice. How much is the rent?' }), /only the words/);
  no(IDEAL.filter((l) => l.from !== 7), /still say|Friday|line/); no([...IDEAL].reverse(), /order/); no(IDEAL.map((l) => ({ ...l, text: `${l.text} ${l.text}` })), /too long/); no(IDEAL.slice(0, 5), /Every line/);
  no(IDEAL, /near the station|^$/, ['near the station']); no(change(1, { text: IDEAL[1].text.replace('near the river', 'near the, um, river') }), /near the river/, ['near the river']);
});
test('AI has two goes, is told what went wrong, and code takes over', async () => {
  const reply = (lines) => ({ value: { lines: lines.map((l) => ({ ...l, from: l.from + 1 })) } }), warn = () => {};
  const run = async (...answers) => { const asked = []; const out = await rewriteMessy({ lines: FLAT, keep: ['two bedrooms'], warn, generate: async (x) => { asked.push(x); const a = answers.shift(); if (a instanceof Error) throw a; return reply(a); } }); return { ...out, asked }; };
  const good = await run(IDEAL); assert.equal(good.by, 'ai'); assert.deepEqual(good.lines, IDEAL); assert(good.asked[0].input.mustStayClear.includes('two bedrooms')); assert(good.asked[0].input.mustStayClear.includes('Friday'));
  const lost = change(11, { text: 'I can meet you there after work.' }), second = await run(lost, IDEAL); assert.equal(second.by, 'ai'); assert.match(second.asked[1].input.problem, /five/);
  const tidy = FLAT.map((l, from) => ({ ...l, begins: 'after', from })), never = await run(lost, tidy); assert.equal(never.by, 'code'); assert.deepEqual(never.lines, messyScript(FLAT, ['two bedrooms'])); assert.equal(never.asked.length, 2);
  assert.equal((await run(Error('down'), Error('down'))).by, 'code'); const stopped = await run(Object.assign(Error('no'), { code: 'resource-exhausted' }), IDEAL); assert.equal(stopped.by, 'code'); assert.equal(stopped.asked.length, 1);
});
test('going back gives the first words, and a script written messy is tidied', () => {
  const asset = { lines: FLAT, way: 'natural' }, messy = linesFor(asset, 'messy'); assert.deepEqual(messy.calm, FLAT); assert(messy.lines.some((l) => l.begins === 'over')); assert(messy.lines.every((l) => !('from' in l)));
  const now = { ...messy, way: 'messy' }; assert.deepEqual(linesFor(now, 'natural'), { lines: FLAT, calm: null }); assert.deepEqual(linesFor(now, 'messy'), messy, 'the same script, said again');
  assert.deepEqual(calmScript(IDEAL.slice(1, 4)).map((l) => l.text), ['Yes, I did, yeah. It’s it’s near the river, and it has this, this really big kitchen and two bedrooms, and you can sort of see the…', 'That sounds nice. And how much is the, the rent?']);
});

test('the voice is sent weak forms, and only those may be written either way', () => {
  for (const [script, sent] of [['I’m going to call them because I don’t know.', 'I’m gonna call ’em ’cause I dunno.'], ['Do you want to come and see a lot of people?', 'D’you wanna come ’n see a lot a people?'], ['I’m going to the station.', 'I’m going to the station.'], ['Because of them, do you?', '’Cause of ’em, do you?'], ['(going to laugh) It’s kind of cold.', '(going to laugh) It’s kind a cold.']]) {
    assert.equal(weakForms(script), sent); const words = (t) => t.replace(/\([^)]*\)/g, ''); assert(sameSpoken(words(script), words(sent)), sent); assert(sameSpoken(words(script), words(script)));
  }
  assert(sameSpoken('It’s kind of cold, because I sort of forgot.', 'Its kinda cold cos I sorta forgot'.replace('Its', "It's"))); assert(sameSpoken('I’m gonna go.', 'I am'.replace('I am', "I'm") + ' going to go.'));
  for (const [script, heard] of [['I’m going to call them.', 'I’m gonna call him.'], ['A cup of tea.', 'A cup of the tea.'], ['I want to go.', 'I went to go.'], ['We saw them and Leo.', 'We saw them Leo.'], ['I like a bus.', 'I like of bus.'], ['The cause is clear.', 'The because is clear.'], ['Yes.', 'No.'], ['I know.', 'I dunno.']]) assert(!sameSpoken(script, heard), `${script} / ${heard}`);
});
test('a small “mm” is a good take, in any spelling', async () => {
  const speech = { model: 'gpt-audio-1.5', supportsDirections: true }, take = (heard) => async () => ({ pcm: Buffer.alloc(7200).toString('base64'), rate: 24000, transcript: heard });
  for (const heard of ['Mm.', 'Mmm', 'Mhm.', 'Hmm.', 'Mm-hmm.']) await generateLessonSpeechTake({ text: 'Mm.' }, speech, 'marin', { way: 'messy', generate: take(heard) });
  await assert.rejects(generateLessonSpeechTake({ text: 'Mm.' }, speech, 'marin', { way: 'messy', generate: take('No.') }), /did not match/);
  for (const text of ['Mm.', 'Oh really?', 'Yeah, yeah.', 'Uh-huh.']) assert(isNoise(text), text); for (const text of ['Yeah, I know him.', 'Friday.', 'Mm, it’s cold.']) assert(!isNoise(text), text);
  assert.match(speechInstructions({ text: 'Mm.', accent: '', direction: '', way: 'messy' }), /small sound a listener makes/); assert.match(speechInstructions({ text: 'I thought we—', accent: '', direction: '', way: 'messy' }), /stop dead/); assert.doesNotMatch(speechInstructions({ text: 'Mm.', accent: '', direction: '', way: 'natural' }), /small sound/);
});
test('the quiet at the ends of a take goes, in Fast and messy only', async () => {
  const pcm = Buffer.alloc(96000); for (let i = 12000; i < 24000; i++) pcm.writeInt16LE(Math.round(Math.sin(i / 9) * 6000), i * 2);
  const cut = trimTake(pcm); assert(cut.length > 24000 && cut.length < 24000 + 6000, String(cut.length)); assert.equal(trimTake(Buffer.alloc(9600)).length, 9600, 'silence is left alone');
  const wav = Buffer.concat([Buffer.alloc(44), pcm]); wav.write('RIFF', 0); wav.writeUInt32LE(36 + pcm.length, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(pcm.length, 40);
  let sent; const fetchImpl = async (_, o) => { sent = JSON.parse(o.body).messages[1].content; return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { audio: { data: wav.toString('base64'), transcript: 'I’m gonna go.' } } }] })); };
  const make = (way) => generateSpeech(undefined, { text: 'I’m going to go.', voice: 'marin', accent: '', direction: '', way }, { modelResolver: async () => 'gpt-audio-1.5', openaiSecretProvider: async () => 'k', fetchImpl });
  assert.equal(Buffer.from((await make('messy')).pcm, 'base64').length, cut.length); assert.match(sent, /I’m gonna go/);
  assert.equal(Buffer.from((await make('natural')).pcm, 'base64').length, pcm.length); assert.match(sent, /I’m going to go/);
});
test('only a messy listening is asked how lines start, and its answers are kept with it', () => {
  const lineOf = (schema) => schema.properties.tasks.items.properties.mediaPlan.items.properties.lines.items;
  assert.deepEqual(lineOf(generationSchema(activitySchema)).required, ['speaker', 'text']); assert(!('begins' in lineOf(generationSchema(activitySchema)).properties));
  const asked = lineOf(generationSchema(askBegins(activitySchema))); assert.deepEqual(asked.required, ['speaker', 'text', 'begins']); assert.deepEqual(asked.properties.begins, { type: 'string', enum: BEGINS }); assert.deepEqual(lineOf(looseBegins(generationSchema(askBegins(activitySchema)))).required, ['speaker', 'text']);
  const task = (lines) => ({ instructions: 'Listen.', mediaPlan: [{ kind: 'audio', title: 'x', prompt: '', alt: '', lines }], questions: [{ prompt: 'When?', answer: 'Tuesday', acceptedAnswers: ['on Tuesday', 'next week'] }], subTasks: [] });
  assert.deepEqual(mediaRequests({ tasks: [task([{ speaker: 'A', text: 'Come on Tuesday.', begins: 'after' }])] })[0].keep, ['Tuesday', 'on Tuesday']); assert(!('keep' in mediaRequests({ tasks: [task([{ speaker: 'A', text: 'Come on Tuesday.' }])] })[0]));
});
