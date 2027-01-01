# ELT Suite

Vite + React + TypeScript on Firebase (Auth, Firestore, Realtime Database). No server code of its own:
`firestore.rules` and `database.rules.json` are the access control, and scheduled jobs in `scripts/` run
from GitHub Actions. `npm run build` type-checks and builds; `npm run smoke` (or `npm run a11y`) runs the
Playwright journeys in `test/smoke.mjs` against stand-ins for Firebase (`test/mock`). Pushing to `main`
deploys.

## How ELT Suite writes

Every word on the site, in emails and in notifications follows this. Read it before you write any copy.

- **Voice:** a good colleague in the staffroom. Friendly and plain, not chatty. Calm, practical, on the
  teacher's side.
- **People:** "you" for the person reading. "Teachers" and "learners" (never "students", "users",
  "members" or "customers"). An organisation's "admins". "We" only for the ELT Suite team, mainly in
  emails, errors and support.
- **Contractions are fine:** you'll, we couldn't, it's, don't. No slang, no exclamation marks, no emoji,
  no hype ("amazing", "powerful", "seamless", "unleash", "revolutionise", "journey").
- **Short sentences, everyday words.** Say what a thing does and what to do next. One idea per sentence.
- **British English:** organisation, colour, centre, programme, licence (noun), enrol, practise (verb).
- **Sentence case** everywhere: buttons, headings, tabs, menus. Only names keep capitals (Classes, People,
  Studio, Collab, Slides, Print, Files, Teach live, Super Admin).
- **Buttons are verbs** that say what happens: "Make a class", "Save", "Send invitation". Not "OK",
  "Submit" or "Click here". Use "make" over "create" in everyday copy.
- **Errors:** say what happened, then what to do, and reassure if work is safe. Never blame the teacher.
  "We couldn't save that just now. Check your connection and try again. Your work is still here."
- **Empty states:** say what will appear and how to get it there. "No learners yet. Share your class code
  and they'll appear here as they join."
- **Confirmations:** name the thing and the consequence. "Delete this lesson? Your learners' answers to it
  go too. You can't undo this."
- **Loading:** "One moment…", or say what's happening ("Saving…", "Uploading…").
- **Learner-facing text** is even simpler: short words, short sentences, nothing a B1 learner would
  stumble on.
- Use the ellipsis character (…) and curly quotes (“ ” ’) in visible text.

## How ELT Suite screens stay consistent

Every new or changed screen follows these. Change them only when the owner asks.

- **One control per job.** If two screens do the same thing, they use the same component, not a copy
  that looks alike.
- **Same words for the same thing.** Screen and Paper (not Digital, Online or Worksheet). As a learner
  (not Learner preview or Learner view).
- **One chevron.** Menus that open use the drawn chevron, turned when open. No ▾ ▴ ▸ characters.
- **Make, not create.** “Make a task with AI”, “Make a new version”. “Create” stays only in “Create my
  account”.
- **Confirmations say what goes:** the thing, the consequence, “You can’t undo this.” The button names
  the action.
- **Empty states say how to fill them**, and offer the same ways to start wherever the thing is the
  same (a blank lesson in Classes, standalone lessons and the Resource Hub editor).
- **The logo goes to the app’s start.** Breadcrumbs name real places, after the app’s name, never
  repeating it.
- **The top left is built one way** (`AppMark` in `src/components/TopBar.tsx`, `src/identity.css`): for
  teachers, the icon of the app they are in (28 px, 12 px from the edge), then a small line with the way
  here above this place’s name. The small line is the path (“Classes · B1 Evening”, “My Files”), or “ELT
  Suite” on an app’s start page; its crumbs are links. The icon goes up one step, to the last place in
  the small line (a class lesson to its class, a file to where it was opened from or its app, an app’s
  start to Home), and shows a back arrow and “Back to …” on hover. Files and lessons use the same mark,
  with their title as the name. Home, learners, the public site and sign-in show the ELT Suite mark.
- **The right of the bar is built one way:** start pages and places have Search (Ctrl K), Messages, the apps
  grid and you; inside files and lessons, the same without Search (Ctrl+K still searches). The apps
  grid opens every app as a large tile; it is not there while teaching live. A file’s bar: its Saved state, then its
  own actions, the main one last (Share, Add to a class in your own lesson file, or Teach live in a class lesson).
- **Same height in a row:** 36 px in bars and panels, 30 px when small. Icons are centred in their tiles.
  Spacing comes from 4, 8, 12, 16, 24, 32, 48 and 64 px.
- **Paper settings live with the task.** Gaps and writing space are set in the task, not in a separate
  bar or fold. A task has one instruction, for screen and paper. An older separate paper instruction
  still prints until the teacher removes it (“Use the same on paper”, under the instruction).
  Nothing adds one (`src/lib/paperInstruction.ts`).

## How printed worksheets look

Every printed or PDF worksheet, test, answer key and set of cut-out cards follows this. It is the
house style of `src/lib/worksheetHtml.ts`. The worksheet view in the lesson editor and any new paper
version of a question type must keep to it. Change these rules only when the owner asks.

- **Like a coursebook photocopiable:** calm, generous, precise. Measured in mm and pt, never screen px.
  A4 (or Letter, A5), one column (two in Dense). Nothing is split: a task or card never breaks across pages, and a section
  heading always stays with the task after it.
- **Two typefaces only:** Fraunces (serif) for everything learners read and write, 10.2pt/1.5 (9pt on
  A5); Karla (sans) for labels, headings, numbers in chips, kickers and the footer. Our own font files,
  loaded before the pages are laid out. The clearer-font option swaps both for Atkinson Hyperlegible.
- **Header band** on the first page of each part: a light grey band (#ecebe7), 30mm high, with a white
  Name box, the title in Karla 800 15.5pt, and on the right the class cover graphic fading into the band,
  with the ELT Suite logo (or the organisation's logo) and a kicker (class · level) on a white chip.
- **One accent colour:** the class colour (an organisation has a logo but no colour of its own), used sparingly: exercise
  and question numbers, section headings and their rule, callout bars, the page-number chip, mark boxes,
  QR labels and scissors. Text is ink #262420; secondary text #66615b; hairlines warm greys (#d6d3cd,
  #a9a49d). No other colours, no gradients except the cover fade and the section rule.
- **Sections:** Karla 800, uppercase, letter-spaced, in the accent, with a thin accent rule to the right.
  **Exercises:** a number in the accent, the instruction as the heading, the body indented under it.
- **Question numbering, one style for every question type** (`numberingCss` in `src/lib/themeWorksheet.ts`,
  the end of `src/lessons/themeLayers.css` on screen): task number, then the question number (bold, before
  its gap, sentence or row), then option letters (a, b, c, lighter, in grey). No brackets, no grey cells.
  Numbers run on through matching rows. Nothing is numbered twice: a line with a number of its own (a numbered
  list, a number the teacher typed, a table row that starts with its number) has only that one, however many gaps
  are in it; gaps in a text, a form or a dialogue each have a small number; an example in a numbered line has no 0;
  a part (a, b) with one question has only its letter; a task with one question has no number
  (`src/lib/questionNumbers.ts`, one rule for editor, screen and paper). A question with its options listed
  under it has its number at the start of its sentence. Paper (`src/lib/worksheet.ts`) and screen
  (`TaskRenderer`) decide this the same way.
- **Learner A and Learner B** each have a whole sheet, with the letter once in its heading and footer, never beside a task
  (`headingFor` in `worksheetHtml.ts`). A version with a name of its own has the name after the title. The same in Classes,
  the Paper view and the Resource Hub.
- **Cozy and Dense** (Density, one choice per lesson, in the Paper view and on the Print screen): Dense places
  the same elements closer, in two columns (Exam Prep one); its numbers are `sheetLayout` in `worksheetHtml.ts`.
  Nothing looks different and the numbering is the same.
- **Paper breaks** (right-click a task in the Paper view, Ctrl+Shift+Enter, Ctrl+Enter) start a task in the next
  column or on a new page: `print.breakBefore` on the task, never in its content. In Cozy a column break starts a page.
- **Share-out:** a column that ends early with 30mm or less left shares it between its tasks and headings (8mm a
  gap at most, never inside a task, never the last column). More stays at the bottom. The Paper view does the same.
- **Answer space is drawn, not typed:** gaps are underlines, writing is ruled lines 7.4mm apart, matching
  is two lists with short answer lines (1 A), word boxes are pills, tables have hairline rows.
- **Sound and video** print as a QR code (20mm, rounded white tile) with a small accent label, the title
  in Fraunces and the short link under it. **Cut-out cards:** dashed borders, equal sizes on their own
  sheets, scissors in the accent.
- **Footer:** the class and lesson in Karla 6.8pt on the left, the page number in a solid accent chip on
  the right. The answer key and teacher's notes are numbered apart; cut-outs are not numbered.
- **Communicative activities:** white with outlines, no large shaded areas. One that needs no cutting prints compact in
  the lesson, and the teacher can move it to a worksheet of its own. One that needs cutting always has a worksheet.
  Worksheets carry the header band and come after the lesson, before the answer key. How to play prints only with
  teacher's notes. A printed lesson has one QR code for all its sound and video.
- **Colour prints exactly** (`print-color-adjust: exact`) and pages have no browser margins.

## Lesson styles

A lesson style is only a look: it changes what is in the task card and on paper, never behaviour, controls, words, sounds, scoring or anything outside the card (`test/style-only-looks.mjs` checks this). A class's `lessonStyle` (Young learner, Exam Prep) dresses its lessons the same way in the editor, as a learner and on paper (`src/lessons/themeLayers.css`, `young.tsx`, `examStyle.tsx`; `youngWorksheet.ts`, `examWorksheet.ts`). Both use the class colour; white on it uses `strongAccent()` (`src/lib/lessonStyle.ts`), darkened to at least 4.5:1. Exam Prep keeps the accent for labels, part headings, numbers, box titles, the timer and the chosen answer; text and lines stay ink, reading passages are in Fraunces. Exam Prep never turns on exam mode; a lesson made as an exam has the same foot, timer and Hand in in every style. Task numbers are the same on screen and paper (“Part 2” is task 2). Young learner keeps Atkinson Hyperlegible and Kalam.

## Super admins

The owner (a fixed email) is always a super admin; others are in `superAdmins/{email}` and need a verified
email. `isOwner()` in `firestore.rules` and `useSuper()` in `src/lib/admin.ts` mean "a super admin".

## Teachers join by invitation, and organisations' limits

For now a new teacher account needs an invitation. Either an invitation code (`inviteCodes/{code}`,
`src/lib/codes.ts`), typed in on the sign-in page ("I have an invitation", or the `/?code=` link),
made by a super admin in Super Admin → Invitation codes or by an organisation's admins in Organisation
admin → Invitation codes (`src/pages/admin/InviteCodes.tsx`); a code for an organisation also makes the
teacher one of its teachers. Or an organisation's emailed invitation (`orgInvites`, whose id comes with the
new profile as `invite`). `firestore.rules` (`users` create, `codeUsedNow`) enforces it: the account, one
use of the code and the place in the organisation are one write (`loadProfile` in `src/lib/auth.tsx`).
Without an invitation the new sign-in account is taken back and the sign-in page says why.
A super admin can turn on Open sign-up (Super Admin → Invitation codes; `publicSettings/signup.open`,
`src/lib/signup.ts`, `signUpIsOpen()` in the rules). It is off. When on, anyone can make a teacher account
without a code, sign-in offers “Make an account” and the public main button says “Sign up free”. Before
turning it on, update the Trust pages, which say teacher accounts need an invitation.
`functions/notifications/invitations.js` emails organisation invitations and one-email codes
through Cloud Scheduler every five minutes. `scripts/mail.mjs` is a claimed fallback in the
GitHub notification job; both use `invitation-delivery-logic.js` to avoid duplicate sends.
An invitation's `mailClaimId` stays held if SMTP delivery or the following Firestore
write is uncertain. The worker reports `needsReview`; check the email provider's
delivery record before clearing a held claim. If delivery is confirmed, mark the
invitation `mailed` and clear `mailClaimId`/`mailClaimedAt`; if it was rejected,
clear those claim fields so the scheduler can retry. Do not clear a claim merely
because it is old.

A super admin sets each organisation's limits (`orgs/{id}.limits`: teachers, classes, learners,
callMinutes a month; space is `limitGb`) in its Plan and limits page (`src/pages/admin/OrgLimits.tsx`);
its admins see them there. `orgs/{id}.usage` holds what it uses: classes and learners are counted up in
the same write that adds them (`countOne` in `src/lib/limitError.ts`, `countedIn` in the rules) and
recounted every 15 minutes by `scripts/space.mjs`; call minutes come from Daily in `scripts/video.mjs`,
which also pauses the organisation's class rooms past the limit (`video.paused`); the rules stop new
calls (`callRooms`), new teachers joining and codes being made past the limits.

## Pictures

A picture is added from one window everywhere (`src/editor/Picture.tsx`): My Files, Upload, Make a
picture with AI (`MakePicture.tsx`, teachers only) and Wikimedia Commons (`src/lib/commons.ts`, with a
credit line). Pictures in My Files open over the page (`src/lib/pictures.ts`,
`src/components/FilePictureViewer.tsx`): it is not an app and edits nothing. Lessons use the same viewer
(`PictureViewer.tsx`). Charts and maps are drawn and edited in `src/figures/`, in lessons only. The
Design app was removed in December 2026: a leftover file of a kind that isn't in `KIND_LABEL` shows as a
plain file that can only be deleted.

## AI models

Every text job calls `generate()` in `functions/ai/provider.js`, which takes its model from the table in
`functions/ai/models.js` by the job's name (`JOB_MODEL`). To move a job to another model, change it there,
after a side-by-side test: switch on `ELT_AI_CAPTURE=on` for a short, agreed window (it copies teachers'
AI requests into `aiCaptures`, server only, deleted after 14 days), run `scripts/ai-compare.mjs`, rate the
blind pairs and summarise. Move a job only when the second model is no worse in at least 90% of pairs,
never wrong where the first was right, and faster. A new model needs its prices in `models.js` and
`functions/costs/pricing.js` first. Pictures, speech, transcription and songs use their own models
(`functions/ai/illustration.js`, `functions/speech/`, `functions/songs/`).

Super Admin → AI routing can save a model for each job, but the jobs that make, check, correct and key
tasks (`GATED_ACTIONS` in `models.js`) run on their default until another model's pass is recorded in
`PROVEN_MODELS`, with its date and result. Until then a saved route for them is set aside, with its
thinking level.

Task design principles (`functions/ai/creation-guidance.js`) go to the jobs that make a task. They are
our own words and stand alone: never put a title, author, publisher, link, file ID or reference code
for anything they were drawn from in that file, any prompt or any server code. What the model is never
told, it can't repeat to a teacher. `test/ai/task-quality.test.mjs` checks this. Keep the principles
short: a long checklist made tasks longer and worse.

## Tasks as plain text

A task can be pasted and copied as text: `# Title`, the instruction, an empty line, then the content, with elements in
curly brackets (`{gap: booking / reservation}`). There is no editor for it: pasting makes the real elements in one step
that Undo takes back. `src/lib/plain/` is the form and has no screens or Firebase: `forms*.ts` lists every element with
its everyday name and example, `read.ts` and `write.ts` turn text into content and back, `task.ts` reads whole tasks,
`guide.ts` is what “Use your own AI” copies. What an element can’t say in words is written `kept: <code>` and comes
back from the same lesson (`kept.ts`). `src/editor/plainPaste.ts` pastes in an editor, `src/lessons/plainTasks.ts` in a
lesson. In a document learners can open, right answers are left out of what is pasted. A new editor element needs a
form there too: `test/plain-registry.mjs` checks every Add entry (`--write` updates its fixture) and
`test/plain-text.test.mjs` the rest. The guide never names a source, publisher or product. SuiteScript, the older form,
is only read (`src/lib/oldScript.ts`, `suiteScript*.ts`), and teachers don’t see its name.

## Importing a task

Import (`src/materials/MaterialImport.tsx`, `functions/ai/materials.js`) only ever makes tasks. Every
element a teacher can add by hand can be made by import: `functions/ai/import-types.js` lists the kinds,
`functions/ai/import-elements.js` turns each into editor content, and `functions/test/import-elements.mjs`
checks that every editor element maps to an import kind. Add a new editor element there too.

## Collab document links

The owner chooses the link audience and whether visitors can view, comment, suggest or edit in the Collab document sharing dialog. The link token is
made and checked by `functions/collab/link.js`, never by the browser. The callable grants a visitor
`linkOnly` membership, which the existing Firestore and Realtime Database access rules then use.
Turning the link off or changing its audience or permission rotates the token and removes only link-only visitors;
explicit person shares remain. Organisation admins set the maximum audience with `policy.docLinks`
in Rules; the existing `outside` rule is the fallback. If the effective audience or teacher roster changes,
the organisation trigger rechecks links and revokes access that no longer fits. A link for “anyone”
currently means anyone signed in to ELT Suite; the sharing screen says this plainly.

## GIF search

Chats use GIPHY's Web SDK fetch API and request G-rated GIFs. The super admin adds the public Web
SDK key in the GIF picker; it is stored in `admin/gif.giphyKey` and checked before saving. An old
Tenor key, if present, stays in use until the GIPHY key is added. The picker also accepts a GIF
from the teacher's device when no key is set. Keep GIPHY attribution visible.

## People

People (`/people`, `src/pages/people/`) is one app for colleagues, learners and chats. It took over Messages
and Colleagues: `/messages` and `/colleagues` lead there with everything they were given (`OldPeopleAddress`).
`?c=` is a chat (`&m=` a message in it), `?p=` a person, `?invite` the invitation page, `?show=` colleagues,
learners or groups. The list is on the left, the chat or a home in the middle, the person on the right (from
1180 px; below that a button in the chat's bar opens it, and at 820 px one pane shows at a time). Learners see
the list and the chat only, and it is still called Messages for them. The chat itself is `ChatView` in
`src/pages/MessagesPage.tsx`, shared with the small windows (`ChatDock.tsx`) and Record together. The person's
pane shows only what has a real source; a part with nothing behind it is left out. The Messages and Colleagues
switches in Super Admin and Organisation admin still work: either one keeps People in the app list, and with
Colleagues off its parts are not shown. The Messages button in the top bar opens the short list, as before.

## Collab documents: tabs, outline and page setup

A Collab document's tabs are separate shared texts in the same Y.Doc (`src/collab/tabs.ts`): the first
tab is the existing `default` fragment, others are `tab-<id>`, listed in the `tabList` array. Learners
who can open a document see its tabs. Downloads, Print and the folder export include every tab
(`allTabsJSON`). Version history snapshots the open tab. Page setup (`src/collab/PageSetup.tsx`) keeps
exact margins per side (`layout.margin`, px at 96 per inch) and a page colour (`layout.pageColour`);
`marginsOf` falls back to the old presets. Every control in a toolbar row has one height.

## Collab documents: headers and footers

Headers and footers are rich text in the same Y.Doc (`hf-header`, `hf-footerFirst`, and `hf-<id>:header` for a
section with its own, `headerId`/`footerId` on `docSection`; none means the same as the section before), one set for
every tab. `running.ts` is the plain logic every view and download shares, `runningStore.ts` the shared text,
`RunningHeads.tsx` writing on the page, `RunningPane.tsx` the panel on the right, `runningPaper.ts` paper. A field
(`RunField.ts`) keeps its formatting in `fmt`, because shared text only formats words. Older documents’ plain
`header`, `footer` and settings are read by `legacyRunning` and moved once (`hfRich`), never deleted. Downloads need
`layout.running`: use `layoutOf(doc)`. Print lays out each page itself (`layPages`); text in columns uses the
browser’s page margins instead. Version history keeps them inside its layout.
A table in one has the text’s own table tools and is printed and downloaded through `tableModel.ts`. The settings at the
right (a table’s, a header’s) are one panel, `src/components/SidePanel.tsx`: one frame and size, one open at a time.

## Tables

Lessons and Collab share one table. `src/lib/tableModel.ts` (`resolveTable`) decides widths, colours, lines and
styles once, for the editor, learners, paper, PDF, Word and the Hub; never style a table anywhere else. A table
with none of the newer settings keeps its old look. `src/editor/tableOps.ts` changes tables, `TablePanel.tsx` is the
settings tab, `tableMenu.tsx` the rows of Collab's Table menu and the right-click menu, `TableHandles.tsx` the
handles and borders that drag, `pasteTable.ts` reads tables from other programs. Tests: `test/tables.test.mjs`
and `test/tables-ui.mjs`.

A new document starts at 10.5 pt (`NEW_DOC_PT` in `documentLayout.ts`). Its file (`textSize`) or its block in a
lesson says so, and `firstLayout` writes the size into the document while it is still empty. `LAYOUT_DEFAULT.pt`
stays 12: it is the size of every older document that never had one saved, so never change it or guess that a
document is new because it has no layout. The file's name is in the bar, never on the page, in print or in a
download, unless the teacher adds the Document title field or ticks “The title at the top”. Print and the PDF
use `pageTextCss` (`export.ts`), the same sizes and spacing as the Pages view: change both together.

The pane at the right (`src/components/SettingsPane.tsx`) is the lesson editor's, with the same divider and fold button.
Its tabs are Text (`TextPane.tsx`, which reads the selection through `textLook.ts` and says “Mixed” where it has several
values), the item clicked (`ElementTabs`), a header or footer being written, and Comments. Version history and the
accessibility check stand in it until closed. Viewing and commenting have only the comments; a window of 1100 px or less has
no pane. Folded or open is remembered for each person on the device. Put a new setting in it, not in a bar or a panel of its own.

## PDF files: export and OCR

Download PDF and Print (`src/pdf/pdfExport.ts`) keep the original pages and draw highlights and
drawings as shapes and text boxes as pictures; answer boxes only when the answer key is showing.
OCR (`src/pdf/ocr.ts`) runs tesseract.js in the browser from our own copy in `public/ocr`
(`scripts/ocr-assets.mjs`, at install and build); pages are never sent to a service. Words found are
kept in `sharedDocs/{id}/ocr/p{n}` and give scanned pages a selectable text layer and
invisible text in the download so it can be searched.

## Video rooms and calls are in the Timetable

There is no Rooms app: `/rooms` and its links go to `/timetable`. The side of the Timetable lists the video
rooms (`src/pages/timetable/VideoRooms.tsx`: calls and meetings on now, then each class's room and who is
waiting in it, from `video` on `classes/{id}/presence`), Call a person (`CallPerson.tsx`, `useCalls.ts`) and
the call history (`/timetable?history`, one call `?call=<id>`, `CallHistory.tsx`). A session's card
(`SessionPop.tsx`) has its lesson, groups, who is waiting and Start teaching. Video is offered only when the
session is online and its lesson, if it has one, is an online lesson.

## What runs calls: Daily or our own tool

Daily runs every call unless a super admin turns on our own tool for a kind of call (Super Admin → Apps → What runs calls,
`admin/calls`: `oneToOne`, `together`). `startCallRoom` decides when a call starts, so a call that is on keeps its tool; its
address then is `own:<id>`, not a Daily one. `src/lib/callEngine.ts` is the seam: every screen uses it, and Daily, our own
(`src/lib/ownCall.ts`) and the test stand-in have the same methods and events. Keep a screen from asking which one it is.
Our own calls are for two people in a chat: browser to browser, through Cloudflare's relay (TURN) whenever a learner is in
the call, so neither device learns the other's address. The server (`functions/calls/own-core.js`) says who may be in, gives
each a pass, turns off, removes, counts (`ownCallUse/{month}`, `scripts/own-calls.mjs`) and moves the call to a Daily room
when a third person comes or the relay says no. The browsers find each other through `ownCalls/{id}` in the Realtime
Database; its rules keep each to their own part. The key is two Firebase secrets, `CLOUDFLARE_TURN_KEY_ID` and
`CLOUDFLARE_TURN_KEY_TOKEN`; without them the function is live, the switch says what is missing and Daily carries on
(`functions/calls/preflight.mjs`). Check with `test/own-calls-access.mjs` and `test/own-calls-ui.mjs`: real calls between two
pages through a small relay of our own (`test/relay.mjs`), with the network cut, slow and lossy.
Class calls on our own tool may be chosen (`CLASS_CALLS_PROVEN` in `functions/calls/keys.js`), and none is until a super admin
does. Two journeys in the release checks stand for it: seven whole pages, and a class of 13 (three whole pages and ten who only
send, `test/light-senders.mjs`). If either stops passing, set that line to `false`. Thirteen whole pages need a larger computer
than GitHub's: they run by hand (pr-checks.yml, “calls”). No real class of 13 has been in one yet: try one person, then a small class.
Small classes a super admin chooses by class code (`admin/calls.classes`, up to 15 people) use Cloudflare's SFU
(`src/lib/ownRoom.ts`, `functions/calls/classCall.js`, `sfu.js`; secrets `CLOUDFLARE_SFU_APP_ID`, `CLOUDFLARE_SFU_APP_TOKEN`).
`classes/{id}.video.own` is there while the class uses ours; `video.url` is always its Daily room, which the teacher can move
everyone to, and where the class goes by itself when a recording starts, a sixteenth person comes or the key is missing. A
class changes tool only when nobody is in its rooms. Every step to Cloudflare goes through our function, and no page is ever
told a session or track name. Groups of such a class each have a call of their own. Check with `test/own-rooms-ui.mjs`,
which has up to seven whole pages, a class of 13 and a stand-in for the SFU (`test/sfu.mjs`).
Everybody sees everybody there, so what costs is the small faces, sent to each person. A face is 180 lines: calm (9 pictures
a second) while its owner is quiet, smooth while they speak. The teacher is at most 360 lines, and only a face somebody made
larger is 720. A larger size is made only while a page asks for it. Faces that are folded away, scrolled out of sight or in
a hidden tab aren't sent; voices always are, and a silent microphone sends almost nothing (`askFor`, `classSizes`,
`quietWhenSilent` in `src/lib/ownCallPlan.ts`). `test/calls-data.mjs` measures the data; it isn't run at a release.

## Public holidays

The Calendar offers each country's public holidays as days without lessons (`src/pages/timetable/PublicHolidays.tsx`) and
shows their names on its days. It never ticks or cancels one by itself. The dates are our own files in `public/holidays`, made by
`scripts/public-holidays.mjs` from the package date-holidays (CC BY-SA 4.0; credited in `LICENSE.txt` beside them and on Services
we use). Nobody's browser gets the package and no service is asked. Correct a date in the tables at the top of the script, never
in a file, and run it again when the years run out. The country, its region and the switch are `users/{uid}.publicHolidays`; what
is added is an ordinary day without lessons (`users/{uid}/holidays`). `src/lib/publicHolidays.ts` knows nothing about one teacher
except its hook, so a school's list can use it.

## Recording an online lesson

Off until a super admin turns it on (Super Admin → Apps, `admin/recording.on`; `solo` for teachers with no
organisation) and the organisation's admins do too (Rules, `policy.recordLessons`). The browser never
starts a recording: it asks the `lessonRecording` function (`functions/learning/recording-core.js`), which
checks the switches, the teacher and that an online lesson is being taught, puts up
`classes/{id}/live/recording` (what shows everyone the notice; no browser can write it) and starts Daily in
the class's main room, never a group room. The records are `lessonRecordings/{id}`: from a browser only
`shared` can change. `scripts/video.mjs` stops recordings whose lesson ended, deletes each file and record
after `RECORDING_DAYS` (`functions/learning/recording-days.js`) and counts recorded minutes in the
organisation's call minutes. Daily's key must be a Firebase secret (`DAILY_API_KEY`) for the function;
without it recording says it isn't set up. `src/components/LessonRecording.tsx` has the button and the
notice, `Recordings.tsx` the lists. Check with `test/lesson-recording.mjs`.

## A live lesson: Follow me, and its end

Follow me is on when a lesson starts, and stays as the teacher last had it in that class (`follow` on
`live/state`, `startsFollowing` in `src/lib/live.ts`). Join opens the task the teacher is on (`joinTo`). The end
of a lesson takes in everything learners have answered (`functions/learning/taken-in.js`, from
`reportEndedLesson`, and from each learner's page for their last words): `takenIn` on the answer, with what the
teacher has in `handedIn`. It is never `checked` and uses up no try, so a learner can finish and hand in
afterwards. A task counts as done by one rule, `unitDone` in `src/lib/lessonWork.ts`, on every screen and in the
recap. Exams, self-practice, games and surveys are left alone.

## Search everything

Ctrl+K (⌘K) or Search in the top bar (`src/search/`). `sources.ts` gathers what the person can see:
files and the words in Collab documents (`sharedDocs/{id}/index/text`, written as the document is
edited, with `searchAt` on the file) and scanned PDFs (`ocr`), recordings' and videos' scripts (also
`mediaScripts` kept with a class, and the captions in video projects), chats and their
messages, classes, topics, lessons, learners (also by email or “student”), colleagues, the Resource Hub, apps, each setting (opening
its part of Settings) and, for those who run them, Super Admin and Organisation admin pages and their teachers. Words in an
entry's `keys` find it without being shown. Message
and document words are cached in the browser (IndexedDB, `kv.ts`) and topped up with only what is new.
`engine.ts` ranks: every word must match, names above text, accents and case ignored.

## Recordings keep their tracks

Saving in the Recording editor also keeps each raw sound the clips use (its own media, saved once)
and the project (`project` on the media manifest), via `src/media/trackStore.ts`. Opening it again
rebuilds every track, lined up past the MP3 lead-in. Older recordings open as one mixed track.

## Media Editor, video mode

Recordings and videos share one bar, transport and timeline (`src/media/EditorBar.tsx`, `Timeline.tsx`): change them
there, for both. Save keeps the project (`users/{uid}/videoProjects`). Finish (`src/video/FinishWindow.tsx`,
`makeVideo.ts`) makes one file in My Files, a download, or both, with the captions as its script; `videoProject` on
the file leads back to its project. The browser records the MP4 when it can; if not, `convertVideo`
(`functions/video/convert.js`) makes it on our servers and deletes its copies within a day. If that fails the
teacher gets a WebM. A recording shows no video controls.

The mix is kept up to date in a worker (`src/lib/liveMix.ts`, `src/media/useLiveMix.ts`): only the part an edit
changes is added up again, and it matches `mixdown` in `mix.ts`. The count of three, the microphone check and the
script to read are shared parts (`src/media/TakeCheck.tsx`), as is the effects list (`EffectMenu.tsx`).

## Listening tools for recordings

`src/lib/listening.ts` (markers, gaps to repeat, shorter pauses, the slower copy), `loudness.ts`, `stretch.ts`
and `soundFiles.ts` do the work in the browser; `src/media/ListeningTools.tsx` is the panel, the marker card and
Download. Markers stay in the project. Pause points also go on the sound's record (`pauses`, fifty at most) and
travel with every copy. Only the player in a task stops at them (`pauses` on `MediaPlayer`,
`src/media/PausePoints.tsx`); the page a printed QR code opens plays straight through. A line a learner writes
there is in the task's `responses` as `pause_{media}_{point}`, never marked. Music that dips under speech is
`speechDips` and `dipGains` in `src/lib/mix.ts`, for recordings and videos.

## Record together

`src/pages/StudioSession.tsx`, `src/lib/studio.ts`: a WebRTC call (microphone and camera) between the
colleagues invited, with the session's own chat (`studios/{id}.chatId`). Each person records their
own microphone on their own device at full quality; the levels (`studios/{id}/live/{uid}`) let
everyone watch the tracks grow. Everyone can open all the tracks afterwards. A recording stops at
`admin/studio.maxMinutes` (20 unless a super admin changes it in Sounds for everyone).

## Flashcards

A set is one list (`src/flash/CardList.tsx`); everything else about a card is in the pane on the right
(`CardPane.tsx`), which is the lesson editor's pane (`src/components/SidePane.tsx`: any file that needs
settings on the right uses it). Practise (`Session.tsx`) mixes the question types and saves through
`study.ts`, `scoring.ts` and `evidence.ts`; Show in class is `ClassWall.tsx`. Suggested pronunciation and
word class come from our own files in `public/words` (`scripts/word-notes.mjs`), so nothing is sent out.
A suggestion never replaces what the teacher typed.

## Resource Hub publishing

The Resource Hub has no editor of its own. A super admin makes the lesson in My Files (the same
lesson editor as Classes), then links it in Resource Hub → Publishing (`ResourceHubAdminPage.tsx`).
The link record is `resourceHubDrafts/{id}` with `sourceFile`, and keeps every Hub detail, with
`description` and `leadIn`. Publish copies the lesson (`hubLessonLink.ts`): each task becomes a learner
section and its Notes a teacher section; pictures travel inside the copy. `sourceHash` shows when the
lesson has changed since. Drafts without `sourceFile` came from the old Hub editor and can be deleted.
A task's versions (Learner A, Learner B) stay one set in the copy, with the notes after the set.
A worksheet waiting for its pictures is in `resource-hub/redo`; `resource-hub/pictures/README.md` says how pictures get in
(`scripts/hub-put-pictures.mjs`). Never list a file in `publish.json` before its pictures are in.
Load a prepared lesson (Publishing) reads a `.json` file (`preparedLesson.ts`, files in
`resource-hub/prepared/`): it makes the lesson in the super admin's My Files, with its tasks, versions and
notes, and a draft linked to it with the Hub details. It never publishes.
A release publishes finished prepared files by itself: add the file's name to `resource-hub/publish.json`.
The last step of `deploy.yml` (`scripts/hub-publish.mjs`) loads and publishes each one as the owner, with the
app's own code (`scripts/hub-publish/`, with firebase-admin in place of `firebase/firestore`). Each file is one
write, with its record in `resourceHubReleases/{file name}` (server only), so running again does nothing. It
never deletes. A changed file becomes a new edition only if nobody has edited the lesson, its details or the
edition by hand; anything the owner loaded, edited or took out is left alone, and the log says so. Don't rename
a listed file. `node scripts/hub-publish.mjs` checks the files on a computer; `test/hub-publish.mjs` runs it
against the emulator. Before listing a file, look at its page and its printed sheet.

A card's picture starts at the first picture or board on the printed page: `pageStart` (`pageStart.ts`) measures it when the
page is drawn and it is kept with the saved picture (`start` in `resourceHubPreviews`). Hub cards and a new teacher's first
Home (`src/pages/FirstHome.tsx`, shown only while they have no class) both draw it with `HubPagePic`. After a new kind of
activity, look at its card.

## Resource Hub insights

`recordResourceHubMetric` counts opens, PDFs, Class copies, saves, live teaching and AI adaptations,
in total, by day and by organisation; `recordResourceHubSearch` keeps search words (no names) and
searches with no results. PDFs, Class copies and live teaching also add to `resourceHubUsage/{activityId}`
(daily totals only, readable by teachers), which ranks “Most used this month” on the Hub's home; the
super admin's Pick of the week is `resourceHubSettings/pick`, set in Publishing. The super admin dashboard (`ResourceActivityMetrics.tsx`) downloads the
full report, the figures by day and the searches as CSV.

## Trust and privacy pages

`src/public/Trust.tsx` holds the public trust pages (`/trust`, privacy, learners’ privacy, terms,
acceptable use, cookies and storage, accessibility, security, services we use, and for schools). Each
starts with “The short version”. Keep them true to the code: when you add an outside service, a kind
of browser storage, a retention period or an AI provider, update the matching page and `TRUST_UPDATED`.
Pages marked `review` are still being checked with legal advice; never invent company details.
