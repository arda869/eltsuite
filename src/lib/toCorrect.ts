import type { AnswerDoc } from './tasks';

// Writing a teacher asked the learner to correct, until the learner sends the corrections. Until then the work isn't done:
// not in its task, not at the end of the lesson and not on the learner's Home. (A recording to say again is asked for too,
// but it has no words kept with it and is sent in its own way.)
/** The questions in one answer that wait for the learner's corrections. */
export const toCorrect = (a: Pick<AnswerDoc, 'checked' | 'corrections'> | null | undefined): string[] =>
  !a?.checked ? [] : Object.entries(a.corrections ?? {}).filter(([, c]) => c?.status === 'open' && typeof c.before === 'string').map(([id]) => id);
/** The answers with nothing to correct in them: the ones that can be counted as done. */
export const allSent = <A extends Pick<AnswerDoc, 'checked' | 'corrections'>>(answers: A[]) => answers.filter((a) => !toCorrect(a).length);
export const NOT_SENT = 'Your corrections are not sent yet.';
