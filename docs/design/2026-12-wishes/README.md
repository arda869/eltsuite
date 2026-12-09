# ELT Suite design work, December 2026

> **Superseded.** This first round is replaced by [the second round](../2026-12-wishes-v2/README.md). Where the two disagree, follow v2.

Design deliverables for the outstanding wishes (the "Wishes from Claude" brief of 8 December 2026). **Designs only**: no production code changes. Codex implements afterwards. Every image in `previews/` is a **proposed design** unless it says otherwise.

## Index

| Board | What it covers | Main previews |
|---|---|---|
| [02 SuiteScript](boards/02-suitescript.html) | Chromeless SuiteScript window (only pop out and close), autosave, error window with Fix with AI, code-editor parity (icons, palette, keyboard), pop-out SuiteScript editor, live answers pop-out in the ELT Suite theme | `ss-window`, `ss-error`, `ss-fix`, `ss-popout`, `live-popout`, `ss-icons`, `ss-palette` |
| [03 Shared editor](boards/03-shared-editor.html) | One lesson editor for Classes, standalone lessons and Resource Hub: anatomy, three contexts at the same viewport, states, narrow widths, the only differences | `editor-anatomy`, `editor-three-contexts`, `editor-states`, `editor-narrow` |
| [04 Board games](boards/04-board-games.html) | Regular, circular, and snakes and ladders × online, A4 colour, A4 black and white (nine previews); row 7 counters | `board-{regular,circular,snakes}-{online,color,bw}` |
| [05 Collection header](boards/05-collection-header.html) | Uncontrolled Practice header: today, three concepts, six levels in colour and black and white, online / A4 colour / A4 black and white, spec | `header-today`, `header-concepts`, `header-levels`, `header-online`, `header-a4-colour`, `header-a4-bw` |
| [06 A4 fit](boards/06-a4-fit.html) | A4 page-fit check inside SuiteScript, image placement in mm, readability and revisions, AI asset placeholder states | `a4-fit-overview`, `a4-image-placement`, `a4-revisions`, `a4-placeholders` |
| [07 Rows 1–19](boards/07-rows-01-19-activities.html) | Communicative activities | `row-01` … `row-19` |
| [08 Rows 20–25](boards/08-rows-20-25-resource-hub.html) | Resource Hub | `row-20` … `row-25` |
| [09 Rows 26–55](boards/09-rows-26-55-dialogs.html) | Windows, dialogs and flows (four shared patterns) | `row-26` … `row-55` |
| [mapping.md](mapping.md) | All 55 rows: request, Before links, After, interaction, dependency | |

Boards are plain HTML and CSS (`assets/`), so they are the editable design source: change a board and run `python3 docs/design/2026-12-wishes/render.py` (Python Playwright and Chrome) to refresh `previews/`. Fonts come from `public/fonts`.

## Reconciliation with what exists

- **Lesson editors.** `LessonEditor` (Classes), `LessonFile` (standalone) and `HubLessonEditor` already share a layout (outline, task card with Activity type, title, instruction and toolbar, Notes, settings folds) but have separate markup. Board 03 makes them one component; only breadcrumbs, context actions and permissions differ.
- **SuiteScript.** Three modes exist: field editor (`SuiteScriptSourceEditor`) and whole-task editor in place, and "Edit lesson as SuiteScript" (`SuiteScriptStructureEditor`, `.sss-overlay`) with an ELT Suite header, a version-scope step and a Cancel / Apply footer. Board 02 removes the header and footer, folds the scope step into the tab strip, and applies every valid change at once.
- **Live answers pop-out** exists (`useLivePopout`, `LivePanel`) with a `WinHead`. Board 02 keeps the content and removes the header, leaving dock and close.
- **Board games** already have six styles (`snake`, `spiral`, `ladders`, `track`, `circles`, `border`), fixed jumps (`boardJumps`), specials (start, finish, back n, miss, again), a centre question, a die or coin, hopping pawns and a print that turns the board landscape. Board 04 keeps all of it; regular builds on `border`, circular proposes a `ring` layout to replace `circles` (saved `circles` boards keep working), snakes and ladders refines `ladders`.
- **Worksheet header** is the band in `worksheetHtml.ts` (30 mm, #ecebe7, Name box, Karla title, cover with 28% fade, brand chip). Collections already have identity (cover, optional page header image, screen and paper colours) in `ResourceHubAdminPage`. Uncontrolled Practice is not yet a collection in `catalog.ts`.
- **AI asset placeholders** exist (`@make`, `MediaBrief.tsx`): placeholder chip, brief form, cost, Generate, Upload instead, Try again, Use this. Board 06 adds the placeholder at real size on the A4 page, version and teachers-only chips, Replace in place and a failure state.
- **A4 layout engine** is not built. Board 06 designs the UI against the contract in the architecture brief, with illustrative data.
- **Website copy** is unchanged, as instructed. New labels appear only for new controls and states.

## Shared components (implement once)

- **Window**: `WinHead` (icon, kicker, serif 21px title, 36px square close) and a footer with actions bottom right. Rows 26–55 use it throughout.
- **Library window** (pattern A): sources left, content right, options in the footer; drop or paste anywhere. Rows 26, 28, 41.
- **Destination picker** (pattern B): search, recent, breadcrumb tree, plain summary before the button. Rows 34, 40, 46–49, 54.
- **AI action window** (pattern C): instruction and quick changes, before/after with additions marked, credits, Apply; Minimise keeps it running. Rows 35, 37, 38, 42, 43, 45, 55.
- **Fixed-height steps** (pattern D): height of the tallest step; content scrolls inside. Rows 29, 32, 50, 51.
- **Activity progress panel** (row 4): counts, then real answers; correctness only where there is a key.
- **Pop-out** (board 02): Document Picture-in-Picture, only bring back and close; SuiteScript dark or ELT Suite light.
- **Toast** (row 33): green, bottom centre, 2.5 s, `role="status"`.
- **Icons**: one 24px line family, 1.7 stroke (`assets/icons.js`), with a tooltip and shortcut on every icon button.

## Handover for Codex

Work in this order; each step is shippable on its own.

1. **Shared lesson editor** (board 03). One `LessonEditorShell` used by Classes, standalone and Hub, with context props for breadcrumbs, actions, permissions and the last settings group; settings folds become tabs (rows 20, 23); click-out ends inline editing and shows answers (Small fixes).
   *Accept:* the same action looks and behaves the same in all three; a fix in the shell appears in all three; Hub keeps Save draft, Send for review and Readiness; nothing shifts right in the Hub.
2. **SuiteScript window** (board 02). Remove `.sss-head` and `.sss-actions`; tab strip with fields or lesson, the A/B sets menu, tools, pop out and close; autosave on every valid parse; error window after 1.5 s of not parsing, or on close; Fix with AI shows a diff and changes nothing until "Use the fix"; Document Picture-in-Picture pop-out with fallback; keyboard map and palette as listed.
   *Accept:* no Cancel, Apply or discard dialog; closing with problems keeps the last working version; undo survives close and reopen; icons from the one family.
3. **Live answers pop-out** (board 02). Remove `WinHead` from the pop-out; dock and close only.
   *Accept:* the content matches the docked pane; never part of the shared tab.
4. **Board games** (board 04, row 7). Square face (number, words at the foot, counter slot); specials in the deep accent with icons; arrows on joins for `border`; new `ring` layout; refined ladders and snakes; ivory die with accent pips; profile-picture counters in the slot.
   *Accept:* screen and print use the same `boardLayout`, `boardSpots` and `boardJumps`; words never covered; black and white prints white fills with ink outlines.
5. **Header** (board 05). Collection option on the band: collection name above the title, collection graphic, level badge on the chip; six level colours; black and white keeps the header in greys for **every** header type (replace the white band and black rule in `MONO_CSS`); Hub preview and Hub PDFs use the same 30 mm band (replace the 25 mm `headerImage` drawing in `ResourceRichPdf`).
   *Accept:* the band is exactly 30 mm in every case; the level is always in text; artwork stays a proposal until approved.
6. **A4 fit** (board 06). After the renderer, measurement and validation exist: an A4 fit tab with pages per version and the key, warnings with component IDs, allowed corrections, the placement inspector in mm, revisions; placeholder states added to `MediaBrief`.
   *Accept:* the measured renderer is the only source of fit; text never below 10.2 pt; learning content never removed to fit.
7. **Rows 1–55** as listed in [mapping.md](mapping.md), using the shared components above.

**Data and contract dependencies:** an activity results projection for the progress panel (row 4); Bingo items with activity blocks (row 11); a memory layout setting (row 15); picture-relative marks for Spot (row 16); three new kinds (rows 17–19) with import kinds (`functions/ai/import-types.js`); class and lesson context in the adapt job (row 24); the A4 contract (page and component geometry, warnings, corrections, export status).

## Unresolved decisions

- **Header artwork**: three concepts; "Open floor" recommended. Needs your approval before implementation.
- **Circular board**: replace `circles` with `ring`, or keep both?
- **SuiteScript button in the editor bar**: proposed as its own menu (today it's inside More).
- **Order and rank** (row 3): name of the merged gallery entry.
- **Uncontrolled Practice and Outside the Gap**: neither is in `catalog.ts` yet. The header spec assumes Uncontrolled Practice becomes a collection. Should Outside the Gap use the same header with its own name?
- **Blocked**: none. The A4 numbers are illustrative until the renderer exists.
