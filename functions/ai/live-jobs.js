// What a teacher watches in the jobs outside lesson making: importing, adapting, definitions, flashcards, games,
// songs, dialogues, video plans and the rest. As in live-views.js, each view names every part it shows; anything
// else in a reply (picture prompts, performance directions, evidence ids, reasons) stays on the server.
import { isLive, liveChangeTo, liveDraft, liveNote, liveStage, liveView } from './live.js';
import { savedPart, tasksView } from './live-views.js';
import { fromImportModel } from './import-model.js';
import { IMPORT_TYPE_BY_KIND } from './import-types.js';

const text = (value, most = 6000) => typeof value === 'string' ? value.slice(0, most).trim() : '';
const list = value => Array.isArray(value) ? value.filter(v => v !== undefined && v !== null) : [];
const under = (open, ...path) => !!open && path.every((step, i) => open[i] === step);
const words = value => ({ type: 'text', text: value });
const strong = value => ({ type: 'text', text: value, marks: [{ type: 'bold' }] });
const line = (...content) => ({ type: 'paragraph', content: content.filter(node => node?.text || node?.type === 'hardBreak') });
/** Editor content from lines: each one a string, or a label and what it says. */
const lines = (...rows) => {
  const content = rows.flatMap(row => Array.isArray(row) ? text(row[1]) ? [line(strong(row[0] + ' '), words(text(row[1])))] : [] : text(row).split('\n').filter(x => x.trim()).map(x => line(words(x))));
  return content.length ? { type: 'doc', content } : undefined;
};
const page = (title, parts, look) => parts.length ? { title, ...(look ? { look } : {}), parts } : null;

// ------------------------------------------------------------------ a page of cards or lines

export const flashcardsView = value => page('', list(value.cards).filter(card => text(card.expression)).map(card => ({ title: text(card.expression, 300), content: lines(card.meaning, card.example) })), 'cards');

export const gameView = value => {
  const rounds = list(value.rounds).filter(round => text(round.prompt));
  return page('', rounds.map(round => ({ title: text(round.prompt, 1200), content: lines(['Answer:', round.answer], ['Other choices:', list(round.choices).map(c => text(c, 300)).filter(Boolean).join(' · ')]) })), 'cards');
};

export const definitionView = word => value => {
  const data = value.data ?? {};
  const content = lines(data.meaning, data.example, ['Forms:', data.forms], ['Word family:', data.family], ['Patterns:', data.patterns], ['Goes with:', data.collocations], ['Similar words:', data.synonyms], ['Opposites:', data.antonyms], ['Common mistakes:', data.mistakes],
    ...list(value.translations).filter(t => text(t.language)).map(t => [text(t.language, 60) + ':', t.text]));
  return content ? page('', [{ title: word, ...(text(data.pos) ? { meta: text(data.pos, 40) } : {}), content }]) : null;
};

export const lyricsView = value => {
  const verses = text(value.lyrics).split(/\n\s*\n/).map(verse => verse.split('\n').map(row => row.trim()).filter(Boolean)).filter(verse => verse.length);
  return verses.length ? page('', [{ title: '', content: { type: 'doc', content: verses.map(verse => line(...verse.flatMap((row, i) => i ? [{ type: 'hardBreak' }, words(row)] : [words(row)]))) } }]) : null;
};

export const dialogueView = speakers => {
  const names = new Map(speakers.map(s => [s.id, s.name]));
  return value => {
    const said = list(value.lines).filter(l => names.has(l.speaker) && text(l.text));
    return said.length ? page('', [{ title: '', content: { type: 'doc', content: said.map(l => line(strong(names.get(l.speaker) + ': '), words(text(l.text)))) } }]) : null;
  };
};

export const videoPlanView = value => {
  const scenes = list(value.scenes).filter(scene => text(scene.title));
  return text(value.title) ? { title: text(value.title, 100), look: 'cards', parts: scenes.map(scene => ({ title: text(scene.title, 100), ...(scene.duration === 5 || scene.duration === 10 ? { meta: `${scene.duration} seconds` } : {}), content: lines(scene.prompt, ['Spoken:', scene.script], ['Question:', scene.question]) })) } : null;
};

export const analysisView = value => page('', [
  ['Observations', lines(value.observations)], ['Alternative interpretations', lines(value.alternatives)], ['Limitations', lines(value.limitations)],
  ['Suggested annotations', lines(...list(value.annotations).filter(a => text(a.span) && text(a.tag)).map(a => [`“${text(a.span, 300)}”`, [text(a.tag, 80), text(a.note)].filter(Boolean).join(': ')]))],
].filter(([, content]) => content).map(([title, content]) => ({ title, content })));

// ------------------------------------------------------------------ changes made to something the teacher has

/** Words changed by their place: each change is made on the page once it is complete, and only where it fits. */
const applied = (start, changes, open) => {
  const next = structuredClone(start);
  list(changes).forEach((change, i) => {
    if (under(open, 'changes', i) || typeof change.path !== 'string' || typeof change.after !== 'string' || !change.after.trim()) return;
    const steps = change.path.split('/'), last = steps.pop(); let at = next;
    for (const step of steps) { if (!at || typeof at !== 'object' || !Object.hasOwn(at, step)) return; at = at[step]; }
    if (at && typeof at[last] === 'string' && at[last].trim() === String(change.before ?? '').trim()) at[last] = change.after;
  });
  return next;
};
// Pictures inside a published copy are too big to send; the words are what changes.
const wordsOnly = node => !node || typeof node !== 'object' ? node : { ...node, ...(node.content ? { content: list(node.content).filter(child => !String(child.attrs?.src ?? '').startsWith('data:')).map(wordsOnly) } : {}) };
const sectionPart = section => { const part = savedPart(section); return { ...part, ...(part.content ? { content: wordsOnly(part.content) } : {}) }; };
export const adaptView = sections => Object.assign((value, open) => ({ title: '', parts: applied(sections, value.changes, open).map(sectionPart) }), { edits: true });

const KIT = [['leadIn', 'Lead-in'], ['practiceA', 'Practice A'], ['practiceB', 'Practice B'], ['practiceC', 'Practice C'], ['produce', 'Produce']];
export const kitView = value => text(value.title) ? { title: text(value.title, 100), parts: KIT.flatMap(([name, title]) => {
  const part = value[name];
  const content = name === 'leadIn' ? lines(part) : Array.isArray(part) ? lines(...list(part).map(row => text(row.question))) : lines(part?.instructions, ...list(part?.experiences), part?.firstModel, part?.secondStarter, ...list(part?.followUpExamples), part?.reportInstruction);
  return content ? [{ title, content }] : [];
}) } : null;

/** The lines of a script with problems, as they are and then as the fix leaves them. */
export const scriptView = segments => Object.assign((value, open) => ({ title: '', look: 'script', parts: segments.map((segment, i) => {
  const fixed = list(value.segments).findIndex((s, n) => s.id === segment.id && typeof s.text === 'string' && !under(open, 'segments', n));
  const now = fixed >= 0 ? value.segments[fixed].text : segment.text;
  return { title: segment.from === segment.to ? `Line ${segment.from}` : `Lines ${segment.from} to ${segment.to}`, content: { type: 'doc', content: now.replace(/\n+$/, '').split('\n').map(row => line(words(row || ' '))) } };
}) }), { edits: true });

// ------------------------------------------------------------------ importing

const known = body => ({ ...body, inlineElements: list(body.inlineElements).filter(e => IMPORT_TYPE_BY_KIND.has(e.kind)).map(e => ({ example: false, needs: [], ...e })) });
const written = data => Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
/** The import's own reply, as the task it becomes. A saved result is already in that shape. */
export const importView = ({ lesson = false } = {}) => {
  const view = tasksView({ lesson });
  return (value, open) => {
    const tasks = list(value.tasks);
    if (!tasks.length) return null;
    const task = t => ({ ...known(t), subTasks: list(t.subTasks).map(known) });
    const native = tasks.some(t => t.format) ? { tasks } : fromImportModel({ tasks: tasks.map(task) });
    const clean = body => ({ ...body, inlineElements: list(body.inlineElements).map(e => ({ ...e, data: written(e.data ?? {}) })) });
    return view({ title: value.title, tasks: native.tasks.map(t => ({ ...clean(t), subTasks: list(t.subTasks).map(clean) })) }, open);
  };
};
const counted = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export function showImport({ scope, name, images = 0, text: source = '', instructions = '' }) {
  if (!isLive()) return;
  liveStage('read');
  const title = text(name, 60);
  const what = images ? counted(images, 'page', 'pages') : counted(source.split(/\s+/).filter(Boolean).length, 'word', 'words');
  liveNote(title && title !== 'Pasted materials' && !/[/\\]/.test(title) ? `Reading “${title}”: ${what}.` : `Reading your source: ${what}.`, 'read');
  if (text(instructions)) liveNote('Making the changes you asked for as well.', 'read');
  liveView('rebuild', importView({ lesson: scope !== 'task' }));
}
/** The question types the import will use, once they are chosen. */
export function showImportKinds(kinds) {
  const names = [...new Set(list(kinds).map(kind => IMPORT_TYPE_BY_KIND.get(kind)?.label).filter(Boolean))].slice(0, 4);
  if (names.length) liveNote(`It needs ${names.join(', ').toLowerCase()}.`, 'work');
}
export function showImported(value, { lesson = false, notes } = {}) {
  if (!isLive()) return;
  try { const draft = importView({ lesson })(value, null); if (notes) liveChangeTo(draft, notes); else liveDraft(draft); } catch { /* the finished import shows it */ }
}

// ------------------------------------------------------------------ one line at the start of a job

/** Opens the view of a job that is one request: what it reads, then the writing itself. */
export function showJob(name, view, { read = [], writes = true } = {}) {
  if (!isLive()) return;
  liveStage('read');
  for (const note of read) if (note) liveNote(note, 'read');
  if (view) liveView(name, view);
  if (writes) liveStage('write');
}
/** What it changes, on the page before the first change. */
export function showStart(view) { if (isLive()) try { liveDraft(view({}, null)); } catch { /* drawn with the first change */ } }
