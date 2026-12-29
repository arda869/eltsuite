// Who has blocked whom, for the parts that send messages and notifications on. Also used by the jobs in scripts/, so it
// needs none of the server's packages.
export const isKey = (k) => typeof k === 'string' && k.length > 0 && k.length <= 128 && !k.includes('/') && !/^\.\.?$/.test(k) && !k.startsWith('__');
/** Two people, whichever is asked first. firestore.rules makes the same name (pairOf). */
export const pairOf = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
/** Of these people, those who have blocked this one: they get no notification of what this one writes in a group. */
export async function whoBlocked(db, keys, writer) {
  const list = keys.filter((k) => isKey(k) && k !== writer);
  if (!list.length || !isKey(writer)) return new Set();
  const pairs = await db.getAll(...list.map((k) => db.doc(`blockedPairs/${pairOf(k, writer)}`)));
  return new Set(list.filter((k, i) => pairs[i].get('by')?.[k] === true));
}
/** Everyone somebody has blocked. */
export const blockedBy = async (db, key) => new Set((await db.collection('blocks').doc(key).collection('people').get()).docs.map((d) => d.id));
