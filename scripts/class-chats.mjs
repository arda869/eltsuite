// Chats of classes that were archived, deleted or erased before chats said so themselves (functions/messaging/class-chat.js
// does it from then on). Once: a mark is left when every one is done, and a run that stopped half way starts again safely.
const MARK = 'jobs/classChatsShut';
export async function closeOldClassChats(db, follow) {
  if ((await db.doc(MARK).get()).exists) return null;
  const chats = (await db.collection('chats').where('classId', '>', '').select('classId', 'shut').get()).docs;
  const states = new Map((await db.collection('classes').select('status').get()).docs.map((d) => [d.id, d.get('status')]));
  let closed = 0;
  for (const id of new Set(chats.map((d) => d.get('classId')))) if (!states.has(id) || ['archived', 'deleted'].includes(states.get(id))) closed += await follow(db, id);
  await db.doc(MARK).set({ at: Date.now(), closed });
  return closed;
}
