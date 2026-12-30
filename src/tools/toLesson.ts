import type { JSONContent } from '@tiptap/react';
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import type { ChartFigure, MapFigure } from '../figures/figures';
import { cloneFigure } from '../figures/figureTemplates';
import { auth, db } from '../lib/firebase';
import { mediaCol, mediaDoc } from '../lib/media';
import type { SharedDoc } from '../lib/sharedDocs';
import { addTask, newId, type Task } from '../lib/tasks';
import { createLessonFromImport } from '../lib/transfer';
import { speakingCall } from '../speaking/api';
import { sayAsks, sayNode, type SaySound } from '../pronunciation/model';
import { sayIn, talkOf, writeOf, type ToolContent, type ToolKind, type UsedIn } from './model';
import { NEW_USE, takeDeck, useOf, type DeckUse } from '../flash/deck';
import { addItem, updateItem } from '../lib/classes';
import { NEW_SELF_PRACTICE, type ToolAlone } from '../lib/itemKind';
import { lessonWork } from '../lib/lessonWork';
import { gameForLesson } from '../minigames/fromFile';
import { mediaIn, type ArchiveItem } from '../lib/archive';
import { miniName, type MiniGame } from '../minigames/model';
import { surveyNode, takeSurvey } from '../surveys/inLesson';
import { openNow, roundNow, type SurveyState } from '../surveys/store';
import { figureNode, figureTask, gameNode, mediaNode, talkNode, writingNode, type Way } from './nodes';

// Adding a tool's file to a lesson: a copy goes in as an ordinary task, with the item lessons already have for it.

/** A picture kept with the file goes to the class, so the class's learners can see it. */
export async function pictureInto(space: string, from: string, src?: string): Promise<string | undefined> {
  if (!src?.startsWith('media:')) return src;
  const was = (await getDoc(mediaDoc(from, src.slice(6)))).data();
  if (!was?.data) throw new Error('We couldn’t read the picture.');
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

/** A survey's task: which survey it is. Its answers stay with it. Whether the class can answer it yet. */
export async function surveyTask(d: SharedDoc, classId: string) {
  const node = surveyNode(await takeSurvey(d.id)), s = (await getDoc(doc(db, 'surveys', d.id)).catch(() => null))?.data() as SurveyState | undefined;
  return { title: d.title, instructions: 'Answer the survey.', content: { type: 'doc', content: [node, { type: 'paragraph' }] } as JSONContent, nodeId: node.attrs.id, ready: !!s?.to.classes[classId] && openNow(roundNow(s)) };
}

/** On its own in a class: under this topic, with this due date. Learners see it at once. */
export type Alone = { topicId: string | null; due: number | null; /** Flashcards: how learners practise. */ use?: DeckUse };
/** A set given to a class can be practised every way there is until the teacher chooses. */
export const CLASS_USE = useOf({ ways: ['flashcards', 'learn', 'match', 'write', 'spell'], who: 'individual', ask: 'back' });

export type Place = { classId: string; className: string; /** null: a new lesson. */ item: { id: string; title: string } | null; /** In place of a lesson. */ alone?: Alone };
/** On its own, a conversation, a writing task and a game say what to do themselves. */
const aloneAsks = (kind: string, asks: string) => (kind === 'say' ? asks : '');
/** Puts a copy in a lesson, on its own in the class, or in a new one, and notes on the file where it went. `ready` is false when learners can't start
 *  the conversation yet. */
export async function addToLesson(from: SharedDoc | { media: ArchiveItem; uid: string }, kind: ToolKind | 'flash' | 'minigame' | 'survey' | 'media', tool: ToolContent | undefined, place: Place, way: Way): Promise<{ itemId: string; taskId: string; ready: boolean }> {
  const { classId } = place;
  const d = 'media' in from ? null : from, title = 'media' in from ? from.media.name : from.title;
  // Only its owner sees where a file is used.
  const note = async (use: UsedIn, key: string) => { if (d && d.owner === auth.currentUser?.uid) await updateDoc(doc(db, 'sharedDocs', d.id), { [`used.${key}`]: use }).catch(() => {}); };
  if (place.alone && d && kind === 'flash') {
    const { topicId, due } = place.alone, deck = await takeDeck(d.id), items = (await getDocs(collection(db, 'classes', classId, 'items'))).docs;
    const itemId = await addItem(classId, topicId, title || 'Flashcards', items.reduce((m, x) => Math.max(m, (x.data().order as number) ?? 0), -1) + 1, 'flashcards', due, { deck, deckUse: place.alone.use ?? CLASS_USE });
    await note({ classId, className: place.className, itemId, lesson: title, taskId: itemId, nodeId: '', at: Date.now() }, itemId);
    return { itemId, taskId: itemId, ready: true };
  }
  const { nodeId: made, ready: can = true, ...task }: { title: string; instructions: string; content: JSONContent; nodeId: string; ready?: boolean } = 'media' in from ? await mediaTask(from.media, from.uid, classId) : kind === 'minigame' ? await gameTask(from, classId) : kind === 'flash' ? await cardsTask(from) : kind === 'survey' ? await surveyTask(from, classId) : await taskFrom(kind as ToolKind, from.title, tool, way, (src) => pictureInto(classId, 'doc:' + d!.id, src), (s) => soundsInto(classId, 'doc:' + d!.id, s));
  let itemId = place.item?.id ?? '';
  let taskId = '', nodeId = made;
  if (itemId) {
    const there = await getDocs(collection(db, 'classes', classId, 'items', itemId, 'tasks'));
    const order = there.docs.reduce((m, t) => Math.max(m, (t.data().order as number) ?? 0), -1) + 1;
    taskId = await addTask(classId, itemId, order, 'task', task);
  } else {
    const { alone } = place, tasks = [{ kind: 'task', ...task, ...(alone ? { instructions: aloneAsks(kind, task.instructions) } : {}) }] as Parameters<typeof createLessonFromImport>[3];
    itemId = await createLessonFromImport(classId, alone?.topicId ?? null, title, tasks, alone ? { type: NEW_SELF_PRACTICE, tool: kind as ToolAlone, hidden: false, ...(kind === 'minigame' ? { game: (task.content.content![0].attrs!.mini as MiniGame).game } : {}), ...(alone.due ? { due: alone.due } : {}) } : {});
    const t = (await getDocs(collection(db, 'classes', classId, 'items', itemId, 'tasks'))).docs[0];
    taskId = t?.id ?? '';
    // What there is to do in it is known from the start, so it counts as done before its teacher has ever opened it.
    const work = alone && t && lessonWork(itemId, 1, [{ id: t.id, ...t.data() } as Task]);
    if (work) await updateItem(classId, itemId, { work }).catch(() => {});
    // A new lesson gives everything in its tasks an id of its own: that one is started, and counted.
    const kindOf = task.content.content!.find((n) => n.attrs?.id === made)?.type;
    nodeId = ((t?.data().content as JSONContent | undefined)?.content?.find((n) => n.type === kindOf && n.attrs?.id)?.attrs?.id as string | undefined) ?? made;
  }
  let ready = can;
  if (kind === 'talk') {
    const node = task.content.content!.find((n) => n.type === 'speakingPractice')!;
    ready = await speakingCall({ action: 'configure', classId, activityId: nodeId, config: { ...node.attrs, lessonId: itemId }, enabled: true }).then(() => true, () => false);
  }
  const use: UsedIn = { classId, className: place.className, itemId, lesson: place.item?.title ?? title, taskId, nodeId, at: Date.now() };
  // The copy is in the lesson whether or not this is noted.
  if (d && kind !== 'minigame') await note(use, taskId);
  return { itemId, taskId, ready };
}
