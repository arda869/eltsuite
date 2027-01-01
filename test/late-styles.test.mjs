// Parts of the app come when they are needed (src/components/later.tsx), and their stylesheets come with them. So a file
// that draws something must bring its styles itself, or be sure that whatever shows it has them. This finds each class name
// whose only rules are in stylesheets that may not be there yet: a button would show as the browser draws it, then change.
// The remedy: `import './its.css'` in the file that draws the thing, or the rules moved to a stylesheet it already has.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..'), MAIN = 'src/main.tsx';
const files = new Map(readdirSync(path.join(root, 'src'), { recursive: true }).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => ['src/' + f, readFileSync(path.join(root, 'src', f), 'utf8')]));
const css = (f) => f.endsWith('.css'), find = (from, at) => { const b = path.join(path.dirname(from), at); return ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((x) => b + x).find((x) => files.has(x)); };

// What each file always brings, and what it only asks for later.
const brings = new Map(), later = new Map();
for (const [f, t] of files) {
  const out = [...t.matchAll(css(f) ? /@import\s+(?:url\()?['"]([^'"]+)/g : /^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?from\s*)?['"](\.[^'"]+)['"]/gm)].map((m) => find(f, m[1]));
  brings.set(f, out.filter(Boolean));
  if (!css(f)) for (const m of t.matchAll(/import\(\s*['"](\.[^'"]+)['"]/g)) { const at = find(f, m[1]); if (at) later.set(at, (later.get(at) ?? new Set()).add(f)); }
}
const withAll = (f) => { const got = new Set([f]); for (const x of got) for (const y of brings.get(x)) got.add(y); return got; };
const parts = new Map([MAIN, ...later.keys()].map((f) => [f, withAll(f)])), sheets = new Set([...files.keys()].filter(css)), main = parts.get(MAIN);
const inParts = new Map([...files.keys()].map((f) => [f, main.has(f) ? [MAIN] : [...parts.keys()].filter((p) => parts.get(p).has(f))]));

// The stylesheets that are sure to be there once a part shows: its own, and those of every place that asks for it.
const sure = new Map([...parts.keys()].map((p) => [p, p === MAIN ? new Set([...main].filter(css)) : new Set(sheets)]));
for (let moved = true; moved;) {
  moved = false;
  for (const [p, has] of parts) {
    if (p === MAIN) continue;
    const from = [...later.get(p)].flatMap((f) => inParts.get(f)), now = new Set([...sure.get(MAIN), ...[...has].filter(css)]);
    if (from.length) for (const s of sheets) if (from.every((q) => sure.get(q).has(s))) now.add(s);
    if (now.size !== sure.get(p).size) { sure.set(p, now); moved = true; }
  }
}

const styled = new Map();
for (const f of sheets) for (const rule of files.get(f).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)) for (const [, c] of rule[1].matchAll(/\.(-?[a-zA-Z][\w-]*)/g)) styled.set(c, (styled.get(c) ?? new Set()).add(f));
const bare = new Map();
for (const [f, t] of files) {
  if (css(f)) continue;
  const used = new Set([...t.matchAll(/className=(?:"([^"]*)"|\{([^}]*)\})|class="([^"]*)"/g)].flatMap((m) => (m[1] ?? m[2] ?? m[3] ?? '').match(/[a-zA-Z][\w-]*/g) ?? []));
  for (const c of used) if (c.includes('-') && styled.has(c)) {
    const where = inParts.get(f).filter((p) => ![...styled.get(c)].some((s) => sure.get(p).has(s)));
    if (where.length) bare.set(f, (bare.get(f) ?? new Map()).set(c, { sheets: [...styled.get(c)], where }));
  }
}

// What is found but is right: [the files, the classes, why]. Add a line only when the styles can't be missing on the screen.
const PAPER = 'makes HTML for paper, a picture or a download, which carries its own styles';
const ALLOWED = [
  [/^src\/communicative\/(boardPlan|boardPrint|ladders|mazePrint|pairPrint|print|teamGamePrint|gridgame\/gridPrint)\.ts$/, /./, PAPER],
  [/^src\/(collab\/(export|paperFace|paperImage|word\/pageExtrasCore|objects\/shapeDraw)|lib\/(worksheetHtml|folderExport|identity)|slides\/gather)\.ts$/, /./, PAPER],
  [/^src\/offline\/(OfflineNote\.tsx|cover\.ts)$/, /./, 'only in the offline file, which has its own stylesheet (player.css)'],
  [/^src\/lessons\/young\.tsx$|^src\/lib\/cueCards\.ts$/, /^(yl|cuew)-/, 'only with the Young learner look: every page that shows a lesson brings youngLesson.css'],
  [/^src\/components\/(PackRender|TaskRenderer)\.tsx$/, /^(pq|lg)-/, 'its only rules are for Exam Prep: every page that shows a lesson brings themeLayers.css'],
  [/^src\/components\/AnswerMarkup\.tsx$/, /^am-pick$/, 'only pressed in the marking screens, which bring check.css'],
  [/^src\/components\/TopBar\.tsx$/, /^is-home$/, 'the rule is about People’s own middle'],
  [/^src\/figures\/MapEditor\.tsx$/, /^is-right$/, 'the rules are about games'],
  [/^src\/speaking\/SpeakingActivity\.tsx$/, /^is-class$/, 'the rule is about the timetable'],
  [/^src\/communicative\/GoFishStage\.tsx$/, /^(gf|gft)-/, 'drawn on the table, which comes with fishTable.css'],
  [/^src\/communicative\/gridgame\/GridStage\.tsx$/, /^mini-/, 'drawn over the table, which comes with minigames.css'],
  [/^src\/minigames\/MiniTask\.tsx$/, /^mf-/, 'round the final scores, which bring final-scores.css'],
  [/^src\/media\/Player\.tsx$/, /^mp-for$/, 'the rule hides it in the Make a listening window'],
  [/^src\/pdf\/screen\/(ui|CleanScan)\.tsx$/, /^(pds|scan)-/, 'the panels are only in an open PDF, whose screens bring screen.css after the others; the PDF app uses other parts of these files'],
  [/^src\/notebook\/PageCanvas\.tsx$/, /^is-pointing$/, 'the pointer comes with pointing.css'],
  [/^src\/pages\/ClassPage\.tsx$/, /^is-notebook$/, 'the Notebook tab brings notebook.css'],
  [/^src\/pages\/LessonEditor\.tsx$/, /^(rm|cv|lplan)-/, 'empty frames for the call, the class’s video and the lesson plan, which each bring their own'],
  [/^src\/pages\/admin\/ui\.tsx$/, /^hq-/, 'the heading is only in the admin pages, which bring it; the Hub’s Publishing page uses other parts of this file'],
  [/^src\/public\/HubPagePreview\.tsx$/, /^is-loading$/, 'it has a style of its own on the pages that need one'],
  [/^src\/public\/LanguageMoment\.tsx$/, /^pub-/, 'only on the public home page, which brings home.css'],
  [/^src\/public\/PublicHub\.tsx$/, /^pa-ask$/, 'the rule is for paper; the page has its own'],
  [/^src\/components\/LearnerBar\.tsx$/, /^cnb-open$/, 'the rule quietens a teacher’s bar while they type, and comes with the editor'],
  [/^src\/surveys\/scenes\.tsx$/, /^cut-(up|rise)$/, 'only Cut paper draws a whole place, and it brings look-paper.css'],
  [/^src\/callLesson\/CallLesson\.tsx$/, /^rm-more$/, 'only among a call’s small controls, which bring rooms.css'],
  [/^src\/components\/WhoWasThere\.tsx$/, /^ttb-line-t$/, 'only in a session’s card, which the timetable brings its styles for; Reports uses other parts of this file'],
  [/^src\/quiz\/LearnerQuizBanner\.tsx$/, /^(lq|qz)-/, 'nothing starts these quizzes any more'],
];

test('everything on a screen has its styles from the start', () => {
  const found = [];
  for (const [f, classes] of bare) for (const [c, { sheets: s, where }] of classes) if (!ALLOWED.some(([file, name]) => file.test(f) && name.test(c))) found.push(`${f}: .${c} is only styled in ${s.join(', ')}, which ${path.basename(where[0])} may not have${where.length > 1 ? ` (nor ${where.length - 1} more)` : ''}`);
  assert.equal(found.length, 0, 'These would show without their styles. Import the stylesheet in the file that draws them:\n' + found.join('\n'));
});
test('the allowed lines are all still needed', () => {
  assert.deepEqual(ALLOWED.filter(([file, name]) => ![...bare].some(([f, classes]) => file.test(f) && [...classes.keys()].some((c) => name.test(c)))).map(([, , why]) => why), []);
});
test('it finds a style that comes too late', () => {
  // The Live answers pane once had its rules in the stylesheet of the class code’s screen.
  assert.ok(sure.get('src/pages/LessonEditor.tsx').size < sheets.size, 'not every stylesheet is with the lesson editor');
  assert.ok(!sure.get('src/pages/LessonEditor.tsx').has('src/components/joinProjector.css'));
});
