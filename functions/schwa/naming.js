// The words Schwa uses for each thing in the Add window, inside a sentence: “How do I add a timeline?”, “A timeline
// prints the way learners see it on the screen.” The name is put into a sentence by itself (“a timeline”); only those
// that would read oddly are here. test/schwa-known.test.mjs reads every sentence they make.

const ACTIVITY = 'find-someone-who order-and-rank spot-the-difference guess-my-answers fill-in-a-form find-your-partner pass-and-write bingo dominoes pelmanism go-fish ships secret-picture taboo sealed-bids'.split(' ');
const TASK = 'put-in-order odd-one-out find-and-fix-the-mistake label-the-picture'.split(' ');
const PLURAL = { 'read-profiles': 'people profiles', 'read-ads': 'small ads', 'role-cards': 'cue cards', flashcards: 'flashcards', sounds: 'sounds', 'minimal-pairs': 'minimal pairs', 'picture-panels': 'picture panels', 'observation-notes': 'observation notes', 'meeting-notes': 'meeting notes', 'your-organisation-s-forms': 'your organisation’s forms' };
const NOUN = {
  'multiple-choice': 'a multiple-choice question', matching: 'a matching task', categorise: 'a categorising task', highlight: 'a highlighting task', 'sound-or-video': 'sound or video', writing: 'a writing task', pronunciation: 'a pronunciation task',
  'sub-task-a-b-c': 'a sub-task (a, b, c)', breaks: 'a break', 'heading/h1': 'a level 1 heading', 'heading/h2': 'a level 2 heading', 'heading/h3': 'a level 3 heading', 'flashcards/flash-race': 'a flashcards race', 'loop-input-step-back': 'a “Loop input: step back” form', 'spoken-discourse': 'a “Spoken discourse” form',
  'word-stress': 'word stress', 'venn-diagram': 'a Venn diagram', 't-chart': 'a T-chart', 'read-cutting': 'a newspaper cutting', 'ipa-transcription': 'an IPA transcription', 'ai-conversation': 'an AI conversation', pdf: 'a PDF',
};
const low = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
/** “a timeline”, “cue cards”, “a “Find your partner” activity”, “the “Word bridge” minigame”. */
export function thing(k, name) {
  const [main, kind] = k.split('/'), [head, tail] = name.replace(/\?$/, '').split(' · ');
  if (k.startsWith('mini-')) return `the “${name}” minigame`;
  if (NOUN[k]) return NOUN[k];
  if (kind) return `${thing(main, head)} (${low(tail ?? name)})`;
  if (ACTIVITY.includes(k)) return `${/^O/.test(name) ? 'an' : 'a'} “${name}” activity`;
  if (TASK.includes(k)) return `${/^O/.test(name) ? 'an' : 'a'} “${name}” task`;
  return PLURAL[k] ?? `${/^[aeio]/i.test(name) ? 'an' : 'a'} ${low(name)}`;
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
// Where paper differs from the screen (src/lib/worksheet.ts, src/communicative/print.ts). Anything not here prints as it looks.
export const PAPER = {
  'multiple-choice': 'A multiple-choice question prints with all its options.', matching: 'A matching task prints as two lists, with a short line for each answer.', 'matching/pq-matching': 'A “Statements to texts” task prints the options, then each statement with a short line for its answer.',
  'put-in-order': 'A “Put in order” task prints the words mixed up, with a line to write the sentence on.', 'put-in-order/pq-sentences': 'Sentences to put in order print mixed up, with a letter each and a line for the order.', categorise: 'A categorising task prints the words in a box, with a table to write them in.', 'odd-one-out': 'An “Odd one out” task prints the words in a box, and learners circle one.',
  'key-word-transformation': 'A key word transformation prints with a line for the answer and the key word in capitals.', 'gapped-text': 'A gapped text prints with numbered gaps, and the sentences under it with a letter each.', 'label-the-picture': 'A “Label the picture” task prints the picture with numbers, the labels in a box, and a short line for each number.', 'substitution-slot': 'A substitution slot prints with all its words showing.',
  'find-someone-who': 'A “Find someone who” activity prints the prompts, with space for the names.', 'role-cards': 'One cue card prints in the lesson. Two or more cue cards print as a worksheet of cards to cut out.', 'role-cards/activity-compareAccounts': 'A “Compare two accounts” activity prints as a sheet for each partner, with the questions and lines to write on.',
  'opinion-line': 'An opinion line prints as each statement, with a scale to mark.', 'order-and-rank': 'A ranking prints as a mixed-up list, with a box for each place.', 'order-and-rank/activity-strips': 'A “Put a story in order” activity prints as strips to cut out.', 'spot-the-difference': 'A “Spot the difference” activity prints one picture for each partner, kept apart.', 'guess-my-answers': 'A “Guess my answers” activity prints as a list of things to write and shapes to write them in.',
  'taboo/activity-backToBoard': 'A “Back to the board” activity prints as a word list with a points table, for the teacher only.', 'crossword/activity-pairedCrossword': 'A paired crossword prints as two grids. Each partner has half of the words.',
  'fill-in-a-form': 'A “Fill in a form” activity prints as a form to write on.', 'find-your-partner': 'A “Find your partner” activity prints as cards to cut out.', 'pass-and-write': 'A “Pass and write” activity prints as numbered lines to write on.', 'sealed-bids': 'A “Sealed bids” activity prints the sentences, with space for each bid and price.', timer: 'A timer prints as one small line that says how long the timer runs.',
  'gap-fill': 'Gaps print as lines, and the word bank prints as boxes.', 'read-postcard': 'Both sides of a postcard print.', 'read-ads': 'Small ads print without the board behind them.', 'sound-or-video': 'Sound or video prints as a QR code that plays it, or as the title in brackets.',
  dictation: 'A dictation prints as a line that says you read the sentence, with lines to write on.', 'web-link': 'A web link prints as its title and its address.', 'ai-conversation': 'An AI conversation prints as the scenario and the roles.', writing: 'A writing task prints as ruled lines.',
  'shared-document': 'A shared document prints as a short note and six lines.', 'drawing-board': 'A drawing board prints as a box to draw in.', 'message-board': 'A message board prints as the question and three lines.', 'file-upload': 'A file upload prints as a short note.', questionnaire: 'A questionnaire prints as a form.', 'questionnaire/survey-file': 'A survey from Surveys prints as a form. An anonymous survey isn’t printed: learners answer it on a screen.', reflection: 'A reflection prints as a form.',
  citation: 'A citation prints with the reference list, in the style you chose.', 'class-survey': 'A class survey prints as a form: learners ask five people and tick their answers.', 'board-game': 'A board game prints as a board.', ships: 'A “Battleships” activity prints as two grids for each learner.', 'secret-picture': 'A “Secret picture” activity prints as one half for each learner.',
  dominoes: 'A “Dominoes” activity prints as tiles to cut out.', 'word-stress': 'Word stress prints with the stressed syllable in bold.', pronunciation: 'A pronunciation task prints as the words, the sentence and the questions.', 'minimal-pairs': 'Minimal pairs print as a list: learners circle the word you say.',
  'reveal-box': 'A reveal box prints with the answers, not on the learners’ page.', breaks: 'A next-column break works on paper as on the screen. A page break starts a new page.',
};
/** What a thing is like on paper, as a sentence of its own. `said` is the app's note beside the thing; null when this file has no sentence for it. */
export function onPaper(k, name, said, where) {
  const main = k.split('/')[0], what = NOUN[k] ?? thing(main, name.split(' · ')[0]), many = !!PLURAL[main] && !/^an? /.test(what);
  if (PAPER[k] ?? PAPER[main]) return PAPER[k] ?? PAPER[main];
  if (k.startsWith('mini-')) return `${cap(what)} doesn’t print. The worksheet says “Game” and a number, and the lesson’s QR code opens the game.`;
  if (said === 'Cut-out cards.') return `${cap(what)} print${many ? '' : 's'} as cards to cut out.`;
  if (said === 'As on screen.') return `${cap(what)} print${many ? '' : 's'} the way ${where === 'doc' ? 'you see' : 'learners see'} ${many ? 'them' : 'it'} on the screen.`;
  return said ? null : '';
}
