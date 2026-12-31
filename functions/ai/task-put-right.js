// Everything about a new task that plain code can check, so a second AI doesn't have to read it through. Three steps:
//   putRight  puts small faults right by itself (an answer that differs from its option only in a full stop, a gap drawn
//             with the wrong number of lines, a script that doesn't match its recording, ten correct answers all first);
//   faultsIn  lists what only a writer can put right, one fault for one question or part;
//   withFixes puts the rewritten question or part in its place.
// one-pass.js runs them. Nothing here calls an AI or changes a task that has nothing wrong with it.
import { activitySchema, checkActivities, taskCreationSchema } from './activities.js';
import { checkImportElements } from './import-validation.js';
import { importRequirements } from './import-elements.js';
import { IMPORT_TYPE_BY_KIND, defaultSchemaValue } from './import-types.js';
import { mediaSchema } from './media-contract.js';
import { validate } from './contract.js';

const list = v => (Array.isArray(v) ? v : []);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const str = v => (typeof v === 'string' ? v : v == null ? '' : typeof v === 'object' ? '' : String(v));
/** Words only, for comparing: no case, accents kept, no punctuation. */
const bare = s => str(s).normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}']+/gu, ' ').trim();
const same = (a, b) => !!bare(a) && bare(a) === bare(b);
const count = s => bare(s).split(' ').filter(Boolean).length;
const LETTER = /^\s*\(?([a-hA-H]|\d{1,2})[.):]\s+(?=\S)/;
const NUMBER = /^\s*\(?\d{1,2}[.)]\s+(?=\S)/;

// ------------------------------------------------------------------ the shape

/** The nearest thing to what was asked for: unknown fields go, a missing list is empty, a long text is cut at a sentence. */
function shaped(schema, value, root) {
  if (schema.$ref) return shaped(root.$defs[schema.$ref.slice(8)], value, root);
  if (schema.anyOf) {
    const branch = schema.anyOf.find(b => b.properties?.kind?.enum?.includes(value?.kind));
    return branch ? shaped(branch, value, root) : null;
  }
  if (schema.type === 'object') return Object.fromEntries(Object.entries(schema.properties).filter(([key, s]) => !(s.optional && obj(value)[key] === undefined)).map(([key, s]) => [key, shaped(s, obj(value)[key], root)]));
  if (schema.type === 'array') return list(value).map(v => shaped(schema.items, v, root)).filter(v => v !== null).slice(0, schema.maxItems);
  if (schema.type === 'boolean') return value === true;
  if (schema.type === 'integer' || schema.type === 'number') {
    const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN, fit = Number.isFinite(n) ? Math.min(schema.maximum, Math.max(schema.minimum, n)) : schema.minimum;
    return schema.enum ? schema.enum.includes(fit) ? fit : schema.enum[0] : schema.type === 'integer' ? Math.round(fit) : fit;
  }
  const text = str(value);
  if (schema.enum) return schema.enum.includes(text) ? text : schema.enum.find(v => same(v, text)) ?? schema.enum[0];
  if (text.length <= schema.maxLength) return text;
  const cut = text.slice(0, schema.maxLength), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('\n'));
  return end > schema.maxLength / 2 ? cut.slice(0, end + 1) : cut;
}

// ------------------------------------------------------------------ one question

const BLANK = /_(?:\s*_)+|\.{5,}|…{2,}|\[\s*(?:gap|blank)?\s*\]/gi;
const blanks = text => str(text).replace(BLANK, '___').replace(/___(?:\s*___)+/g, '___');
const gaps = text => str(text).split('___').length - 1;
const escaped = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A sentence that should have a gap and has its answer written in it once: the answer becomes the gap. */
function madeGap(prompt, answer) {
  if (gaps(prompt) || !str(answer).trim()) return prompt;
  const at = new RegExp(`(?<![\\p{L}\\p{N}])${escaped(answer.trim())}(?![\\p{L}\\p{N}])`, 'giu'), found = str(prompt).match(at);
  return found?.length === 1 ? prompt.replace(at, '___') : prompt;
}
const clean = text => blanks(str(text).trim());
/** The answer in brackets after its own gap gives it away: “She ___ (went) home.” A base form is a prompt and stays. */
const hidden = (prompt, answers) => prompt.replace(/___\s*\(([^()]{1,60})\)/g, (all, said) => answers.some(a => same(a, said)) ? '___' : all);
function options(values) {
  let out = values.map(v => str(v).trim()).filter(Boolean);
  // a) b) c) typed into the options: the page letters them itself.
  if (out.length > 1 && out.every((v, i) => LETTER.exec(v)?.[1].toLowerCase() === 'abcdefgh'[i] || LETTER.exec(v)?.[1] === String(i + 1))) out = out.map(v => v.replace(LETTER, ''));
  return out.filter((v, i) => out.findIndex(o => o === v || same(o, v)) === i);
}
function answerAmong(answer, choices, before = choices) {
  const said = str(answer).trim();
  if (choices.includes(said)) return said;
  const loose = choices.filter(o => same(o, said) || same(o, said.replace(LETTER, '')));
  if (loose.length === 1) return loose[0];
  // “B”, “b)” or “Option B”.
  const letter = /^(?:option\s+)?\(?([a-h])[.)]?$/i.exec(said)?.[1];
  const named = letter ? before['abcdefgh'.indexOf(letter.toLowerCase())] : undefined;
  return named === undefined ? said : choices.find(o => same(o, named.replace(LETTER, ''))) ?? said;
}
const DECIDED = q => ['choice', 'categorise', 'odd'].includes(q.format);

function fixQuestion(q) {
  const raw = q.options.map(o => str(o).trim()).filter(Boolean);
  q.prompt = clean(q.prompt); q.answer = str(q.answer).trim(); q.acceptedAnswers = q.acceptedAnswers.map(a => a.trim()).filter((a, i, all) => a && a !== q.answer && all.indexOf(a) === i);
  q.options = options(q.options);
  if (DECIDED(q)) q.answer = answerAmong(q.answer, q.options, raw);
  if (q.format === 'gap') {
    if (gaps(q.answer) || same(q.prompt.replace('___', q.acceptedAnswers[0] ?? '\n'), q.answer)) q.answer = q.acceptedAnswers[0] ?? '';
    q.prompt = hidden(madeGap(q.prompt, q.answer), [q.answer, ...q.acceptedAnswers]);
    // A question with nothing missing in it asks for a short answer.
    if (!gaps(q.prompt) && /\?\s*$/.test(q.prompt)) q.format = 'shortAnswer';
  } else if (q.format === 'choice') q.prompt = hidden(q.prompt, [q.answer]);
  if (q.format === 'ordering' && bare(q.prompt).includes(bare(q.answer)) && count(q.answer) > 2) q.prompt = 'Put the words in order.';
  if (q.format === 'discussion' || q.format === 'writing') q.answer ||= 'Accept any clear answer that fits the task.';
  q.explanation = q.explanation.trim() || (q.answer ? `The answer is “${q.answer.slice(0, 200)}”.` : '');
  return q;
}
function questionFault(q) {
  if (!q.prompt) return 'It has no question.';
  if (!q.answer) return 'It has no answer.';
  if (['choice', 'categorise'].includes(q.format) && q.options.length < 2) return 'It needs at least two different options.';
  if (q.format === 'odd' && q.options.length < 3) return 'It needs at least three different words.';
  if (DECIDED(q) && !q.options.includes(q.answer)) return 'The answer must be exactly one of the options.';
  if (q.format === 'gap' && gaps(q.prompt) !== 1) return 'The sentence must have exactly one gap, written ___, and one answer for it.';
  if (q.format === 'choice' && gaps(q.prompt) > 1) return 'The sentence must have no more than one gap.';
  if (q.format === 'ordering' && count(q.answer) < 3) return 'The answer must be the whole sentence, with at least three words.';
  if (q.format === 'sentences' && q.options.length < 2) return 'The options must be the different sentences, in the right order.';
  if (q.format === 'highlight' && (!/\{\{[^{}]+\}\}/.test(q.answer) || q.answer.replace(/\{\{([^{}]+)\}\}/g, '$1').includes('{'))) return 'The answer must be the whole text, with each word to find inside {{double braces}}.';
  return '';
}

const ONE_GAP = ['gap', 'lettergap', 'wordform', 'drop', 'dropdown'];
function fixElement(e, ctx) {
  const d = e.data;
  e.prompt = clean(e.prompt); e.reason = e.reason.trim() || 'It suits the task.'; e.needs = [];
  if (Array.isArray(d.answers) && ['gap', 'shortAnswer', 'lettergap', 'wordform'].includes(e.kind)) d.answers = d.answers.map(a => str(a).trim()).filter((a, i, all) => a && all.indexOf(a) === i);
  if (['radio', 'dropdown', 'multi'].includes(e.kind)) {
    const raw = d.options.map(o => str(o).trim()).filter(Boolean); d.options = options(d.options);
    if (e.kind === 'multi') d.answers = [...new Set(d.answers.map(a => answerAmong(a, d.options, raw)))];
    else d.answer = answerAmong(d.answer, d.options, raw);
  }
  if (ONE_GAP.includes(e.kind)) {
    const known = d.answers ?? [d.answer];
    e.prompt = hidden(madeGap(e.prompt, known[0]), e.kind === 'wordform' ? [] : known);
    // A whole question isn't a sentence with something missing.
    if (!gaps(e.prompt) && /\?\s*$/.test(e.prompt)) {
      if (e.kind === 'dropdown') return { ...e, kind: 'radio' };
      if (e.kind === 'gap') return { ...e, kind: 'shortAnswer' };
    }
  }
  if (e.kind === 'match') {
    d.pairs = d.pairs.map(p => ({ left: p.left.trim(), right: p.right.trim() })).filter((p, i, all) => all.findIndex(o => same(o.left, p.left) && same(o.right, p.right)) === i);
    d.extras = d.extras.filter((x, i, all) => x.trim() && !d.pairs.some(p => same(p.right, x)) && all.findIndex(o => same(o, x)) === i);
  }
  if (e.kind === 'pq-categorise') {
    const cats = [];
    for (const c of d.cats) { const was = cats.find(o => same(o.name, c.name)); if (was) was.items.push(...c.items); else cats.push(c); }
    for (const c of cats) c.items = c.items.map(i => i.trim()).filter((v, i, all) => v && all.findIndex(o => same(o, v)) === i);
    d.cats = cats;
  }
  if (e.kind === 'pq-odd') { const odd = d.words[d.odd]; d.words = options(d.words); d.odd = Math.max(0, d.words.findIndex(w => same(w, odd))); }
  if (e.kind === 'pq-fix') {
    const at = d.sentence.toLowerCase().indexOf(d.wrong.trim().toLowerCase()); if (at >= 0 && d.wrong.trim()) d.wrong = d.sentence.slice(at, at + d.wrong.trim().length);
    d.fixes = d.fixes.map(f => f.trim()).filter(f => f && f !== d.wrong);
  }
  if (e.kind === 'pq-transform') { d.answers = d.answers.map(a => a.trim()).filter(Boolean); if (d.max && d.min > d.max) [d.min, d.max] = [d.max, d.min]; }
  if (e.kind === 'writing') { if (d.maxWords && d.minWords > d.maxWords) [d.minWords, d.maxWords] = [d.maxWords, d.minWords]; if (d.rubric === 'custom' && !d.criteria.length) d.rubric = 'none'; }
  if (e.kind === 'order' && bare(e.prompt).includes(bare(d.sentence)) && count(d.sentence) > 2) e.prompt = 'Put the words in order.';
  if (e.kind === 'pq-label') d.image = '';
  if (e.kind === 'pq-speaking') {
    d.images = [];
    // With pairs the time is for each of two speakers, and both turns have to fit in the task. No time disables Start.
    const most = Math.max(30, Math.floor(ctx.minutes * 60 / (d.pairs ? 2 : 1)));
    d.timer = d.timer < 5 ? Math.min(60, most) : Math.min(d.timer, most, 600);
  }
  if (e.kind.startsWith('ca-')) for (const card of d.cards) { card.picture = ''; if ('matchPicture' in card) card.matchPicture = ''; }
  if (e.kind === 'table') {
    const wide = Math.min(8, Math.max(d.headers.length, ...d.rows.map(r => r.length)));
    const fill = row => [...row.slice(0, wide), ...Array(Math.max(0, wide - row.length)).fill('')].map(blanks); d.headers = fill(d.headers); d.rows = d.rows.map(fill);
  }
  if (e.kind === 'dialogue') for (const turn of d.turns) { turn.text = blanks(turn.text); turn.speaker = turn.speaker.replace(/:\s*$/, '').trim(); }
  return e;
}
function elementFault(e, ctx) {
  const d = e.data, type = IMPORT_TYPE_BY_KIND.get(e.kind);
  if (e.kind === 'match') {
    if (d.pairs.length < 2) return 'It needs at least two different pairs.';
    if (d.pairs.some((p, i) => d.pairs.some((o, j) => j < i && (same(o.left, p.left) || same(o.right, p.right))))) return 'Each item must have its own match: no left side and no right side twice.';
  }
  if (e.kind === 'pq-categorise') { const all = d.cats.flatMap(c => c.items.map(bare)); if (new Set(all).size !== all.length) return 'Each item must belong to one category only.'; if (d.cats.length < 2) return 'It needs at least two categories.'; }
  if (e.kind === 'order' && count(d.sentence) < 3) return 'The sentence needs at least three words.';
  if (e.kind === 'pq-odd' && d.words.length < 3) return 'It needs at least three different words.';
  if (['pq-fix', 'pq-transform'].includes(e.kind) && !(d.fixes ?? d.answers).length) return 'It has no answer.';
  if (['gap', 'shortAnswer', 'radio', 'dropdown', 'truefalse', 'notgiven', 'multi', 'wordform', 'lettergap', 'drop'].includes(e.kind) && !e.prompt) return 'It has no question.';
  try {
    validate({ ...type.dataSchema }, d); checkImportElements([e], ctx.training);
  } catch (error) { return error.message; }
  return importRequirements([e]).find(message => !(message.startsWith('Label the image: attach') || message.startsWith('AI conversation: open the editor')
    || (message.startsWith('Complete the empty communicative cards') || message.startsWith('Spot the difference: add both pictures')) && ctx.pictures > 0)) ?? '';
}

/** A simple question in the shape of an element, for a part that has both. */
function asElements(questions) {
  const e = (kind, q, data) => ({ kind, prompt: q.prompt, reason: 'It suits the task.', feedback: str(q.explanation).slice(0, 1000), example: false, needs: [], data }), out = [];
  const of = format => questions.filter(q => q.format === format);
  for (const q of questions) {
    if (q.format === 'choice') out.push(gaps(q.prompt) === 1 ? e('dropdown', q, { options: q.options, answer: q.answer }) : e('radio', q, { options: q.options, answer: q.answer }));
    else if (q.format === 'gap' || q.format === 'shortAnswer') out.push(e(q.format, q, { answers: [q.answer, ...q.acceptedAnswers].map(a => a.slice(0, 200)) }));
    else if (q.format === 'ordering') out.push(e('order', q, { sentence: q.answer }));
    else if (q.format === 'writing') out.push(e('writing', q, { model: q.answer, minWords: 0, maxWords: 0, genre: '', rubric: 'none', criteria: [] }));
    else if (q.format === 'discussion') out.push(e('text', { ...q, prompt: '' }, { text: q.prompt }));
    else if (q.format === 'highlight') out.push(e('pq-highlight', q, { instruction: q.prompt, text: q.answer, penalty: false }));
    else if (q.format === 'sentences') out.push(e('pq-sentences', q, { items: q.options }));
    else if (q.format === 'odd') out.push(e('pq-odd', q, { words: q.options, odd: Math.max(0, q.options.indexOf(q.answer)), reason: true }));
    else if (q.format === 'matching' && q === of('matching')[0]) out.push(e('match', { ...q, prompt: '' }, { pairs: of('matching').map(m => ({ left: m.prompt, right: m.answer })), extras: [] }));
    else if (q.format === 'categorise' && q === of('categorise')[0]) out.push(e('pq-categorise', { ...q, prompt: '' }, { cats: [...new Set(of('categorise').flatMap(c => c.options))].map(name => ({ name, items: of('categorise').filter(c => c.answer === name).map(c => c.prompt) })).filter(c => c.items.length) }));
  }
  return out;
}

// ------------------------------------------------------------------ one part

const NAMED = /^([^:\n]{1,60}):\s*(\S[\s\S]*)$/;
const BOUNDS = { timeline: [2, 4], mind: [3, 8], venn: [3, 3], compare: [2, 4], cline: [3, 8], flow: [2, 8], steps: [2, 8], cycle: [3, 6], tree: [3, 7], quad: [4, 4], pyramid: [3, 5] };
function fixBlock(b) {
  const items = b.items.map(i => i.trim()).filter(Boolean), text = b.text.trim();
  if (['numberedList', 'bulletList', 'dialogue'].includes(b.kind)) {
    b.items = (items.length ? items : text.split('\n').map(l => l.trim()).filter(Boolean)).slice(0, 12); b.text = '';
    if (b.kind === 'dialogue' && (b.items.length < 2 || b.items.some(line => !NAMED.test(line)) || new Set(b.items.map(line => NAMED.exec(line)?.[1].trim())).size > 4)) return b.items.length ? { ...b, kind: 'paragraph', text: b.items.join('\n'), items: [] } : null;
    return b.items.length ? b : null;
  }
  b.text = [text, ...items].filter(Boolean).join('\n'); b.items = [];
  return b.text ? b : null;
}
function numbersOff(prompts) {
  // “1. …”, “2. …” typed before each question: the page numbers them itself.
  return prompts.length > 1 && prompts.every((p, i) => new RegExp(`^\\s*\\(?${i + 1}[.)]\\s+\\S`).test(p)) ? prompts.map(p => p.replace(NUMBER, '')) : prompts;
}
const ORDERED = choices => choices.every(o => /^[\p{Sc}]?\d/u.test(o)) || choices.some(o => /\b(?:all|none|both|neither) of|\b(?:above|below)\b/i.test(o));
/** The right answer isn't always in the same place. Only when it was for every one of them. */
function mixed(questions, get) {
  const rows = questions.map(get).filter(Boolean), lists = new Set(rows.map(r => r.options.join('\n')));
  if (rows.length < 3 || lists.size === 1 || rows.some(r => ORDERED(r.options)) || new Set(rows.map(r => r.options.indexOf(r.answer))).size > 1) return;
  rows.forEach((r, i) => { const at = r.options.indexOf(r.answer), to = [1, 0, 2, 1, 2, 0][i % 6] % r.options.length; if (at >= 0 && to !== at) [r.options[at], r.options[to]] = [r.options[to], r.options[at]]; });
}
function fixBody(body, ctx) {
  body.input = str(body.input).trim(); if ('instructions' in body) body.instructions = str(body.instructions).trim();
  body.blocks = body.blocks.map(fixBlock).filter(Boolean);
  body.definitions = body.definitions.filter(d => d.term.trim() && d.meaning.trim());
  body.visuals = body.visuals.map(v => {
    const wide = Math.min(4, Math.max(v.headers.length, ...v.rows.map(r => r.length))), fill = row => [...row.slice(0, wide), ...Array(Math.max(0, wide - row.length)).fill('—')].map(c => c.trim() || '—');
    return { title: v.title.trim() || 'Table', headers: fill(v.headers), rows: v.rows.map(fill) };
  }).filter(v => v.rows.length && v.headers.length > 1);
  // A drawing with the wrong number of places can't be drawn. Its words can always be a list.
  body.structures = body.structures.filter(s => {
    s.items = s.items.filter(i => i.label.trim()); s.title = s.title.trim() || 'Diagram';
    const [least, most] = BOUNDS[s.kind]; if (s.items.length > most && !['venn', 'quad'].includes(s.kind)) s.items = s.items.slice(0, most);
    if (s.items.length >= least && s.items.length <= most) return true;
    if (s.items.length && body.blocks.length < 8) { if (!body.blocks.length && body.input) { body.blocks.push({ kind: 'paragraph', title: '', text: body.input, items: [] }); } body.blocks.push({ kind: 'bulletList', title: '', text: '', items: s.items.map(i => i.text.trim() && i.text.trim() !== '—' ? `${i.label}: ${i.text}` : i.label) }); }
    return false;
  });
  body.questions = body.questions.map(fixQuestion);
  numbersOff(body.questions.map(q => q.prompt)).forEach((p, i) => { body.questions[i].prompt = p; });
  body.inlineElements = body.inlineElements.map(e => fixElement(e, ctx));
  const asked = body.inlineElements.filter(e => e.prompt); numbersOff(asked.map(e => e.prompt)).forEach((p, i) => { asked[i].prompt = p; });
  if (body.questions.length && body.inlineElements.length) { body.inlineElements = [...body.inlineElements, ...asElements(body.questions)]; body.questions = []; }
  const banks = body.inlineElements.filter(e => e.kind === 'bank');
  if (banks.length > 1) { banks[0].data.extras = [...new Set(banks.flatMap(b => b.data.extras))].slice(0, 20); body.inlineElements = body.inlineElements.filter(e => e.kind !== 'bank' || e === banks[0]); }
  // Exactly the same question twice.
  body.questions = body.questions.filter((q, i, all) => all.findIndex(o => o.format === q.format && same(o.prompt, q.prompt) && same(o.answer, q.answer)) === i || ['ordering'].includes(q.format) && all.findIndex(o => o.format === q.format && same(o.answer, q.answer)) === i);
  body.inlineElements = body.inlineElements.filter((e, i, all) => !e.prompt || all.findIndex(o => o.kind === e.kind && JSON.stringify([bare(o.prompt), o.data]) === JSON.stringify([bare(e.prompt), e.data])) === i);
  // One pair on its own isn't matching.
  if (body.questions.filter(q => q.format === 'matching').length === 1) for (const q of body.questions) if (q.format === 'matching') q.format = 'shortAnswer';
  mixed(body.questions, q => q.format === 'choice' && q);
  mixed(body.inlineElements, e => ['radio', 'dropdown'].includes(e.kind) && e.data);
  return body;
}

// ------------------------------------------------------------------ the whole reply

export const bodiesOf = task => [task, ...list(task.subTasks)];
const SHAPES = new Map();
const shapeFor = training => { if (!SHAPES.has(training)) SHAPES.set(training, taskCreationSchema(training)); return SHAPES.get(training); };
const ASKS = e => !['text', 'boxedText', 'heading', 'list', 'quote', 'reveal', 'ipa', 'stress', 'subst', 'phonchart', 'phoncard', 'dictcut', 'bank'].includes(e.kind) && (e.kind !== 'dialogue' || e.data.turns.some(t => gaps(t.text))) && (e.kind !== 'table' || [e.data.headers, ...e.data.rows].flat().some(gaps));
const answered = task => bodiesOf(task).some(b => b.questions.length || b.inlineElements.some(ASKS));
const formatFrom = task => {
  const kinds = bodiesOf(task).flatMap(b => [...b.questions.map(q => q.format), ...b.inlineElements.map(e => e.kind)]), has = (...n) => n.some(k => kinds.includes(k));
  return has('writing') ? 'writing' : has('matching', 'match') ? 'matching' : has('choice', 'radio', 'dropdown', 'truefalse') ? 'choice' : has('gap', 'drop', 'shortAnswer') ? 'gap' : has('pq-speaking', 'discussion') ? 'speaking' : 'reading';
};

const TALK = /^(?:(?:then|finally|after that|now|next),? )?(?:talk|discuss|tell|share|say|ask)\b/i;
/** Talking about questions after answering some is another action: a part of its own, so its numbers don't start again in the same list. */
function talkApart(task) {
  const apart = body => {
    const from = body.questions.findLastIndex(q => q.format !== 'discussion') + 1;
    if (!from || from === body.questions.length) return [body];
    // The instruction may say both: what is about talking goes with the talking.
    const said = body.instructions.split(/(?<=[.?!])\s+/), at = said.length > 1 && TALK.test(said.at(-1)) ? said.length - 1 : said.length, talk = said.slice(at).join(' ').replace(/^(?:then|finally|after that|now|next),? /i, '');
    const own = { ...body, instructions: said.slice(0, at).join(' '), questions: body.questions.slice(0, from) };
    return [own, { instructions: talk ? talk[0].toUpperCase() + talk.slice(1) : 'Say what you think.', input: '', blocks: [], structures: [], definitions: [], visuals: [], questions: body.questions.slice(from), inlineElements: [] }];
  };
  if (task.subTasks.length) { const parts = task.subTasks.flatMap(apart); if (parts.length <= 7) task.subTasks = parts; return; }
  const { instructions, input, blocks, structures, definitions, visuals, questions, inlineElements } = task, parts = apart({ instructions, input, blocks, structures, definitions, visuals, questions, inlineElements });
  if (parts.length > 1) Object.assign(task, { layout: 'stacked', instructions: '', input: '', blocks: [], structures: [], definitions: [], visuals: [], questions: [], inlineElements: [], subTasks: parts });
}

/**
 * The reply with every small fault put right. `media` false: a lesson in My Files, which has no recordings or pictures made
 * for it. `minutes`: the length asked for, for everything together, or null.
 */
export function putRight(value, { training = false, media = true, minutes = null, most = 4, messy = false } = {}) {
  const schema = shapeFor(training), copy = shaped(schema, value, schema);
  for (const field of ['title', 'rationale', 'differentiation', 'recycling']) copy[field] = copy[field].trim() || 'None.';
  copy.tasks = copy.tasks.slice(0, most).map((task, n) => {
    task.stageId = 'tool'; task.roles = []; task.versions = [];
    task.minutes = Math.min(60, Math.max(1, task.minutes)); if (minutes && copy.tasks.length === 1) task.minutes = minutes;
    task.teacherOnlyInput = task.teacherOnlyInput.trim(); task.teacherNotes = task.teacherNotes.trim() || 'None.';
    task.subTasks = task.subTasks.map(p => fixBody(p, { minutes: task.minutes })).filter(p => p.instructions || p.input || p.blocks.length || p.questions.length || p.inlineElements.length || p.visuals.length || p.structures.length);
    fixBody(task, { minutes: task.minutes });
    // One action isn't a part: it is the task.
    if (task.subTasks.length === 1 && !task.questions.length && !task.inlineElements.length) {
      const [only] = task.subTasks, text = b => b.blocks.length ? b.blocks : b.input ? [{ kind: 'paragraph', title: '', text: b.input, items: [] }] : [], blocks = task.blocks.length || only.blocks.length ? [...text(task), ...text(only)] : [];
      if (blocks.length <= 8) Object.assign(task, { instructions: only.instructions || task.instructions, input: blocks.length ? '' : [task.input, only.input].filter(Boolean).join('\n'), blocks, definitions: [...task.definitions, ...only.definitions].slice(0, 12), structures: [...task.structures, ...only.structures].slice(0, 2), visuals: [...task.visuals, ...only.visuals].slice(0, 2), questions: only.questions, inlineElements: only.inlineElements, subTasks: [] });
    }
    talkApart(task);
    // The first part has no instruction of its own, but the task has one.
    const bareFirst = task.subTasks[0]; if (bareFirst && !bareFirst.instructions && task.instructions) { bareFirst.instructions = task.instructions; task.instructions = ''; }
    task.mediaPlan = media ? task.mediaPlan.slice(0, 2).map(asset => {
      asset.title = asset.title.trim() || task.title || 'Picture';
      if (asset.kind === 'image') { asset.lines = []; asset.alt = asset.alt.trim() || asset.title; if (!asset.sourceRef && !['photo', 'editorial'].includes(asset.style)) asset.style = 'editorial'; }
      else { asset.style = ''; asset.prompt = ''; asset.alt = ''; asset.lines = asset.sourceRef ? [] : asset.lines.filter(l => l.text.trim()).map(l => ({ ...l, speaker: l.speaker.trim() || 'Speaker', ...(messy && !l.begins ? { begins: 'after' } : {}) })); }
      return asset;
    }).filter(a => a.sourceRef || (a.kind === 'image' ? a.prompt.trim() : a.lines.length)) : [];
    const spoken = task.mediaPlan.filter(a => a.kind === 'audio' && !a.sourceRef);
    if (media && task.format === 'listening' && !task.mediaPlan.some(a => a.kind === 'audio') && task.mediaPlan.length < 2) {
      // The script is there, but nobody was asked to read it out.
      const lines = task.teacherOnlyInput.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const said = NAMED.exec(l); return { speaker: (said?.[1] ?? 'Speaker').slice(0, 40), text: (said?.[2] ?? l).slice(0, 600), ...(messy ? { begins: 'after' } : {}) }; }).slice(0, 18);
      if (lines.length) { const asset = { sourceRef: '', style: '', kind: 'audio', title: task.title.slice(0, 100) || 'Recording', prompt: '', alt: '', lines }; task.mediaPlan.push(asset); spoken.push(asset); }
    }
    if (spoken.length) {
      const script = spoken.flatMap(a => a.lines).map(l => l.text.trim()).join('\n');
      if (task.format === 'listening') task.teacherOnlyInput = script;
    }
    if (!media && task.format === 'listening') task.format = formatFrom(task);
    if (task.format !== 'reading' && !answered(task) && !list(copy.tasks).slice(0, n).length && bodiesOf(task).some(b => b.blocks.length || b.input.length > 200)) task.format = 'reading';
    if (!task.title.trim()) task.title = (bodiesOf(task).map(b => b.instructions).find(Boolean) ?? 'Task').split(/[.?!]/)[0].slice(0, 80) || 'Task';
    return task;
  });
  if (minutes && copy.tasks.length > 1) {
    const all = copy.tasks.reduce((sum, t) => sum + t.minutes, 0); let left = minutes;
    copy.tasks.forEach((t, i) => { t.minutes = i === copy.tasks.length - 1 ? Math.max(1, left) : Math.max(1, Math.min(left - (copy.tasks.length - 1 - i), Math.round(t.minutes * minutes / all))); left -= t.minutes; });
  }
  // Four pictures and eight files is the most one request can prepare.
  let pictures = 0; for (const t of copy.tasks) t.mediaPlan = t.mediaPlan.filter(a => a.kind !== 'image' || ++pictures <= 4);
  return copy;
}

// The most words in one text for a level, unless the teacher asked for a length. Ours, from what learners can read in the
// time a task takes. A text is only sent back when it is well past it.
export const LONGEST_TEXT = { 'Pre-A1': 80, A1: 140, A2: 220, B1: 400, B2: 650, C1: 950, C2: 1200 };
const NUMBERS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20 };
/** “ten questions”, “6 gap-fill sentences”: how many the teacher asked for, or 0 when they didn't say, or said it twice. */
export function askedFor(direction) {
  const found = [...str(direction).toLowerCase().matchAll(/\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)\s+(?:[\w/-]+\s+){0,2}(?:questions|items|gaps|statements|sentences)\b/g)].map(m => NUMBERS[m[1]] ?? Number(m[1]));
  return found.length === 1 && found[0] <= 30 ? found[0] : 0;
}
const itemsIn = task => bodiesOf(task).reduce((n, b) => n + b.questions.length + b.inlineElements.filter(ASKS).reduce((m, { kind, data: d }) => m + (kind === 'match' ? d.pairs.length : kind === 'pq-matching' ? d.statements.length : kind === 'pq-categorise' ? d.cats.flatMap(c => c.items).length
  : kind === 'pq-speaking' ? Math.max(1, d.questions.length) : kind === 'table' ? d.answers.length : kind === 'dialogue' ? d.turns.flatMap(t => t.answers).length : kind === 'pq-gapped' ? d.removed.length : kind === 'pq-pairs' ? d.items.length : d.cards?.length ?? d.words?.length ?? 1), 0), 0);
const textsOf = body => [['input', body.input], ...body.blocks.map((b, i) => [`blocks.${i}.text`, b.text])].filter(([, t]) => count(t) > 25);
const solved = q => q.format ? ['gap', 'choice'].includes(q.format) && gaps(q.prompt) === 1 && [q.prompt.replace('___', q.answer)] : ONE_GAP.includes(q.kind) && gaps(q.prompt) === 1 && !q.example && (q.data.answers ?? [q.data.answer]).map(a => q.prompt.replace('___', a));

/**
 * What a writer has to look at again: `{ at, what, issue }`. `at` is where it is (“tasks.0.subTasks.1.questions.2”), `what`
 * is the kind of piece: question, element, answers (the questions of a part), more (some questions more), pictures, text or
 * instructions. `check(task, tasks)` adds the caller's own checks of a task and throws.
 */
export function faultsIn(value, { training = false, level = '', direction = '', minutes = null, howMany = null, media = true, kept = false, check = () => {} } = {}) {
  const faults = [], add = (at, what, issue) => { if (!faults.some(f => f.at === at && f.what === what)) faults.push({ at, what, issue }); };
  const anyLength = /\d{3,}|\blong(?:er)?\b|\bwords\b/i.test(direction);
  value.tasks.forEach((task, i) => {
    const root = `tasks.${i}`, pictures = task.mediaPlan.filter(a => a.kind === 'image').length, before = faults.length;
    bodiesOf(task).forEach((body, n) => {
      const at = n ? `${root}.subTasks.${n - 1}` : root;
      if (n ? !body.instructions : !task.subTasks.length && !body.instructions) add(at, 'instructions', 'It has no instruction.');
      const told = bare([task.instructions, body.instructions].join(' ')), read = ['reading', 'listening'].includes(task.format) ? '' : bare([...textsOf(task), ...(n ? textsOf(body) : [])].map(([, t]) => t).join(' '));
      const given = q => (solved(q) || []).some(s => count(s) > 3 && (told.includes(bare(s)) || read.includes(bare(s))));
      body.questions.forEach((q, j) => { const issue = questionFault(q) || (given(q) ? 'The instruction or the text already shows this sentence with its answer. Write a different sentence that practises the same thing.' : ''); if (issue) add(`${at}.questions.${j}`, 'question', issue); });
      body.inlineElements.forEach((e, j) => { const issue = elementFault(e, { training, pictures }) || (given(e) ? 'The instruction or the text already shows this sentence with its answer. Write a different sentence that practises the same thing.' : ''); if (issue) add(`${at}.inlineElements.${j}`, 'element', issue); });
      const pairs = body.questions.map((q, j) => [q, j]).filter(([q]) => q.format === 'matching');
      for (const [q, j] of pairs) if (pairs.some(([o, k]) => k < j && (same(o.prompt, q.prompt) || same(o.answer, q.answer)))) add(`${at}.questions.${j}`, 'question', 'Another pair in this set has the same item or the same match. Each item must have its own match.');
      const judged = [...body.questions.map((q, j) => [`${at}.questions.${j}`, 'question', q.format === 'choice' && q.options.length === 2 && q.options.some(o => same(o, 'true')) ? q.answer : '']), ...body.inlineElements.map((e, j) => [`${at}.inlineElements.${j}`, 'element', ['truefalse', 'notgiven'].includes(e.kind) ? e.data.answer : ''])].filter(([, , a]) => a);
      if (judged.length > 3 && new Set(judged.map(([, , a]) => bare(a))).size === 1) for (const k of [1, judged.length - 1]) add(judged[k][0], judged[k][1], `All ${judged.length} statements have the answer “${judged[0][2]}”. Change this one so that its answer is ${same(judged[0][2], 'true') ? 'False' : 'True'}, and it can still be judged from the text.`);
      const longest = LONGEST_TEXT[level];
      if (longest && !anyLength) for (const [path, text] of textsOf(body)) {
        const length = count(text), sentences = text.split(/[.!?]+\s/).filter(s => count(s) > 1).length || 1;
        if (length > longest * 1.6) add(`${at}.${path}`, 'text', `It has ${length} words. Use about ${longest} for ${level} and keep everything the questions ask about.`);
        else if (['Pre-A1', 'A1', 'A2'].includes(level) && length > 40 && length / sentences > (level === 'A2' ? 19 : 15)) add(`${at}.${path}`, 'text', `Its sentences are too long for ${level}. Use short sentences and keep everything the questions ask about.`);
      }
    });
    const last = task.subTasks.length ? `${root}.subTasks.${task.subTasks.length - 1}` : root, onlyText = /\b(?:only|just|without (?:any )?questions|no questions)\b/i.test(direction) && task.format === 'reading';
    if (!answered(task) && !onlyText && !task.trainingTool) add(last, 'answers', 'Learners have nothing to answer or do here. Write the questions this instruction needs, each with its answer.');
    const asked = value.tasks.length === 1 && !onlyText ? askedFor(direction) : 0, has = itemsIn(task);
    if (asked > has && has && !faults.some(f => f.what === 'answers')) add(last, 'more', `The teacher asked for ${asked} and there are ${has}. Write ${Math.min(12, asked - has)} more like them.`);
    if (!media && !kept) { const looks = /\b(?:listen to the (?:recording|audio|conversation|dialogue)|look at the (?:pictures?|photos?|photographs?|images?))\b/i; bodiesOf(task).forEach((b, n) => { if (looks.test(b.instructions)) add(n ? `${root}.subTasks.${n - 1}` : root, 'instructions', 'There is no recording or picture in this task. Say what learners do with the text that is here.'); }); }
    // The caller's check may say which questions it means (`at`, inside the task); otherwise it is about the pictures.
    if (faults.length === before) try { check(task, value.tasks, i); } catch (error) { for (const at of error.at ?? ['']) add(at ? `${root}.${at}` : root, at ? (/questions\.\d+$/.test(at) ? 'question' : /inlineElements\.\d+$/.test(at) ? 'element' : 'text') : media ? 'pictures' : 'answers', error.message); }
    // Whatever is left that the lesson itself would refuse, as near to its place as it can be found.
    if (faults.length === before) {
      const alone = t => { checkActivities({ ...value, tasks: [t] }, { stages: [{ id: 'tool', minutes: t.minutes }] }, training, true); };
      try { alone(task); } catch (error) {
        const parts = task.subTasks.map((p, n) => { try { alone({ ...task, format: 'reading', questions: [], inlineElements: [], input: '', blocks: [], structures: [], visuals: [], subTasks: [p] }); return -1; } catch { return n; } }).filter(n => n >= 0);
        add(parts.length ? `${root}.subTasks.${parts[0]}` : root, 'answers', error.message);
      }
    }
  });
  if (howMany && value.tasks.length < howMany) add('tasks', 'tasks', `The teacher asked for ${howMany} tasks and there are ${value.tasks.length}.`);
  if (!value.tasks.length) add('tasks', 'tasks', 'There is no task.');
  return faults;
}

// ------------------------------------------------------------------ asking for one piece again

const text = (maxLength, minLength = 1) => ({ type: 'string', minLength, maxLength });
const object = properties => ({ type: 'object', additionalProperties: false, properties, required: Object.keys(properties) });
const oneQuestion = structuredClone(activitySchema.properties.tasks.items.properties.questions.items);
export const placeAt = (value, at) => at.split('.').reduce((node, step) => node?.[step], value);
/** The format of one rewritten piece. */
export function pieceSchema(value, { at, what }) {
  if (what === 'question') return oneQuestion;
  if (what === 'element') { const { kind } = placeAt(value, at); return object({ kind: { type: 'string', enum: [kind] }, prompt: text(5000, 0), feedback: text(1000, 0), data: IMPORT_TYPE_BY_KIND.get(kind).dataSchema }); }
  if (what === 'answers' || what === 'more') return object({ questions: { type: 'array', minItems: 1, maxItems: 12, items: oneQuestion } });
  if (what === 'pictures') return object({ instructions: text(2500, 0), mediaPlan: { type: 'array', minItems: 0, maxItems: 2, items: structuredClone(mediaSchema) } });
  return object({ text: text(what === 'text' ? 12000 : 2500) });
}
/** The rewritten pieces in their places. A piece that didn't come back is left as it was. */
export function withFixes(value, faults, pieces) {
  const next = structuredClone(value);
  faults.forEach(({ at, what }, i) => {
    const piece = pieces[i]; if (!piece) return;
    const steps = at.split('.'), last = steps.pop(), holder = placeAt(next, steps.join('.')), here = placeAt(next, at);
    if (what === 'question') holder[last] = piece;
    else if (what === 'element') holder[last] = { ...here, ...piece };
    else if (what === 'text') holder[last] = piece.text;
    else if (what === 'instructions') here.instructions = piece.text;
    else if (what === 'answers') { here.questions = piece.questions; here.inlineElements = here.inlineElements.filter(e => ['text', 'boxedText', 'dialogue', 'heading', 'list', 'quote'].includes(e.kind)); }
    else if (what === 'more') here.questions = [...here.questions, ...piece.questions];
    else if (what === 'pictures') { here.mediaPlan = piece.mediaPlan; if (piece.instructions.trim()) (here.subTasks[0] ?? here).instructions = piece.instructions; }
  });
  return next;
}
/** Without the questions that still aren't right, when enough others are left: `{ value, left }`, or null. */
export function without(value, faults) {
  // A missing question more, or a text that is still long, is no reason to lose a task.
  const real = faults.filter(f => !['more', 'text', 'tasks'].includes(f.what) || f.what === 'tasks' && !value.tasks.length);
  if (real.some(f => !['question', 'element'].includes(f.what))) return null;
  const next = structuredClone(value), gone = new Map();
  for (const { at } of real) { const steps = at.split('.'), index = Number(steps.pop()), rows = steps.join('.'); gone.set(rows, [...(gone.get(rows) ?? []), index]); }
  for (const [at, indexes] of gone) {
    const steps = at.split('.'), name = steps.pop(), body = placeAt(next, steps.join('.')), rest = body[name].filter((_, i) => !indexes.includes(i));
    if (rest.length < 3 || indexes.length > rest.length) return null;
    body[name] = rest;
  }
  return { value: next, left: real.length };
}
