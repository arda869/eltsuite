import type { JSONContent } from '@tiptap/react';
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import type { ChartFigure, MapFigure } from '../figures/figures';
import { cloneFigure } from '../figures/figureTemplates';
import { db } from '../lib/firebase';
import { mediaCol, mediaDoc } from '../lib/media';
import type { SharedDoc } from '../lib/sharedDocs';
import { addTask, newId } from '../lib/tasks';
import { createLessonFromImport } from '../lib/transfer';
import { speakingCall } from '../speaking/api';
import { sayAsks, sayNode, type SaySound } from '../pronunciation/model';
import { sayIn, talkOf, writeOf, type ToolContent, type ToolKind, type UsedIn } from './model';
import { NEW_USE, takeDeck } from '../flash/deck';
import { gameForLesson } from '../minigames/fromFile';
import { mediaIn, type ArchiveItem } from '../lib/archive';
import { miniName } from '../minigames/model';
import { figureNode, figureTask, gameNode, mediaNode, talkNode, writingNode, type Way } from './nodes';

// Adding a tool's file to a lesson: a copy goes in as an ordinary task, with the item lessons already have for it.

/** A picture kept with the file goes to the class, so the class's learners can see it. */
export async function pictureInto(space: string, from: string, src?: string): Promise<string | undefined> {
  if (!src?.startsWith('media:')) return src;
  const was = (await getDoc(mediaDoc(from, src.slice(6)))).data();
  if (!was?.data) throw new Error('The picture could not be read.');
  const to = doc(mediaCol(space));
  await setDoc(to, { data: was.data, type: was.type ?? 'image/jpeg', size: was.size ?? 0, createdAt: serverTimestamp() });
  return `media:${to.id}`;
}

/** The example sounds kept with a practice go to the class too. One that has gone is left out. */
export async function soundsInto(space: string, from: string, sounds: SaySound[]): Promise<SaySound[]> {
  const all = await Promise.all(sounds.map(async (s) => {
    const was = (await getDoc(mediaDoc(from, s.media))).data();
    if (!was?.data) return null;
    const to = doc(mediaCol(space));
    await setDoc(to, { data: was.data, type: was.type ?? 'audio/mpeg', size: was.size ?? 0, createdAt: serverTimestamp() });
    return { ...s, media: to.id };
  }));
  return all.filter((s): s is SaySound => !!s);
}

/** A flashcard set goes in with its cards as they are now. */
export async function cardsTask(d: SharedDoc) {
  const deck = await takeDeck(d.id), id = 'd' + newId();
  return { title: d.title, instructions: 'Practise the words.', content: { type: 'doc', content: [{ type: 'flashDeck', attrs: { id, deck, use: NEW_USE } }, { type: 'paragraph' }] } as JSONContent, nodeId: id };
}

/** The task a file becomes, and the item in it that is the file's copy. */
export async function taskFrom(kind: ToolKind, title: string, tool: ToolContent | undefined, way: Way, picture?: (src?: string) => Promise<string | undefined>, sounds?: (s: SaySound[]) => Promise<SaySound[]>): Promise<{ title: string; instructions: string; content: JSONContent; nodeId: string }> {
  const out = (instructions: string, content: JSONContent[], nodeId: string) => ({ title, instructions, content: { type: 'doc', content: [...content, { type: 'paragraph' }] }, nodeId });
  if (kind === 'talk') {
    const node = talkNode(title, talkOf(tool));
    return out('Talk to the AI partner.', [node], node.attrs.id);
  }
  if (kind === 'say') {
    const was = sayIn(tool), a = { ...was, title: '', sounds: await (sounds ?? (async (s) => s))(was.sounds) }, node = sayNode(a, newId());
    return out(sayAsks(a), [node], node.attrs.id);
  }
  if (kind === 'write') {
    const w = writeOf(tool), src = await (picture ?? (async (s) => s))(w.picture), node = writingNode(w);
    return out('Read the task, then write your text.', [
      ...w.prompt.split(/\n+/).filter((p) => p.trim()).map((p): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text: p.trim() }] })),
      ...(src ? [{ type: 'paragraph', content: [{ type: 'picture', attrs: { id: newId(), src, alt: w.pictureAlt ?? '', credit: w.pictureCredit ?? '', size: 'l' } }] }] : []),
      ...(w.figure ? [figureNode(w.figure)] : []),
      node,
    ], node.attrs.id);
  }
  const figure = cloneFigure(tool!.figure!) as ChartFigure | MapFigure, made = figureTask(figure, way);
  return out(made.instructions, made.content, made.nodeId);
}

/** A minigame's task: a copy of the game as it is now, with its pictures and sounds. */
export async function gameTask(d: SharedDoc, space: string) {
  const game = await gameForLesson(d, space), node = gameNode(game);
  return { title: d.title || game.title || miniName(game.game), instructions: 'Play the game.', content: { type: 'doc', content: [node, { type: 'paragraph' }] } as JSONContent, nodeId: node.attrs.id };
}

/** A recording's or a video's task: the player lessons already have, with the sound where the lesson keeps its own. */
export async function mediaTask(item: ArchiveItem, uid: string, space: string) {
  const id = await mediaIn(uid, item, space), video = item.kind === 'video';
  return { title: item.name, instructions: video ? 'Watch the video.' : 'Listen to the recording.', nodeId: id,
    content: { type: 'doc', content: [mediaNode(item, id), { type: 'paragraph' }] } as JSONContent };
}

export type Place = { classId: string; className: string; item: { id: string; title: string } | null };
/** Puts a copy in a lesson, or in a new one, and notes on the file where it went. `ready` is false when learners can't start
 *  the conversation yet. */
export async function addToLesson(from: SharedDoc | { media: ArchiveItem; uid: string }, kind: ToolKind | 'flash' | 'minigame' | 'media', tool: ToolContent | undefined, place: Place, way: Way): Promise<{ itemId: string; taskId: string; ready: boolean }> {
  const { classId } = place;
  const d = 'media' in from ? null : from, title = 'media' in from ? from.media.name : from.title;
  const { nodeId, ...task } = 'media' in from ? await mediaTask(from.media, from.uid, classId) : kind === 'minigame' ? await gameTask(from, classId) : kind === 'flash' ? await cardsTask(from) : await taskFrom(kind as ToolKind, from.title, tool, way, (src) => pictureInto(classId, 'doc:' + d!.id, src), (s) => soundsInto(classId, 'doc:' + d!.id, s));
  let itemId = place.item?.id ?? '';
  let taskId = '';
  if (itemId) {
    const there = await getDocs(collection(db, 'classes', classId, 'items', itemId, 'tasks'));
    const order = there.docs.reduce((m, t) => Math.max(m, (t.data().order as number) ?? 0), -1) + 1;
    taskId = await addTask(classId, itemId, order, 'task', task);
  } else {
    itemId = await createLessonFromImport(classId, null, title, [{ kind: 'task', ...task }] as Parameters<typeof createLessonFromImport>[3]);
    taskId = (await getDocs(collection(db, 'classes', classId, 'items', itemId, 'tasks'))).docs[0]?.id ?? '';
  }
  let ready = true;
  if (kind === 'talk') {
    const node = task.content.content!.find((n) => n.type === 'speakingPractice')!;
    ready = await speakingCall({ action: 'configure', classId, activityId: nodeId, config: { ...node.attrs, lessonId: itemId }, enabled: true }).then(() => true, () => false);
  }
  const use: UsedIn = { classId, className: place.className, itemId, lesson: place.item?.title ?? title, taskId, nodeId, at: Date.now() };
  // The copy is in the lesson whether or not this is noted.
  if (d && kind !== 'minigame') await updateDoc(doc(db, 'sharedDocs', d.id), { [`used.${taskId}`]: use }).catch(() => {});
  return { itemId, taskId, ready };
}
