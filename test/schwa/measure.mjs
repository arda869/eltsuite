// How well Schwa does on the questions in questions.txt: node test/schwa/measure.mjs [--all]
//   right at once: answered on the teacher's device; to the server: asked there; wrong: a sure answer that isn't right.
// For the server, whether a fact that answers the question is among those it sends the model.
import { factsFor } from '../../functions/schwa/reply.js';
import { readFileSync } from 'node:fs';
import { facts, look, match } from '../../functions/schwa/match.js';
import { entryOf } from '../../functions/schwa/known.js';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => {
  const [q, right] = l.split(' | '), ids = right.split('; ');
  return { q, right: right.trim(), ids, kind: right.startsWith('off') ? 'off' : right.startsWith('none') ? 'none' : 'answer' };
});
/** The questions the answers and the matcher were made with, and those written afterwards. */
export const QUESTIONS = read('./questions.txt'), NEW = read('./questions-new.txt');
export function measure({ questions = QUESTIONS, matcher = match } = {}) {
  const r = { all: questions.length, right: [], server: [], wrong: [], told: [], found: 0, needed: 0, missing: [] };
  for (const x of questions) {
    const got = matcher(x.q), id = got.answer?.id, ok = (i) => x.ids.includes(i);
    if (got.kind === 'answer') (ok(id) ? r.right : r.wrong).push(`${x.q} → ${id} (${x.right})`);
    else if (got.kind === 'off') (x.kind === 'off' ? r.right : r.told).push(x.q);
    else r.server.push(x.q);
    const wants = x.ids.filter((i) => !['off', 'none'].includes(i));
    if (x.kind === 'answer') { r.needed++; if (factsFor(x.q, null).some((e) => ok(e.id))) r.found++; else r.missing.push(`${x.q} (${wants.join(', ')})`); }
  }
  return r;
}
export const unknownIds = () => [...QUESTIONS, ...NEW].flatMap((x) => x.ids.filter((i) => !['off', 'none'].includes(i) && !entryOf(i)).map((i) => `${x.q}: ${i}`));
if (process.argv[1]?.endsWith('measure.mjs')) {
  // --with=file: another matcher (the one before), to compare.
  const other = process.argv.find((a) => a.startsWith('--with='))?.slice(7), matcher = other ? (await import(other)).match : match;
  for (const [name, questions] of [['questions.txt', QUESTIONS], ['questions-new.txt', NEW]]) {
    const r = measure({ questions, matcher }), pc = (n) => `${n} (${((100 * n) / r.all).toFixed(1)}%)`;
    console.log(`\n${name}: ${r.all} questions\nright at once: ${pc(r.right.length)}\nto the server: ${pc(r.server.length)}\nwrong: ${pc(r.wrong.length)}\ntold it isn’t about ELT Suite, when it may be: ${pc(r.told.length)}`);
    if (other) continue;
    console.log(`the needed fact is among those sent: ${r.found} of ${r.needed} (${((100 * r.found) / r.needed).toFixed(1)}%)\nwrong:\n  ${r.wrong.join('\n  ')}\nfact missing:\n  ${r.missing.join('\n  ')}`);
    if (process.argv.includes('--all')) console.log('to the server:\n  ' + r.server.map((q) => `${q}  ·  ${look(q)}`).join('\n  '));
  }
  const bad = unknownIds(); if (bad.length) console.log('\nids that aren’t there:\n' + bad.join('\n'));
}
