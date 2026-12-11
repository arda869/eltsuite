# Flashcards: a study of Quizlet (tracker 3.01)

Written 11 December 2026 for the new flashcards design (3.02). It goes screen by screen through how
Quizlet works, says what ELT Suite has today, and what we take (functions, look and feel) and what we
do our own way.

**Limits of this study.** Quizlet’s site can’t be reached from the cloud environment this was written
in, so there are no screenshots. The notes come from Quizlet’s public product pages and help centre as
known in 2026, and from board 19 (`docs/design/2026-12-wishes-v2/boards/19-flashcards.html`). Before
3.02 is approved, Arda can add screenshots of the set page, Learn and Match to the `shots/` folder
next to this file.

## 1. The set page

| Quizlet | ELT Suite today | What we do |
| :- | :- | :- |
| Title, the person who made it, number of terms. The study modes as large buttons across the top. A big flashcard you can flip right on the page, with arrows. Then the list of every term and definition, each with a star and a speaker. | `FlashSet.tsx`: the cards as a table, with fields the teacher defines (text, rich text, IPA, picture, sound, tags) and a card style. The modes open from `Hero.tsx`. | **Take:** modes first, then one card to flip on the page, then the list. **Our way:** our cards carry more than term and definition (IPA, a picture, a sound, an example). The list stays editable in place for the owner, as now. |
| “Your progress”: terms not studied, still learning, mastered. | A known and still-learning count per set, kept on the device and with the set (`study.ts`). | **Take:** the three-part progress bar on the set page. |
| Share, copy, add to a folder or a class. | Share as a file; give the set to a class (`deckProgress`, commit c9670633). | **Our way:** giving a set to a class is how teachers share it. It goes with a due date and the ways to study. |

## 2. Flashcards

| Quizlet | ELT Suite today | What we do |
| :- | :- | :- |
| One card at a time. Click or press space to flip. Swipe or arrow keys. “Track progress” sorts cards into know and still learning, then repeats the ones you don’t know. Shuffle, star, audio, which side shows first. | `Modes.tsx` Flashcards: flip, sort into know and still learning, which side first, starred only, accent and audio. | **Take:** keyboard shortcuts shown once, and the “round” summary at the end (how many you knew). **Our way:** the card keeps its style (classic, index card, polaroid…), so it feels like a real card. |

## 3. Learn

| Quizlet | ELT Suite today | What we do |
| :- | :- | :- |
| Adaptive rounds of about seven cards. A card starts as multiple choice; once right it comes back as a written question. Wrong answers come back sooner. A progress bar of rounds, then a summary. Options: question types, which side to answer with, “I was right” override. | Learn: short rounds, choose first, then write (`study.ts`, five boxes). | **Take:** the round progress bar and the “I was right” override for close answers (we already mark “close”). **Our way:** a typo that is close counts as close, not wrong, and we say why (missing letter, accent). |

## 4. Test

| Quizlet | ELT Suite today | What we do |
| :- | :- | :- |
| A generated test: choose the number of questions and the types (written, multiple choice, true or false, matching). Results with a score and every answer to review. | Test with chosen question types (`makeTest`). | **Take:** the review list after the score, grouped by right and wrong. **Our way:** a teacher can turn the same test into a quick quiz in a lesson. |

## 5. Match

| Quizlet | ELT Suite today | What we do |
| :- | :- | :- |
| Tiles of terms and definitions scattered on a grid. Drag or click two that go together; they vanish. A timer, a best time, and a penalty for a wrong pair. | Match against the clock. | **Take:** the best time to beat, and a short shake for a wrong pair. **Our way:** no leaderboard against other learners (board 19, Privacy). Your own best time only. |

## 6. Write and Spell

| Quizlet | ELT Suite today | What we do |
| :- | :- | :- |
| Write: type the answer to each prompt. Spell: hear the word and type it, letter feedback. (Quizlet folded these into Learn and Test for many users.) | Learn ends with writing; Spell: listen and write, with an accent choice. | **Our way:** keep Spell as its own mode. It matters for English, where sound and spelling differ. |

## 7. Review and spaced repetition

| Quizlet | ELT Suite today | What we do |
| :- | :- | :- |
| Spaced repetition and reminders sit behind the paid plan. | Review: the cards due today, in five boxes. | **Our way:** free for everyone. A due count on the set page (“6 cards to review today”). |

## 8. Classes and progress

| Quizlet | ELT Suite today | What we do |
| :- | :- | :- |
| Teachers add sets to a class. A class progress view shows who studied, with a per-learner score in some modes, and Quizlet Live for the room. | A class item for a set, with the ways to study and who it is for. Progress per learner with the class. | **Take:** the teacher’s table (3.05): last opened, cards known, modes used, hardest words. **Our way:** the hardest words become a quiz or a warm-up in the next lesson in one step. Flashcards race in Teach live stays our own. |

## 9. Making a set

| Quizlet | ELT Suite today | What we do |
| :- | :- | :- |
| Type terms and definitions, import pasted text with chosen separators, auto-suggested definitions and pictures, scan a document. | Table entry, paste rows, import and print (`ImportPrint.tsx`), AI fill. | **Take:** the separator choice preview when pasting. **Our way:** pictures from Wikimedia Commons with a credit line, sounds and IPA made for each card. |

## 10. Look and feel to take

- One calm page per mode, with only the card and the answer in the middle. Settings live behind one button.
- Large, friendly type on the card; progress shown as a thin bar, never as a score in red.
- Immediate feedback: green for right, a short note for close, the right answer for wrong.
- Keyboard first on a computer (space, arrows, 1–4 for choices); swipe on a phone.

## 11. What we do not take

- Ads, upsell screens and locked modes.
- Leaderboards and streak pressure for learners.
- A public library of other people’s sets. Ours is the Resource Hub, made by ELT Suite.

## 12. Missing functions to add as rows (3.04)

Each becomes its own row in the tracker after the design is approved.

1. Round summary at the end of Flashcards and Learn.
2. “I was right” override in Learn and Write.
3. Review list after a Test, grouped by right and wrong.
4. Best time in Match.
5. Due-today count on the set page.
6. Separator preview when pasting rows.
7. Keyboard shortcut sheet (press ?).
