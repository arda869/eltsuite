// Suggests what people would say back to a phrase. Asked for when a phrase is opened or practised, and once for each phrase.
import { generate } from '../ai/provider.js';
import { AI_ASK } from '../ai/permission.js';
import { okId, say, useOne } from './owner.js';
import { A_CALL, checkReplies, keyOf, MINE, repliesInput, repliesInstructions, repliesSchema, withReplies } from './replies-core.js';

export async function suggestReplies(db, uid, data, { generateImpl = generate, now = Date.now, log = console.error } = {}) {
  const ids = [...new Set(Array.isArray(data?.phrases) ? data.phrases.filter(okId) : [])];
  if (!ids.length || ids.length > A_CALL) throw say('invalid-argument', `Choose between 1 and ${A_CALL} phrases.`);
  const home = db.collection(`cantonese/${uid}/phrases`), all = (await home.get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(p => !p.hidden && p.text && p.jyutping && p.english);
  // One that was answered already is asked about again only when the owner asks, or when its words have changed.
  const asked = all.filter(p => ids.includes(p.id) && (data.again === true || p.repliesFor !== keyOf(p)));
  if (!asked.length) return { done: [], failed: [] };
  await useOne(db, uid, 'replies', { many: asked.length, now: now() });
  const mine = all.sort((a, b) => b.made - a.made).slice(0, MINE).map(({ id, text, english }) => ({ id, text, english }));
  const ask = (list, more = {}) => generateImpl({ apiKey: undefined, schema: repliesSchema, name: 'cantonese_replies', instructions: repliesInstructions, input: { ...repliesInput(list, mine), ...more }, maxOutputTokens: 4000, timeoutMs: 60000 });
  const read = (list, value) => list.map((p, n) => checkReplies(p, value?.answers?.find?.(x => x?.n === n), mine));
  let got;
  try {
    got = read(asked, (await ask(asked)).value);
    // One more go at what the check found, and only at that.
    const again = asked.flatMap((p, i) => (got[i].issues.length ? [{ p, i }] : []));
    if (again.length) {
      const more = await ask(again.map(x => x.p), { corrections: again.map((x, n) => ({ n, issues: got[x.i].issues })) }).then(r => read(again.map(x => x.p), r.value)).catch(() => []);
      again.forEach((x, k) => { if (more[k]?.replies && more[k].replies.length >= (got[x.i].replies?.length ?? 0)) got[x.i] = more[k]; });
    }
  } catch (error) {
    if (error?.details?.reason === AI_ASK || error?.code === 'resource-exhausted') throw error;
    log('cantonese_replies_failed', error?.reason ?? error?.name ?? '');
    throw say('unavailable', 'We couldn’t suggest replies just now. Try again in a moment.');
  }
  const done = [], failed = [];
  await Promise.all(asked.map(async (p, i) => {
    const kept = got[i].replies && await db.runTransaction(async tx => {
      const ref = home.doc(p.id), d = (await tx.get(ref)).data();
      if (!d || keyOf(d) !== keyOf(p)) return false;
      tx.update(ref, { replies: withReplies(d, got[i].replies), repliesFor: keyOf(d) });
      return true;
    });
    (kept ? done : failed).push(p.id);
  }));
  return { done, failed };
}
