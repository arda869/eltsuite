import type { CollabAttrs } from './CollabTask';

/** Which document someone has: the class's, their group's or their own copy, or a teacher's look at one. */
export const keyFor = (a: Pick<CollabAttrs, 'docKey'>, who?: { group?: string; learner?: string; preview?: string }) =>
  who?.preview ? `${a.docKey}~p${who.preview}` : who?.group ? `${a.docKey}~g${who.group}` : who?.learner ? `${a.docKey}~l${who.learner}` : a.docKey;
