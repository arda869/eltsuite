import type { SurveyQ } from '../lib/survey';

/** A quick question in a class: one question, answered with one press. `id` is the survey its answers are kept under, so the
 *  class's own poll parts read them (lib/survey.ts). `show`: what learners see once they have answered, numbers only. */
export type Ask = { id: string; q: string; options: string[]; show: 'after' | 'never'; closed?: boolean };
export const MOST_CHOICES = 6;
export const newAsk = (id: string): Ask => ({ id, q: '', options: ['', ''], show: 'after' });
/** The same question as the class's polls have it. */
export const askQ = (a: Ask): SurveyQ => ({ id: 'q', type: 'single', prompt: a.q, options: a.options });
/** What is typed, made ready to keep. */
export const cleanAsk = (a: Ask): Ask => ({ ...a, q: a.q.replace(/\s+/g, ' ').trim().slice(0, 200), options: a.options.map((o) => o.replace(/\s+/g, ' ').trim().slice(0, 100)).filter(Boolean).slice(0, MOST_CHOICES) });
/** Why it can’t be added yet, or ''. */
export function askLacks(a: Ask): string {
  const c = cleanAsk(a);
  return !c.q ? 'Write the question first.' : c.options.length < 2 ? 'Write two choices or more.' : new Set(c.options.map((o) => o.toLowerCase())).size < c.options.length ? 'Two choices are the same. Change one of them.' : '';
}
