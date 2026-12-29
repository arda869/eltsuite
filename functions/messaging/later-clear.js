/** Messages that wait to be sent (later.js), taken away with a person's account (`by`) or with their chat (`chat`). */
export async function clearLater(db, field, value) {
  for (const d of (await db.collection('laterMessages').where(field, '==', value).get()).docs) await d.ref.delete();
}
