// One set of times and curves (src/motion.css). A new screen uses those; a time of its own fails here, so that
// everything keeps moving alike and is still when the device asks for less motion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const files = (dir, end) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && end.test(f.name)).map((f) => `${f.parentPath ?? f.path}/${f.name}`);
// These keep motion of their own: minigames, quizzes and communicative activities, the Young learner style, AI at
// work, the public site, Help and what is opened offline.
const OWN = /src\/(minigames|communicative|quiz|public|help|offline|ai\/live)\/|young|joinProjector|src\/flash\/modes\.css|src\/motion\.css/;
// And these, one by one. `follows`: it keeps up with something live. `says`: it draws the eye once, or gives time to read.
const ALLOWED = [
  // The random picker, the team quiz, votes, flashcards and cue cards: activities.
  ['src/styles.css', /\.pk-(?!again)|\.tq-|\.sv-bar|\.fc-card|\.pc-box/], ['src/editor/cue-cards.css', /\.cue-/], ['src/flash/race.css', /\.race-track/],
  ['src/flash/flash-app.css', /\.fl-wc/], ['src/lib/extras.css', /\.fc-in|\.ph-card/],
  // Follows: karaoke lines, sound levels, other people’s pointers.
  ['src/styles.css', /\.kl-line|\.kw|\.rs-meter|\.wb-cur|\.daw-meter|\.ss-av/], ['src/media/session-window.css', /\.rt-face/], ['src/collab/dictation/dictation.css', /\.dic-mic/],
  // Says: a mention, a reaction, what was looked for, the learner’s chosen answer drawn in, someone’s name, pointing at a word.
  ['src/styles.css', /\.mention\.me|\.burst-item|\.nav-arrow\.pulse|\.block-node\.flash|\.pen-(fill|slash)|slash-opt/], ['src/search/search.css', /\.bub-found/], ['src/pages/learner-lesson-phone.css', /\.look-here/],
  ['src/notebook/notebook.css', /\.cnb-caret/], ['src/components/pointing.css', /\.pt-/], ['src/start/start.css', /\.gs-ring/],
  // Drawings in a survey's looks: the wave that rises, the full stop that lands, the postmark, the flags and the balloon.
  ['src/surveys/look-bold.css', /\.lkb-tide|h1::after/], ['src/surveys/look-letter.css', /\.lkc-mark/], ['src/surveys/look-paper.css', /\.cut-(up|rise)/],
  // Waits before it starts, so a passing pointer or a quick save shows nothing.
  ['src/cohesion.css', /\.row-actions/], ['src/windows.css', /\.cd-save-status|\.wn-toast/], ['src/styles.css', /\.frame-veil|\.bub-tools/], ['src/pages/timetable.css', /\.ttb-nothing/], ['src/components/later.css', /\.later-wait/],
  // The timer's last minute: a slow change of colour, so nobody is startled. Nothing moves.
  ['src/styles.css', /\.timer-fill\.minute|^\.timer-card$/],
];
const TIME = /(?<![\w.#-])\d*\.?\d+m?s\b/g;
const quiet = (t) => parseFloat(t) === 0;

/** Every time written out in a stylesheet: where, for what, and what it says. */
function ownTimes(file) {
  const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')), out = [];
  for (const m of css.matchAll(/(?<![\w-])(animation|transition)(-duration)?\s*:\s*([^;}]+)/g)) {
    const value = m[3];
    if (/\binfinite\b/.test(value) || /!important/.test(value) || ![...value.matchAll(TIME)].some(([t]) => !quiet(t))) continue;
    const open = css.lastIndexOf('{', m.index), start = Math.max(css.lastIndexOf('}', open), css.lastIndexOf('{', open - 1), css.lastIndexOf(';', open));
    out.push({ where: `${file}:${css.slice(0, m.index).split('\n').length}`, file, selector: css.slice(start + 1, open).trim().replace(/\s+/g, ' '), value: value.trim() });
  }
  return out;
}

test('nothing in the app moves in a time of its own', () => {
  const used = new Set(), wrong = [];
  for (const file of files('src', /\.css$/)) {
    if (OWN.test(file)) continue;
    for (const t of ownTimes(file)) {
      const i = ALLOWED.findIndex(([f, s]) => f === file && s.test(t.selector));
      if (i >= 0) used.add(i); else wrong.push(`${t.where} ${t.selector} { ${t.value} }`);
    }
  }
  assert.deepEqual(wrong, [], 'use --t-leave, --t-show, --t-move or --t-pane with --e-out or --e-move (src/motion.css)');
  assert.deepEqual(ALLOWED.filter((_, i) => !used.has(i)).map(String), [], 'these no longer have a time of their own: take them off the list');
});

test('what is moved from code uses the same times', () => {
  const wrong = [];
  for (const file of files('src', /\.tsx?$/)) {
    if (OWN.test(file) || /\/PickStage\.tsx$|\/lib\/motion\.ts$/.test(file)) continue;
    const code = readFileSync(file, 'utf8');
    for (const m of code.matchAll(/\.animate\?*\.?\((?:[^;]*?)\bduration: ([^,}]+)/g)) if (/\d/.test(m[1]) && !/^1$|\bT\./.test(m[1].trim())) wrong.push(`${file}: ${m[1]}`);
  }
  assert.deepEqual(wrong, [], 'use T and E from src/lib/motion.ts');
});

test('the times in code are the times in the stylesheet, and none is long', () => {
  const css = readFileSync('src/motion.css', 'utf8'), code = readFileSync('src/lib/motion.ts', 'utf8');
  for (const k of ['leave', 'show', 'move', 'pane']) {
    const ms = Number(css.match(new RegExp(`--t-${k}: (\\d+)ms`))[1]);
    assert.equal(Number(code.match(new RegExp(`\\b${k}: (\\d+)`))[1]), ms);
    assert.ok(ms <= 220, `${k} is ${ms} ms`);
  }
  const plain = (s) => s.replace(/\s/g, '');
  for (const k of ['out', 'move']) assert.equal(plain(code.match(new RegExp(`${k}: '([^']+)'`))[1]), plain(css.match(new RegExp(`--e-${k}: ([^;]+);`))[1]));
});

test('less motion covers everything, and an exam and the class’s screen are still', () => {
  const css = readFileSync('src/motion.css', 'utf8');
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*:root \{ --t-leave: 0s; --t-show: 0s; --t-move: 0s; --t-pane: 0s; \}/);
  assert.match(css, /\n  \*:not\([^)]*\), ::before, ::after \{\s*animation-duration: \.01ms !important; animation-iteration-count: 1 !important; transition-duration: \.01ms !important/);
  assert.match(css, /\[data-still\] \{ --t-leave: 0s; --t-show: 0s; --t-move: 0s; --t-pane: 0s; \}/);
  const main = readFileSync('src/main.tsx', 'utf8');
  assert.ok(main.indexOf("'./motion.css'") > main.indexOf("'./identity.css'"), 'src/motion.css comes after the rest of the look');
});
