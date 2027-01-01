// A lesson as a PowerPoint file, made here with the app's own code and opened again: every element a teacher can
// add does something sensible, nothing leaves its slide or gets small, and the answers are only where they were
// asked for. Run with: node --test test/lesson-slides.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { S, SOUND, PIXEL, deckOf, everything, task } from './lesson-slides-kit.mjs';
import { DECIDED } from './lesson-slides-decided.mjs';

const EMU = 914400;
const plain = (xml) => xml.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x?[0-9a-f]+;/gi, ' ').replace(/&amp;/g, '&');
const words = (xml) => [...xml.matchAll(/<a:p>(.*?)<\/a:p>/gs)].map((p) => plain([...p[1].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(''))).join('\n').replace(/\u00a0/g, ' ').replace(/ +/g, ' ');
/** What is in a .pptx: each slide's words and boxes, and its speaker notes. */
function open(bytes) {
  const zip = unzipSync(bytes), text = (path) => (zip[path] ? strFromU8(zip[path]) : ''), names = Object.keys(zip);
  const slides = names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.slice(16)) - parseInt(b.slice(16))).map((path) => {
    const xml = text(path), rels = text(path.replace('slides/', 'slides/_rels/') + '.rels'), notes = /notesSlides\/(notesSlide\d+\.xml)/.exec(rels)?.[1];
    return { xml, rels, words: words(xml), notes: notes ? words(text('ppt/notesSlides/' + notes)) : '' };
  });
  return { slides, names, text };
}
const file = async (tasks, o) => { const deck = await deckOf(tasks, o); return { deck, ...open(await S.deckPptx(deck)) }; };
const rich = () => S.richLesson().map((t) => ({ ...t, keyed: true }));

function wellMade(deck, slides, what) {
  deck.slides.forEach((slide, i) => slide.els.forEach((e) => {
    const line = e.k === 'line', x = line ? Math.min(e.x1, e.x2) : e.x, y = line ? Math.min(e.y1, e.y2) : e.y, r = line ? Math.max(e.x1, e.x2) : e.x + e.w, b = line ? Math.max(e.y1, e.y2) : e.y + e.h, where = `${what}, slide ${i + 1} (${slide.name}), ${e.name}`;
    assert.ok(x > -0.01 && y > -0.01 && r < S.SLIDE.w + 0.01 && b < S.SLIDE.h + 0.01, `${where} is on its slide: ${[x, y, r, b].map((n) => n.toFixed(2))}`);
    if (e.k === 'text') {
      const pad = e.pad ?? [0, 0, 0, 0], need = S.heightOf(e.paras, e.w - pad[1] - pad[3]);
      assert.ok(need <= e.h - pad[0] - pad[2] + 0.06, `${where}: its words fit (${need.toFixed(2)} in ${e.h.toFixed(2)})`);
    }
  }));
  slides.forEach((s, i) => {
    const sizes = [...s.xml.matchAll(/<a:rPr[^>]*\ssz="(\d+)"/g)].map((m) => Number(m[1]) / 100);
    assert.ok(sizes.every((n) => n >= S.LEAST), `${what}, slide ${i + 1}: no text under ${S.LEAST} pt (${Math.min(...sizes)})`);
    const ids = [...s.xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, `${what}, slide ${i + 1}: every shape has an id of its own`);
    // PowerPoint's own numbers, as they are in the file.
    for (const [, x, y, w, h] of s.xml.matchAll(/<a:off x="(-?\d+)" y="(-?\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\/>/g)) assert.ok(x / EMU > -0.05 && y / EMU > -0.05 && (+x + +w) / EMU < S.SLIDE.w + 0.05 && (+y + +h) / EMU < S.SLIDE.h + 0.05, `${what}, slide ${i + 1}: in the file too`);
  });
}

test('the lesson: title, sections, tasks with the numbers they have on screen, notes and versions', async () => {
  const { deck, slides, names, text } = await file(rich(), { sounds: { mMarket: { title: 'Three customers', label: 'Listening', video: false, script: ['Two bowls of soup, please.'], data: SOUND, ext: 'mp3', cover: PIXEL } } });
  assert.equal(slides.length, deck.slides.length);
  wellMade(deck, slides, 'the lesson');
  assert.match(slides[0].words, /B1 Evening[\s\S]*A lesson/i, 'the title slide says the class and the lesson');
  assert.match(slides[1].words, /Before you read/i, 'a section has a slide of its own');
  assert.equal(deck.slides.filter((s) => s.kind === 'section').length, 4);
  // One number for each task, its two versions sharing theirs.
  const heads = deck.slides.filter((s) => s.kind === 'task').map((s) => String(parseInt(s.name)));
  assert.deepEqual([...new Set(heads)], ['1', '2', '3', '4', '5', '6', '7', '8']);
  // The head is the task's own: its title and its instruction, as learners see them.
  for (const s of deck.slides.filter((x) => x.kind === 'task')) { const said = (name) => s.els.find((e) => e.name === name)?.paras.map((p) => p.runs.map((r) => r.t).join('')).join(' ') ?? ''; assert.ok(s.name.includes(said('Task title')) && said('Task title') && said('Instruction').length > 5, `${s.name}: its head`); }
  const versions = deck.slides.flatMap((s) => s.els.filter((e) => e.name === 'Version').map((e) => e.paras[0].runs.map((r) => r.t).join('')));
  assert.deepEqual(versions, ['Version A', 'Version B']);
  // Every question of the reading is there once before its answer, in order, and each is whole.
  const reading = deck.slides.filter((s) => s.kind === 'task' && s.name.startsWith('2 '));
  const asked = reading.map((s) => s.els.flatMap((e) => (e.paras ?? []).map((p) => p.runs.map((r) => r.t).join(''))).join('\n')).join('\n');
  ['By day, Mill Lane', 'They come for the soup', 'What happens to Mill Lane', 'Why does Lena talk', 'What is going to change', 'Most people come'].reduce((from, t) => { const at = asked.indexOf(t); assert.ok(at > from, `“${t}” is there, in its place`); assert.equal(asked.indexOf(t, at + 1), -1, `“${t}” is there once`); return at; }, -1);
  const circles = reading.map((s) => s.els.filter((e) => e.name === 'Circle').length);
  assert.ok(circles.every((n) => n % 3 === 0) && circles.reduce((a, b) => a + b) === 9, 'a question has all its options with it');
  // Speaker notes: the teacher's notes and the script, on the task's first slide.
  const first = slides[deck.slides.findIndex((s) => s.name.startsWith('1 '))];
  assert.match(first.notes, /Teacher’s notes[\s\S]*Two minutes in pairs/);
  assert.match(slides[deck.slides.findIndex((s) => s.name.startsWith('3 '))].notes, /Listening: script[\s\S]*Two bowls of soup/);
  // The sound is inside, once.
  assert.equal(names.filter((n) => /media.*\.mp3$/.test(n)).length, 1);
  assert.match(text('[Content_Types].xml'), /Extension="mp3"/);
  // Real tables and pictures with words for people who can't see them.
  assert.ok(slides.some((s) => s.xml.includes('<a:tbl>')), 'the table is a table');
  for (const s of slides) for (const [pic] of s.xml.matchAll(/<p:pic>.*?<\/p:pic>/gs)) assert.ok(/descr="[^"]+"/.test(pic) || /decorative/.test(pic), 'a picture has its description');
  // A title PowerPoint knows, on every slide.
  slides.forEach((s, i) => assert.match(s.xml, /type="(ctrTitle|title)"/, `slide ${i + 1} has a title`));
  assert.ok(!slides[0].xml.includes('type="sldNum"') && slides.slice(1).every((s) => s.xml.includes('type="sldNum"')), 'slides are numbered after the first');
});

test('answers: after each task, in the notes, or nowhere', async () => {
  const at = async (answers, notes = true) => { const { deck, slides } = await file(rich(), { answers, notes }); return { deck, slides, words: slides.map((s) => s.words).join('\n'), notes: slides.map((s) => s.notes).join('\n') }; };
  const [on, notes, none] = [await at('slides'), await at('notes'), await at('none')];
  const gaps = ['haven’t eaten', 'have you known', 'dumplings', '£12'];
  // The answer slide is the slide before it with the answers written in: the same pieces, in the same places.
  const pairs = on.deck.slides.flatMap((s, i) => (s.kind === 'answers' ? [[on.deck.slides[i - 1], s]] : []));
  assert.ok(pairs.length >= 4);
  for (const [ask, told] of pairs) {
    const box = (s) => s.els.filter((e) => e.k === 'text' && !['Part', 'Answers'].includes(e.name) && !/^Answer/.test(e.name)).map((e) => [e.name, e.x, e.y, e.w, e.h].join());
    assert.deepEqual(box(told), box(ask), `${told.name}: nothing moves`);
    const size = (s) => Math.max(...s.els.filter((e) => e.k === 'text').flatMap((e) => e.paras.flatMap((p) => p.runs.map((r) => r.size))));
    assert.equal(size(told), size(ask), `${told.name}: the same size of text`);
  }
  for (const g of gaps.filter((x) => x !== 'dumplings')) {
    assert.ok(on.words.includes(g), `${g} is on a slide`);
    assert.ok(!notes.words.includes(g) && notes.notes.includes(g), `${g} is only in the notes`);
    assert.ok(!none.words.includes(g) && !none.notes.includes(g), `${g} is nowhere`);
  }
  assert.ok(on.deck.slides.every((s, i) => s.kind !== 'task' || gaps.every((g) => g === 'dumplings' || !on.slides[i].words.includes(g))), 'a question slide gives nothing away');
  assert.equal(notes.deck.slides.filter((s) => s.kind === 'answers').length + none.deck.slides.filter((s) => s.kind === 'answers').length, 0);
  assert.ok(!notes.deck.slides.some((s) => s.els.some((e) => e.name === 'Answers')));
  const quiet = await at('none', false);
  assert.ok(!/Teacher’s notes|Two minutes in pairs/.test(quiet.notes), 'the notes stay out when they are not wanted');
});

test('one version of a task, or all of them', async () => {
  const only = await deckOf(rich(), { version: 'B' }), said = JSON.stringify(only.slides);
  assert.ok(said.includes('The market opens at nine') && !said.includes('The last bus leaves at 11.40'));
  assert.ok(!only.slides.some((s) => s.els.some((e) => e.name === 'Version')), 'one version needs no letter');
  // Versions made for how hard they are say nothing to learners.
  const level = rich().map((t) => (t.family ? { ...t, variant: t.family === t.id ? 'Standard' : 'Supported' } : t));
  assert.ok(!(await deckOf(level, {})).slides.some((s) => s.els.some((e) => e.name === 'Version')), 'a learner reads which one is easier');
});

test('Young learner and Exam Prep', async () => {
  for (const [style, accent, face] of [['young', '#ffd24a', 'Segoe Print'], ['exam', '#3b5fa8', 'Arial']]) {
    const { deck, slides } = await file(rich(), { style, accent }), th = deck.theme;
    wellMade(deck, slides, style);
    for (const on of [th.back, th.tint, '#ffffff']) assert.ok(S.contrast(th.accent, on) >= 4.5, `${style}: the accent can be read on ${on}`);
    for (const c of [th.ink, th.soft]) assert.ok(S.contrast(c, th.back) >= 4.5);
    assert.ok(slides.some((s) => s.xml.includes(`typeface="${face}"`)));
    if (style === 'exam') assert.ok(slides.some((s) => /PART 2/.test(s.words)));
  }
});

// What the fixtures call each element. Some are older ones the window no longer has, still in lessons.
const KEY = { cuecards: 'drawcard', shortAnswer: 'gap', 'tt-custom': 'tt-org', 'activity caseConference': 'activity-cue', 'activity hangman': 'gap', picture: 'image', text: 'textbox', boxedText: 'info', 'x media': 'media', 'x inlineMedia': 'inline-video', multi: 'radio', 'x timeline': 'timeline', 'x diagram': 'dg-mind', 'x subTask': 'subtask', 'x pdfBlock': 'pdf', 'x columnBreak': 'column' };
const keyOf = (kind) => KEY[kind] ?? (kind.startsWith('activity ') ? 'activity-' + kind.slice(9) : kind.startsWith('x reading ') ? 'read-' + kind.slice(10) : kind === 'minigame' ? 'mini-bridge' : kind);

test('everything in the Add window is decided, and does what was decided', async () => {
  const keys = S.ADD_CARDS.flatMap((c) => c.kinds.filter((k) => !k.coming).map((k) => k.key));
  assert.deepEqual(keys.filter((k) => !DECIDED[k]), [], 'a new element has no decision yet: see lesson-slides-decided.mjs');
  assert.deepEqual(Object.keys(DECIDED).filter((k) => !keys.includes(k)), [], 'nothing is decided that is not in the Add window');
  const made = await everything(), whole = [], bare = [];
  assert.deepEqual(made.filter((m) => m.failed), []);
  for (const m of made) {
    const t = task('t' + whole.length, m.content, { title: m.kind, instructions: 'Work with your partner.' });
    whole.push(t);
    const deck = await deckOf([t]), what = DECIDED[keyOf(m.kind)], els = deck.slides.slice(1).filter((s) => s.kind === 'task').flatMap((s) => s.els.filter((e) => e.y === undefined || e.y > 1.25)), why = deck.left.map((l) => l.why);
    if (!what) { bare.push(m.kind); continue; }
    const say = `${m.kind} (${what})`;
    if (what === 'question') assert.ok(deck.slides.some((s) => s.kind === 'answers') || m.kind === 'bank', `${say} has its answers after it`);
    if (what === 'drawing' && m.kind !== 'picture') assert.ok(els.some((e) => e.k === 'pic'), `${say} is drawn`);
    if (what === 'shapes') assert.ok(els.some((e) => e.k === 'table' || e.k === 'shape' || (e.k === 'text' && e.shape)), `${say} has shapes that can be edited`);
    if (['screen', 'print', 'link', 'partner'].includes(what)) assert.deepEqual([...new Set(why)], [{ screen: 'live', print: 'print', link: 'link', partner: 'cards' }[what]], `${say} is named in the window`);
    else if (what !== 'nothing') assert.deepEqual(why, [], `${say} leaves nothing out`);
    if (['text', 'question', 'shapes', 'print', 'partner'].includes(what)) assert.ok(els.some((e) => e.k !== 'line'), `${say} is on the slide`);
  }
  // Small things inside a sentence, which are not in the Add window on their own.
  assert.deepEqual(bare.filter((k) => !/^x /.test(k)), [], 'every fixture has its key');
  const { deck, slides } = await file(whole, { title: 'Everything' });
  wellMade(deck, slides, 'everything');
});

test('a sound that is not inside is a link and a code; a game only when it already has a link', async () => {
  const sound = { title: 'At the airport', label: 'Listening', video: false, script: [], url: 'https://example.com/m/1?a=1&b=2', qr: PIXEL };
  const media = task('t1', [{ type: 'media', attrs: { media: 'm1', title: 'At the airport', kind: 'audio', scriptMode: 'button' } }]);
  const { slides } = await file([media], { sounds: { m1: sound } });
  assert.match(slides[1].words, /Open the recording/);
  assert.ok(slides[1].rels.includes('https://example.com/m/1?a=1&amp;b=2'), 'its link is in the file');
  const game = (await everything()).find((m) => m.kind === 'minigame').content, id = game.find((n) => n.type === 'miniGame').attrs.id;
  const shared = await deckOf([task('t1', game)], { games: { [id]: { url: 'https://example.com/play/abc', qr: PIXEL } } });
  assert.deepEqual(shared.left, []);
  assert.ok(shared.slides[1].els.some((e) => e.k === 'pic' && e.link === 'https://example.com/play/abc'));
});

test('written in the lesson’s own fonts, the file carries the ones it uses', async () => {
  const web = globalThis.fetch;
  globalThis.fetch = async (address) => new Response(await readFile(new URL('../public' + address, import.meta.url)));
  try {
    const { slides, names, text } = await file(rich(), { embed: true }), xml = text('ppt/presentation.xml'), rels = text('ppt/_rels/presentation.xml.rels');
    const fonts = [...xml.matchAll(/<p:embeddedFont><p:font typeface="([^"]+)"\/>(.*?)<\/p:embeddedFont>/g)].map((m) => [m[1], [...m[2].matchAll(/<p:(\w+) r:id="(\w+)"\/>/g)]]);
    assert.deepEqual(fonts.map(([name]) => name).sort(), ['Fraunces', 'Kalam', 'Karla']);
    // After the size of the notes, as the standard has it, and each cut is a file of the presentation.
    assert.match(xml, /<p:notesSz [^>]*\/><p:embeddedFontLst>/);
    for (const [, cuts] of fonts) for (const [, , id] of cuts) { const target = new RegExp(`Id="${id}"[^>]*Target="([^"]+)"`).exec(rels)?.[1]; assert.ok(names.includes('ppt/' + target), `${id} is in the file`); }
    assert.ok(!slides.some((s) => /typeface="(Georgia|Segoe Print)"/.test(s.xml)));
    const plain = await file(rich());
    assert.ok(!plain.names.some((n) => n.startsWith('ppt/fonts/')) && !/embeddedFont/.test(plain.text('ppt/presentation.xml')), 'and without them it carries none');
  } finally { globalThis.fetch = web; }
});

test('the head of a task has its own number, kind and pictures', async () => {
  const young = await deckOf([task('t1', [{ type: 'paragraph', content: [{ type: 'text', text: 'One' }] }], { title: 'Our street', instructions: 'Write three words.' })], { style: 'young', icons: { 'do:write': { data: PIXEL, w: 54, h: 54 } } });
  const names = young.slides[1].els.map((e) => e.name);
  assert.ok(names.includes('Task number') && names.includes('What to do'), names.join());
  // Dense has more on a slide, never smaller than can be read.
  const [cozy, dense] = [await file(rich()), await file(rich(), { dense: true })];
  wellMade(dense.deck, dense.slides, 'dense');
  assert.ok(dense.slides.length < cozy.slides.length, `${dense.slides.length} slides, not ${cozy.slides.length}`);
});

test('what one partner has is never on a slide: it is in the notes, and the window says where to print it', async () => {
  const words = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
  const item = (id, title, text, extra = {}) => ({ type: 'activityItem', attrs: { id, title, ...extra }, content: words(text).content });
  const activity = (kind, settings, content) => ({ type: 'doc', content: [{ type: 'communicativeActivity', attrs: { id: kind, kind, instruction: '', settings }, content }] });
  const task = (title, content) => ({ id: title, kind: 'task', title, instructions: 'Work in pairs.', content, keyed: true });
  const { deck, slides, notes } = await file([task('Two cafés', activity('cue', { useful: 'How much is…?' }, [item('a', 'Card A', 'The soup costs four pounds.'), item('b', 'Card B', 'The cake costs three pounds.')]))], {}).then((x) => ({ deck: x.deck, slides: JSON.stringify(x.deck.slides.map((s) => ({ ...s, notes: undefined }))), notes: JSON.stringify(x.deck.slides.map((s) => s.notes)) }));
  for (const half of ['soup costs', 'cake costs']) { assert.ok(!slides.includes(half), half); assert.ok(notes.includes(half), 'in the notes: ' + half); }
  assert.ok(slides.includes('Look at your card.') && slides.includes('How much is…?'));
  assert.ok(deck.left.some((l) => l.why === 'cards'));
});
