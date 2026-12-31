// On its own because the job that empties the bin (scripts/file-bin-cleanup.mjs) has no server packages.
/** A survey is deleted for good: every answer, total and round with it. */
export async function clearSurvey(db, id) { await db.recursiveDelete(db.doc(`surveys/${id}`)); await db.doc(`surveyDue/${id}`).delete(); }
