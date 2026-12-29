// Where typos are fixed. A teacher often writes a wrong word on purpose, and a learner's answer is their own work, so
// this says where the fixer works, where it never does, and where only the few typos it always knew are put right.
//
// 'on'    the fixer: what teachers write, and what anyone writes in a message
// 'off'   nothing is changed: the word may be wrong on purpose
// 'as was' the old short list, with the class's own settings: every answer a learner writes
export type FixPlace = 'on' | 'off' | 'as was';

/** Where learners write for themselves, not for their teacher to see how they write. */
const MESSAGES = '.chat-compose, .aq-doc';
/** Answers, wherever they stand: a learner's, or a teacher trying the task. */
const ANSWERS = '.task-body, .pq-dict-input, .gap-input, .rich-answer-doc';
/** Lists where a wrong word is part of the work: minigames, quizzes, card terms, option lists, word banks, word puzzles. */
const LISTS = '.mini-room, .mini-file, .mini-fields, .mini-words, .mini-box, .mini-row, [data-part], .ig, .mcq-options, .c-opt-in, .fl-t, .gf-type, .gg-type, .ac-own';
/** An element in a task, or its settings. */
const ELEMENT = '.el-win, .el-panel, .el-field, .el-tab-host, .instr-pop';
/** The parts of an element that are always sentences to learners, never an answer. Everything else in one is left alone:
 *  gaps and accepted answers, options right and wrong, both sides of a matching, words to order, word banks, dictations,
 *  spelling and word puzzles, a sentence with a mistake, phonemic script, stress, transcriptions, model answers. */
const SENTENCES = /^(?:question|topic|hint|feedback|caption|description|picture description|instructions?|situation|introduction|task title|message|note|comment)\b/i;
/** One-line boxes that hold sentences or titles. The others hold names, links, codes, words to look for. */
const LINES = /\b(?:title|description|subject|note|question|message|instructions?|topic|comment|feedback|hint|caption|reason|summary|heading)\b/i;
const NOT_LINES = /\b(?:find|search|name|code|link|address|email|password|word|spelling|answer|option|accept)\b/i;
/** Longer fields for the words being taught or for an answer, by the start of their label. */
const TERMS = /^(?:words?|terms?|headword|answers?|options?|clues?|accepted|transcription|sentence|paste|another answer)\b/i;
/** Told to look for mistakes, learners need them there. */
const MISTAKES = /\b(?:mistakes?|errors?|incorrect|misspel\w*|misspelt|wrong|proof-?read\w*|correct (?:the|these|each|this|any) (?:\w+ )?(?:sentences?|words?|spelling|text|paragraph|email|letter)|spelling)\b/i;

const labelOf = (el: HTMLElement) => el.getAttribute('aria-label') || (el as HTMLInputElement).labels?.[0]?.textContent || el.getAttribute('placeholder') || '';
const line = (el: HTMLElement) => el instanceof HTMLInputElement;

/** `at` is where the cursor is, for a field inside a document. */
export function fixPlace(el: HTMLElement, teacher: boolean): FixPlace {
  const own = el.closest<HTMLElement>('[data-typos]')?.dataset.typos;
  if (own === 'off') return 'off';
  if (el.closest(ANSWERS)) return 'as was';
  const message = !!el.closest(MESSAGES);
  if (!teacher && !message) return 'as was';
  if (el.closest(LISTS)) return 'off';
  // A box inside an element (the element itself is one thing to its document), or the element's settings.
  const inElement = !!el.closest(ELEMENT) || !!el.closest('.ProseMirror [contenteditable="false"]');
  if (inElement) return SENTENCES.test(labelOf(el)) ? 'on' : 'off';
  if (line(el)) { const l = labelOf(el); return LINES.test(l) && !NOT_LINES.test(l) ? 'on' : 'off'; }
  if (TERMS.test(labelOf(el))) return 'off';
  if (!el.isContentEditable || !(el as HTMLElement & { editor?: unknown }).editor) return el instanceof HTMLTextAreaElement ? 'on' : 'as was';
  return mistakesAsked(el) ? 'off' : 'on';
}
/** The task's own text, under an instruction or a title about mistakes. The instruction itself is always on. */
function mistakesAsked(el: HTMLElement): boolean {
  if (el.classList.contains('instr-editor')) return false;
  const task = el.closest('.frame-inner, .aq-doc');
  if (!task) return false;
  const title = task.querySelector<HTMLInputElement>('input.task-title')?.value ?? '';
  const said = [...task.querySelectorAll('.instr-editor')].filter((x) => !el.contains(x)).map((x) => x.textContent).join(' ');
  return MISTAKES.test(title + ' ' + said);
}
