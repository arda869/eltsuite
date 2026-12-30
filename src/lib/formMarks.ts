// The trainer's part of a training form (src/training/whoFills.ts) goes to the trainee as a mark does.
/** Something is written in the trainer's part. */
export const isMarkedForm = (fields: Record<string, string> | null | undefined) => Object.values(fields ?? {}).some((v) => v.trim());
/** What the trainee sees on Done, for the line at the foot of the window. */
export const seesWhat = (writing: boolean, form: boolean) => (form ? (writing ? 'your mark, notes and comments' : 'your comments') : 'your mark and notes');
