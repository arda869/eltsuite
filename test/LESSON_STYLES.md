# Class lesson presentation

`lessonStyle` is an optional class field with exactly two values: `adult` and `young`.
Missing values render as Adult. The setting writes only the class document. No lesson,
private key, answer, submission, progress or rich-document migration runs on a toggle.

Screen styles opt in at the lesson frame. Shared documents, messages, app navigation,
class pages and standalone applications do not acquire the style. Existing game stages
retain their own typefaces. Karla headings reuse the bundled font; body text uses local
Playpen Sans (Atkinson Hyperlegible with the clearer typeface), short notes use local Kalam, and IPA uses a separate local Noto
Sans face. Font licences accompany the files.

WorksheetDialog carries class style and colour into browser print and PDF. useSheet
carries them into the editor's worksheet preview. Collab's independent document export
remains independent of class presentation. Adult worksheet markup and CSS match the
original main implementation. Young learner dialogue is projected into transient print
bubbles; stored dialogue nodes are untouched. Young pagination keeps ordinary blocks
whole, waits for image dimensions and fonts, and removes unused trailing sheets. A5
PDF downloads now have actual A5 page dimensions.

## Run checks

Start `npx vite --config test/vite.config.ts --port 5184`, then run:

```
node test/lesson-style.mjs
node test/lesson-style-context.mjs
```

`STYLE_ONLY=classes` or `STYLE_ONLY=fixtures` runs either part separately.
`STYLE_OUTPUT` chooses the screenshot/report directory. `SMOKE_BROWSER_PATH` optionally
selects an installed Chromium executable. The Firebase stand-ins are used for browser
journeys; they do not validate security rules.

### Young learner task elements

`src/lessons/young.tsx` holds the instruction cue pictures, progress dots, score medal and the
editor's young learner bar; `src/lessons/youngLesson.css` styles every task element. Two scripts
check them against the same server:

```
node test/young-shots.mjs     # gallery at iPad, phone and desktop sizes, open and checked
node test/young-journey.mjs   # editor, preview and learner page in a young class
```

`young-shots.mjs` fails on sideways scrolling, targets under 44 px or WCAG 2.2 AA issues found by
axe. `YL_OUT` chooses the screenshot directory, `YL_STYLE=adult` takes the same shots in the adult
style, and `YL_SIZES=phone,ipad-portrait` limits the sizes. The gallery itself is
`/test/young-gallery.html`, with `?style=adult`, `&checked=1`, `&only=3`, `&theme=dark` and
`?icons=1`.

### Young learner page

The layout is the last section of `youngLesson.css` (“Young learners, the page”) and, for paper, of
`src/lib/youngWorksheet.ts`. Change the two together.

- A strip across the page opens the lesson: the class cover, with the lesson's title on a plate from the left edge.
- A task is its number, its title and one line with small pictures of what to do. It has no box, bar or rule;
  white space separates tasks.
- Frames belong to the content: each picture has its own, with the answer straight under it.
- The word box is one strip. Choices, tables and pairs use the full width, unless the teacher set a table's width.
- A speaker's name or a box's label sits on the frame's line, and a bubble is as wide as its words.
- Only small things are solid (numbers, labels, the title plate, a table's head row). Everything else is an outline.
- On paper in one column, a drawing has its writing beside it when only a few short lines follow (`drawBeside`).
- On a phone on its side, the title and instruction share one line.

`node test/young-paper.mjs` checks the paper: frames, table width, drawing and writing, numbers with their
gaps, nothing cut off in one or two columns or in black and white, and none of it in the other styles.

Run `test/lesson-style-rules.mjs` against a Firestore emulator started with the repository's
`firestore.rules`, project `demo-lesson-style`, host `127.0.0.1`, port `8089`.
`STYLE_FIRESTORE_EMULATOR=host:port` overrides the address. These are real emulator rule
checks, separate from the browser stand-ins.

## Validation record

- TypeScript check and production Vite build passed. Vite reports existing large-chunk
  and mixed static/dynamic-import warnings. A 768 MB build limit was insufficient;
  the successful build used a 2 GB Node heap.
- Existing class fallback; new class creation; settings save/reload in both directions;
  unchanged nested lesson, key, answer, submission, marking and reveal documents.
- Actual teacher editor, preview and worksheet editor; learner autosave and cross-tab
  updates with reloads in both directions, preserving task/key JSON and saved answers.
- 17 Firestore emulator checks: owner/co-teacher writes, learner/viewer/unrelated-account
  denial, invalid values, valid creates, legacy fallback and learner reads.
- 87 of the 93 actual insertion commands rendered. The remaining six open external or
  file pickers: media, image, imported PDF, storyboard, link card and organisation forms.
  Uploaded-file selection and playback were not end-to-end tested. A local picture and
  recording QR code are nevertheless included in print tests.
- Nested controls in email, dialogue, tables, diagrams and subtasks; long speech bubbles
  on both sides; answer lines, word tiles, authored emphasis and IPA. Repeated style
  toggles preserve responses, scoring and an opened reveal.
- Desktop and 390 px fixtures; A4, Letter and A5 pagination; clearer font, large text and
  two columns; original picture, QR code, cutouts, answer keys and notes. Actual PDF
  download rendered to page images and visually inspected.
- Adult source projection and worksheet markup/CSS compared against main commit
  `1933465bbfde70338c4ad0f2e3a93edec3a3bc86` for A4, A5 and Letter. Equal after excluding
  the pagination script and normalising whitespace.
- Existing smoke journeys “Class and learners”, “Learner signs in and opens the lesson”
  and “Mobile class creation and duplicate learner validation” passed.
- The diagram slash-menu journey uses the browser platform's document-end shortcut.
  On macOS, Ctrl+End left the caret inside a demo draw-card, so the test inserted a
  hidden card diagram and incorrectly expected it in the unopened learner preview.
  Cmd+Down inserts at the intended top level. The test now also requires a top-level
  diagram, a nested gap with its accepted answer, persisted content/key and stable IDs
  after reload, answers preserved across both style switches, and correct scoring in
  preview. Its original learner-visible-gap requirement remains and is stronger.


Live Firebase, mobile Safari, uploaded media playback, collaborative multi-user editing,
and every possible teacher-authored document combination were not tested. Release status
and deployment verification are recorded in the pull request.
