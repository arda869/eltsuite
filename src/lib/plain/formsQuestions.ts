import { makePattern } from '../letterPattern';
import { newPackData, type PackKind } from '../pack';
import { field, halvesOf, nameKey, optionsOf, signs, split, unbullet } from './syntax';
import type { Attrs, Form, Item, Node, Reader, Setting, Writer } from './types';

// Questions: gaps, choices, matching, ordering, longer answers and the rest of the Questions part of the Add window.

export const HINT: Setting[] = [
  { n: 'hint', p: 'hint', t: 'text' },
  { n: 'feedback', also: ['explanation', 'why'], p: 'feedback', t: 'text' },
  { n: 'example', also: ['done as an example'], p: 'example', t: 'flag' },
  { n: 'no right answer', also: ['no correct answer', 'open'], p: 'noCorrectAnswer', t: 'flag' },
];
/** The lines of an element, without bullets, numbers and empty lines. */
export const linesOf = (it: Item, bars = true): string[] => {
  const rows = it.body?.some((l) => l.trim()) ? [...(it.main ? [it.main] : []), ...it.body] : bars ? split(it.main, /\s*\|\s*/) : [it.main];
  return rows.map(unbullet).filter(Boolean);
};
const paragraph = (text: string): Node => ({ type: 'paragraph', ...(text ? { content: [{ type: 'text', text }] } : {}) });
export { paragraph };

// ---- Gaps
const gapSettings: Setting[] = [
  { n: 'word', also: ['from', 'stem', 'base word', 'root'], p: 'stem', t: 'text' },
  { n: 'first letter', also: ['show the first letter', 'first letter given'], p: 'firstLetter', t: 'flag' },
  { n: 'capitals matter', also: ['case sensitive', 'match capitals'], p: 'caseSensitive', t: 'flag' },
  { n: 'short and long forms differ', also: ['exact form', 'exact forms'], p: 'exactForms', t: 'flag' },
  ...HINT,
];
const answers: Setting = { n: 'answers', also: ['answer', 'correct'], p: 'answers', t: 'list', read: (t) => optionsOf(t).map(field).filter(Boolean) };
const gap = (attrs: Attrs = {}) => (): Node => ({ type: 'gap', attrs: { answers: [], ...attrs } });
const lettered = (_: Item, node: Node) => { const a = node.attrs!; if (a.letters) a.pattern = makePattern(a.answers?.[0] ?? '', !!a.firstLetter); };

// ---- Choices
const RIGHT = /^\s*(?:\*(?!\*)|✓|✔|☑|\[x\])\s*|\s*(?:✓|✔|\*(?<!\*\*)|\((?:correct|right|answer)\))\s*$/gi;
const TF = ['True', 'False'], NG = ['True', 'False', 'Not given'];
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Which option an answer names: its words, or its letter. */
export function optionAt(options: string[], text: string): number {
  const key = field(text).toLowerCase(), i = options.findIndex((o) => o.toLowerCase() === key);
  if (i >= 0) return i;
  const j = options.findIndex((o) => nameKey(o) === nameKey(text) && !!nameKey(text));
  if (j >= 0) return j;
  return /^[a-h]$/i.test(key) ? (key.charCodeAt(0) - 97 < options.length ? key.charCodeAt(0) - 97 : -1) : -1;
}
const choiceSettings: Setting[] = [
  { n: 'correct', also: ['answer', 'answers', 'right', 'right answer', 'correct answer', 'key'], p: '__right', t: 'text', read: (t) => t },
  { n: 'more than one answer', also: ['several answers', 'choose several', 'multiple answers', 'choose all'], p: 'multi', t: 'flag' },
  { n: 'with letters', p: 'display', t: 'flag', read: () => 'letters', write: (v) => (v === 'letters' ? '' : null) },
  { n: 'feedback for each', p: 'optFeedback', t: 'list', read: (t) => optionsOf(t).map(field) },
  ...HINT,
];
const choice = (display: string, options: string[] = ['', '', '']) => (): Node => ({ type: 'choice', attrs: { options, correct: -1, multi: false, display } });
function readChoice(it: Item, node: Node, r: Reader) {
  const a = node.attrs!, right = a.__right as string | undefined;
  delete a.__right;
  if (it.main) {
    const raw = optionsOf(it.main), marked: number[] = [];
    a.options = raw.map((x, i) => { const s = x.replace(RIGHT, ''); if (s !== x) marked.push(i); return field(s); });
    if (marked.length && right === undefined) { a.correct = marked.length > 1 ? marked : marked[0]; if (marked.length > 1) a.multi = true; }
  }
  if (right !== undefined) {
    const one = optionAt(a.options, right), all = one >= 0 ? [one] : optionsOf(right).map((x) => optionAt(a.options, x));
    if (all.some((x) => x < 0)) r.note(it.line, `“${field(optionsOf(right)[all.findIndex((x) => x < 0)] ?? right)}” isn’t one of the options, so the answer isn’t marked. Write it exactly as it is in the list.`);
    const good = all.filter((x) => x >= 0).sort((x, y) => x - y);
    if (good.length > 1) a.multi = true;
    a.correct = a.multi ? good : good[0] ?? -1;
  }
  if (a.multi && !Array.isArray(a.correct)) a.correct = a.correct >= 0 ? [a.correct] : [];
}
const writeChoice = (node: Node, w: Writer) => {
  const a = node.attrs ?? {}, options = (a.options ?? []) as string[], right = (Array.isArray(a.correct) ? a.correct : [a.correct ?? -1]).filter((x: number) => x >= 0 && x < options.length) as number[];
  const long = a.display === 'radio' && options.length > 1 && options.join('').length > 60, correct = right.length ? `; correct: ${w.list(right.map((i) => options[i]))}` : '';
  if (long) return { main: correct || '', done: ['multi'], after: a.multi && right.length < 2 ? '; more than one answer' : '', lines: options.map((o) => `- ${w.field(o)}`) };
  return { main: w.list(options), ...(correct ? { after: correct } : {}) };
};
const tf = (options: string[], names: Record<string, string>) => ({
  read: (it: Item, node: Node, r: Reader) => {
    const a = node.attrs!, right = String(a.__right ?? it.main ?? '');
    delete a.__right;
    if (!right.trim()) return;
    const i = options.indexOf(names[nameKey(right)] ?? '');
    if (i < 0) r.note(it.line, `“${field(right)}” isn’t ${options.length > 2 ? 'true, false or not given' : 'true or false'}, so the answer isn’t marked.`);
    a.correct = i;
  },
  write: (node: Node) => { const i = Number(node.attrs?.correct ?? -1); return { main: options[i]?.toLowerCase() ?? '' }; },
});

// ---- Longer answers
const count: Setting = {
  n: 'words', p: '__count', t: 'text', bare: true,
  read: (t) => { const m = /^\s*(at least|from|minimum|min|up to|at most|maximum|max|about|around)?\s*(\d+)\s*(?:(?:[–—-]|to)\s*(\d+))?\s*(\+)?\s*(?:words?)?\s*$/i.exec(signs(t)); if (!m) return undefined; const [, how = '', a, b, plus] = m; return b ? [Number(a), Number(b)] : /up to|most|max/i.test(how) ? [null, Number(a)] : /least|from|min/i.test(how) || plus ? [Number(a), null] : [Number(a), Number(a)]; },
};
const CAMBRIDGE = 'exam scale';

// ---- The question types that share one node
const pq = (kind: PackKind, data: Attrs = {}) => (): Node => ({ type: 'pq', attrs: { kind, data: { ...newPackData(kind), ...data } } });
const accent: Setting = { n: 'accent', p: 'data.accent', t: { British: 'RP', American: 'GA' }, bare: true };
type PQ = { n: string; also?: string[]; kind: PackKind; main?: string; settings?: Setting[]; read?: (it: Item, d: Attrs, r: Reader) => void; write?: (d: Attrs, w: Writer) => { main?: string; lines?: string[]; done?: string[] }; eg: string; tell?: string };
const pqForm = (x: PQ): Form => ({
  n: x.n, also: x.also, type: 'pq', is: (a) => a.kind === x.kind, base: pq(x.kind), eg: x.eg, tell: x.tell,
  ...(x.main ? { main: { n: x.main, p: `data.${x.main}`, t: 'text' as const } } : {}),
  settings: [...(x.settings ?? []), ...HINT],
  ...(x.read ? { read: (it, node, r) => x.read!(it, node.attrs!.data, r) } : {}),
  ...(x.write ? { write: (node, w) => x.write!(node.attrs?.data ?? {}, w) } : {}),
});
/** Pairs, one on each line: “word = clue”. */
const pairLines = (it: Item) => linesOf(it).map((l) => halvesOf(l).map((x) => field(x ?? '')) as [string, string]);
const wordsAndClues = (n: string, also: string[], kind: PackKind, eg: string, tell: string, settings: Setting[] = []): Form => pqForm({
  n, also, kind, eg, tell, settings: [...settings, { n: 'words from', p: 'data.from', t: 'text' }],
  read: (it, d) => { const rows = pairLines(it); if (rows.length) d.words = rows.map(([word, clue]) => ({ word, clue })); },
  write: (d, w) => ({ lines: (d.words ?? []).map((x: Attrs) => (x.clue ? `${w.field(x.word)} = ${w.field(x.clue)}` : w.field(x.word))) }),
});
const BLANK = /_{3,}|…{2,}|\.{4,}/;

export const questionForms: Form[] = [
  { n: 'word formation', also: ['word form', 'change the word'], type: 'gap', inline: true, is: (a) => !!a.stem, base: gap(), main: answers, settings: [{ n: 'letters', p: 'letters', t: 'flag' }, ...gapSettings], read: lettered, eg: '{word formation: unhappy; word: HAPPY}', tell: 'the answer, then the word learners change' },
  { n: 'letter gaps', also: ['letter gap', 'missing letters', 'letters'], type: 'gap', inline: true, is: (a) => !!a.letters, base: gap({ letters: true }), main: answers, settings: gapSettings, read: lettered, eg: '{letter gaps: weather; first letter}', tell: 'one line for each letter' },
  { n: 'gap', also: ['gap fill', 'gapfill', 'blank', 'fill in the gap', 'fill in the blank', 'typed gap', 'short answer', 'answer'], type: 'gap', inline: true, base: gap(), main: answers, settings: gapSettings, eg: '{gap: booking / reservation}', tell: 'learners type. Put every right answer in, with / between' },
  { n: 'true or false', also: ['true false', 't f', 'true or false question', 'tf'], type: 'choice', inline: true, is: (a) => a.display === 'radio' && eq(a.options, TF), base: choice('radio', TF), settings: choiceSettings, ...tf(TF, { true: 'True', t: 'True', yes: 'True', false: 'False', f: 'False', no: 'False' }), eg: '{true or false: true}', tell: 'after the statement, on the same line' },
  { n: 'true, false or not given', also: ['true false not given', 'true false or not given', 'not given', 'tfng', 't f ng', 'true false doesnt say'], type: 'choice', inline: true, is: (a) => a.display === 'radio' && eq(a.options, NG), base: choice('radio', NG), settings: choiceSettings, ...tf(NG, { true: 'True', t: 'True', false: 'False', f: 'False', 'not given': 'Not given', ng: 'Not given', 'doesnt say': 'Not given', 'does not say': 'Not given' }), eg: '{true, false or not given: not given}', tell: 'after the statement, on the same line' },
  { n: 'multiple choice', also: ['multiple choice as a list', 'mcq', 'choose from a list', 'options as a list', 'choice list'], type: 'choice', inline: true, is: (a) => a.display === 'radio', base: choice('radio'), settings: choiceSettings, read: readChoice, write: writeChoice, eg: '{multiple choice: at home / at work / at school; correct: at work}', tell: 'a list under the question' },
  { n: 'choose', also: ['choice', 'multiple choice in line', 'multiple choice in the sentence', 'circle', 'pick', 'select', 'dropdown', 'options'], type: 'choice', inline: true, base: choice('dropdown'), settings: choiceSettings, read: readChoice, write: writeChoice, eg: '{choose: 14 / 40 / 44; correct: 40}', tell: 'options inside a sentence' },
  { n: 'drag and drop', also: ['drag', 'drop', 'drag and drop gap', 'drop gap', 'gap with a word bank', 'word bank gap'], type: 'dropgap', inline: true, base: () => ({ type: 'dropgap', attrs: { answer: '' } }), main: { n: 'answer', p: 'answer', t: 'text' }, settings: HINT, eg: '{drag and drop: luggage}', tell: 'a gap learners fill from the word bank. Put {word bank} above the text' },
  {
    n: 'word bank', also: ['bank', 'word list'], type: 'wordbank', base: () => ({ type: 'wordbank', attrs: { extras: [] } }),
    settings: [{ n: 'extra words', also: ['extras', 'extra', 'distractors', 'words not needed'], p: 'extras', t: 'list' }],
    // “{word bank: a / b / c}”: words that aren’t the answer to a gap below are the extra ones (task.ts takes the answers out).
    read: (it, node) => { const all = linesOf(it).flatMap((l) => optionsOf(l, true)).map(field).filter(Boolean); if (all.length) { node.attrs!.extras = [...(node.attrs!.extras ?? []), ...all]; node.attrs!.__all = true; } },
    eg: '{word bank; extra words: suitcase / ticket}', tell: 'the answers of the drag and drop gaps, and any extra words',
  },
  {
    n: 'match', also: ['matching', 'match the halves', 'match up', 'pairs'], type: 'match', base: () => ({ type: 'match', attrs: { pairs: [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }], extras: [] } }),
    settings: [{ n: 'extras', also: ['extra', 'extra answers', 'distractors', 'not needed'], p: 'extras', t: 'list' }, ...HINT],
    read: (it, node) => { const rows = linesOf(it).map((l) => halvesOf(l).map((x) => field(x ?? '')) as [string, string]); if (!rows.length) return; const a = node.attrs!; a.pairs = rows.filter(([l]) => l).map(([left, right]) => ({ left, right })); a.extras = [...(a.extras ?? []), ...rows.filter(([l, x]) => !l && x).map(([, x]) => x)]; },
    write: (node, w) => ({ lines: (node.attrs?.pairs ?? []).map((p: Attrs) => `${w.field(p.left)} = ${w.field(p.right)}`) }),
    eg: '{match:\nDo you have = a booking?\nCould you fill in = this form?\nIs breakfast = included?\n}', tell: 'one pair on each line. They are mixed up for learners',
  },
  { n: 'word order', also: ['put the words in order', 'jumbled sentence', 'unscramble', 'order words', 'order the words', 'order'], type: 'order', base: () => ({ type: 'order', attrs: { sentence: '' } }), main: { n: 'sentence', p: 'sentence', t: 'text' }, settings: HINT, eg: '{word order: She has never been to Paris.}', tell: 'the sentence in the right order. It is mixed up for learners' },
  {
    n: 'writing', also: ['long answer', 'essay', 'write', 'paragraph', 'written answer', 'open answer'], type: 'writing', base: () => ({ type: 'writing', attrs: {} }),
    settings: [count,
      { n: 'model answer', also: ['model', 'sample answer', 'example answer'], p: 'model', t: 'text' },
      { n: 'kind of text', also: ['genre', 'type', 'kind'], p: 'genre', t: 'text', read: (t) => field(t).toLowerCase() },
      { n: 'points', also: ['marks'], p: 'points', t: 'number' },
      { n: 'marked on', also: ['criteria', 'marking', 'rubric'], p: '__criteria', t: 'text', read: (t) => t },
      { n: 'spell check', p: 'spellcheck', t: 'flag' }, { n: 'formatting', also: ['rich text'], p: 'rich', t: 'flag' }, ...HINT],
    read: (it, node) => {
      const a = node.attrs!, n = (it.main ? count.read!(it.main, a) : a.__count) as [number | null, number | null] | undefined, on = a.__criteria as string | undefined;
      delete a.__count; delete a.__criteria;
      if (n) [a.minWords, a.maxWords] = n;
      if (on !== undefined) { if (nameKey(on) === nameKey(CAMBRIDGE)) a.rubric = 'cambridge'; else { a.rubric = 'custom'; a.criteria = optionsOf(on).map((x) => { const m = /^(.*?)\s*(\d+)\s*$/.exec(field(x)); return { name: m ? m[1] : field(x), max: m ? Number(m[2]) : 5 }; }); } }
      if (it.body?.some((l) => l.trim())) a.model = it.body.map(field).join('\n').trim();
      // “{writing: Describe your home.}”: the words are for learners, so they stand above the space to write in.
      if (it.main && !n) return [paragraph(field(it.main)), node];
    },
    write: (node, w) => {
      const { minWords: a, maxWords: b, rubric, criteria } = node.attrs ?? {};
      return { main: a && b ? (a === b ? `${a} words` : `${a}–${b} words`) : a ? `at least ${a} words` : b ? `up to ${b} words` : '',
        after: rubric === 'cambridge' ? `; marked on: ${CAMBRIDGE}` : rubric === 'custom' && criteria?.length ? `; marked on: ${w.list(criteria.map((c: Attrs) => `${c.name} ${c.max}`))}` : '' };
    },
    eg: '{writing: 80–120 words}', tell: 'space for a longer answer',
  },
  pqForm({ n: 'fix the mistake', also: ['find and fix the mistake', 'find the mistake', 'correct the mistake', 'error correction', 'fix'], kind: 'fix', main: 'sentence', settings: [{ n: 'mistake', also: ['wrong', 'error', 'wrong word'], p: 'data.wrong', t: 'text' }, { n: 'mistake is word number', also: ['word number'], p: 'data.at', t: 'number', read: (t) => (Number(t) > 0 ? Number(t) - 1 : undefined), write: (v) => (typeof v === 'number' ? String(v + 1) : null) }, { n: 'correct', also: ['correction', 'answer', 'right'], p: 'data.fixes', t: 'list' }], eg: '{fix the mistake: She go to school by bus.; mistake: go; correct: goes}' }),
  pqForm({
    n: 'categorise', also: ['categories', 'sort', 'sort into groups', 'group the words', 'categorize'], kind: 'categorise',
    read: (it, d) => { const rows = linesOf(it).map((l) => { const [a, b] = halvesOf(l); if (b !== null) return [a, b]; const parts = split(l, /:\s*/, 2); return [parts[0], parts[1] ?? '']; }); if (rows.length) d.cats = rows.map(([n, all]) => ({ name: field(n), items: optionsOf(all).map(field).filter(Boolean) })); },
    write: (d, w) => ({ lines: (d.cats ?? []).map((c: Attrs) => `${w.field(c.name)} = ${w.list(c.items ?? [])}`) }),
    eg: '{categorise:\nCountable = apple / chair / idea\nUncountable = water / advice\n}', tell: 'a group on each line, then what belongs in it',
  }),
  pqForm({
    n: 'key word transformation', also: ['sentence transformation', 'transformation', 'rewrite the sentence', 'rephrase'], kind: 'transform', main: 'first',
    settings: [
      { n: 'key word', also: ['keyword', 'word', 'use'], p: 'data.keyWord', t: 'text' },
      { n: 'second sentence', also: ['second', 'new sentence', 'gap'], p: '__second', t: 'text', read: (t) => t },
      { n: 'answer', also: ['answers', 'correct'], p: 'data.answers', t: 'list' },
      { n: 'words', p: 'data.__count', t: 'text', read: count.read, bare: true },
    ],
    read: () => undefined, eg: '{key word transformation: It’s too cold to swim.; key word: ENOUGH; second sentence: It isn’t ___ to swim.; answer: warm enough}',
  }),
  pqForm({
    n: 'highlight', also: ['highlight the words', 'underline the words', 'find the words'], kind: 'highlight',
    settings: [{ n: 'wrong words lose a mark', also: ['penalty'], p: 'data.penalty', t: 'flag' }],
    read: (it, d) => { const body = it.body?.some((l) => l.trim()), text = (body ? it.body!.join('\n') : it.main).trim(); if (it.body && it.main) d.instruction = field(it.main); if (it.body && !body) return; if (text) d.text = text.split('\n').map((l) => field(l.replace(/==(.+?)==|\*\*(.+?)\*\*/g, (_, a, b) => `\ue010${a ?? b}\ue011`))).join('\n').replace(/\ue010/g, '{{').replace(/\ue011/g, '}}'); },
    write: (d, w) => ({ main: w.field(d.instruction), ...(d.text || d.instruction ? { lines: String(d.text ?? '').split('\n').map((l) => l.split(/(\{\{.*?\}\})/).map((x) => (/^\{\{.*\}\}$/.test(x) ? `==${w.field(x.slice(2, -2))}==` : x.trim() ? /^\s*/.exec(x)![0] + w.field(x) + /\s*$/.exec(x)![0] : x)).join('').trim()) } : {}) }),
    eg: '{highlight: Tap every verb in the past.\nShe ==went== home early and ==made== dinner.\n}', tell: 'the words to find stand between == and ==',
  }),
  pqForm({ n: 'order sentences', also: ['put the sentences in order', 'sentence order', 'order the sentences', 'order the paragraphs', 'put in order', 'order paragraphs'], kind: 'sentences', read: (it, d) => { const l = linesOf(it).map(field); if (l.length) d.items = l; }, write: (d, w) => ({ lines: (d.items ?? []).map(w.field) }), eg: '{order sentences:\nFirst, boil some water.\nThen add the pasta.\nFinally, serve it with sauce.\n}', tell: 'in the right order. They are mixed up for learners' }),
  pqForm({
    n: 'label the picture', also: ['label the image', 'label a picture', 'labelling'], kind: 'label',
    settings: [{ n: 'extras', also: ['extra', 'extra labels', 'distractors'], p: 'data.extras', t: 'list' }],
    // Where each label points is only in the picture, so new ones wait in rows for the teacher to move.
    read: (it, d) => { const all = linesOf(it).flatMap((l) => optionsOf(l)).map(field).filter(Boolean); if (all.length) d.points = all.map((label, i) => ({ x: 12 + (i % 4) * 25, y: 15 + Math.floor(i / 4) * 20, label })); },
    write: (d, w) => ({ main: w.list((d.points ?? []).map((p: Attrs) => p.label)) }),
    eg: '{label the picture: window / door / lamp}', tell: 'the labels. The teacher adds the picture and moves each label',
  }),
  pqForm({
    n: 'odd one out', also: ['which one is different', 'find the odd one out'], kind: 'odd',
    settings: [{ n: 'correct', also: ['odd', 'answer', 'odd one'], p: 'data.__odd', t: 'text', read: (t) => t }, { n: 'ask for a reason', also: ['reason', 'say why'], p: 'data.reason', t: 'flag' }],
    read: (it, d, r) => {
      const right = d.__odd as string | undefined; delete d.__odd;
      if (it.main || it.body) { const raw = linesOf(it).flatMap((l) => optionsOf(l)); const m = raw.findIndex((x) => x.replace(RIGHT, '') !== x); d.words = raw.map((x) => field(x.replace(RIGHT, ''))); d.odd = m >= 0 ? m : d.words.length - 1; if (m < 0 && right === undefined) r.note(it.line, `Say which one is different in this odd one out: {odd one out: apple / pear / chair; correct: chair}. For now it is the last one.`); }
      if (right !== undefined) { const i = optionAt(d.words, right); if (i >= 0) d.odd = i; else r.note(it.line, `“${field(right)}” isn’t one of the words, so check which one is different.`); }
    },
    write: (d, w) => ({ main: `${w.list(d.words ?? [])}${d.words?.[d.odd] ? `; correct: ${w.field(d.words[d.odd])}` : ''}` }),
    eg: '{odd one out: apple / pear / chair / plum; correct: chair}',
  }),
  pqForm({
    n: 'gapped text', also: ['missing sentences', 'put the sentences back', 'sentence gaps'], kind: 'gapped',
    settings: [{ n: 'extras', also: ['extra sentences', 'extra sentence', 'extra', 'distractors'], p: 'data.extras', t: 'list' }],
    read: (it, d) => {
      const removed: string[] = [];
      const text = (it.body?.some((l) => l.trim()) ? [...(it.main ? [it.main] : []), ...it.body] : split(it.main, /\s*\|\s*/)).map((l) => field(l.replace(/==(.+?)==/g, (_, s: string) => { removed.push(field(s)); return `\ue010${removed.length}\ue011`; }))).join('\n').trim();
      if (text) { d.text = text.replace(/\ue010/g, '{{').replace(/\ue011/g, '}}'); d.removed = removed; if (eq(d.extras, [''])) d.extras = []; }
    },
    write: (d, w) => ({ lines: String(d.text ?? '').split('\n').map((l) => l.split(/(\{\{\d+\}\})/).map((x) => { const m = /^\{\{(\d+)\}\}$/.exec(x); return m ? `==${w.field(d.removed?.[Number(m[1]) - 1] ?? '')}==` : x.trim() ? /^\s*/.exec(x)![0] + w.field(x) + /\s*$/.exec(x)![0] : x; }).join('').trim()) }),
    eg: '{gapped text; extras: It was closed.\nWe got to the hotel late. ==Nobody was at the desk.== So we rang the bell.\n}', tell: 'the sentences learners put back stand between == and ==',
  }),
  pqForm({
    n: 'multiple matching', also: ['match statements to texts', 'match the statements', 'statements to texts', 'who says what'], kind: 'matching',
    settings: [{ n: 'texts', also: ['people', 'options', 'choices'], p: 'data.__texts', t: 'text', read: (t) => t }],
    read: (it, d, r) => {
      const texts = d.__texts as string | undefined; delete d.__texts;
      if (texts !== undefined) { const all = optionsOf(texts).map((x) => halvesOf(x).map((y) => field(y ?? ''))); d.options = all.map(([o]) => o); d.names = all.map(([, n]) => n); }
      const rows = linesOf(it).map(halvesOf);
      if (!rows.length) return;
      if (texts === undefined) { const used = [...new Set(rows.map(([, b]) => field(b ?? '')).filter(Boolean))].sort(); if (used.some((x) => !d.options.includes(x))) { d.options = used; d.names = used.map(() => ''); } }
      d.statements = rows.map(([t, b]) => { const answer = b === null || !b ? -1 : d.options.findIndex((o: string) => nameKey(o) === nameKey(b)) >= 0 ? d.options.findIndex((o: string) => nameKey(o) === nameKey(b)) : d.names.findIndex((o: string) => o && nameKey(o) === nameKey(b)); if (b && answer < 0) r.note(it.line, `“${field(b)}” isn’t one of the texts in this multiple matching.`); return { text: field(t), answer }; });
    },
    write: (d, w) => ({ main: `; texts: ${(d.options ?? []).map((o: string, i: number) => (d.names?.[i] ? `${w.field(o)} = ${w.field(d.names[i])}` : w.field(o))).join(' / ')}`, lines: (d.statements ?? []).map((s: Attrs) => `${w.field(s.text)} = ${w.field(d.options?.[s.answer] ?? '')}`) }),
    eg: '{multiple matching; texts: A = Ana / B = Ben / C = Carla\nThis person works at night. = B\nThis person has two jobs. = A\n}', tell: 'a statement on each line, then the text or person it belongs to',
  }),
  pqForm({
    n: 'speaking prompt', also: ['speaking', 'talk about it prompt', 'photos and questions'], kind: 'speaking', main: 'prompt',
    settings: [{ n: 'questions', p: 'data.questions', t: 'list' }, { n: 'seconds', also: ['timer', 'time'], p: 'data.timer', t: 'number' }, { n: 'in pairs', also: ['pairs'], p: 'data.pairs', t: 'flag' }],
    read: (it, d) => { const l = linesOf({ ...it, main: '' }).map(field); if (l.length) d.questions = [...(d.questions ?? []), ...l]; },
    write: (d, w) => ({ main: w.field(d.prompt), done: ['data.questions'], ...(d.questions?.length ? { lines: d.questions.map(w.field) } : {}) }),
    eg: '{speaking prompt: Talk about a place you know well.; seconds: 60\nWhere is it?\nWhy do you like it?\n}', tell: 'the topic, then a question on each line',
  }),
  pqForm({ n: 'dictation', kind: 'dictation', main: 'sentence', settings: [{ n: 'plays', also: ['times', 'replays'], p: 'data.replays', t: 'number' }, accent], eg: '{dictation: I’ll meet you at the station at six.; plays: 3}', tell: 'read aloud to learners, who write it' }),
  pqForm({
    n: 'minimal pairs', also: ['similar sounds', 'minimal pair'], kind: 'pairs', settings: [accent],
    read: (it, d) => { const rows = linesOf(it); if (rows.length) d.items = rows.map((l) => { const [say, all] = halvesOf(l); if (all !== null) return { say: field(say), options: optionsOf(all).map(field) }; const options = optionsOf(l).map(field), m = optionsOf(l).findIndex((x) => /^\*/.test(x)); return { say: (options[Math.max(0, m)] ?? '').replace(/^\*/, ''), options: options.map((x) => x.replace(/^\*/, '')) }; }); },
    write: (d, w) => ({ lines: (d.items ?? []).map((x: Attrs) => `${w.field(x.say)} = ${w.list(x.options ?? [])}`) }),
    eg: '{minimal pairs:\nship = ship / sheep\nleave = live / leave\n}', tell: 'the word learners hear, then the words they choose from',
  }),
  wordsAndClues('crossword', [], 'crossword', '{crossword:\nairport = Planes leave from here.\nticket = You need one to get on a train.\n}', 'a word and its clue on each line'),
  wordsAndClues('word search', ['wordsearch', 'find the words in the grid'], 'wordsearch', '{word search:\nbread = You make a sandwich with it.\nmilk = It comes from a cow.\n}', 'a word and its clue on each line'),
  wordsAndClues('word snake', ['wordsnake', 'words in a line'], 'snake', '{word snake; other letters: xo / pa\nwho\nwhere\nwhat\n}', 'the words to find, one on each line', [{ n: 'other letters', also: ['decoys', 'other words'], p: 'data.decoys', t: 'text' }]),
];

// The second sentence of a transformation holds its gap: “It isn’t ___ to swim.”
const transform = questionForms.find((f) => f.n === 'key word transformation')!;
transform.read = (_it, node) => {
  const a = node.attrs!, d = a.data, second = a.__second as string | undefined, n = d.__count as [number | null, number | null] | undefined;
  delete a.__second; delete d.__count;
  if (second !== undefined) { const parts = second.split(BLANK); d.before = field(parts[0]); d.after = field(parts.slice(1).join(' ')); }
  if (n) [d.min, d.max] = [n[0] ?? 1, n[1] ?? 5];
  if (d.keyWord) d.keyWord = String(d.keyWord);
};
transform.write = (node, w) => { const d = node.attrs?.data ?? {}; return { main: w.field(d.first), after: `; second sentence: ${[w.field(d.before), '___', w.field(d.after)].filter(Boolean).join(' ')}${d.min === 2 && d.max === 5 ? '' : `; ${d.min ?? 0}–${d.max ?? 0} words`}` }; };
