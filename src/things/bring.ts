import type { JSONContent } from '@tiptap/react';
import { collection, doc, getDoc, getDocs, query, updateDoc, where, type DocumentData } from 'firebase/firestore';
import { addTasks, intoPlace, type Lesson, type Place, type Put } from '../lessons/plainTasks';
import { archiveGet, type ArchiveItem } from '../lib/archive';
import { freshIds } from '../lib/clip';
import { copyTasks, spaceOf } from '../lib/copy';
import { db } from '../lib/firebase';
import { carryMedia, remap } from '../lib/fullcopy';
import { mergeKey, type AnswerKey } from '../lib/questions';
import type { SharedDoc } from '../lib/sharedDocs';
import { readShare, shareTasks, type Share, type SharedTask } from '../lib/sharing';
import { readTaskParts } from '../lib/taskParts';
import { tasksCol, taskRef } from '../lib/tasks';
import { appendTasksFromImport, withOwnDocuments } from '../lib/transfer';
import { isTool, shownName, type UsedIn } from '../tools/model';
import { cardsTask, gameTask, mediaTask, pictureInto, soundsInto, taskFrom } from '../tools/toLesson';
import type { HubActivity } from '../resourceHub/catalog';
import type { Thing, ThingAt } from './thing';

// A copied thing, or one a pasted link leads to, read when it is pasted. What the person pasting can't open is 'closed'.
// What goes into a lesson is always a copy, with its pictures and sounds copied to where that lesson keeps its own.

type Found = { thing: Thing; file?: SharedDoc; item?: ArchiveItem; hub?: HubActivity; share?: { of: Share; task: SharedTask }; node?: { content: JSONContent; space: string }; tasks?: string[] };
const refused = (e: unknown) => /permission|unauthenticated/.test(String((e as { code?: string })?.code ?? ''));
const inTask = (n: JSONContent | null | undefined, id: string): JSONContent | null => {
  if (!n) return null;
  if (n.type === 'miniGame' && n.attrs?.id === id) return n;
  for (const c of n.content ?? []) { const hit = inTask(c, id); if (hit) return hit; }
  return null;
};
async function taskContent(classId: string, itemId: string, taskId: string): Promise<{ data: DocumentData; content: JSONContent } | null> {
  const saved = await getDoc(taskRef(classId, itemId, taskId));
  if (!saved.exists()) return null;
  const { data, key } = await readTaskParts(classId, itemId, taskId, saved.data());
  return { data, content: mergeKey((data.content ?? { type: 'doc', content: [] }) as JSONContent, key as AnswerKey) };
}

/** What is there. null: it is there, and it isn't something that can be pasted. */
export async function findThing(from: ThingAt, uid: string, given?: Partial<Thing>): Promise<Found | 'closed' | null> {
  try {
    if (from.at === 'file') {
      const s = await getDoc(doc(db, 'sharedDocs', from.id)), file = s.exists() ? { ...(s.data() as SharedDoc), id: s.id } : null;
      if (!file || file.deletedAt || file.purgeRequestedAt) return 'closed';
      const k = file.kind;
      if (k !== 'minigame' && k !== 'flash' && !isTool(k)) return null;
      return { file, thing: { kind: k, name: isTool(k) ? shownName(file.title, k, file.tool) : file.title, from, way: given?.way } };
    }
    if (from.at === 'media') {
      let item = await archiveGet(uid, from.id);
      // A video's own page is its project; the finished video was made from it.
      if (!item) { const made = (await getDocs(query(collection(db, 'users', uid, 'archive'), where('videoProject', '==', from.id)))).docs[0]; item = made ? await archiveGet(uid, made.id) : null; }
      if (!item || item.deletedAt) return 'closed';
      return item.kind === 'audio' || item.kind === 'video' ? { item, thing: { kind: item.kind === 'video' ? 'video' : 'recording', name: item.name, from } } : null;
    }
    if (from.at === 'hub') {
      const { publishedResourceToActivity } = await import('../resourceHub/usePublishedHubResources');
      const hub = (await getDocs(collection(db, 'resourceHubPublished'))).docs.map((d) => publishedResourceToActivity(d.data() as Parameters<typeof publishedResourceToActivity>[0])).find((a) => a.id === from.id);
      return hub ? { hub, thing: { kind: 'activity', name: hub.title, from } } : 'closed';
    }
    if (from.at === 'task') {
      const all = (await getDocs(tasksCol(from.classId, from.itemId))).docs, t = all.find((d) => d.id === from.taskId);
      if (!t) return 'closed';
      const versions = ((t.data().variants ?? []) as string[]).filter((id) => all.some((d) => d.id === id));
      return { thing: { kind: 'task', name: t.data().title || 'Task', from }, tasks: [t.id, ...versions] };
    }
    if (from.at === 'share') {
      const of = await readShare(from.id);
      if (!of || of === 'denied') return 'closed';
      const a = of.archive;
      if (of.kind === 'media' && a && (a.kind === 'audio' || a.kind === 'video')) return { thing: { kind: a.kind === 'video' ? 'video' : 'recording', name: a.name ?? of.title, from },
        item: { ...a, id: '', name: a.name ?? of.title, copies: {}, ...(a.home ? { home: { classId: 'share:' + of.id, mediaId: a.home.mediaId } } : {}) } as ArchiveItem };
      if (of.kind !== 'task') return null;
      const task = (await shareTasks(of.id))[0];
      return task ? { thing: { kind: 'task', name: of.title, from }, share: { of, task } } : 'closed';
    }
    // A link to play lets anyone play. Only the teacher whose game it is can copy it.
    const mine = (await getDocs(query(collection(db, 'miniShares'), where('owner', '==', uid), where('code', '==', from.code)))).docs[0]?.data();
    if (!mine) return 'closed';
    if (!mine.taskId) return await findThing({ at: 'file', id: mine.docId }, uid);
    const classId = mine.classId ?? `file:${mine.docId}`, at = await taskContent(classId, mine.itemId ?? mine.docId, mine.taskId), content = inTask(at?.content, mine.gameId);
    return content ? { thing: { kind: 'minigame', name: content.attrs?.mini?.title || at!.data.title || 'Minigame', from }, node: { content, space: await spaceOf(classId) } } : 'closed';
  } catch (e) {
    if (refused(e)) return 'closed';
    throw e;
  }
}

const inner = (d: JSONContent) => { const c = [...(d.content ?? [])]; while (c.length > 1 && c.at(-1)?.type === 'paragraph' && !c.at(-1)?.content?.length) c.pop(); return c; };
const carried = async (from: string, space: string, content: JSONContent[]) => (from === space ? content : remap(content, await carryMedia(from, space, [content])) as JSONContent[]);

type Made = { title: string; instructions: string; content: JSONContent[]; nodeId?: string };
/** Its elements, ready for a task or a document that keeps its pictures and sounds in `space`. */
export async function elementsOf(f: Found, uid: string, space: string): Promise<Made> {
  const one = (t: { title: string; instructions: string; content: JSONContent; nodeId: string }): Made => ({ ...t, content: inner(t.content) });
  if (f.node) return { title: f.thing.name, instructions: 'Play the game.', content: (await carried(f.node.space, space, [f.node.content])).map(freshIds) };
  if (f.item) return one(f.item.id ? await mediaTask(f.item, uid, space) : await sharedMedia(f.item, space));
  if (f.share) { const { data, key } = f.share.task; return { title: data.title ?? '', instructions: data.instructions ?? '', content: (await carried('share:' + f.share.of.id, space, inner(mergeKey(data.content ?? { type: 'doc', content: [] }, key as AnswerKey)))).map(freshIds) }; }
  if (f.hub) {
    const tasks = (await hubTasks(f)).filter((t) => !t.hidden && t.kind !== 'section');
    return { title: f.hub.title, instructions: '', content: tasks.flatMap((t) => [...(tasks.length > 1 && t.title ? [{ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: t.title }] }] : []), ...inner(t.content)]).map(freshIds) };
  }
  if (f.tasks) {
    const at = f.thing.from as Extract<ThingAt, { at: 'task' }>, t = await taskContent(at.classId, at.itemId, at.taskId);
    if (!t) throw new Error('missing');
    return { title: t.data.title ?? '', instructions: t.data.instructions ?? '', content: (await carried(await spaceOf(at.classId), space, inner(t.content))).map(freshIds) };
  }
  const d = f.file!, from = 'doc:' + d.id;
  return one(d.kind === 'minigame' ? await gameTask(d, space) : d.kind === 'flash' ? await cardsTask(d)
    : await taskFrom(d.kind as Parameters<typeof taskFrom>[0], f.thing.name, d.tool, f.thing.way ?? 'look', (src) => pictureInto(space, from, src), (s) => soundsInto(space, from, s)));
}
/** A colleague's shared recording: it isn't in this person's library, so only the lesson gets it. */
async function sharedMedia(item: ArchiveItem, space: string) {
  const map = item.home ? await carryMedia(item.home.classId, space, [{ media: item.home.mediaId }]) : {}, id = item.home ? map[item.home.mediaId] : '';
  const { mediaNode } = await import('../tools/nodes');
  const { saveLink } = await import('../lib/archive');
  const media = id || (item.link ? await saveLink(space, item.link, { title: item.name, script: item.script, video: item.kind === 'video' }) : '');
  if (!media) throw new Error('missing');
  return { title: item.name, instructions: item.kind === 'video' ? 'Watch the video.' : 'Listen to the recording.', nodeId: media, content: { type: 'doc', content: [mediaNode(item, media)] } as JSONContent };
}
async function hubTasks(f: Found) {
  const { learnerParts, tasksFor } = await import('../resourceHub/resourceTasks'), at = f.thing.from as Extract<ThingAt, { at: 'hub' }>;
  return withOwnDocuments(tasksFor(f.hub!, new Set(at.parts ?? learnerParts(f.hub!).map((p) => p.id))));
}

/** As new tasks in the lesson, in their place. One step that Undo takes back. */
export async function tasksInto(f: Found, uid: string, l: Lesson, place: Place): Promise<Put> {
  const said = `Pasted “${f.thing.name}”.`;
  if (f.hub) {
    const list = await hubTasks(f);
    return { ...(await intoPlace(l, place, `“${f.thing.name}”`, (order) => appendTasksFromImport(l.classId, l.itemId, list, order))), notes: [], said };
  }
  if (f.tasks) {
    const at = f.thing.from as Extract<ThingAt, { at: 'task' }>, same = at.classId === l.classId && at.itemId === l.itemId;
    return { ...(await intoPlace(l, place, `“${f.thing.name}”`, () => copyTasks(at.classId, at.itemId, f.tasks!, l.classId, l.itemId, same ? ' (copy)' : '', 'copy'))), notes: [], said };
  }
  const made = await elementsOf(f, uid, l.space), notes = f.share?.task.notes?.doc?.content as JSONContent[] | undefined;
  const put = await addTasks(l, { tasks: [{ title: made.title || f.thing.name, instructions: f.share?.task.data.instrDoc?.content ?? (made.instructions ? [{ type: 'paragraph', content: [{ type: 'text', text: made.instructions }] }] : []), content: made.content, notes: notes ?? [] }], notes: [] }, place);
  await noteUse(f, { itemId: l.itemId, classId: l.classId, taskId: put.ids[0], nodeId: made.nodeId });
  return { ...put, said };
}

/** Its file shows where it is used, and what learners hand in there (UsedIn, as Add to a lesson keeps it). */
export async function noteUse(f: Found, at: { classId: string; itemId: string; taskId: string; nodeId?: string }) {
  if (!f.file || f.file.kind === 'minigame' || !at.nodeId || /[:]/.test(at.classId)) return;
  const [cls, item] = await Promise.all([getDoc(doc(db, 'classes', at.classId)), getDoc(doc(db, 'classes', at.classId, 'items', at.itemId))]).catch(() => []);
  if (!cls?.exists() || !item?.exists()) return;
  const use: UsedIn = { classId: at.classId, className: cls.data().name ?? '', itemId: at.itemId, lesson: item.data().title ?? '', taskId: at.taskId, nodeId: at.nodeId, at: Date.now() };
  await updateDoc(doc(db, 'sharedDocs', f.file.id), { [`used.${at.taskId}`]: use }).catch(() => {});
}
export type { Found };
