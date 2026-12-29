import { getDoc, runTransaction, serverTimestamp, type DocumentData, type DocumentReference } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { rehomeActivityPictures } from '../communicative/privatePictures';
import { db } from './firebase';
import { hasUnresolvedActivities, mergeKey, showsTeachersBox, splitKey, type AnswerKey } from './questions';
import { activityContentRef, bodyRef, fileLessonOf, keyRef, newSave, rememberKey, taskRef, withActivities, withTakenOut } from './tasks';
import { mergeTask, printOf, type Merged, type Words } from './taskMerge';

// A task saved from the editor while somebody else may be changing it too: another teacher, or the same one in another
// tab. A save looks at what is there first. Nothing new: it goes in. Something new: what each changed goes together, and
// where both changed the same part nothing is saved until the teacher has chosen.

/** What this page last read or saved of a task. `print` and `save` tell whether it is still what is there. */
export type Known = { words: Words; print: string; save?: string; /** The task as it was opened here. */ first: Words };
type Stored = { task: DocumentData; body?: JSONContent; key: AnswerKey; nodes: Record<string, unknown> };

const EMPTY: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };
const told = (t: DocumentData): Pick<Words, 'title' | 'instructions' | 'instrDoc'> => ({ title: t.title ?? '', instructions: t.instructions ?? '', instrDoc: t.instrDoc ?? null });
const contentOf = (s: Stored) => (s.task.restricted ? s.body : s.task.content) ?? EMPTY;
const printStored = (s: Stored) => printOf([told(s.task), contentOf(s), s.key, s.nodes]);
const wordsOf = (s: Stored): Words => ({ ...told(s.task), content: mergeKey(contentOf(s), withActivities({ ...s.key }, s.nodes)) });
export const knownOf = (s: Stored): Known => { const words = wordsOf(s); return { words, first: words, print: printStored(s), save: s.task.save }; };

/** The same, from the task and the key the editor has just read (loadKey). */
export function knownFrom(task: DocumentData, body: JSONContent | null, all: AnswerKey, words: Words): Known {
  const key: AnswerKey = {}, nodes: Record<string, unknown> = {};
  for (const [id, k] of Object.entries(all)) if (k.kind === 'activity') nodes[id] = k.node; else key[id] = k;
  return { words, first: words, print: printStored({ task: { ...task, restricted: false, content: body }, key, nodes }), save: task.save };
}
/** Who saved it last, when the page that did says so. */
export const savedBy = (known: Known) => known.save?.split('.')[1];

async function read(classId: string, itemId: string, taskId: string, get: (ref: DocumentReference) => Promise<{ data: () => DocumentData | undefined }>): Promise<Stored | null> {
  const file = !!fileLessonOf(classId);
  const [task, key, nodes] = await Promise.all([get(taskRef(classId, itemId, taskId)), ...(file ? [] : [get(keyRef(classId, itemId, taskId)), get(activityContentRef(classId, itemId, taskId))])]);
  const t = task.data();
  if (!t) return null;
  const body = t.restricted ? (await get(bodyRef(classId, itemId, taskId))).data()?.content as JSONContent | undefined : undefined;
  return { task: t, body, key: (key?.data() ?? {}) as AnswerKey, nodes: nodes?.data()?.nodes ?? {} };
}

/** A task as it is saved now, to change it from outside its editor. */
export const readKnown = async (classId: string, itemId: string, taskId: string): Promise<Known | null> => { const s = await read(classId, itemId, taskId, getDoc); return s && knownOf(s); };
/** Whether what is there was saved by a page from before pages did this: it had the whole task as it opened it. */
const olderPage = (s: Stored, known: Known) => s.task.save === known.save;

/** What others have saved since, together with what is on this screen. Null when there is nothing new. */
export async function whatIsNew(classId: string, itemId: string, taskId: string, known: Known, mine: Words, norm: (c: JSONContent) => JSONContent): Promise<{ known: Known; merged: Merged } | null> {
  const now = await read(classId, itemId, taskId, getDoc);
  if (!now || printStored(now) === known.print) return null;
  const theirs = wordsOf(now);
  if (hasUnresolvedActivities(theirs.content)) return null;
  return { known: { ...knownOf(now), first: known.first }, merged: mergeTask(olderPage(now, known) ? known.first : known.words, mine, theirs, norm) };
}

export type SavedTogether =
  | { clash: Merged; theirs: Known }
  | { clash: null; known: Known; /** Something of somebody else's is in it now. */ brought: boolean; keyChanged: boolean };

/** Saves the task, unless somebody else has changed the same part: then nothing is saved. `reworded`: only typing mistakes
 *  were put right (lib/fixWords.ts), so every choice is still the same choice. */
export async function saveTogether(classId: string, itemId: string, taskId: string, given: Words, known: Known, by: string, norm: (c: JSONContent) => JSONContent, reworded = false): Promise<SavedTogether> {
  const file = !!fileLessonOf(classId);
  if (hasUnresolvedActivities(given.content)) throw new Error('The activity cards are still loading. Wait a moment, then save again. Your saved cards are still here.');
  const mine = file ? given : { ...given, content: await rehomeActivityPictures(given.content, classId) };
  let wrote: Stored | null = null;
  const out = await runTransaction(db, async (tx): Promise<SavedTogether> => {
    const now = await read(classId, itemId, taskId, (ref) => tx.get(ref));
    if (!now) throw Object.assign(new Error('We couldn’t find this task. It may have been deleted.'), { code: 'not-found' });
    const print = printStored(now), brought = print !== known.print;
    let words = mine, there = known.words;
    if (brought) {
      const theirs = there = wordsOf(now);
      const merged = mergeTask(olderPage(now, known) ? known.first : known.words, mine, theirs, norm);
      if (merged.clash.length) return { clash: merged, theirs: { ...knownOf(now), first: known.first } };
      words = JSON.parse(JSON.stringify(merged.mine)) as Words;
      if (hasUnresolvedActivities(words.content)) throw new Error('We couldn’t load the activity cards. Try again. Your saved cards are still here.');
    }
    const next: Stored = { ...now, task: { ...now.task } }, patch: DocumentData = {};
    for (const k of ['title', 'instructions', 'instrDoc'] as const) if (printOf(words[k] ?? null) !== printOf(now.task[k] ?? null)) patch[k] = next.task[k] = words[k] ?? null;
    let keyChanged = false, content = false;
    wrote = null;
    if (printOf(norm(words.content)) !== printOf(norm(there.content))) {
      content = true; wrote = next;
      if (file) next.task.content = words.content;
      else {
        const split = splitKey(words.content, false, withTakenOut(classId, itemId, taskId, contentOf(now)), reworded);
        if (now.task.restricted) next.body = split.content; else next.task.content = split.content;
        next.key = split.key; next.nodes = split.activities;
        keyChanged = printOf(split.key) !== printOf(now.key);
        if (now.task.restricted) tx.set(bodyRef(classId, itemId, taskId), { content: split.content });
        tx.set(keyRef(classId, itemId, taskId), split.key);
        tx.set(activityContentRef(classId, itemId, taskId), { nodes: split.activities });
      }
      if (!now.task.restricted) patch.content = next.task.content;
    }
    if (content || Object.keys(patch).length) {
      next.task.save = `${newSave()}.${by}`;
      tx.update(taskRef(classId, itemId, taskId), { ...patch, updatedAt: serverTimestamp(), save: next.task.save });
    }
    // What was given, not what went in: the words on this screen are the ones the next change is made to.
    const has = brought ? words : given;
    return { clash: null, brought, keyChanged, known: { words: has, first: known.first, print: printStored(next), save: next.task.save } };
  });
  if (!out.clash && !file) {
    const at = wrote as Stored | null;
    if (at) rememberKey(classId, itemId, taskId, at.key, at.nodes);
  }
  return out;
}

/** A task saved before “Only teachers see it” boxes were kept apart still has them in the learners' copy. They move to the
 *  teachers' document as soon as a teacher opens the lesson. Nothing else in the task changes, so an open editor keeps its place. */
export async function keepBoxesApart(classId: string, itemId: string, taskId: string): Promise<void> {
  if (fileLessonOf(classId)) return;
  await runTransaction(db, async (tx) => {
    const now = await read(classId, itemId, taskId, (ref) => tx.get(ref));
    if (!now || !showsTeachersBox(contentOf(now))) return;
    const nodes: Record<string, unknown> = { ...now.nodes };
    const apart = (n: JSONContent): JSONContent => {
      if (n.type === 'pdfBox' && showsTeachersBox(n)) { const one = splitKey({ type: 'doc', content: [n] }); Object.assign(nodes, one.activities); return one.content.content![0]; }
      return n.content ? { ...n, content: n.content.map(apart) } : n;
    };
    const content = apart(contentOf(now));
    if (now.task.restricted) tx.set(bodyRef(classId, itemId, taskId), { content }); else tx.update(taskRef(classId, itemId, taskId), { content });
    tx.set(activityContentRef(classId, itemId, taskId), { nodes });
  });
}
