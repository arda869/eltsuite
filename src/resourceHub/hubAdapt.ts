// Adapt for my class in the browser (tracker 3.07, 4.03). The server makes the suggestion through the
// lesson assistant (one AI credit); the browser checks it again and applies only the changes the
// teacher keeps, to a copy. The Hub's own activity never changes.
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';
import { applyHubChanges, canAdaptSections, checkHubAdaptation, type HubAdaptChange, type HubAdaptSection } from '../../functions/ai/hub-adapt.js';
import type { HubActivity } from './catalog';
import { levelsCovered } from './hubSearch';

export type EditionAdaptation = { kind: 'edition'; title: string; changeSummary: string; changes: { path: string; before: string; after: string }[] };
export type AdaptReviewValue = { title: string; changeSummary: string; changes: HubAdaptChange[] };

/** Every Hub activity Adapt for my class can handle: the built-in kit, and every published activity
 *  with words for learners that isn't too long to adapt in one go. */
export function canAdaptActivity(activity: HubActivity): boolean {
  if (activity.id === 'otp-002') return true;
  return !!activity.editionId && activity.status === 'ready' && canAdaptSections(activity.editorSections as HubAdaptSection[] | undefined);
}

/** The quick changes for a published activity. “Make it B1” comes first when the class has a level. */
export function editionChanges(classLevel: string | undefined): { id: string; label: string; detail: string }[] {
  const level = levelsCovered(classLevel ?? '')[0];
  return [
    ...(level ? [{ id: 'level', label: `Make it ${level}`, detail: `Language for ${level} learners` }] : []),
    { id: 'easier', label: 'Make it easier', detail: 'Shorter sentences, everyday words' },
    { id: 'challenge', label: 'Add challenge', detail: 'Richer questions and language' },
    { id: 'context', label: 'Refresh the context', detail: 'Situations that suit the class' },
  ];
}

/** Whether the class's level is outside the activity's, so “Make it B1” is chosen to start with. */
export function levelChangeSuggested(activityLevel: string, classLevel: string | undefined): boolean {
  const want = levelsCovered(classLevel ?? '');
  const have = levelsCovered(activityLevel);
  return !!want.length && !!have.length && !want.some(level => have.includes(level));
}

const call = httpsCallable<Record<string, unknown>, { status: string; adaptation: EditionAdaptation }>(getFunctions(app, 'us-central1'), 'lessonAssistant', { timeout: 240000 });

/** Asks the server for a suggestion and checks it against the sections the teacher is looking at. */
export async function requestEditionAdaptation(sections: HubAdaptSection[], request: { classId: string; lessonId?: string; resourceId: string; editionId?: string; nodeId?: string; quickChanges: string[]; instruction: string; requestId: string }): Promise<AdaptReviewValue> {
  const result = (await call({ action: 'resourceAdapt', ...request, lessonId: request.lessonId ?? '' })).data;
  if (result.status !== 'completed' || result.adaptation?.kind !== 'edition') throw new Error('The adaptation is not ready. Try again shortly.');
  return checkHubAdaptation(sections, result.adaptation);
}

/** The sections with the kept changes in them. */
export function adaptedSections<T extends HubAdaptSection>(sections: T[], review: AdaptReviewValue, kept: Set<string>): T[] {
  return applyHubChanges(sections, review.changes.filter(change => kept.has(change.path)));
}
