import { FieldValue } from 'firebase-admin/firestore';

// How many times something was tried, from one address for one code. A whole school joins in the same second, so
// nobody waits for anybody else: the count is kept in a few records, each only ever added to. Every try is counted
// before all of them are read, so tries made at the same moment see each other.
const RECORDS = 8;

/** Counts this try and gives how many there have been, this one with them. `who` spreads people over the records. */
export async function countTry(db, path, who, expiresAt) {
  let n = 0;
  for (const letter of String(who)) n = (n * 31 + letter.codePointAt(0)) % 9973;
  const records = Array.from({ length: RECORDS }, (_, i) => db.doc(`${path}_${i}`));
  await records[n % RECORDS].set({ count: FieldValue.increment(1), expiresAt }, { merge: true });
  return (await Promise.all(records.map(record => record.get()))).reduce((sum, record) => sum + (record.data()?.count ?? 0), 0);
}
