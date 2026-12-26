// How a piece of writing or a conversation is marked. The ready-made guides are described in our own words, for a
// teacher and for the job that suggests marks. A school's own guide and a teacher's own are kept in `guides/{id}`.
// The browser and the functions both read this file, so a mark means the same everywhere.

/** A word or two on what each mark looks like. `marks` runs from the top mark down. `task`: it is about
 *  doing what was asked, so a text that is well short can't be given all of it. */
const c = (name, max, looks, marks, teacher = false, task = false) => ({ name, max, looks, marks, ...(teacher ? { teacher: true } : {}), ...(task ? { task: true } : {}) });

export const READY_GUIDES = [
  { id: 'ielts-writing', kind: 'write', name: 'IELTS essay', about: 'Bands 0 to 9', scale: 'bands', criteria: [
    c('Task response', 9, 'Is every part of the question answered, with a clear opinion and reasons?', [[8, 'every part answered fully, with ideas that are explained and backed up'], [7, 'every part answered and a clear opinion; an idea or two could go further'], [6, 'the question is answered, but some ideas are thin or not clearly linked to it'], [5, 'only part of the question is answered, or there is little to back the ideas up'], [4, 'the answer is very short, or mostly about something else']], false, true),
    c('Coherence and cohesion', 9, 'Can you follow it easily? Paragraphs, order and linking words.', [[8, 'you never have to read a sentence twice; the links do their job quietly'], [7, 'a sensible order, one point to a paragraph, with a small slip in linking here and there'], [6, 'you can see the plan; some links are missing, or the same few are used again and again'], [5, 'some order, but ideas jump or paragraphs are unclear'], [4, 'hard to see how the ideas fit together']]),
    c('Vocabulary', 9, 'Is there enough range, and are the words the right ones?', [[8, 'exact words, well chosen, and hardly ever a wrong one'], [7, 'some well-chosen, less usual words, with the odd one that doesn’t fit'], [6, 'says what is needed; more ambitious words are sometimes wrong but you still understand'], [5, 'the same words come back, and wrong ones stand out'], [4, 'basic words only, and mistakes make some parts hard to understand']]),
    c('Grammar', 9, 'Are there different kinds of sentence, and how many are correct?', [[8, 'sentences are varied, and you have to look for a mistake'], [7, 'short and long sentences, with more right than wrong'], [6, 'short sentences are safe and longer ones are tried; the mistakes don’t hide the meaning'], [5, 'the same sentence shape most of the time, with mistakes that sometimes make you stop'], [4, 'mostly short simple sentences, with mistakes in most of them']]),
  ] },
  { id: 'b2-writing', kind: 'write', name: 'B2 First essay', about: 'Out of 20', scale: 'points', criteria: [
    c('Content', 5, 'Is everything the task asks for there?', [[5, 'all the points in the task are there, each with something said about it'], [3, 'most of it is there; something small is missing or off the point'], [1, 'a lot is missing or about something else']], false, true),
    c('Communicative achievement', 5, 'Is it right for its reader and its kind of text?', [[5, 'you want to keep reading, and it sounds right for its reader from start to finish'], [3, 'it mostly sounds right for its reader, and the main ideas arrive'], [1, 'the style often doesn’t fit the task']]),
    c('Organisation', 5, 'Is it well ordered and well linked?', [[5, 'well ordered, with a variety of linking'], [3, 'generally well ordered, with common linking words'], [1, 'simple linking only, and the order is not always clear']]),
    c('Language', 5, 'Range and accuracy of words and grammar.', [[5, 'varied words and sentences; a slip doesn’t slow you down'], [3, 'safe, common language used well; you understand it even where it goes wrong'], [1, 'basic language, and mistakes sometimes hide the meaning']]),
  ] },
  { id: 'ielts-speaking', kind: 'talk', name: 'IELTS speaking', about: 'Bands 0 to 9', scale: 'bands', criteria: [
    c('Fluency', 9, 'Can they keep going, and do their answers hang together? You hear this, so you mark it.', [[8, 'talks easily and builds on each idea; any pause is for thinking, not for English'], [7, 'gives long answers comfortably, going back now and then to fix something'], [6, 'tries to say more than the minimum, and now and then the point gets lost'], [5, 'gets there, but with many stops, repeats and new starts'], [4, 'one-line answers, joined with “and” or not joined']], true),
    c('Vocabulary', 9, 'Is there enough range to say what they mean?', [[8, 'a word for almost everything, and an easy way round when there isn’t'], [7, 'some well-chosen, less usual words, with the odd one that doesn’t fit'], [6, 'can explain most things, even without the exact word'], [5, 'fine for daily life; stuck when the topic changes'], [4, 'common words only, with gaps where a word is missing']]),
    c('Grammar', 9, 'Are there different kinds of sentence, and how many are correct?', [[8, 'sentences are varied, and mistakes are rare'], [7, 'longer sentences come easily, and more are right than wrong'], [6, 'tries longer sentences too; the slips in them seldom confuse'], [5, 'short sentences are mostly right; longer ones usually go wrong'], [4, 'mostly simple sentences, with frequent mistakes']]),
    c('Pronunciation', 9, 'Is it easy to understand them? You hear this, so you mark it.', [], true),
  ] },
  { id: 'b2-speaking', kind: 'talk', name: 'B2 First speaking', about: 'Out of 20', scale: 'points', criteria: [
    c('Grammar and vocabulary', 5, 'Range and control of words and grammar.', [[5, 'short sentences are right and many longer ones too, with words for more than daily life'], [3, 'short sentences are right, with words for daily life'], [1, 'some short sentences are right, with words for a few well-known subjects']]),
    c('Longer answers', 5, 'Do answers go further, stay on the point and hang together?', [[5, 'gives full answers that stay with the question, one idea leading to the next'], [3, 'says more than a phrase, and mostly about the question'], [1, 'answers are short, with a lot of repeating']]),
    c('Pronunciation', 5, 'Is it easy to understand them? You hear this, so you mark it.', [], true),
    c('Working together', 5, 'Do they start, answer and keep the conversation moving?', [[5, 'asks as well as answers, and takes the talk somewhere new'], [3, 'answers what is asked, and seldom needs a push'], [1, 'waits to be asked, and needs help to go on']]),
  ] },
];
export const readyGuide = id => READY_GUIDES.find(g => g.id === id) ?? null;

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
/** A guide as it was saved, made whole: names, what each is out of, and which only a teacher can mark. */
export function cleanGuide(g) {
  const criteria = (Array.isArray(g?.criteria) ? g.criteria : []).slice(0, 8).map(x => ({
    name: text(x?.name, 60), max: Math.max(1, Math.min(20, Math.round(Number(x?.max)) || 5)), looks: text(x?.looks, 300),
    marks: (Array.isArray(x?.marks) ? x.marks : []).slice(0, 10).map(m => (Array.isArray(m) ? { at: m[0], says: m[1] } : m)).map(m => ({ at: Number(m?.at) || 0, says: text(m?.says, 300) })).filter(m => m.says),
    ...(x?.teacher === true || isHeard(x?.name) ? { teacher: true } : {}),
  })).filter(x => x.name);
  return { id: text(g?.id, 100), kind: ['talk', 'pronunciation'].includes(g?.kind) ? g.kind : 'write', name: text(g?.name, 80) || 'Your own guide', scale: g?.scale === 'bands' ? 'bands' : 'points', criteria };
}
/** Pronunciation and fluency can only be heard: words on a page never say how they sounded, how fast or with what pauses. */
export const isHeard = name => /pronunc|intonation|accent|word stress|fluen|hesitat|\bpaus|\bpace\b|\brhythm/i.test(String(name ?? ''));

/** What goes with a task: names and what each is out of, and nothing else. Learners can read it. */
export const guideForTask = g => ({ id: g.id, name: g.name, scale: g.scale, criteria: g.criteria.map(x => ({ name: x.name, max: x.max, ...(x.teacher ? { teacher: true } : {}) })) });

/** The guide kept with a task, made whole; null when it has no criteria. */
export function cleanTaskGuide(g) {
  const all = cleanGuide(g);
  return all.criteria.length ? guideForTask(all) : null;
}

export const isPoint = (v, max) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max && Number.isInteger(v * 2);
/** The mark for the whole piece, or null while any criterion has none. Bands are the average, to the nearest half with
 *  a quarter going up; points are added up. */
export function wholeMark(guide, crit) {
  const all = guide?.criteria ?? [];
  if (!all.length || all.some(x => !isPoint(crit?.[x.name], x.max))) return null;
  const sum = all.reduce((n, x) => n + crit[x.name], 0);
  return guide.scale === 'bands' ? Math.round((sum / all.length) * 2) / 2 : sum;
}
export const markOutOf = guide => (guide?.scale === 'bands' ? Math.max(...guide.criteria.map(x => x.max)) : (guide?.criteria ?? []).reduce((n, x) => n + x.max, 0));
export const sayMark = (guide, mark) => (guide?.scale === 'bands' ? `Band ${mark % 1 ? mark : mark + '.0'}` : `${mark} out of ${markOutOf(guide)}`);
