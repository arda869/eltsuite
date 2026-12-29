// Our own fixed words at the start of a request, kept by the provider for half an hour, so the next request that starts
// the same way pays a twentieth for them (functions/costs/pricing.js). Writing them costs a quarter more than sending them.
//
// Nothing a person wrote may be in the part that is kept. So it isn't enough to look for people's words: only text that
// our own modules registered here, as they loaded, can be in it. Everything after the first word that isn't ours is
// outside, and one string in the answer format that isn't ours (the format is kept too) means nothing is kept at all.
//
// Off unless ELT_AI_CACHE is "on". The words sent and their order are the same either way (test/ai/cached-text.test.mjs).
const pieces = new Set(), words = new Set();
let ordered = null;
/** Registers fixed instructions. Only for constants, at the top level of a module: never a teacher's or learner's words. */
export function fixedText(...texts) { for (const text of texts) if (text) { pieces.add(text); ordered = null; } }
const eachString = (node, visit, under = '') => {
  if (typeof node === 'string') visit(node, under);
  else if (Array.isArray(node)) node.forEach(value => eachString(value, visit, under));
  else if (node && typeof node === 'object') for (const [key, value] of Object.entries(node)) { visit(key, under === '$defs' ? '$defs name' : 'key'); eachString(value, visit, key); }
};
/** Registers every name and word of an answer format we wrote. The same rule: only constants, as a module loads. */
export function fixedSchema(...schemas) { for (const schema of schemas) eachString(schema, text => words.add(text)); }
// Names our own code gives as it goes: shared parts of a format (a, b… aa) and the numbered stages of a plan.
const made = (text, under) => (under === '$defs name' && /^[a-z]{1,2}$/.test(text)) || (under === '$ref' && /^#\/\$defs\/[a-z]{1,2}$/.test(text)) || /^stage_\d{1,2}$/.test(text);
export function ourSchema(schema) {
  let ours = true;
  eachString(schema, (text, under) => { if (!words.has(text) && !made(text, under)) ours = false; });
  return ours;
}
/** How much of the start of these instructions is our own registered text, with the line breaks between. */
export function fixedLength(instructions) {
  ordered ??= [...pieces].sort((a, b) => b.length - a.length);
  let at = 0, end = 0;
  for (;;) {
    const piece = ordered.find(text => instructions.startsWith(text, at));
    if (piece) { at += piece.length; end = at; continue; }
    const gap = /^[ \n]+/.exec(instructions.slice(at, at + 20));
    if (!gap || at !== end) return end;
    at += gap[0].length;
  }
}
// The provider keeps nothing shorter than about a thousand tokens; below this there is little to save.
const LEAST = 6000;
export const cacheOn = () => process.env.ELT_AI_CACHE === 'on';
/**
 * The same request with the end of our fixed words marked, or the request as it was when there is nothing to mark.
 * A mark can only stand on a part of a message, so the instructions go as the first message, from the developer, which
 * is what the provider makes of the instructions field. `extraFits(bytes)`: whether this much written to the cache still
 * fits the money kept back for the call.
 */
export function withCacheMark(body, schema, extraFits = () => true) {
  const length = fixedLength(body.instructions), head = body.instructions.slice(0, length), rest = body.instructions.slice(length);
  if (length < LEAST || !ourSchema(schema) || !extraFits(Buffer.byteLength(head, 'utf8') + Buffer.byteLength(JSON.stringify(body.text), 'utf8'))) return body;
  const { instructions, input, ...others } = body;
  return { ...others, prompt_cache_options: { mode: 'explicit', ttl: '30m' }, input: [
    { role: 'developer', content: [{ type: 'input_text', text: head, prompt_cache_breakpoint: { mode: 'explicit', ttl: '30m' } }, ...(rest ? [{ type: 'input_text', text: rest }] : [])] },
    ...(typeof input === 'string' ? [{ role: 'user', content: input }] : input)] };
}
