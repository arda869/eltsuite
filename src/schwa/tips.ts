// The sixteen moments when Schwa speaks first. Each is one line about ELT Suite, never about the teacher, and
// shows where the thing is. What makes each one is counted in count.ts; when it may be said is in limits.ts.

export type Kind = 'stuck' | 'way' | 'new';
export type TipId = 'several' | 'whole-lesson' | 'word-list' | 'all-learners' | 'every-week' | 'drag-task' | 'gap-words' | 'ask' | 'copy-look' | 'as-learner' | 'viewing' | 'pdf' | 'lesson-cards' | 'cards-class' | 'dense' | 'recap';
/** where: the page it belongs to. 'same' as where it was noticed (leaving drops it), 'any', or the `class` it is about. */
export type Tip = { kind: Kind; say: string; show: string[]; where?: 'any' | 'class' };

export const TIPS: Record<TipId, Tip> = {
  several: { kind: 'way', say: 'You can move several files at once.', show: ['pick:one | Click one file.', 'pick:more | Hold Ctrl and click another.', 'pick:drag | Drag the files to a folder.'] },
  'whole-lesson': { kind: 'way', say: 'You can copy the whole lesson.', show: ['@lesson', 'menu:File', 'item:Copy to another class…'] },
  'word-list': { kind: 'way', say: 'You can paste a whole list.', show: ['@cards', 'menu:File', 'item:Import cards…'] },
  'all-learners': { kind: 'way', say: 'You can add all your learners together.', show: ['@class', 'button:Learners*', 'button:Add learners', 'names:'] },
  'every-week': { kind: 'way', say: 'This session can repeat every week.', show: ['@calendar', 'session:', 'button:Edit', 'button:Repeat', 'option:Every week on*|Every week | Choose Every week.'] },
  'drag-task': { kind: 'way', say: 'You can drag a task to its place.', show: ['task: | Drag this task up or down.'] },
  'gap-words': { kind: 'way', say: 'A gap can fill the word box for you.', show: ['gap: | Click a gap.', 'button:Word box'] },
  ask: { kind: 'stuck', say: 'Tell me what you need to find.', show: [], where: 'any' },
  'copy-look': { kind: 'stuck', say: 'You can copy formatting to other text.', show: ['menu:Format', 'item:Copy text formatting'] },
  'as-learner': { kind: 'stuck', say: 'You’re seeing this lesson as a learner.', show: ['button:As a learner | Press here to go back to editing.'] },
  viewing: { kind: 'stuck', say: 'This document is set to Viewing.', show: ['css:.cd-mode button | Open this.', 'option:Editing'] },
  pdf: { kind: 'stuck', say: 'This lesson makes a PDF to send.', show: ['@lesson', 'menu:File', 'item:Print', 'item:Worksheet…'] },
  'lesson-cards': { kind: 'new', say: 'This lesson’s words can become flashcards.', show: ['@lesson', 'menu:Language', 'item:Make flashcards from this lesson…'], where: 'any' },
  'cards-class': { kind: 'new', say: 'These cards can fill the class screen.', show: ['button:Show in class'] },
  dense: { kind: 'new', say: 'Dense fits more on each page.', show: ['@lesson', 'menu:File', 'item:Print', 'item:Worksheet…', 'button:Dense'] },
  recap: { kind: 'new', say: 'You can send each learner a recap.', show: ['@class', 'button:Lessons*', 'lesson:More', 'item:Lesson recap…'], where: 'class' },
};
export const TIP_IDS = Object.keys(TIPS) as TipId[];
/** Looking stuck comes first, then a quicker way, then something new. */
export const ORDER: Kind[] = ['stuck', 'way', 'new'];
