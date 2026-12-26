// Whether work is late: the one rule for the server and the site (src imports it too). Plain, with nothing to load.
const MINUTE = 60_000;

/** The whole minute counts: work due at 23:59 is on time until 00:00:00. Without a due date nothing is late. */
export const isLate = (at, due) => !!due && at >= (Math.floor(due / MINUTE) + 1) * MINUTE;

/** Work that was late when it was checked is still late only if it misses the due date there is now: the teacher may
 *  have moved it later or taken it away. Work that was on time stays on time when the date is moved earlier. */
export const stillLate = (work, due) => !!work?.late && (work.submittedAt ? isLate(work.submittedAt, due) : !!due);
