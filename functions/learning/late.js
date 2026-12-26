// Whether work is late: the one rule for the server and the site (src imports it too). Plain, with nothing to load.
const MINUTE = 60_000;

/** The whole minute counts: work due at 23:59 is on time until 00:00:00. Without a due date nothing is late. */
export const isLate = (at, due) => !!due && at >= (Math.floor(due / MINUTE) + 1) * MINUTE;

/** Work that was late when it was checked is still late only if it misses the due date there is now: the teacher may
 *  have moved it later or taken it away. Work that was on time stays on time when the date is moved earlier. */
export const stillLate = (work, due) => !!work?.late && (work.firstIn || work.submittedAt ? isLate(work.firstIn || work.submittedAt, due) : !!due);

/** When an exam was handed in first. A teacher may have opened it again since. */
export const firstHandIn = run => run?.reopened?.[0]?.handedInMs ?? run?.submittedMs;
/** Whether an exam handed in now is late. One opened again keeps what was decided the first time. */
export const runLate = (run, at, due) => run?.reopened?.length ? run.late ?? isLate(firstHandIn(run), due) : isLate(at, due);
