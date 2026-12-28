// Changing the list of words we don't allow (words.js has what is done with it).
import { HttpsError } from 'firebase-functions/v2/https';
import { entriesOf, patternOf } from './words.js';

export const MOST_WORDS = 600;
/** Super admins only (the caller checks). The words go in and never come back out: only how many there are.
 * A changed list waits in filters/next until the page has seen the rules read it (filterTry in firestore.rules), and only
 * then does `use` put it in place: a list the rules couldn't read would stop every message to a learner. */
export async function changeWords(db, data, by, now = Date.now()) {
  const add = entriesOf(data?.add), take = new Set(entriesOf(data?.take)), use = data?.use === true;
  return db.runTransaction(async (tx) => {
    const ref = db.doc('filters/words'), next = db.doc('filters/next');
    const [live, waiting] = [(await tx.get(ref)).data() ?? {}, (await tx.get(next)).data()];
    const old = Array.isArray(live.words) ? live.words : [], here = { n: old.length, at: live.at ?? null };
    if (use) {
      if (!waiting || waiting.by !== by) return here;
      if (waiting.words.length) tx.set(ref, { ...waiting, at: now }); else tx.delete(ref);
      tx.delete(next);
      return { n: waiting.words.length, at: now };
    }
    if (!add.length && !take.size) return here;
    const words = [...new Set([...old, ...add])].filter((w) => !take.has(w)).sort();
    if (words.length > MOST_WORDS) throw new HttpsError('failed-precondition', `The list holds up to ${MOST_WORDS} words.`);
    const plain = patternOf(words);
    tx.set(next, { words, plain, pattern: plain ? `(?s).*${plain}.*` : '', at: now, by });
    return { ...here, next: words.length, added: words.filter((w) => !old.includes(w)).length, taken: old.filter((w) => take.has(w)).length };
  });
}
