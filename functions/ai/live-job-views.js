// What a teacher watches in the jobs outside lesson making: importing, adapting, definitions, flashcards, games,
// songs, dialogues, video plans and the rest. As in live-views.js, each view names every part it shows; anything
// else in a reply (picture prompts, performance directions, evidence ids, reasons) stays on the server.
// Nothing here needs the server, so the tests’ stand-in draws its pages with it too. live-jobs.js uses it.
import { savedPart, tasksView } from './live-views.js';
import { fromImportModel } from './import-model.js';
import { IMPORT_TYPE_BY_KIND } from './import-types.js';

export const text = (value, most = 6000) => typeof value === 'string' ? value.slice(0, most).trim() : '';
export const list = value => Array.isArray(value) ? value.filter(v => v !== undefined && v !== null) : [];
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

/** The themes of a survey's answers as they are named, with how many answers each has. */
export const surveyThemesView = value => page('', list(value.themes).filter(theme => text(theme.name)).map(theme => ({ title: text(theme.name, 80), content: lines(`${list(theme.answers).length} ${list(theme.answers).length === 1 ? 'answer' : 'answers'}`) })), 'cards');

/** A survey's lines in another language, as they are written. */
export const surveyLinesView = value => page('', list(value.lines).filter(line => text(line.text)).map(line => ({ content: text(line.text, 300) })), 'cards');

/** The empty places of a lesson's plan as they are filled: only what was asked for, by the stages' own names. */
export const lessonPlanView = input => {
  const named = new Map(input.stages.map(s => [s.id, s.name])), { want } = input;
  return value => page('', [
    ['Main aim', want.aim && lines(value.aim)], ['Subsidiary aims', want.subaims && lines(value.subaims)], ['What they know already', want.assumptions && lines(value.assumptions)],
    ...list(want.stages.length ? value.stages : []).filter(s => named.has(s.id)).map(s => [named.get(s.id) || 'Stage', lines(s.aim)]),
    ['Problems and what to do', want.problems && lines(...list(value.problems).map(x => [text(x.p, 500), x.s]))],
    ...list(want.language ? value.language : []).filter(x => text(x.target)).map(x => [text(x.target, 200), lines(x.sentence, ['Meaning:', x.meaning], ['Form:', x.form], ['Pronunciation:', x.pron], ['Use:', x.use])]),
  ].filter(([, content]) => content).map(([title, content]) => ({ title, content })));
};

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
  return value => {
    // A script can name its people itself; until it has, each goes by the name they were given.
    const names = new Map(speakers.map(s => [s.id, text(list(value.people).find(p => p.id === s.id)?.name) || s.name]));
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
const wordsOnly = node => !node || typeof node !== 'object' ? node : { ...node, ...(node.content ? { content: list(node.content).filter(child => !String(child.attrs?.src ?? '').startsWith('data:')).flatMap(child => child.type === 'communicativeActivity' ? activityLines(child) : [wordsOnly(child)]) } : {}) };
// A class activity is played from a lesson, so here its words stand as a list: its instruction, then each card or
// question with what goes under it. These are the words an adaptation may change (hub-adapt.js).
const said = value => text(value, 1000);
const innerText = node => node?.type === 'text' ? node.text ?? '' : list(node?.content).map(innerText).filter(Boolean).join(' ');
const activityLines = activity => {
  const a = activity.attrs ?? {}, rows = [];
  if (said(a.instruction)) rows.push(line(strong(said(a.instruction))));
  for (const [i, item] of list(activity.content).entries()) {
    const own = item.attrs ?? {}, main = [own.title, own.question, own.prompt].map(said).find(Boolean) || said(innerText(item));
    if (main) rows.push(line(words(`${i + 1}  ${main}`)));
    const under = [...['options', 'taboo'].map(k => list(own[k]).map(said).filter(Boolean).join(' · ')), ...['call', 'match', 'useful', 'followUp', 'hint'].map(k => said(own[k]))].filter(Boolean);
    for (const row of under) rows.push(line(words(row)));
  }
  if (said(a.settings?.useful)) rows.push(line(strong('Useful language: '), words(said(a.settings.useful))));
  return rows;
};
const sectionPart = section => { const part = savedPart(section); return { ...part, ...(part.content ? { content: wordsOnly(part.content) } : {}) }; };
export const adaptView = sections => Object.assign((value, open) => ({ title: '', parts: applied(sections, value.changes, open).map(sectionPart) }), { edits: true });

const KIT = [['leadIn', 'Lead-in'], ['practiceA', 'Practice A'], ['practiceB', 'Practice B'], ['practiceC', 'Practice C'], ['produce', 'Produce']];
export const kitView = value => text(value.title) ? { title: text(value.title, 100), parts: KIT.flatMap(([name, title]) => {
  const part = value[name];
  const content = name === 'leadIn' ? lines(part) : Array.isArray(part) ? lines(...list(part).map(row => text(row.question))) : lines(part?.instructions, ...list(part?.experiences), part?.firstModel, part?.secondStarter, ...list(part?.followUpExamples), part?.reportInstruction);
  return content ? [{ title, content }] : [];
}) } : null;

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
