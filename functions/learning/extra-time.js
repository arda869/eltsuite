// Extra time in a test: the one rule for the server and the site (src imports it too), with nothing to load.
// It is saved in one place, classes/{class}/extraTime/{scope}_{learnerId}, by setExtraTime in assessment.js, which also
// puts it on the learner's run while they are writing. `extraTimeOf` there is the only thing that reads it for a new run.
// With nothing saved for this test, it is what the learner always has (`extra` in classes/{class}/support/{learnerId}).
// firestore.rules (examMinutes) works out the same time.

export const EXTRA_MAX = { percent: 300, minutes: 600 };

/** What was chosen, as it can be saved: a percentage or minutes, or null for none. Undefined is not extra time. */
export function cleanExtra(extra) {
  if (extra == null) return null;
  for (const k of ['percent', 'minutes']) if (extra[k] != null) return Number.isInteger(extra[k]) && extra[k] >= 1 && extra[k] <= EXTRA_MAX[k] ? { [k]: extra[k] } : undefined;
  return undefined;
}

/** The minutes one learner has, with their extra time, in whole minutes. Null when there is no time limit. */
export const minutesFor = (minutes, extra) => (minutes ? Math.ceil((minutes * (100 + (extra?.percent ?? 0))) / 100) + (extra?.minutes ?? 0) : null);
