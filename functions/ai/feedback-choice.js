// “What learners get back”: one choice, the same for writing, conversations and pronunciation. The browser and the
// functions both read this file.
//   general  what went well and what to try next. Nothing else is asked, and there is no mark anywhere.
//   areas    the same, on one to three areas the teacher chose. No mark anywhere.
//   mark     a mark or a level, against every criterion of the chosen guide.
import { cleanTaskGuide } from './guides.js';

export const FEEDBACK_KINDS = ['general', 'areas', 'mark'];
export const MAX_AREAS = 3;
const words = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 60) : '');
export const cleanAreas = list => {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).map(words).filter(x => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).slice(0, MAX_AREAS);
};

/** The choice as it was saved, made whole. Null when there is none: an older item, which keeps working as it did. */
export function cleanFeedback(f) {
  if (!FEEDBACK_KINDS.includes(f?.kind)) return null;
  return { kind: f.kind, areas: f.kind === 'areas' ? cleanAreas(f.areas) : [], guide: f.kind === 'mark' ? cleanTaskGuide(f.guide) : null };
}
export const newFeedback = () => ({ kind: 'general', areas: [], guide: null });
/** Whether learners can get a mark from it. */
export const givesMark = f => f?.kind === 'mark';
/** What is still to choose, in words; '' when it is ready. */
export function feedbackMissing(f) {
  if (f?.kind === 'areas') return cleanAreas(f.areas).length ? '' : 'Choose an area for the feedback first.';
  if (f?.kind === 'mark') return f.guide?.criteria?.length ? '' : 'Choose how you mark it first.';
  return '';
}
/** The choice in a few words. */
export const feedbackLine = f => (f?.kind === 'mark' ? f.guide?.name || 'A mark or a level' : f?.kind === 'areas' ? cleanAreas(f.areas).join(', ') || 'Certain areas' : 'General feedback');
