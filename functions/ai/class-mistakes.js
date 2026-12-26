import { placeOf } from './feedback-check.js';

// The mistakes that come back across a class, for the teacher to plan with. It is made from the feedback that is already
// there and counted here, never by AI. Only a teacher's page may show it: it has learners' names beside their mistakes.

const words = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
/** What a mistake in a conversation can be called. Writing uses the class's own marking codes instead. */
export const MISTAKE_KINDS = ['Verb tense', 'Verb form', 'Articles', 'Prepositions', 'Word order', 'Word choice', 'Missing word', 'Singular and plural', 'Politeness', 'Something else'];
const s = (max, description) => ({ type: 'string', maxLength: max, ...(description ? { description } : {}) });
/** For the job that writes the feedback: the mistakes it noticed, for the teacher only. */
export const mistakesSchema = { type: 'array', maxItems: 8, items: { type: 'object', additionalProperties: false, required: ['kind', 'quote', 'fix'], properties: { kind: { type: 'string', enum: MISTAKE_KINDS }, quote: s(200, 'Word for word, as short as it can be.'), fix: s(200, 'The quoted words, put right.') } } };
export const mistakesInstructions = 'In mistakes, list the clear mistakes the learner made, whatever the rest of the feedback is about. Only the teacher sees them.';
/** Only mistakes that are really in the learner's words. `find` gives the words as they are there, or ''. */
export function checkMistakes(list, find) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).slice(0, 8).flatMap(m => {
    const quote = find(words(m?.quote, 200)), fix = words(m?.fix, 200), label = words(m?.kind, 60);
    if (!quote || !fix || fix === quote || !label || seen.has(label + quote)) return [];
    seen.add(label + quote);
    return [{ label, quote, fix }];
  });
}
/** The most common first: made by the most learners, then the most often. Each learner's first example comes before anyone's
 *  second. `rows`: one for each piece of work, { uid, name, mistakes: [{ label, quote, fix, line? }] }. */
export function classMistakes(rows, { examples = 3, least = 1 } = {}) {
  const by = new Map();
  for (const r of rows) for (const m of r.mistakes ?? []) {
    if (!m?.label || !m.quote) continue;
    const key = m.label.toLowerCase(), it = by.get(key) ?? { label: m.label, times: 0, who: new Map() };
    it.times++;
    it.who.set(r.uid, { name: r.name, said: [...(it.who.get(r.uid)?.said ?? []), m] });
    by.set(key, it);
  }
  return [...by.values()].map(({ label, times, who }) => {
    const people = [...who.entries()], all = [];
    for (let n = 0; all.length < examples && people.some(([, p]) => p.said[n]); n++) for (const [uid, p] of people) if (p.said[n] && all.length < examples) all.push({ uid, name: p.name, quote: p.said[n].quote, fix: p.said[n].fix ?? '', line: p.said[n].line ?? '' });
    return { label, times, learners: people.length, who: people.map(([uid, p]) => ({ uid, name: p.name })), examples: all };
  }).filter(m => m.learners >= least).sort((a, b) => b.learners - a.learners || b.times - a.times || a.label.localeCompare(b.label));
}
/** The sentence a quote is in, to show it with some sense around it. */
export function lineOf(text, quote) {
  const at = placeOf(text, quote);
  if (!at) return '';
  const from = Math.max(...['.', '?', '!', '\n'].map(c => text.lastIndexOf(c, at.start - 1))) + 1, ends = [...text.slice(at.end).matchAll(/[.?!\n]/g)][0];
  return text.slice(from, ends ? at.end + ends.index + 1 : text.length).trim().slice(0, 300);
}
