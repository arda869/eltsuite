/** Who a word to practise is for: a learner's own id, or this when a teacher tagged it and the whole class has it. A line
    keeps everyone who tagged it, so one learner's press never takes the word from another. */
export const TEACHER = 'teacher';
export const tagged = (by: unknown): string[] => (typeof by === 'string' ? by.split(' ').filter(Boolean) : []);
/** The line's list after this person's press, and whether they practise it now. */
export function pressWord(by: unknown, me: string): { by: string | null; on: boolean } {
  const was = tagged(by), on = !was.includes(me), now = on ? [...was, me] : was.filter((x) => x !== me);
  return { by: now.join(' ') || null, on };
}
