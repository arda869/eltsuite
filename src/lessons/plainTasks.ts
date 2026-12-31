import type { Schema } from '@tiptap/pm/model';
import type { JSONContent } from '@tiptap/react';
import { getDoc, getDocs, orderBy, query, writeBatch } from 'firebase/firestore';
import { fitContent, keptIn } from '../editor/plainPaste';
import { SUITE_TYPES } from '../editor/TaskEditor';
import { freshIds } from '../lib/clip';
import { db } from '../lib/firebase';
import { IDENTITY_COLOURS, lessonIdentities, newIdentityId, type ActivityIdentity } from '../lib/identity';
import { readTask, taskStep } from '../lib/lessonUndo';
import { isOldScript, oldScriptTasks, readOldScript, readOldTasks, type PastedTask } from '../lib/oldScript';
import { remember } from '../lib/plain/kept';
import { untouchedTitle } from '../lib/taskName';
import { sameContent, sameNode } from '../lib/plain/same';
import { hasTitles, readTasks, versionSets, writeTasks, type PlainTask } from '../lib/plain/task';
import type { Node, Note } from '../lib/plain/types';
import { deleteTask, loadKey, loadNoteDoc, mergeKey, notesRef, saveNotes, saveTask, setTaskFlags, taskRef, tasksCol, type Task } from '../lib/tasks';
import type { ImportedTask } from '../lib/textformat';
import { appendTasksFromImport } from '../lib/transfer';

// Whole tasks as text, in and out of a lesson: pasted anywhere in it, or brought back from the teacher’s own AI.
// Each paste is one step that Undo takes back.

export type Lesson = { classId: string; itemId: string; /** Where its pictures and sounds are. */ space: string; tasks: Task[]; schema?: Schema | null };

const empty = (nodes: JSONContent[] | undefined) => !nodes?.some((n) => n.type !== 'paragraph' || n.content?.some((c) => c.type !== 'text' || c.text?.trim()));
const textOf = (nodes: JSONContent[]): string => nodes.map((n) => n.text ?? (n.type === 'hardBreak' ? '\n' : textOf(n.content ?? []))).join('');
const docOf = (content: JSONContent[]): JSONContent => ({ type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] });
const clean = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** A task with its answers. */
export async function fullContent(l: Lesson, t: Task): Promise<Node[]> { return t.content ? mergeKey(t.content, await loadKey(l.classId, l.itemId, t.id)).content ?? [] : []; }
export const lessonNodes = async (l: Lesson): Promise<Node[]> => (await Promise.all(l.tasks.map((t) => fullContent(l, t)))).flat();

/** Tasks of the lesson as the plain form has them. */
export async function tasksAsText(l: Lesson, ids: string[]): Promise<string> {
  const out = await Promise.all(l.tasks.filter((t) => ids.includes(t.id)).map(async (t): Promise<PlainTask> => {
    const [content, notes] = await Promise.all([fullContent(l, t), loadNoteDoc(l.classId, l.itemId, t.id)]);
    return {
      title: t.title, content,
      instructions: t.instrDoc?.content?.length ? t.instrDoc.content : t.instructions?.trim() ? [{ type: 'paragraph', content: [{ type: 'text', text: t.instructions }] }] : [],
      notes: notes.doc?.content?.length ? notes.doc.content : notes.text.trim() ? notes.text.split('\n').map((text) => ({ type: 'paragraph', ...(text ? { content: [{ type: 'text', text }] } : {}) })) : [],
      ...(t.identity ? { label: t.identity.name } : {}), ...(t.family || t.variants?.length ? { version: t.variant || 'A' } : {}), ...(t.kind === 'section' ? { kind: 'section' as const } : {}),
      ...(t.hidden ? { hidden: true } : {}), ...(t.locked ? { locked: true } : {}), ...(t.layout ? { layout: t.layout } : {}), ...(t.afterCheck ? { afterCheck: t.afterCheck } : {}),
      ...(t.showScore === false ? { showScore: false } : {}), ...(t.colScroll ? { colScroll: t.colScroll } : {}), ...(t.interaction ? { interaction: t.interaction } : {}),
    };
  }));
  const text = writeTasks(out);
  remember(l.space, out.flatMap((t) => [...t.instructions, ...t.content, ...t.notes]), text);
  return text;
}

/** Whether a pasted text holds whole tasks for this place, and not a piece of one. */
export function holdsTasks(text: string, place: 'list' | 'blank' | 'task'): boolean {
  if (text.length > 400_000 || !text.trim()) return false;
  if (oldScriptTasks(text)) return true;
  if (isOldScript(text)) return place === 'list';
  const titled = hasTitles(text);
  if (!titled && !/[{[]/.test(text)) return false;
  // An empty task takes text that starts with a title, even with no questions in it.
  if (titled && (place === 'list' || (place === 'blank' && /^\s*#(?!#)\s*\S/.test(text)))) return true;
  const { tasks, made } = readTasks(text, { kept: () => null });
  return place === 'task' ? titled && made > 0 : made > 0 && (place === 'list' || titled || tasks.some((t) => t.notes.length || t.label || t.version));
}

/** The tasks in a text, with the lesson’s own pictures and recordings back in their places. */
export async function readPasted(l: Lesson, text: string): Promise<{ tasks: PastedTask[]; notes: Note[] }> {
  if (oldScriptTasks(text)) return { tasks: await readOldTasks(text, SUITE_TYPES, l.space), notes: [] };
  if (isOldScript(text)) return { tasks: [{ title: '', instructions: [], content: await readOldScript(text, SUITE_TYPES, l.space), notes: [] }], notes: [] };
  const kept = await keptIn(text, await lessonNodes(l), l.space), read = readTasks(text, { kept: (code) => kept.get(code) });
  return { tasks: read.tasks, notes: read.notes };
}

function identityFor(l: Lesson, t: PastedTask, made: ActivityIdentity[]): ActivityIdentity | undefined {
  if (t.identity || !t.label) return t.identity;
  const name = t.label.trim().slice(0, 40), used = [...lessonIdentities(l.tasks), ...made], hit = used.find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (hit) return hit;
  const colour = IDENTITY_COLOURS.find((c) => !used.some((u) => u.colour === c.v)) ?? IDENTITY_COLOURS[4], identity = { id: newIdentityId(), name, colour: colour.v, icon: '' };
  made.push(identity);
  return identity;
}
/** One paragraph, as the instruction field has it, and its plain words. */
function instruction(nodes: JSONContent[]): { instructions: string; instrDoc: JSONContent | null } {
  const inline = nodes.filter((n) => n.content?.length).flatMap((n, i) => [...(i ? [{ type: 'hardBreak' }] : []), ...n.content!]);
  return { instructions: textOf(inline).trim(), instrDoc: inline.some((n) => n.type !== 'text' || n.marks?.length) ? clean(docOf([{ type: 'paragraph', content: inline }])) : null };
}
/** A task ready to save: every element checked against the editor, so nothing broken gets in. */
function ready(l: Lesson, t: PastedTask, notes: Note[]): PastedTask {
  const content = l.schema ? fitContent(l.schema, t.content) : { content: t.content, notes: [] };
  notes.push(...content.notes);
  return { ...t, content: clean(content.content) };
}
const flagsOf = (t: PastedTask) => ({ ...(t.afterCheck ? { afterCheck: t.afterCheck as Task['afterCheck'] } : {}), ...(t.showScore === undefined ? {} : { showScore: t.showScore }), ...(t.colScroll ? { colScroll: t.colScroll as Task['colScroll'] } : {}), ...(t.interaction ? { interaction: t.interaction as Task['interaction'], interactionBy: 'teacher' as const, interactionNote: null } : {}) });

export type Put = { ids: string[]; /** What stayed as it was typed. */ notes: Note[]; back: () => Promise<void>; said: string };
const named = (tasks: PastedTask[]) => (tasks.length === 1 ? (tasks[0].title ? `“${tasks[0].title}”` : 'the task') : `${tasks.length} tasks`);

/** Adds tasks after one of the lesson’s tasks (or at the end), or in place of an empty one. */
export async function addTasks(l: Lesson, given: { tasks: PastedTask[]; notes: Note[] }, { before, blank }: Place): Promise<Put> {
  const notes = [...given.notes], made: ActivityIdentity[] = [], tasks = given.tasks.map((t) => ready(l, t, notes));
  if (!tasks.length) throw new Error('We couldn’t find a task in this text. A task starts with # and its title.');
  // A title the teacher has already written on the empty task stays.
  if (blank && !untouchedTitle(blank.title)) tasks[0] = { ...tasks[0], title: blank.title };
  if (blank && blank.instructions?.trim() && empty(tasks[0].instructions)) tasks[0] = { ...tasks[0], instructions: blank.instrDoc?.content ?? [{ type: 'paragraph', content: [{ type: 'text', text: blank.instructions }] }] };
  const set = new Map<number, string>();
  versionSets(tasks).forEach((s, n) => s.forEach((i) => set.set(i, `set-${n}`)));
  const identities = tasks.map((t) => identityFor(l, t, made));
  const list: ImportedTask[] = tasks.map((t, i) => ({
    line: 0, title: t.title || 'New task', ...instruction(t.instructions), content: docOf(t.content.map(freshIds)), kind: t.kind ?? 'task', hidden: t.hidden, locked: t.locked,
    ...(t.layout ? { layout: t.layout as ImportedTask['layout'] } : {}), ...(empty(t.notes) ? {} : { notes: textOf(t.notes.flatMap((n) => [n, { type: 'hardBreak' }])).trim() || ' ', notesDoc: clean(docOf(t.notes)) }),
    ...(set.has(i) ? { family: set.get(i), variant: t.version } : {}), ...(identities[i] ? { identity: identities[i] } : blank?.identity && !i ? { identity: blank.identity } : {}), ...(t.anchor ? { anchor: t.anchor } : {}), ...(t.paper ? { print: t.paper } : {}),
  }));
  const { ids, back } = await intoPlace(l, { before, blank }, named(tasks), async (order) => {
    const made = await appendTasksFromImport(l.classId, l.itemId, list, order);
    for (const [i, t] of tasks.entries()) if (Object.keys(flagsOf(t)).length) await setTaskFlags(l.classId, l.itemId, made[i], flagsOf(t));
    return made;
  });
  return { ids, notes, back, said: `Pasted ${named(tasks)}.` };
}

export type Place = { /** The task they go before; null, at the end. */ before: string | null; /** An empty task they take the place of. */ blank?: Task | null };
/** Tasks `append` adds at the end of the lesson (it gives their ids) go to their place, as one step that Undo takes back. */
export async function intoPlace(l: Lesson, { before, blank }: Place, what: string, append: (order: number) => Promise<string[]>): Promise<Pick<Put, 'ids' | 'back'>> {
  const saved = (await getDocs(query(tasksCol(l.classId, l.itemId), orderBy('order')))).docs, was = new Map(saved.map((d) => [d.id, d.get('order') as number]));
  const kept = blank ? await readTask(l.classId, l.itemId, blank.id) : [];
  const ids = await append(saved.reduce((most, d) => Math.max(most, Number(d.get('order')) || 0), -1) + 1);
  // Into place, and the empty task goes: one write, so the list never shows both.
  const rows = saved.filter((d) => d.id !== blank?.id).map((d) => d.id), at = blank ? saved.findIndex((d) => d.id === blank.id) : before ? rows.indexOf(before) : -1;
  rows.splice(at < 0 ? rows.length : at, 0, ...ids);
  const place = writeBatch(db);
  rows.forEach((id, order) => place.update(taskRef(l.classId, l.itemId, id), { order }));
  await place.commit();
  if (blank) await deleteTask(l.classId, l.itemId, blank.id);
  const back = taskStep(l.classId, l.itemId, `Undo ${what}`, async () => {
    const b = writeBatch(db);
    for (const [ref, data] of kept) b.set(ref, data);
    for (const [id, order] of was) if (id !== blank?.id && (await getDoc(taskRef(l.classId, l.itemId, id)).catch(() => null))?.exists()) b.update(taskRef(l.classId, l.itemId, id), { order });
    await b.commit();
    for (const id of ids) await deleteTask(l.classId, l.itemId, id);
  });
  return { ids, back };
}

/** What stayed the same keeps its place in the lesson: learners’ answers to it, its pictures and its settings. */
export function keepSame(old: Node[], now: Node[]): Node[] {
  const left: Node[] = [], walk = (nodes: Node[]) => { for (const n of nodes) { if (n.attrs?.id) left.push(n); walk(n.content ?? []); } };
  walk(old);
  const take = (fits: (n: Node) => boolean) => { const i = left.findIndex(fits); return i < 0 ? null : left.splice(i, 1)[0]; };
  const settled = new Set<string>();
  const exact = (nodes: Node[]): Node[] => nodes.map((n) => {
    const hit = n.attrs?.id ? take((o) => o.type === n.type && (o.attrs!.id === n.attrs!.id || sameNode(o, n))) : null;
    if (hit) { settled.add(hit.attrs!.id); return hit.attrs!.id === n.attrs!.id ? n : hit; }
    return n.content ? { ...n, content: exact(n.content) } : n;
  });
  // A question that was corrected is still the same question.
  const near = (nodes: Node[]): Node[] => nodes.map((n) => {
    if (!n.attrs?.id || settled.has(n.attrs.id)) return n.content && !n.attrs?.id ? { ...n, content: near(n.content) } : n;
    const was = take((o) => o.type === n.type && (o.attrs?.kind ?? '') === (n.attrs?.kind ?? ''));
    return { ...n, ...(was ? { attrs: { ...n.attrs, id: was.attrs!.id } } : {}), ...(n.content ? { content: near(n.content) } : {}) };
  });
  // The same element pasted twice is two elements.
  const seen = new Set<string>(), once = (nodes: Node[]): Node[] => nodes.map((n) => { const id = n.attrs?.id as string | undefined, again = !!id && seen.has(id); if (id) seen.add(id); return again ? freshIds(n) : n.content ? { ...n, content: once(n.content) } : n; });
  return once(near(exact(now)));
}

/** Which of the lesson’s tasks each task in an answer is: the same version and title, or the same place in the list. */
export function matchTasks(old: Pick<Task, 'id' | 'title' | 'variant' | 'family' | 'variants'>[], now: PlainTask[]): (string | null)[] {
  const left = [...old], key = (t: string) => t.trim().toLowerCase(), versionOf = (t: (typeof old)[number]) => (t.family || t.variants?.length ? t.variant || 'A' : '');
  const out: (string | null)[] = now.map(() => null);
  const give = (fits: (o: (typeof old)[number], t: PlainTask) => boolean) => now.forEach((t, i) => { if (out[i]) return; const k = left.findIndex((o) => fits(o, t)); if (k >= 0) out[i] = left.splice(k, 1)[0].id; });
  give((o, t) => key(o.title) === key(t.title) && versionOf(o) === (t.version ?? ''));
  give((o, t) => key(o.title) === key(t.title) && !t.version);
  // The same number of tasks: a task with a new title is the one in its place.
  if (old.length === now.length) out.forEach((id, i) => { if (!id) { const k = left.findIndex((o) => o.id === old[i].id); if (k >= 0) out[i] = left.splice(k, 1)[0].id; } });
  return out;
}

/** Puts an answer in the tasks it was made from. Tasks it doesn’t mention stay, and new ones go after the last of them. */
export async function changeTasks(l: Lesson, given: { tasks: PastedTask[]; notes: Note[] }, targets: Task[]): Promise<Put> {
  const notes = [...given.notes], ids = matchTasks(targets, given.tasks), made: ActivityIdentity[] = [];
  const was = (await Promise.all(targets.filter((t) => ids.includes(t.id)).map((t) => readTask(l.classId, l.itemId, t.id)))).flat();
  const noNotes: string[] = [], changed: PastedTask[] = [];
  for (const [i, raw] of given.tasks.entries()) {
    const old = targets.find((t) => t.id === ids[i]);
    if (!old) continue;
    const t = ready(l, raw, notes), before = await fullContent(l, old), content = keepSame(before, t.content), identity = identityFor(l, t, made);
    const same = sameContent(before, content);
    changed.push(t);
    await saveTask(l.classId, l.itemId, old.id, { title: t.title || old.title, ...(empty(t.instructions) && old.instructions ? {} : instruction(t.instructions)), ...(same ? {} : { content: docOf(content) }), restricted: old.restricted });
    const flags = { ...flagsOf(t), ...(t.layout ? { layout: t.layout as Task['layout'] } : {}), ...(identity ? { identity } : {}), ...(t.paper ? { print: { ...old.print, ...t.paper } } : {}) };
    if (Object.keys(flags).length) await setTaskFlags(l.classId, l.itemId, old.id, flags);
    // Notes the answer leaves out stay as they are.
    if (!empty(t.notes)) { if (!(await getDoc(notesRef(l.classId, l.itemId, old.id)).catch(() => null))?.exists()) noNotes.push(old.id); await saveNotes(l.classId, l.itemId, old.id, textOf(t.notes.flatMap((n) => [n, { type: 'hardBreak' }])).trim(), clean(docOf(t.notes))); }
  }
  const rest = given.tasks.filter((_, i) => !ids[i]), lastAt = l.tasks.findIndex((t) => t.id === targets[targets.length - 1]?.id);
  const next = l.tasks.slice(lastAt + 1).find((t) => !(t.family && t.family !== t.id));
  const added = rest.length ? await addTasks(l, { tasks: rest, notes: [] }, { before: next?.id ?? null }) : null;
  const back = taskStep(l.classId, l.itemId, `Undo the changes to ${named(changed.length ? changed : rest)}`, async () => {
    const b = writeBatch(db);
    for (const [ref, data] of was) b.set(ref, data);
    for (const id of noNotes) b.delete(notesRef(l.classId, l.itemId, id));
    await b.commit();
    if (added) await added.back();
  });
  return { ids: [...ids.filter((id): id is string => !!id), ...(added?.ids ?? [])], notes: [...notes, ...(added?.notes ?? [])], back, said: changed.length ? `Changed ${named(changed)}${rest.length ? ` and added ${rest.length}` : ''}.` : added!.said };
}
