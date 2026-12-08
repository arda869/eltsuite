// Builds assets/rows-data.js (used by boards 06–08) and mapping.md from the 55 rows in the brief.
// Run from the repo root: node docs/design/2026-12-wishes-v2/tools/rows.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const src = JSON.parse(fs.readFileSync(path.join(here, 'rows-source.json'), 'utf8'));

// Shared patterns. Every window row is one of these, so Codex builds each pattern once.
export const PATTERNS = {
  picker: 'Picker window: AddWindow layout (source rail on the left, results on the right, one fixed size, the main action names the count).',
  stepper: 'Steady dialog: fixed height set by its tallest page, tabs or steps on the left, footer never moves.',
  toast: 'Toast: small green message, bottom centre, 2.5 s, no focus change, announced politely.',
  assist: 'AI assistant window: what to change on the left, a live before/after preview on the right, credits shown before running, Apply / Try again / Undo.',
  people: 'People picker: search, avatars, roles, groups and recent people; chosen people as removable chips.',
  progress: 'Progress panel: right-hand, the same in every activity; learners’ real answers, right/wrong only where the activity can check.',
  editor: 'Lesson editor shell: the one editor for Classes, standalone lessons and Resource Hub (board 04).',
  menu: 'Menu: one hover style for every menu item (12% accent tint, ink text, accent icon).',
  activity: 'Activity view: learner screen, paper and teacher controls drawn from the same task data.',
};

// For each row: where the After is shown, the interaction, what Codex must build or reuse, and the pattern.
const SPEC = {
  1: { board: '06', shot: 'row-01', pattern: 'activity', after: 'Other learners’ choices become small avatar stacks under each card, with 3 mm space above and a count. The same component in Strip Story and Ranking.', ix: 'Hover or tap a stack to see the names. Stacks update live. Learners see only their group.', dep: 'Shared AgreementStack component used by the merged Strip Story / Ranking view; existing live answers only.' },
  2: { board: '06', shot: 'row-02', pattern: 'activity', after: 'Paper shows only the cut-out cards in one wide column, dashed, scissors in the accent. No numbered answer blanks.', ix: 'None (print). Cards never break across pages.', dep: 'worksheet.ts ranking paper renderer; cut-out styles already in worksheetHtml.ts.' },
  3: { board: '06', shot: 'row-03', pattern: 'activity', after: 'One gallery entry “Order and rank” (working name) with a mode switch inside: put in order (Strip Story) or rank by opinion (Ranking).', ix: 'Choose the entry, then the mode in the editor. Existing Ranking tasks open as “rank” mode.', dep: 'Gallery list change and a mode flag; migration maps old kind ranking → strips + mode. Name needs owner approval.' },
  4: { board: '06', shot: 'row-04', pattern: 'progress', after: 'One right-hand progress panel for every communicative activity: who is done, each learner’s real answers, right/wrong only where the activity can check.', ix: 'Filter by group, open a learner to see all their answers, sort by progress. Open speaking shows answers with no marks.', dep: 'Shared ProgressPanel fed by each activity’s existing answer records; per-activity “checkable” flag.' },
  5: { board: '06', shot: 'row-05', pattern: 'activity', after: 'Preview buttons use the shared button size (36 px, 15 px padding) with icon and label, in every task type.', ix: 'Unchanged.', dep: 'Replace ad-hoc preview buttons with the shared .btn in all task types.' },
  6: { board: '06', shot: 'row-06', pattern: 'activity', after: 'Printed chart without lines behind the shapes; shapes sit on plain paper with hairline row rules only.', ix: 'None (print).', dep: 'guessChart paper CSS only.' },
  7: { board: '06', shot: 'row-07', full: '02', pattern: 'activity', after: 'Pins replaced by learners’ profile pictures in a slot at the foot of each square, so square text is never covered. Shown on all three board types.', ix: 'Counters slide to the new square; several learners on one square share the slot as a stack.', dep: 'Board renderer counter slot; profile pictures already in the class roster.' },
  8: { board: '06', shot: 'row-08', pattern: 'activity', after: 'Paper survey as a simple table: question, then a tick box for each answer option, and space for names.', ix: 'None (print).', dep: 'survey paper renderer.' },
  9: { board: '06', shot: 'row-09', pattern: 'activity', after: 'Every Bingo square centres its word both ways; long words wrap evenly and shrink one step at most.', ix: 'Unchanged.', dep: 'Bingo cell CSS (grid place-items centre, text-wrap balance).' },
  10: { board: '06', shot: 'row-10', pattern: 'activity', after: 'Caller view: the current call large, a calm called-so-far board, next call button, and who has Bingo.', ix: 'Space or the button calls the next. Undo the last call. A learner’s Bingo opens their card to check.', dep: 'Bingo caller screen restyle; uses existing call state.' },
  11: { board: '06', shot: 'row-11', pattern: 'activity', after: 'Bingo cells can hold a photo or a clock as well as words, in the editor and the learner grid.', ix: 'In the editor, each cell has Add picture / Add clock. Learners tap a cell as before.', dep: 'Cell content type (text | picture | clock); reuse Picture and the clock element.' },
  12: { board: '06', shot: 'row-12', pattern: 'activity', after: 'Find someone who: one card per prompt, the name the learner found, and a short follow-up note. Progress at the top.', ix: 'Tap a card, type or pick a classmate’s name, add a note. Done cards move to the end.', dep: 'findSomeone learner view; existing answer shape.' },
  13: { board: '06', shot: 'row-13', pattern: 'activity', after: 'Paper version as a table: prompt, name, extra information. No separate writing lines.', ix: 'None (print).', dep: 'findSomeone paper renderer.' },
  14: { board: '06', shot: 'row-14', pattern: 'activity', after: 'Cue card editor buttons use the shared activity editor buttons and padding.', ix: 'Unchanged.', dep: 'Cue cards editor uses shared .btn and toolbar.' },
  15: { board: '06', shot: 'row-15', pattern: 'activity', after: 'Teacher option “Show cards and matches apart”; learners see two areas, cards on the left and matching halves on the right.', ix: 'Teacher switch in the task’s Layout tab. Learners drag or tap a card, then its match.', dep: 'Pelmanism layout flag and learner layout.' },
  16: { board: '06', shot: 'row-16', pattern: 'activity', after: 'Learners tap the picture to mark a difference; a numbered ring appears. No X/Y boxes.', ix: 'Tap to mark, tap a ring to remove. Teacher sets hit areas by drawing on the picture.', dep: 'Spot the difference hit-test on the picture; answer stores relative coordinates.' },
  17: { board: '06', shot: 'row-17', pattern: 'activity', after: 'New Language maze: a grid of words; learners find the path by choosing the correct form at each step. Online and paper.', ix: 'Tap the next square; wrong choices shake and stay closed. Paper: draw the path.', dep: 'New activity kind maze; editor for grid and path; paper renderer; import kind.' },
  18: { board: '06', shot: 'row-18', pattern: 'activity', after: 'New Logic grid: clues on the left, a deduction grid on the right with ticks and crosses.', ix: 'Tap a cell to cycle blank → cross → tick. A tick crosses the rest of the row and column.', dep: 'New activity kind logicGrid; editor for categories and clues; paper renderer; import kind.' },
  19: { board: '06', shot: 'row-19', pattern: 'activity', after: 'New Real-world form: a realistic form (booking, application) with open answers, choices, ratings and dates; one or two columns; paper and screen.', ix: 'Learners fill the form; teacher sees answers in the progress panel. Layout chooser: one column, two columns, card.', dep: 'New activity kind form; field types; paper renderer; import kind.' },
  20: { board: '07', shot: 'row-20', full: '04', pattern: 'editor', after: 'The Hub editor’s right panel keeps its four folds, with the same names and contents (Who sees this, Versions, On paper, Readiness), as tabs with an icon. Nothing else in the editor changes.', ix: 'Click a tab to open it; the Readiness badge still counts what is missing. The open tab is remembered per teacher.', dep: 'LessonEditorShell (board 04).' },
  21: { board: '07', shot: 'row-21', pattern: 'activity', after: 'Activity detail page with a compact header and a large worksheet preview; key facts and actions on the right. Phone: preview first, actions in a bottom bar.', ix: 'Page through the preview, switch Learner A/B, Paper or Screen. Actions: Use in a class, Adapt for my class, Download PDF.', dep: 'Hub detail page layout; collection header (board 03).' },
  22: { board: '07', shot: 'row-22', pattern: 'activity', after: 'Discover: search first, then rows by level and skill, collections with their header art, and “For your classes” suggestions.', ix: 'Filters as chips; results update as you type; hover shows a preview of page 1.', dep: 'Hub Discover page; existing search and metrics.' },
  23: { board: '07', shot: 'row-23', full: '04', pattern: 'editor', after: 'The Hub’s Paper view uses the Classes split as it is: paper on the left, the task on the right, a grip between them, Fit width | Whole page and Expand page.', ix: 'Drag the grip; the position is remembered per teacher, as in Classes. No presets are added.', dep: 'LessonEditorShell split (board 04).' },
  24: { board: '07', shot: 'row-24', pattern: 'assist', after: 'Adapt with AI: “Adapt for my [class] and [lesson]”. Teach online option removed.', ix: 'Pick a class and a lesson; see what will be used (level, recent topics, lesson content); preview the changes before adding.', dep: 'Codex: class and lesson context builder for the adapt job; Hub adapt endpoint takes classId and lessonId.' },
  25: { board: '07', shot: 'row-25', pattern: 'activity', after: 'No separate Teach view. Teaching happens from the class lesson (Teach live). The answer key stays.', ix: 'Hub actions: Use in a class, Adapt for my class. No Teach button.', dep: 'Remove TeachView route and links; keep the answer key.' },
  26: { board: '08', shot: 'row-26', pattern: 'picker', after: 'Add a PDF uses the Add pictures window: My Files, Upload, Resource Hub, with a page preview.', ix: 'Choose a source; pick one or more PDFs; choose pages; Add.', dep: 'AddWindow with PDF sources.' },
  27: { board: '08', shot: 'row-27', pattern: 'people', after: 'Add a person: one search for colleagues, learners and email addresses, with role and class shown, and chips for the chosen people.', ix: 'Type to search; Enter adds; paste a list of emails; choose a role once for all.', dep: 'Shared PeoplePicker.' },
  28: { board: '08', shot: 'row-28', pattern: 'picker', after: 'Add a task uses the Add pictures window: Make one, From my lessons, Resource Hub, Import.', ix: 'Choose a source; see a preview of the task; Add task.', dep: 'AddWindow with task sources.' },
  29: { board: '08', shot: 'row-29', pattern: 'stepper', after: 'Add to the task keeps one height; options on the left, the chosen option on the right.', ix: 'Moving between options never resizes the window.', dep: 'Steady dialog.' },
  30: { board: '08', shot: 'row-30', pattern: 'stepper', after: 'Announcement: write on the left, a live preview of how learners see it on the right, audience and timing as chips.', ix: 'Choose classes, schedule or send now, pin until a date.', dep: 'Announcement composer.' },
  31: { board: '08', shot: 'row-31', pattern: 'people', after: 'Choose a classmate with space after class names and grouped lists.', ix: 'Unchanged, with search.', dep: 'People picker spacing.' },
  32: { board: '08', shot: 'row-32', pattern: 'stepper', after: 'Class settings: sections on the left (Basics, Learners, Teaching, Sharing, Look, Danger zone), one section at a time, each with a short summary.', ix: 'Changes save as you go with a Saved state; search settings.', dep: 'Class settings layout; same fields.' },
  33: { board: '08', shot: 'row-33', pattern: 'toast', after: 'Copy SuiteScript shows a small green “SuiteScript copied” message that goes away by itself.', ix: 'No click needed.', dep: 'Shared toast.' },
  34: { board: '08', shot: 'row-34', pattern: 'picker', after: 'Copy to the organisation library: choose the folder, see what is copied and who will see it.', ix: 'Pick a folder, check the summary, Copy.', dep: 'Picker window with org folders.' },
  35: { board: '08', shot: 'row-35', pattern: 'assist', after: 'Differentiate: choose versions (easier, same, harder or A/B) and see each version side by side before adding.', ix: 'Change a version’s level or support; regenerate one version only.', dep: 'AI assistant window; existing differentiate job.' },
  36: { board: '08', shot: 'row-36', pattern: 'stepper', after: 'Edit map: the map fills the window, tools in a slim left bar, place list on the right; no empty space above.', ix: 'Click to add a place, drag to move, label inline.', dep: 'Map editor layout.' },
  37: { board: '08', shot: 'row-37', pattern: 'assist', after: 'Edit with AI: quick asks as chips, a free request box, and a before/after view of the changes.', ix: 'Accept all, accept one change, or try again.', dep: 'AI assistant window; existing edit job.' },
  38: { board: '08', shot: 'row-38', pattern: 'stepper', after: 'Fill in the answer key: each question with its answer box beside it, progress, and Fill with AI for the rest.', ix: 'Tab between answers; missing answers marked.', dep: 'Answer key window.' },
  39: { board: '08', shot: 'row-39', pattern: 'stepper', after: 'Find and replace: no ruler; two compact boxes with match options as icon toggles.', ix: 'Enter finds next; Replace / Replace all.', dep: 'Find window CSS.' },
  40: { board: '08', shot: 'row-40', pattern: 'people', after: 'Forward: choose chats and people, add a note, see the message as it will look.', ix: 'Search, tick several, Send.', dep: 'People picker with chats.' },
  41: { board: '08', shot: 'row-41', pattern: 'picker', after: 'From the resources library: filters on the left, cards with page previews, a preview pane.', ix: 'Filter, preview, Add.', dep: 'Picker window with Hub source.' },
  42: { board: '08', shot: 'row-42', pattern: 'progress', after: 'How your learners are doing: a learner × task grid with clear marks, filters and a learner drawer.', ix: 'Click a cell for the answer; sort by who needs help.', dep: 'Progress grid; existing results.' },
  43: { board: '08', shot: 'row-43', pattern: 'assist', after: 'Import a task: drop or paste material, see the tasks found with their kinds, choose which to add.', ix: 'Untick tasks, change a kind, Add tasks.', dep: 'Import window; existing import job.' },
  44: { board: '08', shot: 'row-44', pattern: 'editor', after: 'Join a live standalone lesson: a slim live bar instead of a large container.', ix: 'The bar shows the code, who has joined and Leave.', dep: 'Live bar component.' },
  45: { board: '08', shot: 'row-45', pattern: 'assist', after: 'Lesson recap: what was covered, words and mistakes, and a share preview for learners.', ix: 'Edit any part; Send to learners.', dep: 'Recap window; existing recap job.' },
  46: { board: '08', shot: 'row-46', pattern: 'picker', after: 'Link a lesson: classes on the left, lessons with dates on the right, the link shown before saving.', ix: 'Pick, Link lesson.', dep: 'Picker window with lessons.' },
  47: { board: '08', shot: 'row-47', pattern: 'picker', after: 'Make my own copy: choose where, a name, and what comes with it (answers, files).', ix: 'Make copy, then open it.', dep: 'Picker window with folders.' },
  48: { board: '08', shot: 'row-48', pattern: 'picker', after: 'Message element copy: choose the destination class, lesson and task in one list with search.', ix: 'Pick, Copy here.', dep: 'Picker window with destinations.' },
  49: { board: '08', shot: 'row-49', pattern: 'picker', after: 'Move files: folder tree on the left, the files moving shown as chips, the destination path at the foot.', ix: 'Pick a folder, make a new one inline, Move.', dep: 'Picker window with folder tree.' },
  50: { board: '08', shot: 'row-50', pattern: 'stepper', after: 'New class in three steps (name and level, look, learners) with a live class card preview.', ix: 'Make a class at any step; the rest can wait.', dep: 'Steady dialog; same fields as class settings.' },
  51: { board: '08', shot: 'row-51', pattern: 'stepper', after: 'Page setup keeps one height across its pages.', ix: 'Moving between pages never resizes the dialog.', dep: 'Steady dialog.' },
  52: { board: '08', shot: 'row-52', pattern: 'people', after: 'Record together: invite colleagues, check microphones, then everyone’s track and level in one view.', ix: 'Invite, test, Start recording together.', dep: 'StudioSession layout.' },
  53: { board: '08', shot: 'row-53', pattern: 'menu', after: 'Recordings menu hover keeps the text readable: light tint, ink text.', ix: 'Unchanged.', dep: 'Menu hover CSS.' },
  54: { board: '08', shot: 'row-54', pattern: 'people', after: 'Share material: people and classes, the link with its audience, and what they can do, in one window.', ix: 'Add people, choose view/edit, copy link.', dep: 'People picker plus link settings.' },
  55: { board: '08', shot: 'row-55', pattern: 'assist', after: 'Suggest next activity: three suggestions with why, level and time, each with a preview.', ix: 'Add one, or ask for others.', dep: 'AI assistant window; existing suggest job.' },
};

const rows = Object.keys(src).map((k) => ({ n: +k, title: src[k].title, req: src[k].change, links: src[k].links, ...SPEC[k] }));
for (const r of rows) if (!r.board) throw new Error('No spec for row ' + r.n);

fs.writeFileSync(path.join(root, 'assets/rows-data.js'), `// Generated by tools/rows.mjs. Do not edit by hand.\nwindow.ROWS = ${JSON.stringify(rows, null, 1)};\nwindow.PATTERNS = ${JSON.stringify(PATTERNS, null, 1)};\n`);

const boardName = { '02': '02-board-games', '04': '04-shared-editor', '05': '05-a4-fit', '06': '06-activities', '07': '07-resource-hub', '08': '08-windows' };
const esc = (s) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
let md = `# The 55 rows: request to proposed design\n\nEvery row from the brief, in order. **Before** links go to the comment captures in the brief. **After** is the proposed design (a picture in \`previews/\` and its board). **Pattern** is the shared component the row uses; build each pattern once.\n\n`;
md += `## Shared patterns\n\n` + Object.entries(PATTERNS).map(([k, v]) => `- **${k}**: ${v}`).join('\n') + '\n\n';
md += `## Rows\n\n| # | Request | Before | Proposed design | Interaction | Pattern | Codex dependency |\n|---|---|---|---|---|---|---|\n`;
for (const r of rows) {
  const before = r.links.map((l, i) => `[${i + 1}](${l})`).join(' ');
  md += `| ${r.n} | **${esc(r.title)}**. ${esc(r.req)} | ${before} | ${esc(r.after)} [Preview](previews/${r.shot}.png) · [Board](boards/${boardName[r.board]}.html)${r.full ? ` · full design on [board ${r.full}](boards/${boardName[r.full]}.html)` : ''} | ${esc(r.ix)} | ${r.pattern} | ${esc(r.dep)} |\n`;
}
fs.writeFileSync(path.join(root, 'mapping.md'), md);
console.log('rows:', rows.length);
