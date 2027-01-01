// Fills phrases in: natural spoken Cantonese, its Jyutping, the meaning, and a better way to say it when there is one.
import { generate } from '../ai/provider.js';
import { AI_ASK } from '../ai/permission.js';
import { A_CALL, checkFilled, fillInput, fillInstructions, fillSchema, knownOf } from './fill-core.js';
import { okId, say, useOne } from './owner.js';

const FAILED = 'We couldn’t fill this in just now. What you typed is still here. Try again.';
const NOT_SURE = 'We couldn’t get this right. Type the Cantonese yourself, or say it in another way.';

export async function fillPhrases(db, uid, data, { generateImpl = generate, now = Date.now, log = console.error } = {}) {
  const ids = [...new Set(Array.isArray(data?.phrases) ? data.phrases.filter(okId) : [])];
  if (!ids.length || ids.length > 20) throw say('invalid-argument', 'Choose between 1 and 20 phrases.');
  const at = id => db.doc(`cantonese/${uid}/phrases/${id}`), docs = (await db.getAll(...ids.map(at))).filter(d => d.exists);
  const asked = docs.map(d => ({ id: d.id, was: d.data() })).filter(x => knownOf(x.was).typed || knownOf(x.was).text);
  if (!asked.length) return { done: [], failed: [] };
  await useOne(db, uid, 'fill', { many: asked.length, now: now() });
  const done = [], failed = [];
  const ask = (list, more = {}) => generateImpl({ apiKey: undefined, schema: fillSchema, name: 'cantonese_phrase', instructions: fillInstructions, input: { ...fillInput(list.map(x => x.was)), ...more }, maxOutputTokens: 4000, timeoutMs: 60000 });
  const read = (list, value) => list.map((x, n) => checkFilled(x.was, value?.phrases?.find?.(p => p?.n === n)));
  const part = async list => {
    let got;
    try {
      const first = await ask(list);
      got = read(list, first.value);
      // One more go at what the check found, and only at that.
      const again = list.flatMap((x, i) => (got[i].issues.length ? [{ ...x, i }] : []));
      if (again.length) {
        const more = await ask(again, { corrections: again.map((x, n) => ({ n, issues: got[x.i].issues })) }).then(r => read(again, r.value)).catch(() => []);
        again.forEach((x, k) => { if (more[k]?.fields && (!got[x.i].fields || more[k].issues.length <= got[x.i].issues.length)) got[x.i] = more[k]; });
      }
    } catch (error) {
      if (error?.details?.reason === AI_ASK || error?.code === 'resource-exhausted') throw error;
      log('cantonese_fill_failed', error?.reason ?? error?.name ?? '');
      got = list.map(() => null);
    }
    await Promise.all(list.map(async (x, i) => { (await keep(x, got[i]) ? done : failed).push(x.id); }));
  };
  // Written down only if the phrase is still the one that was asked about, and never over the owner's own words.
  const keep = (x, got) => db.runTransaction(async tx => {
    const d = await tx.get(at(x.id)), p = d.data();
    if (!p) return false;
    const a = knownOf(p), b = knownOf(x.was);
    if (a.typed !== b.typed || a.text !== b.text) return false;
    if (!got?.fields) { tx.update(at(x.id), { state: 'failed', problem: got ? NOT_SURE : FAILED, changed: now() }); return false; }
    const { better, note, unsure, ...fields } = got.fields, own = p.own ?? {};
    // Changed by hand while this was being written: the owner's words stay.
    for (const k of Object.keys(fields)) if (own[k] && p[k]) delete fields[k];
    tx.update(at(x.id), { ...fields, ...(own.note ? {} : { note }), better, unsure: fields.jyutping ? unsure : [], state: 'ready', problem: '', changed: now() });
    return true;
  });
  const parts = Array.from({ length: Math.ceil(asked.length / A_CALL) }, (_, i) => asked.slice(i * A_CALL, (i + 1) * A_CALL));
  const ends = await Promise.allSettled(parts.map(part)), stopped = ends.find(e => e.status === 'rejected');
  if (stopped && !done.length) throw stopped.reason;
  return { done, failed: asked.map(x => x.id).filter(id => !done.includes(id)) };
}
