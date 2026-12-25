// The short lines a teacher reads while the AI works. Most are ours, written from facts the server knows.
// A few come from a review ("Question 3 had two right answers"): those are kept only when they read like
// something a colleague would say, and never when they carry our own working words.
const INTERNAL = /[{}[\]`<>|\\_=]|https?:|\/\w+\/|\b(?:schema|json|prompt|system|token|model|provider|api|field|array|string|null|boolean|enum|object|payload|contract|validat\w*|criteri\w+|score[ds]?|guidance|guideline\w*|principle\w*|standards?|policy|instruct(?:ed|ion set)|metadata|currentdraft|editorial\w*|inlineelements?|mediaplan|teacheronly\w*|stage ?id|subtasks?|questionid|taskid|pq|ca|tt|repair\w*|output|input|native|element kind|openai|gpt|claude|anthropic|gemini|deepseek|google|chatgpt)\b/i;
export const LONGEST_NOTE = 140;

/** The line as it may be shown, or '' when it can't be. */
export function teacherNote(text) {
  if (typeof text !== 'string') return '';
  let line = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!line) return '';
  line = line.replace(/\bstudent(s?)\b/gi, (word, s) => (word[0] === 'S' ? 'Learner' : 'learner') + s).replace(/!+/g, '.')
    .replace(/(\w)'(\w)/g, '$1’$2').replace(/"([^"]*)"/g, '“$1”').replace(/\p{Extended_Pictographic}/gu, '').trim();
  if (line.length > LONGEST_NOTE) {
    const first = /^.{12,}?[.?…](?=\s|$)/.exec(line)?.[0] ?? '';
    if (!first || first.length > LONGEST_NOTE) return '';
    line = first;
  }
  if (INTERNAL.test(line)) return '';
  line = line[0].toUpperCase() + line.slice(1);
  return /[.?…”]$/.test(line) ? line : line + '.';
}
/** Lines from a review, with one plain line instead when none of them can be shown. */
export function reviewNotes(notes, general = 'One part needed another look, so we’ve rewritten it.') {
  const lines = [...new Set((Array.isArray(notes) ? notes : []).map(teacherNote).filter(Boolean))].slice(0, 6);
  return lines.length ? lines : [general];
}

// Our own checks speak to the server log. These are the same findings for a teacher.
const FOUND = [
  [/one blank/i, 'One gap sentence didn’t have exactly one gap.'],
  [/choice key/i, 'One question didn’t have one clear right answer.'],
  [/odd-one-out/i, 'The odd one out wasn’t clear.'],
  [/ordering needs/i, 'Two of the sentences to put in order were the same.'],
  [/highlight answers/i, 'The words to highlight weren’t marked clearly.'],
  [/missing questions|must retain a learner response/i, 'Learners had nothing to answer in one part.'],
  [/visual rows/i, 'A table had a row that didn’t match its headings.'],
  [/dialogue needs/i, 'The dialogue didn’t show clearly who says what.'],
  [/diagram has/i, 'A diagram had the wrong number of parts.'],
  [/private script|audio mediaplan/i, 'The listening task needed its script.'],
  [/requested picture|picture in the activity/i, 'The picture you asked for was missing.'],
  [/timings|add up/i, 'The timings didn’t add up.'],
  [/answer/i, 'One answer needed another look.'],
  [/text rule failed|schema rule text/i, 'One part was empty or too long.'],
];
export function findingNote(message) {
  const text = String(message ?? '');
  return FOUND.find(([test]) => test.test(text))?.[1] ?? 'One part wasn’t finished, so we’re putting it right.';
}

const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
/** What the job read before it started, from facts only. */
export function readingNotes({ level, tasks = [], images = 0, recordings = 0, first = false, lesson = '' } = {}) {
  const notes = [];
  if (level && level !== 'Mixed') notes.push(`Writing for ${/^[A-C][12]/.test(level) ? level : 'your class'}${/^[A-C][12]/.test(level) ? ' learners' : ''}.`);
  const titles = tasks.filter(title => typeof title === 'string' && title.trim() && title.length <= 40).slice(-2).map(title => `“${title.trim()}”`);
  if (first) notes.push('This lesson is empty so far, so it starts here.');
  else if (tasks.length > 1 && titles.length) notes.push(`I’ve read your ${tasks.length} tasks. The last ${titles.length === 2 ? 'two are' : 'one is'} ${list(titles)}.`);
  else if (titles.length) notes.push(`I’ve read ${titles[0]}.`);
  else if (lesson) notes.push('I’ve read your lesson.');
  if (images || recordings) notes.push(`${[images && `${images} ${images === 1 ? 'picture' : 'pictures'}`, recordings && `${recordings} ${recordings === 1 ? 'recording' : 'recordings'}`].filter(Boolean).join(' and ')} from My Files could fit.`);
  return notes;
}

// A review a teacher is watching also says, in one plain line each, what it found. Asked for only then, so a
// review nobody watches is the request it always was. The lines are taken out before the review is used or kept.
const notesSchema = { type: 'array', minItems: 0, maxItems: 6, items: { type: 'string', minLength: 1, maxLength: LONGEST_NOTE } };
const notesInstructions = '\nNOTES: Also return notes for the teacher who is watching: one short plain sentence for each thing that needs changing, as a colleague would say it, for example "Question 3 had two right answers." At most 120 characters each, in British English. Say learners, never students. Say only what you found in the material, never how you checked it or what you were told to check. Return [] when nothing needs changing.';
export const withNotes = (args, watched) => !watched ? args : { ...args,
  schema: { ...args.schema, properties: { ...args.schema.properties, notes: notesSchema }, required: [...args.schema.required, 'notes'] },
  instructions: args.instructions + notesInstructions };
/** Takes the lines out of a review’s reply, and gives the reply back as it is without them. */
export function takeNotes(reply) {
  if (!reply?.value || !Object.hasOwn(reply.value, 'notes')) return { reply, notes: [] };
  const { notes, ...value } = reply.value;
  return { reply: { ...reply, value }, notes: Array.isArray(notes) ? notes : [] };
}
