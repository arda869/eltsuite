# December wishes, second design round (v2)

Mostly designs. Codex implements afterwards, from the handover below. A few changes the owner asked for are built in this PR; they are listed under “Built in this PR”.

This round replaces the design in `docs/design/2026-12-wishes/` (PR #408, merged). The owner was not happy with that round, so every area has been redone from the brief (“Wishes from Claude”) and checked against the current code. Where v1 and v2 disagree, **v2 wins**.

Everything marked **Proposed design** is a proposal. Numbers marked **Illustrative** (A4 fit measurements) are examples, not measurements.

## How to look at it

- Open any file in `boards/` in a browser. Fonts and icons load from this folder and `public/fonts`.
- `previews/` holds every board as one image (`board-*.jpg`) and each frame on its own (`*.png`), at 1.5×.
- `before/` holds real captures of the current build (prints and screens), made from the running app with the test stand-ins.
- To re-render after a change: `node docs/design/2026-12-wishes-v2/tools/rows.mjs` (row data and `mapping.md`), then `node docs/design/2026-12-wishes-v2/render.mjs [board]` from the repository root.
- Every board is plain HTML and CSS. The shared parts are in `assets/` and are meant to be edited: `base.css` (tokens, buttons, windows), `icons.js` (one icon family), `ss.css`/`ss.js` (SuiteScript window and highlighter), `sheet.css`/`games.js` (A4 pages and boards), `header.js` (collection header), `editor.css`/`editor.js` (lesson editor shell), `rows.css`/`rows.js`/`rows-data.js` (row cards).

## Index

| Board | What it covers | Key previews |
|---|---|---|
| [01 SuiteScript](boards/01-suitescript.html) | Chromeless window with only close and pop out at the top right; autosave (no Apply); code-editor parity (find in place, command palette, completion, folding, minimap, problems); error window with Fix with AI; mini-player pop-out in three sizes; live teaching pane popped out in the ELT Suite theme; icon set and keyboard map | `ss-window`, `ss-find`, `ss-palette`, `ss-error`, `ss-fix`, `ss-popout`, `ss-popout-wide`, `live-popout`, `ss-icons` |
| [02 Board games](boards/02-board-games.html) | Regular, circular and snakes and ladders, each online, A4 colour and A4 black and white (9 previews). Counters sit in a slot and never cover square text (row 7) | `board-{regular,circular,snakes}-{online,colour,bw}` |
| [03 Collection header](boards/03-collection-header.html) | Uncontrolled Practice / Outside the gap header: Tangle (proposed) and three alternatives, six level colours with the level in text, online, A4 colour and A4 black and white, Resource Hub at the original 30 mm height; black and white equals colour for every header type | `header-concept-{tangle,door,plane,mic}`, `header-levels`, `header-a4-colour`, `header-a4-bw`, `header-online`, `header-hub` |
| [04 Shared lesson editor](boards/04-shared-editor.html) | Drawn from live captures: the three editors as they are, what stays exactly as it is, right panel folds as tabs (row 20), the Classes paper split in the Hub (row 23), and picture sizes for screen and paper | `editor-anatomy`, `editor-classes`, `editor-lesson`, `editor-hub`, `editor-state-version`, `editor-paper-split`, `editor-picture-screen`, `editor-picture-paper` |
| [05 A4 fit and AI placeholders](boards/05-a4-fit.html) | A4 fit tab in SuiteScript: A/B worksheet with pages per version and the key, overflow named by component, corrections, image placement in mm, readability, revision compare (illustrative data). AI asset placeholders: paste, brief and cost, Generate or Upload instead, making, result, failure, replace | `a4-fit-overview`, `a4-revisions`, `a4-placeholders` |
| [06 Activities](boards/06-activities.html) | Rows 1–19 | `row-01` … `row-19` |
| [07 Resource Hub](boards/07-resource-hub.html) | Rows 20–25 | `row-20` … `row-25` |
| [08 Windows and flows](boards/08-windows.html) | Rows 26–55 and the six shared patterns | `patterns`, `row-26` … `row-55` |
| [09 Top bars](boards/09-top-bars.html) | Every screen’s top bar rearranged: one height, the same order (app, crumbs, tools, view, mode, search, help, apps, you) | `bar-*` |
| [10 Communicative activities in line](boards/10-communicative-inline.html) | Find someone who, surveys and cue cards as calm blocks inside the task: at rest, editing, teaching, learner | `comm-*` |
| [11 Your own AI](boards/11-own-ai.html) | SuiteScript AI guidance you copy into any chatbot, and the copy window | `own-ai-*` |
| [12 App icons, logo, breadcrumbs](boards/12-icons-and-way-home.html) | **Built.** Lighter app symbols, Make something icons centred, one top-left logo rule, My Files at `/my-files` | board image |
| [13 Editor details](boards/13-editor-details.html) | One instruction by default with a quiet “Different on paper” control and “Write it for paper” (AI that knows how each element prints); right-click menu on two icon rows; a blank lesson with ways to start; Messages in the top bar (the 40 px strip goes); SuiteScript paste-anything and versions (**built**) | board image |
| [14 Workspace](boards/14-workspace-home.html) | The public home page: the ELT Suite logo and “The complete teaching workspace”, real phone frames, “Print lessons that look well designed”; desktop and phone, from the owner’s plan | board image |
| [15 Consistency audit](boards/15-consistency-audit.html) | 16 actions done in different ways, with evidence from the code and one rule each; nine rules to keep | board image |
| [16 Resource Hub](boards/16-resource-hub.html) | Adapt for my class (into a new lesson or this one), a Hub task into an empty lesson; the question bank removed (**built**) | board image |
| [17 Classes](boards/17-classes.html) | Classes reimagined for teachers and learners: today, the class page, the learner’s side | board image |
| [18 Maps and mazes](boards/18-maps-and-mazes.html) | Edit map almost full screen with pen previews and pro tools; arrows at maze junctions; Make a maze in three steps; SuiteScript `@map` confirmed | board image |
| [19 Flashcards](boards/19-flashcards.html) | Flashcards against Quizlet (16 features), the set page, sharing with a class, the teacher’s view of learners, learner phones, four ways to make cards | board image |
| [20 Files](boards/20-files.html) | My Files like Google Drive: desktop, selection and undo, phones. Deleting files and folders and the phone layout are **built** | board image |
| [21 Small things](boards/21-identity-and-headers.html) | The top-left order; “Add an activity type” in the title line; “Ideas from the Resource Hub” on communicative activities; published headers for Uncontrolled Practice and Outside the gap (no class name, “by ELT Suite”, the level) | board image |
| [22 Activities, removals, fixes](boards/22-activities-removals-fixes.html) | The 13 approved activities from “Any other changes”; a shared appointment in Calendar question; the removals plan (games scope, saved content kept); nine small fixes | board image |
| [23 Draw a card looks](boards/23-draw-a-card-looks.html) | Card-back motifs and colours replace the card-back symbol, for cards, wheel and boxes; a new wheel with white slices, rim, pegs and flapper | board image |
| [24 Activity game boxes](boards/24-activity-game-boxes.html) | Each communicative activity starts as its own three-quarter-view game box with the ELT Suite logo, tilting on hover: Start the activity for teachers, Waiting for your teacher to start for learners, and a box-opening animation | board image |
| [mapping.md](mapping.md) | All 55 rows: request, Before links, proposed design, interaction, pattern, Codex dependency | |

## What changed from v1 (PR #408)

| Area | v1 | v2 |
|---|---|---|
| SuiteScript | Kept an ELT Suite frame; autosave on valid parse | No ELT Suite header or footer at all: SuiteScript top bar with only pop out and close at the top right. Errors open a dedicated error window with a Fix with AI diff. Pop-out behaves like a music mini player (compact, standard, wide). The live teaching right pane pops out the same way in the ELT Suite theme. Full code-editor toolset and icon family |
| Collection header | “Open floor” artwork; grey, white-band mono header | Three fresh concepts (none of the rejected ones); “Tangle” proposed (straight lines that tangle), with three alternatives. Black and white is the colour header in greys for every header type: same band, cover, fade and chip |
| Board games | Ring layout and avatar slots | Three named boards (regular, circular, snakes and ladders) in all nine views. Counters in a slot under the prompt; snakes and ladders start and end in the lower part of a square, with prompts on white plates |
| Shared editor | Shell described | Rebuilt from captures of the live app: every live control in its place, only three changes outlined (tabs, Hub split, picture sizes) |
| A4 fit | Measuring and placement records | A visible fit view inside SuiteScript: pages per learner version and key, problems named by component ID, allowed corrections only, placement in mm, revision compare |
| AI placeholders | Brief stored in the private key | Full state set (placeholder, brief and cost, Generate / Upload instead side by side, making, result, failure, in place). Nothing runs until the teacher chooses. No AI video |
| 55 rows | One coverage table | A proposed After for every row, each built on one of the shared patterns |

## Reconciliation with the current code and PR #409

PR #409 (`release/pr408-implementation-20261208`, open, 24 commits, 258 files) implements v1. It is **not merged**, and it also carries unrelated AI routing, provider, cost export and guidance work from PRs #406 and #407 (most of `functions/ai`, `functions/costs`, `functions/speech`, workflows and docs).

Recommended path for Codex:

1. Do not merge #409 as it is. Split it: the AI routing, provider and cost work goes through #406 on its own; the design implementation is re-planned against v2.
2. Keep from #409 what v2 agrees with. These parts can stay if they pass the v2 acceptance criteria below:
   - `LessonEditorShell` and pane resizing;
   - valid-parse autosave and recovery in SuiteScript;
   - stable component IDs and real A4 measurement from the PDF renderer;
   - reserved avatar slots on boards;
   - six level colours;
   - Order and rank as one gallery entry that keeps both native kinds;
   - teacher-only asset briefs;
   - server-checked maze, logic grid and form.
3. Redo the parts where v2 differs:
   - the SuiteScript frame, error window, Fix with AI and pop-out;
   - the live pane pop-out;
   - the collection header artwork and the black and white rule;
   - board geometry and the plates over art;
   - the A4 fit view;
   - placeholder states;
   - the 30 windows in rows 26–55, rebuilt on the six patterns.
4. The proposed SuiteScript placement syntax on board 05 (`@image(id, page, x, y, width, height, fit, version)`) is a proposal. #409 notes that it does not exist yet. Either add it to the parser or keep placement in records and show those records in the same inspector.

Current code this builds on:
- `src/lib/worksheetHtml.ts` (band, `MONO_CSS`);
- `src/components/Covers.tsx`;
- `src/communicative/model.ts` (`boardLayout`, `boardSpots`, `boardJumps`);
- `SuiteScriptStructureEditor.tsx`, `SuiteScriptSourceEditor.tsx`, `src/components/LivePopout.ts`;
- `LessonEditor`, `LessonFile`, `HubLessonEditor`;
- `src/components/AddWindow.tsx`;
- `MediaBrief.tsx` and `@make`.

## Shared components (build once)

| Component | Used by | Notes |
|---|---|---|
| `SuiteScriptWindow` | SuiteScript, A4 fit | Dark theme vars `--ss-*` in `assets/base.css`; no ELT Suite chrome |
| `MiniPlayerWindow` | SuiteScript pop-out, live pane pop-out | Document Picture-in-Picture with a small-window fallback; breakpoints by height (140 px) and width (640 px) |
| `LessonEditorShell` | Classes, lessons, Hub | Wraps the existing task card, toolbar, notes and picture popover. Each place keeps its own top bar and folds (`assets/editor.js`, `PROD`, `PANES`) |
| Picker window | Rows 26, 28, 34, 41, 46–49 | `AddWindow` layout |
| Steady dialog | Rows 29, 30, 32, 36, 38, 39, 50, 51 | Height fixed by tallest page |
| AI assistant window | Rows 24, 35, 37, 43, 45, 55 | Credits shown first; apply, try again, undo |
| People picker | Rows 27, 31, 40, 52, 54 | Chips; role and class beside names |
| Progress panel | Rows 4, 42 | Right/wrong only where checkable |
| Toast | Row 33 | 2.5 s, polite live region |
| Menu hover | Row 53 | 12% accent tint, ink text |
| Asset placeholder | Board 05 | Picture, recording, song, sound effect; never video |

## Built in this pull request (real code)

These are small, safe changes, each checked in the mock app and by `npx tsc -b`:

- **Resource Hub alignment:** the Hub no longer sits shifted to the right (`hub.css`, `hub-editor.css`: one 12 px gutter).
- **My Files address:** `/my-files`, with `/archive` links redirected (`main.tsx`, 21 links); breadcrumbs say My Files.
- **Space after “Start activity”:** live communicative activities have 24 px above and 32 px below, clear of the card shadow (`pieces.css`, `activities.css`).
- **Map labels:** road and place labels move along their line to avoid numbered markers (`mapRender.ts`, `pathLabel`).
- **SuiteScript versions:** `Version: Learner A–D` or `Easier / Standard / Challenge` makes one task with versions, sharing its place (`suiteScriptBundle.ts`, `suiteScriptApply.ts`, `suiteScriptHubApply.ts`, `suiteScriptExport.ts`, guide). Tests: `test/suite-script-versions.test.mjs`.
- **SuiteScript paste-anything:** paste a whole AI chat answer; fenced blocks with the header are joined and chat text is dropped (`unfenceSuiteScript` in `suiteScript.ts`). Tests: `test/suite-script-paste-anything.test.mjs`.
- **App icons:** symbols drawn lighter (`appLogoStroke` in `AppGrid.tsx`) and centred in Make something (`styles.css`).
- **Top-left logo:** files show the My Files (or Designer) logo with a tooltip (`DocPage.tsx`); the Video editor’s has a tooltip.

## Codex handover: order and acceptance criteria

Build in this order. Each step should land on its own and pass `npm run build` and `npm run smoke`.

1. **Patterns first.** Picker window, steady dialog, AI assistant window, people picker, toast and menu hover.
   - Accept when: moving between tabs or sources never changes a window’s height; each main button names the action and the count.
2. **Lesson editor** (board 04). Change only what is outlined in dashed blue.
   - Accept when:
     - every control in section B of board 04 is still there, in the same place, with the same label, shortcut and behaviour;
     - each teacher’s toolbar settings (`toolbarPrefs.ts`) still apply;
     - the Hub right panel shows its four folds as tabs, with the same contents, and nothing needs scrolling at 900 px high;
     - Classes and standalone lessons get tabs only if the owner agrees (decision 6);
     - the Hub Paper view uses the Classes split component and grip, remembered per teacher.
3. **Picture sizes for screen and paper** (board 04, section G).
   - Accept when:
     - pictures saved before the change look and print exactly as today;
     - the Size row has a Screen | Paper switch and every other popover row is unchanged;
     - Paper “Same as screen” is on by default; turned off, the paper size, fit and placement print in mm;
     - the corner drag changes the size of the view you are in and shows mm on paper;
     - `worksheetHtml.ts` reads `print` first, then the screen size; SuiteScript’s A4 fit writes the same `print`;
     - paper sizes are clamped to the printable width of A4, Letter and A5.
4. **SuiteScript window** (board 01).
   - Accept when:
     - there is no ELT Suite header or footer, only pop out and close at the top right;
     - there is no Cancel or Apply, and every readable change is saved within 600 ms;
     - Ctrl F, Ctrl Shift P, completion, folding, minimap and the Problems panel work;
     - closing with a problem keeps the last working version and a draft;
     - Fix with AI sends only the broken lines and nothing changes until “Use the fix”.
5. **Pop-outs** (board 01).
   - Accept when:
     - the SuiteScript pop-out and the live teaching pane open as Picture-in-Picture with the small-window fallback;
     - the compact, standard and wide layouts switch at 140 px high and 640 px wide;
     - the live pop-out is never part of a screen share.
6. **Collection header** (board 03).
   - Accept when:
     - the band stays 30 mm (24 mm on A5);
     - the level shows as text and colour, using the six approved colours;
     - in black and white every header type keeps its band, cover, fade and chip in greys;
     - the Resource Hub detail shows the header at the original height.
   - Artwork needs owner approval first (see decisions).
7. **Board games** (board 02).
   - Accept when:
     - all nine views match the previews;
     - no counter, snake or ladder covers prompt text, on screen or in print;
     - the boards are upright on A4 with no rotation.
8. **A4 fit and placeholders** (board 05).
   - Accept when:
     - each learner version and the key are measured as separate pages by the PDF renderer;
     - every problem names a component ID and an amount in mm or pt;
     - corrections never shrink text below 10.2 pt or remove content;
     - placement edits round-trip in mm;
     - pasting a placeholder never spends credits;
     - Generate and Upload instead sit side by side;
     - the brief never reaches learners, PDFs or Class copies.
9. **Activities and Hub rows** (boards 06 and 07).
   - Accept when each row matches its preview and its interaction line in `mapping.md`.
   - Paper follows the worksheet house style in `CLAUDE.md`.
   - The new kinds (maze, logic grid, form) also need import kinds (`functions/ai/import-types.js`, `import-elements.js`) and paper renderers.
10. **Windows rows 26–55** (board 08). Accept when each is built on its pattern and matches its preview.

11. **Screen and paper instructions** (board 13 A).
   - Accept when:
     - every task editor (class lessons, lesson files, the Hub, sub-tasks, young learners) shows one instruction by default;
     - a 30 px paper icon at the end of the line (on hover or focus) opens the paper line under it, in the same style, labelled Screen / Paper;
     - the old checkbox, the Hub’s “On paper” fold and the sub-task button are gone, and saved paper instructions still show and print;
     - “Write it for paper” is one AI job (`paperInstruction` in `JOB_MODEL`), sends only the screen instruction, element kinds, level and young-learner flag, and follows a rule list kept next to `import-types.js` and checked by a test.
12. **Right-click menu** (board 13 B).
   - Accept when edit and format commands are two icon rows with tooltips and shortcuts, Highlight and Colour open as flyouts, SuiteScript commands sit in one submenu, and the menu fits in 900 px with every item still there.
13. **A blank lesson** (board 13 C). Accept when class lessons and lesson files both open task 1 with the “Or start with” options, each opening an existing tool, hidden once anything is added.
14. **Messages** (board 13 D).
   - Accept when `--suite-dock-space` and the bottom tab are gone, every page gets its full height, Messages is an icon with a count in the top bar, chats float, and minimised chats are faces on the right edge.
15. **Workspace** (board 14). Accept when `Home.tsx` follows the board with only `public/landing` pictures, and respects reduced motion.
16. **Consistency** (board 15). Work through the 12 proposed findings; each is small. Accept when a search finds no `▾`/`▴`, no confirmation without its consequence and no button labelled “OK”.

17. **Resource Hub** (board 16). Accept when Adapt for my class can make a new lesson or change the open one, shows the cost first, and a Hub task drops into an empty lesson in one step.
18. **Classes** (board 17). Accept when the class page and the learner’s side match the board and every current control is still reachable.
19. **Maps and mazes** (board 18). Accept when Edit map opens almost full screen, each pen shows its preview, junctions in rule mazes show their arrows, Make a maze builds a solvable maze, and SuiteScript `@map` still round-trips.
20. **Flashcards** (board 19). Accept when a set can be shared with a class with a date and a “done” rule, and the teacher sees each learner’s progress and hardest words.
21. **Files** (board 20). Accept when My Files has Home, Shared with me, Recent, Starred and Recycle bin, every delete offers Undo, and phones get the list, the + button and the action sheet.
22. **Small things** (board 21). Accept when the top left follows the spec, the activity type sits in the title line in all three editors, the Ideas button appears only when the Hub has activities of that kind, and published packs print the chip agreed in decision 11.
23. **Activities and removals** (board 22). Build each activity with an import kind, a SuiteScript line and a paper version. Remove the ways in listed on the board; never delete saved content, show it read-only with “Turn into text”. Migrate standalone tasks before retiring them.

## Built in this PR

- **Question bank removed:** My question bank, Save to my question bank and From my question bank are gone, with their dialogs, insert entry, right-click item, SuiteScript starter, AI catalogue entry and Guide demo. Saved items are left in Firestore; the rules no longer give access to them.
- **Deleting a task:** standalone lessons get a bin button in the task list and the Delete key; Class lessons show delete on the selected row on phones. Confirmations name the task and say it can’t be undone.
- **Deleting in My Files:** files, folders and mixed selections go through one path (`removeAll` in `src/pages/MediaArchive.tsx`). Files and documents in a deleted folder go to the recycle bin with their paths, so restoring one brings its folder back. The folder goes only when nothing failed (`removeFolderMarks` in `src/lib/archive.ts`).
- **My Files on phones:** the list no longer overlaps the folders (`src/styles.css`, the 960 px rule at the end).
- **Consistency rules:** the nine rules from board 15 D are in `CLAUDE.md` (“How ELT Suite screens stay consistent”).
- Checks: `npx tsc -b` passes; the smoke journeys “File names, recycle”, “Files: every kind” and “Organisation library” pass. “Friday wishes” fails at the offline lesson download with or without these changes, so it was already broken.

## Don’t break anything

These designs change only what a row asks for. For every step:

- Keep every existing control in its place, with its label, shortcut and behaviour, unless a row changes it. Board 04 section B lists the editor’s.
- Keep each teacher’s toolbar settings, saved views and remembered panel sizes.
- Keep existing data readable: new fields are optional, and an old record looks and prints as it did.
- Run `npm run build` and `npm run smoke`, and compare screenshots of Classes, a standalone lesson and the Hub editor before and after. Any difference outside the outlined changes is a bug.

Copy: do not rewrite website copy. Use only the short new labels shown on the boards for new controls, in the house style (`CLAUDE.md`).

## Decisions for the owner

1. **Header artwork:** “Tangle” (proposed: lines that run straight, then tangle), or the alternatives “Step outside” (door), “Take off” (plane) or “Open mic”. Artwork is final only after approval.
2. **Circular board:** should the new circular board replace the old `circles` style for new boards, with saved boards kept as they are?
3. **Regular board track:** should the new winding track (`track`) become the default layout for regular boards?
4. **“Order and rank”:** the working name for the merged Strip Story and Ranking gallery entry.
5. **Outside the gap:** is it the same collection as Uncontrolled Practice (one header, two names) or a separate one with its own art?
6. **Tabs everywhere:** row 20 asks for tabs in the Hub editor. Should Classes and standalone lessons get the same tabs for consistency, each keeping its own folds? SuiteScript stays where it is today in each place.
7. **PR #409:** split it as described above, or close it and start again from v2.
8. **Messages in the top bar** (board 13 D): **approved.** Messages moves from the bottom tab to the top bar.
9. **Workspace button:** **approved:** “Ask for an invitation” while joining is by invitation.
10. **The nine rules** (board 15 D): **approved and added** to `CLAUDE.md`.
11. **Published pack chip** (board 21 D): A, level tab on the left (proposed); B, on the right; or C, the level in words.
12. **Outside the gap artwork** (board 21 D): “Breakout” is proposed (two lines of worksheet text; the answer climbs out of the empty gap, loops once like Tangle and becomes a speech bubble). It replaces “Leap”, which read as thin and lost its bubble at small sizes. Alternatives on the same board: “Word out” and “Two voices”. Final only after approval.
13. **Standalone tasks** (board 22 D): move each into a lesson called “My tasks” in the same folder before the task kind is retired?
