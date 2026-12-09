# December wishes implementation

This release implements the design-only handover merged in PR #408. The release candidate starts from the production commit `a3621439897dca802eed05b8e878d1c46f244bd1` and includes main's design merge `5a0ee7786bd2d4718063f55bdbb7febb62389f3e`.

## Status

Implementation candidate under verification. This file is a coverage record, not a claim that the release has deployed. The release PR and deployment run provide the final checks and production status.

## Decisions

- Use the recommended Open floor header. Uncontrolled Practice and Outside the Gap share its geometry and use their own collection names.
- Preserve saved circle boards; new boards can use Ring.
- Present Order and rank as one gallery entry with a real right-order/group-ranking setting. Preserve both native activity kinds for existing lessons and source text.
- Use one shared editor shell and SuiteScript menu for Classes, standalone Lessons and Hub authoring.
- Keep image geometry in validated placement records. Do not claim the proposed `@page` syntax exists.
- Measure A4 with the same paginated document that produces PDFs. Report incomplete assets and page overflow; never remove learning content or shrink text automatically.
- Store a generated picture's brief in its private teacher key after replacing the placeholder.

## Architectural boards

| Board | Implementation |
| --- | --- |
| 02: SuiteScript | Valid-parse autosave, recovery, history, source navigation and reviewed AI syntax suggestions |
| 03: Shared editor | LessonEditorShell, settings tabs, pane ordering/resizing, at-rest rendering and picture-in-picture with window fallback |
| 04: Board games | Ring and existing layouts, reserved avatar slots, special-square icons, refined arrows/die and matching print geometry |
| 05: Collection header | 30 mm bands, six level colours, Open floor artwork and grey mono headers |
| 06: A4 fit | Real page measurements, component IDs, image placement, revisions and teacher-only asset briefs |

## Numbered coverage

| Row | Request | Implementation area | Status |
| --- | --- | --- | --- |
| 1 | Ranking: learner agreement circles | Activities and board games | Implementation candidate |
| 2 | Ranking: printed worksheet | Activities and board games | Implementation candidate |
| 3 | Activity gallery: Ranking and Strip Story | Activities and board games | Implementation candidate |
| 4 | All communicative activities: teacher progress panel | Activities and board games | Implementation candidate |
| 5 | Guess my answers: preview buttons | Activities and board games | Implementation candidate |
| 6 | Guess my answers: printed chart | Activities and board games | Implementation candidate |
| 7 | Board game: learner counters | Activities and board games | Implementation candidate |
| 8 | Survey: printed worksheet | Activities and board games | Implementation candidate |
| 9 | Bingo: learner grid | Activities and board games | Implementation candidate |
| 10 | Bingo: teacher caller view | Activities and board games | Implementation candidate |
| 11 | Bingo: media-enabled cells | Activities and board games | Implementation candidate |
| 12 | Find someone who: learner view | Activities and board games | Implementation candidate |
| 13 | Find someone who: printed worksheet | Activities and board games | Implementation candidate |
| 14 | Cue cards: teacher editor | Activities and board games | Implementation candidate |
| 15 | Pelmanism: learner layout option | Activities and board games | Implementation candidate |
| 16 | Spot the difference: learner picture | Activities and board games | Implementation candidate |
| 17 | New: Language maze | Activities and board games | Implementation candidate |
| 18 | New: Logic grid | Activities and board games | Implementation candidate |
| 19 | New: Real-world form completion | Activities and board games | Implementation candidate |
| 20 | Resource Hub editor: tabs | Shared editors | Implementation candidate |
| 21 | Resource Hub activity detail: preview | Resource Hub | Implementation candidate |
| 22 | Resource Hub Discover | Resource Hub | Implementation candidate |
| 23 | Resource Hub editor: paper-to-task ratio | Shared editors | Implementation candidate |
| 24 | Resource Hub: Adapt with AI | Resource Hub | Implementation candidate |
| 25 | Resource Hub: remove Teach View | Resource Hub | Implementation candidate |
| 26 | Add a PDF | Dialogs and supporting screens | Implementation candidate |
| 27 | Add a person | Dialogs and supporting screens | Implementation candidate |
| 28 | Add a task | Dialogs and supporting screens | Implementation candidate |
| 29 | Add to the task | Shared insertion gallery | Implementation candidate |
| 30 | Announcement | Dialogs and supporting screens | Implementation candidate |
| 31 | Choose a classmate | Activities and board games | Implementation candidate |
| 32 | Class settings | Dialogs and supporting screens | Implementation candidate |
| 33 | Copy SuiteScript confirmation | Copy feedback | Implementation candidate |
| 34 | Copy to the organisation library | Dialogs and supporting screens | Implementation candidate |
| 35 | Differentiate activity | Dialogs and supporting screens | Implementation candidate |
| 36 | Edit map | Dialogs and supporting screens | Implementation candidate |
| 37 | Edit with AI | Dialogs and supporting screens | Implementation candidate |
| 38 | Fill in the answer key | Dialogs and supporting screens | Implementation candidate |
| 39 | Find and replace | Dialogs and supporting screens | Implementation candidate |
| 40 | Forward | Dialogs and supporting screens | Implementation candidate |
| 41 | From the resources library | Dialogs and supporting screens | Implementation candidate |
| 42 | How your learners are doing | Dialogs and supporting screens | Implementation candidate |
| 43 | Import a task from existing materials | Dialogs and supporting screens | Implementation candidate |
| 44 | Join a live standalone lesson | Dialogs and supporting screens | Implementation candidate |
| 45 | Lesson recap | Dialogs and supporting screens | Implementation candidate |
| 46 | Link a lesson | Dialogs and supporting screens | Implementation candidate |
| 47 | Make my own copy | Dialogs and supporting screens | Implementation candidate |
| 48 | Message element copy destination | Dialogs and supporting screens | Implementation candidate |
| 49 | Move resource files | Dialogs and supporting screens | Implementation candidate |
| 50 | New class | Dialogs and supporting screens | Implementation candidate |
| 51 | Page setup | Dialogs and supporting screens | Implementation candidate |
| 52 | Record together | Dialogs and supporting screens | Implementation candidate |
| 53 | Recordings creation menu | Dialogs and supporting screens | Implementation candidate |
| 54 | Share material | Dialogs and supporting screens | Implementation candidate |
| 55 | Suggest next activity | Dialogs and supporting screens | Implementation candidate |

## Verification

- A4 model tests cover placement round trips, immutable revisions, private asset briefs, invalid geometry and original image presets.
- A4 browser tests measure actual millimetres, overflow, stable component IDs, collection headers in colour and mono, and separate teacher pages.
- Activity tests cover server-checked maze/logic/form responses, private keys, import, print and SuiteScript; browser checks exercise the new activities and shared progress.
- Existing SuiteScript tests retain checks for private keys, authorised references, sibling learner versions, stale writes and atomic application.
- AI repair and reviewed-answer tests verify the bounded, authorised suggestion/apply paths. The existing task-tools emulator journey checks undo, idempotence and concurrent edits.
- Full build, smoke/accessibility and repository CI remain required before production merge.
