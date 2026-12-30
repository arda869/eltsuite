/** Messages that wait to be sent (later.js), taken away with a person's account (`by`) or with their chat (`chat`). */
export async function clearLater(db, field, value) {
  for (const d of (await db.collection('laterMessages').where(field, '==', value).get()).docs) await d.ref.delete();
}
/** A person's account goes: what waits, and which chats they pinned. */
export async function clearOwnChats(db, key) {
  await clearLater(db, 'by', key);
  await db.doc(`chatPins/${key}`).delete();
}
