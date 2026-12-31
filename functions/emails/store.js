// Where Super Admin's own words for our emails are kept: emailTemplates/{email}, read by whoever sends that email.
/** The template a super admin published for this email, or null. Never throws: the original words go when it can't be read. */
export async function publishedEmail(db, key) {
  try { const d = await db.doc(`emailTemplates/${key}`).get(); return (d.exists && d.data()?.published) || null; }
  catch (e) { console.error('An email template could not be read, so the original words go:', key, e?.code ?? 'unknown'); return null; }
}
/** Several at once: { [email]: template or null }. */
export const publishedEmails = async (db, keys) => Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await publishedEmail(db, k)])));
