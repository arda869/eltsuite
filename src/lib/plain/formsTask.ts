import { field } from './syntax';
import type { Attrs, Form, Item, Node, Reader, Setting } from './types';

// What is said about a whole task, beside its title and instruction: its label, its version, whether learners see it
// and the teacher’s notes. It stands on a line of its own under the title. task.ts takes it out of the content.

/** What one of these says. It is never part of a task’s content. */
export const INFO = 'taskInfo';
const say = (attrs: Attrs): Node => ({ type: INFO, attrs });
const only = (n: string, p: string, value: unknown, also?: string[]): Setting => ({ n, also, p, t: 'flag', read: () => value, write: (v) => (v === value ? '' : null) });
export const TASK_SETTINGS: Setting[] = [
  only('hidden', 'hidden', true), only('locked', 'locked', true), only('heading only', 'kind', 'section', ['section', 'part heading']),
  { n: 'layout', p: 'layout', t: { 'one column': 'single', 'two columns': 'two', 'two columns, one wide': 'two-wide', 'sound beside the questions': 'media' }, bare: true },
  { n: 'learners work', also: ['interaction', 'how learners work'], p: 'interaction', t: { 'on their own': 'own', 'pairs or groups': 'groups', 'in groups': 'groups', 'in pairs': 'groups', 'in pairs or groups': 'groups', 'whole class': 'class', 'as a class': 'class' }, bare: true },
  { n: 'after checking', p: 'afterCheck', t: { 'show the answers': 'reveal', 'try again': 'retry', nothing: 'none' }, bare: true },
  only('no score', 'showScore', false), only('show the score', 'showScore', true), { n: 'columns scroll', p: 'colScroll', t: { separately: 'separate', together: 'together' } },
];
const VERSIONS = ['A', 'B', 'C', 'D', 'Easier', 'Standard', 'Challenge'];
const form = (n: string, also: string[], eg: string, tell: string | undefined, read: (it: Item, r: Reader) => Attrs | null, rich?: true): Form => ({ n, also, type: INFO + ':' + n, base: () => ({ type: INFO, attrs: {} }), eg, tell, ...(rich ? { rich } : {}), read: (it, _node, r) => { const a = read(it, r); return a ? say(a) : say({ nothing: true }); } });

export const taskForms: Form[] = [
  form('label', ['task label', 'kind of task', 'activity type'], '{label: Speaking}', 'what kind of task it is', (it) => (it.main ? { label: field(it.main) } : null)),
  form('version', ['learner', 'for learner'], '{version: A}', 'A or B, or Easier, Standard or Challenge. Write each version as a task of its own, one after the other', (it) => {
    const typedName = field(it.main).replace(/^(?:learner|version|student)\s+(?=[a-d]$)/i, '').slice(0, 40), hit = VERSIONS.find((v) => v.toLowerCase() === typedName.toLowerCase());
    return typedName ? { version: hit ?? typedName } : null;
  }),
  form('teacher’s notes', ['teachers notes', 'teacher notes', 'notes for the teacher', 'notes'], '{teacher’s notes:\nAllow ten minutes. Learners check in pairs.\n}', 'only teachers see them', (it, r) => ({ notes: it.body ? r.blocks([...(it.main ? [it.main] : []), ...it.body]) : r.line(it.main) }), true),
  form('task', ['task settings', 'this task'], '{task: hidden; two columns}', undefined, (it, r) => {
    const a: Attrs = {}, left = r.settings(`;${it.main}`, TASK_SETTINGS, a).replace(/^;/, '').trim();
    if (left) r.note(it.line, `We don’t know the task setting “${field(left)}”.`);
    return a;
  }),
  form('no instruction', ['no instructions'], '{no instruction}', undefined, () => ({ noInstruction: true })),
];

