// What Schwa knows about each thing in the app, put into words from the app's own lists (known.data.js, made by
// scripts/schwa-known.mjs). Each entry is like a written answer: what it is, and how to get to it. A written answer
// (answers.js) for the same place wins, so its entry is left out here.
import { ANSWERS } from './answers.js';
import { DATA } from './known.data.js';
import { onPaper, thing } from './naming.js';

const low = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const bare = (s) => s.replace(/…$/, '');
const list = (xs, last = 'and') => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${last} ${xs.at(-1)}`);
const entry = (id, name, q, keys, what, how, show, more = '') => ({ id, name, q, keys, what, how, a: [what, how].filter(Boolean).join(' '), show, more });

// A kind of a thing prints as the thing does.
const SAID = new Map(DATA.add.map((r) => [r[0], r[8]]));
const paper = (k, name, said, where) => onPaper(k, name, said || SAID.get(k.split('/')[0]) || '', where);
const WAY = { own: 'on their own', groups: 'in groups', class: 'as a whole class', computer: 'against the computer' };
const add = ([k, name, line, words, group, type, where, label, said, ways]) => {
  const own = where === 'doc', ask = `“${low(type)}”`, pick = `choose ${bare(label)}.`, mini = k.startsWith('mini-');
  const how = own ? `Open a Collab document, then Insert, and choose Everything you can add. Type ${ask} and ${pick}`
    : `Open ${where === 'training' ? 'a lesson in a teacher training class' : 'a lesson'}, press Add to task, type ${ask} and ${pick}`;
  // Only a teacher training class has these, and Schwa can’t know which class that is.
  const steps = where === 'training' ? [] : [...(own ? ['@doc', 'menu:Insert', 'item:Everything you can add…'] : ['@lesson', 'button:Add to task']), `type:${low(type)}`, `add:${label}`];
  return entry(`add:${k}`, name, `How do I add ${thing(k, name)}?`, words, line, how, steps, [`In the group ${group}.`, ways && `Learners can ${mini ? 'play' : 'do the activity'} ${list(ways.split(',').map((w) => WAY[w]), 'or')}.`, paper(k, name, said, where), mini && 'The game can also be made in the Minigames app and shared with a link.'].filter(Boolean).join(' '));
};
const IN = { lesson: ['a lesson', '@lesson'], doc: ['a Collab document', '@doc'], pdf: ['a PDF', '@pdffile'], cards: ['a flashcard set', '@cards'], recording: ['a recording in Media Editor', '@media'], video: ['a video in Media Editor', '@media'] };
function menus() {
  const rows = new Map();
  for (const [place, at, name, keys, sometimes] of DATA.menus) {
    const k = [...at, name].join('/'), r = rows.get(k) ?? { k, at, name, in: [], sure: [], keys: '' };
    r.in.push(place); r.keys += (r.keys && ', ') + keys; if (!sometimes) r.sure.push(place); rows.set(k, r);
  }
  return [...rows.values()].map((r) => {
    // A row that is there only sometimes has no “Show me”: Schwa would point at nothing.
    const [first] = r.sure, inside = first === 'recording' || first === 'video';
    return entry(`menu:${r.k}`, bare(r.name), `Where is “${bare(r.name)}”?`, r.keys, '', `Open ${list(r.in.map((p) => IN[p][0]), 'or')}, then ${list([...r.at], 'then').replace(' then ', ', then ')}, and choose ${bare(r.name)}.`,
      !first ? [] : inside ? ['@media'] : [IN[first][1], ...r.at.map((x, i) => (i ? 'item:' : 'menu:') + x), `item:${r.name}`]);
  });
}
const CLASS = ['@class', 'button:Class actions', 'item:Class settings'];
const setting = ([name, group, hint, words]) => entry(`set:${name}`, name, `Where is the setting “${name}”?`, `${words} setting settings`, hint && `${name}: ${low(hint).replace(/\.$/, '')}.`, group === name ? `Open Settings, then ${group}.` : `Open Settings, then ${group}. ${name} is there.`, ['@settings', group === 'You' ? 'css:.stg-place.is-you | Choose your name.' : `button:${group}`]);
// Messages and Discussion say what each of their settings does, and what can be chosen.
const classSetting = ([section, rows, words, about = []]) => [
  entry(`cls:${section}`, `Class settings, ${section}`, `What is in Class settings, under ${section}?`, `class settings ${words}`, rows.length ? `${section} has: ${rows.join(', ')}.` : '', `Open the class, then Class actions, Class settings and ${section}.`, [...CLASS, `button:${section}`]),
  ...rows.map((r, i) => entry(`cls:${section}/${r}`, r, `Where is the class setting “${r}”?`, 'class setting settings', '', `Open the class, then Class actions, Class settings and ${section}. ${r} is there.`, [...CLASS, `button:${section}`], [about[i]?.[0], about[i]?.[1].length && `You choose: ${about[i][1].join('; ')}.`].filter(Boolean).join(' '))),
];
const app = ([k, name, about, words, to]) => entry(`app:${k}`, name, `What is ${name} for?`, `${words} app`, `${name}: ${low(about)}.`, k === 'superadmin' ? 'Only ELT Suite’s own team has it.' : k === 'orgadmin' ? 'It is in All apps for an organisation’s admins.' : `Open ${name} from All apps.`, k === 'superadmin' || k === 'orgadmin' ? [] : to === '/' ? ['@home'] : [`button:All apps`, `button:${name}*`]);
const press = (k, mac) => k.split('+').map((x) => (x === 'Mod' ? (mac ? '⌘' : 'Ctrl') : x)).join(mac ? ' ' : '+');
const shortcut = ([k, label, keys, mac, places]) => {
  const pc = list(keys.map((x) => press(x)), 'or'), m = list((mac.length ? mac : keys).map((x) => press(x, true)), 'or');
  return entry(`key:${k}`, `Shortcut: ${label}`, `What is the shortcut for “${label}”?`, `shortcut key keyboard hotkey ${places.join(' ')}`, '', `${label}: press ${pc}${m !== pc ? ` (${m} on a Mac)` : ''}. It works here: ${places.join(', ')}.`, ['@settings', 'button:Keyboard shortcuts']);
};
const style = (s) => entry(`style:${s}`, `${s} style`, `What is the lesson style ${s}?`, 'lesson style look design theme', `${s} is a lesson style. It changes only the look, on screen and on paper.`, 'Open the class, then Class actions, Class settings and Looks.', [...CLASS, 'button:Looks']);
const kinds = () => entry('file:kinds', 'Files', 'What can I keep in My Files?', DATA.kinds.map(([, l]) => l).join(', '), `My Files keeps everything you make or upload: ${list(DATA.kinds.filter(([k]) => !['game', 'file', 'pd'].includes(k)).map(([, l]) => (/^(PDF|AI|Collab)/.test(l) ? l : low(l))))}, and other files.`, 'Press New in My Files to make one.', ['@files', 'button:+ New']);
const imports = () => entry('import:kinds', 'Import', 'Which kinds of task can I import?', DATA.imports.map(([, l]) => l).join(', '), 'Import a task reads a PDF, a Word file, a photo or pasted text. It makes questions, reading texts, tables, charts, maps, writing, speaking and communicative activities.', 'Open the lesson, press Add a task and choose Import a task.', ['@lesson', 'button:Add a task*', 'button:Import a task*']);

const taken = new Set(ANSWERS.map((x) => x.show.filter((s) => !s.startsWith('@')).join('|')).filter((s) => s.startsWith('menu:')));
export const KNOWN = [
  ...DATA.add.map(add), ...DATA.apps.map(app), ...menus(), ...DATA.settings.map(setting), ...DATA.classSettings.flatMap(classSetting),
  ...DATA.shortcuts.map(shortcut), ...DATA.styles.map(style), kinds(), imports(),
].filter((e) => !(e.id.startsWith('menu:') && taken.has(e.show.slice(1).join('|'))));
/** True only while the weekly amount of AI is on (functions/ai/weekly.js): the server adds it then, and nothing else ever says it. */
export const AI_WEEK = entry('ai-week', 'AI this week', 'How much AI do I have each week?', '', 'Each week you have an amount of AI.', 'Open Settings, then Plan and usage, to see how much of the amount you’ve used. The amount starts again on Monday. Asking me doesn’t use any.', ['@settings', 'button:Plan and usage']);
const byId = new Map([...ANSWERS, ...KNOWN, AI_WEEK].map((e) => [e.id, e]));
/** A written answer or an entry, by its id. */
export const entryOf = (id) => byId.get(id) ?? null;
/** The menu rows a written answer already covers: for the test that nothing in the app is unknown. */
export const COVERED = taken;
