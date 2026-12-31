import type { LiveStage } from './run';

/** What the live card says for a task job, the same in a class lesson and in a lesson in My Files. */
export function taskWork(mode: 'answers' | 'differentiate' | 'next' | 'edit' | 'practice', step: 'ideas' | 'generate' = 'generate') {
  const checked: LiveStage[] = ['read', 'write', 'check'], plain: LiveStage[] = ['read', 'write'];
  if (step === 'ideas') return { title: 'Thinking of two options…', doneTitle: 'Your options are ready', expected: plain, words: { write: 'Writing two options' }, draftWord: 'Options so far', waiting: 'Your options appear here as they’re written.' };
  if (mode === 'answers') return { title: 'Filling in the answers…', doneTitle: 'The answers are ready', expected: plain, words: { write: 'Solving each question' }, draftWord: 'Answers so far', waiting: 'The answers appear here as they’re found.' };
  if (mode === 'edit') return { title: 'Making your changes…', doneTitle: 'Your changes are ready', expected: plain, words: { read: 'Reading your task', write: 'Rewriting the task' }, draftWord: 'Changing your task', waiting: undefined };
  if (mode === 'practice') return { title: 'Making the practice task…', doneTitle: 'Your draft is ready', expected: checked, words: { read: 'Reading what learners got wrong', write: 'Writing new sentences', check: 'Reading them through and checking the answers' }, draftWord: 'First draft', waiting: undefined };
  return { title: mode === 'differentiate' ? 'Making the new version…' : 'Making your task…', doneTitle: 'Your draft is ready', expected: checked, words: { write: 'Writing the task', check: 'Reading it through and checking the answers' }, draftWord: 'First draft', waiting: undefined };
}

/** The same for a whole lesson: the outline, the plan, then the activities. */
export function lessonWork(action: string, training = false) {
  const written: LiveStage[] = action === 'outline' ? ['read', 'plan'] : training && action === 'activities' ? ['read', 'write'] : ['read', 'write', 'check'];
  const detail = `This can take up to ${action === 'outline' ? 'four' : 'nine'} minutes. Keep this page open.`;
  if (action === 'outline') return { title: 'Shaping the outline…', doneTitle: 'Your outline is ready', expected: written, words: { read: 'Reading your class details', plan: 'Planning the stages' }, waiting: 'The stages appear here as they’re planned.', detail, slowAfter: 180 };
  if (action === 'plan') return { title: 'Writing the teaching plan…', doneTitle: 'Your plan is ready', expected: written, words: { read: 'Reading your outline', write: 'Writing each stage' }, waiting: 'The plan appears here as it’s written.', detail, slowAfter: 180 };
  return { title: 'Making the activities…', doneTitle: 'Your activities are ready', expected: written, words: { read: 'Reading your plan', write: 'Writing the activities', check: 'Reading them through and checking the answers' }, waiting: 'The activities appear here as they’re written.', detail, slowAfter: 180 };
}

export type Work = { title: string; doneTitle?: string; expected: LiveStage[]; words?: Partial<Record<LiveStage, string>>; paged?: boolean; draftWord?: string; waiting?: string; detail?: string; slowAfter?: number };
const plain: LiveStage[] = ['read', 'write'];
/** Every other AI job in the suite: the steps it really takes, and what stands on the page while it works. */
export const suiteWork = {
  lessonPlan: { title: 'Filling in what’s missing…', doneTitle: 'Your plan is filled in', expected: plain, words: { read: 'Reading your tasks and notes', write: 'Writing the empty places' }, draftWord: 'Suggestions for the plan', waiting: 'Suggestions appear here as they’re written.', detail: 'Only the empty places are filled in. What you wrote stays.' },
  flashcards: { title: 'Drafting the cards…', doneTitle: 'Your cards are ready to check', expected: plain, words: { read: 'Reading your request', write: 'Writing the cards' }, waiting: 'Your cards appear here as they’re written.', detail: 'Nothing is added until you tick it.' },
  surveyThemes: { title: 'Finding themes…', doneTitle: 'The themes are ready to check', expected: plain, words: { read: 'Reading the answers, without names', write: 'Putting them into themes' }, waiting: 'The themes appear here as they’re found.' },
  surveyLanguage: { title: 'Translating the survey…', doneTitle: 'The translation is ready to check', expected: plain, words: { read: 'Reading the survey’s words', write: 'Writing them in the other language' }, waiting: 'The lines appear here as they’re written.', detail: 'Nobody sees this language until you say that you’ve checked it.' },
  fillCards: { title: 'Getting suggestions…', doneTitle: 'Your suggestions are ready', expected: plain, words: { read: 'Reading your cards', write: 'Writing what’s missing' }, waiting: 'Suggestions appear here as they’re written.', detail: 'Your own words stay as they are.' },
  game: { title: 'Writing your questions…', doneTitle: 'Your questions are ready', expected: plain, words: { read: 'Reading your description', write: 'Writing the questions' }, waiting: 'Your questions appear here as they’re written.', detail: 'Your existing questions stay as they are.' },
  definition: { title: 'Drafting the definition…', doneTitle: 'Your definition is ready', expected: plain, words: { read: 'Reading the word in the sentence', write: 'Writing the definition', pictures: 'Making a picture' }, waiting: 'The definition appears here as it’s written.', detail: 'What you’ve filled in is still here.', slowAfter: 180 },
  lyrics: { title: 'Writing your lyrics…', doneTitle: 'Your lyrics are ready', expected: plain, words: { read: 'Reading your song’s settings', write: 'Writing the words' }, waiting: 'Your lyrics appear here as they’re written.', detail: 'Your words and settings are kept.' },
  song: { title: 'Making your song…', expected: ['write'], paged: false, words: { write: 'Setting your words to music' }, detail: 'Your song can take a few minutes. Your words and settings are safe.', slowAfter: 240 },
  findSong: { title: 'Checking your last song…', expected: ['read'], paged: false, words: { read: 'Looking for the saved result' }, detail: 'This won’t start a new song.' },
  dialogue: { title: 'Writing your script…', doneTitle: 'Your script is ready', expected: plain, words: { read: 'Reading your situation and speakers', write: 'Writing the lines' }, waiting: 'The lines appear here as they’re written.', detail: 'Your request is saved.' },
  videoPlan: { title: 'Drafting your scenes…', doneTitle: 'Your scenes are ready', expected: plain, words: { read: 'Reading your description', write: 'Writing the scenes and script' }, waiting: 'Your scenes appear here as they’re written.', detail: 'You check the whole script before anything is made.' },
  video: { title: 'Making your video…', expected: ['write', 'pictures'], paged: false, words: { write: 'Recording the script', pictures: 'Making the scenes', check: 'Putting it together' }, detail: 'You can carry on arranging the timeline. Keep this page open.', slowAfter: 600 },
  character: { title: 'Making the character…', expected: ['pictures'], paged: false, words: { pictures: 'Drawing the character' }, detail: 'This can take a minute or two.' },
  analysis: { title: 'Analysing your examples…', doneTitle: 'Your suggestions are ready', expected: plain, words: { read: 'Reading the examples you chose', write: 'Writing the suggestions' }, waiting: 'Suggestions appear here as they’re written.', detail: 'You confirm each suggestion yourself.' },
  adapt: { title: 'Adapting it for your class…', doneTitle: 'Your changes are ready to check', expected: plain, words: { read: 'Reading the activity and your class', write: 'Changing the words' }, draftWord: 'Suggested changes', waiting: 'The activity appears here with each change.', detail: 'The original stays as it is. You choose which changes to keep.' },
  script: { title: 'Making a fix…', doneTitle: 'The corrections are ready to check', expected: plain, words: { read: 'Reading the lines with problems', write: 'Fixing them' }, draftWord: 'Your corrected script', waiting: 'The lines appear here with each fix.', detail: 'Only the lines with problems, and a few around them, are sent.' },
  picture: { title: 'Making your picture…', expected: ['pictures'], paged: false, words: { pictures: 'Drawing it from your description' }, detail: 'It can take up to a minute. Your description is kept.' },
  report: { title: 'Reading your learners’ work…', expected: ['read', 'write'], paged: false, words: { read: 'Collecting recent answers', write: 'Writing the report' }, detail: 'You can minimise this window and keep working. The report will be here when it’s ready.' },
  help: { title: 'Looking for an answer…', expected: ['read'], paged: false, words: { read: 'Looking through the help topics' }, detail: undefined },
  feedback: { title: 'Getting your feedback ready…', expected: ['read', 'write'], paged: false, words: { read: 'Reading what you said', write: 'Writing your feedback' }, detail: 'Your talk is saved.' },
  importing: { title: 'Making your task…', doneTitle: 'Your task is ready to check', expected: ['read', 'write', 'check'], words: { read: 'Reading your source', write: 'Writing the task', check: 'Checking it against your source', change: 'Correcting the task', again: 'Checking it once more', pictures: 'Making the pictures' }, waiting: 'The task appears here as it’s written.', detail: 'Your original and your lessons stay as they are.', slowAfter: 180 },
} satisfies Record<string, Work>;
