// Writes src/emoji/list.json: every emoji of the current Unicode version in its official order, with a British
// English name, the short names people type between colons and words to find it by, and
// test/fixtures/emoji/all.txt, the code of every emoji and skin tone (the names of the pictures in public/emoji).
// The names and words come from emojibase-data (MIT, Copyright (c) 2017-2019 Miles Johnson; its licence is kept
// in src/emoji/LICENSE.txt). Run by hand when a new version is out: node scripts/emoji-data.mjs
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FROM = 'emojibase-data@18.0.0', UNICODE = '18.0', root = fileURLToPath(new URL('../', import.meta.url));
const GROUPS = [[0, 'Faces'], [1, 'People'], [3, 'Animals and nature'], [4, 'Food and drink'], [5, 'Travel and places'], [6, 'Activities'], [7, 'Things'], [8, 'Signs'], [9, 'Flags']];
// Words teachers look for, on top of the ones that come with the list.
const TEACHERS = {
  '👏': 'well done, bravo, praise', '🎉': 'well done, congratulations, end of term', '⭐': 'well done, gold star, reward', '🌟': 'well done, excellent, star learner', '🏆': 'well done, winner, prize', '🥇': 'winner, first place', '💯': 'full marks, perfect score', '👍': 'well done, good, agree', '👎': 'disagree',
  '✅': 'tick, correct, right answer, done', '✔️': 'tick, correct, right answer', '❌': 'cross, wrong, incorrect, mistake', '❓': 'question, ask', '❗': 'important, remember', '💡': 'idea, hint, tip', '📌': 'important, remember', '🎯': 'aim, goal, lesson aim',
  '📝': 'homework, writing, notes, exercise', '📚': 'homework, study, reading, library', '🏠': 'homework', '📖': 'reading, read, coursebook', '✏️': 'writing, write, correction', '✍️': 'writing, write', '📋': 'register, attendance, instructions', '📅': 'date, timetable', '🔤': 'vocabulary, words, spelling', '✂️': 'cut out', '🖍️': 'colour in',
  '👂': 'listening, listen', '🎧': 'listening, listen', '🗣️': 'speaking, speak, say it', '💬': 'speaking, discuss, discussion', '🎤': 'speaking, record, pronunciation', '👄': 'pronunciation', '👥': 'pair work, group work, partner', '🧑‍🤝‍🧑': 'pair work, partner', '🙋': 'hand up, volunteer, question', '✋': 'hand up, stop',
  '🧑‍🏫': 'class, lesson, tutor', '🧑‍🎓': 'learner, graduate, exam passed', '🎓': 'exam, passed, course', '🏫': 'class, lesson', '💻': 'online lesson', '🧑‍💻': 'online lesson', '⏰': 'time’s up, deadline, late', '⏱️': 'time limit, timer', '⏳': 'time, wait', '🔁': 'again, revise, revision', '☕': 'break', '🔔': 'reminder, end of lesson',
  '🤔': 'think, not sure', '🤫': 'quiet please, silence', '👀': 'look, watch', '🧩': 'puzzle, matching', '🎲': 'game, play', '🔍': 'look up, find, scan, dictionary', '🧠': 'revise, memory, learn', '🙂': 'smiley', '😀': 'smiley', '😃': 'smiley', '☺️': 'smiley',
};
// Words from the list that don't belong in a classroom.
const DROP = new Set(['shit', 'wtf', 'sexy', 'lust', 'ass', 'fml', 'fu', 'lmao', 'lmfao', 'bs', 'booze']);
const work = await mkdtemp(path.join(tmpdir(), 'emoji-')), require = createRequire(import.meta.url);
try {
  execFileSync('npm', ['pack', FROM, '--silent'], { cwd: work });
  execFileSync('tar', ['xzf', FROM.replace('@', '-') + '.tgz'], { cwd: work });
  const at = path.join(work, 'package'), all = require(path.join(at, 'en-gb/data.json')), names = ['github', 'iamcal', 'emojibase', 'joypixels', 'cldr'].map((k) => require(path.join(at, `en/shortcodes/${k}.json`)));
  const code = (s) => [...s].map((c) => c.codePointAt(0).toString(16)).filter((c) => c !== 'fe0f').join('-');
  const mine = all.filter((e) => e.order && GROUPS.some(([g]) => g === e.group)).sort((a, b) => a.order - b.order);
  // A short name belongs to one emoji: the first list to use it has it, so :smile: and :smiley: are what people expect.
  const taken = new Map(), short = new Map(mine.map((e) => [e, []]));
  for (const list of names) for (const e of mine) for (const s of [list[e.hexcode] ?? []].flat()) if (!taken.has(s) && !DROP.has(s)) taken.set(s, e), short.get(e).push(s);
  const lines = (g) => mine.filter((e) => e.group === g).map((e) => {
    const name = e.label.replace(/’|'/g, '’'), known = new Set(name.toLowerCase().split(/[^\p{L}\p{N}]+/u)), words = [...new Set([...(TEACHERS[e.emoji]?.split(', ') ?? []), ...(e.tags ?? []).map((t) => t.toLowerCase())])].filter((w) => !known.has(w) && !DROP.has(w) && !/[|,]/.test(w));
    return [e.emoji, name, short.get(e).join(' '), words.join(','), e.skins ? 't' : '', e.version >= 16 ? e.version : ''].join('|').replace(/\|+$/, '');
  });
  for (const c of Object.keys(TEACHERS)) if (!mine.some((e) => e.emoji === c)) throw Error(`${c} is not in the list as it is written here.`);
  const groups = GROUPS.map(([g, name]) => ({ name, of: lines(g) }));
  await writeFile(path.join(root, 'src/emoji/list.json'), JSON.stringify({ unicode: UNICODE, groups }, null, 0).replace(/(\[|,)(?="[^"]*\|)/g, '$1\n').replace(/\]\}/g, ']}\n') + '\n');
  await writeFile(path.join(root, 'test/fixtures/emoji/all.txt'), mine.flatMap((e) => [e, ...(e.skins ?? [])]).map((e) => `${code(e.emoji)} ${e.emoji}`).join('\n') + '\n');
  await cp(path.join(at, 'LICENSE'), path.join(root, 'src/emoji/LICENSE.txt'));
  console.log(`${mine.length} emoji, ${mine.reduce((n, e) => n + 1 + (e.skins?.length ?? 0), 0)} with their skin tones, ${taken.size} short names.`);
} finally { await rm(work, { recursive: true, force: true }); }
