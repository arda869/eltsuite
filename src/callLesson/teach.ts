import type { JSONContent } from '@tiptap/react';
import { collection, doc, getDoc, getDocs, orderBy, query } from 'firebase/firestore';
import { newCollab } from '../editor/CollabNode';
import { wordsOf } from '../beside/give';
import { mediaIn, type ArchiveItem } from '../lib/archive';
import { callIds, type CallTeaching } from '../lib/callLesson';
import type { OpenCall } from '../lib/calls';
import { addItem, type ClassDoc } from '../lib/classes';
import { db } from '../lib/firebase';
import { addToClass, type LessonRow } from '../lib/lessonFiles';
import { canTeachLive } from '../lib/lessonMode';
import { lessonSessionApi } from '../lib/lessonSession';
import type { SharedDoc } from '../lib/sharedDocs';
import { addTask, newId } from '../lib/tasks';
import { gameInFile } from '../minigames/fromFile';
import { MINI_GAMES } from '../minigames/model';
import { miniNeeds } from '../minigames/needs';
import { toolMissing, type ToolKind } from '../tools/model';
import { gameNode } from '../tools/nodes';
import { addToLesson, cardsTask, mediaTask, taskFrom } from '../tools/toLesson';

// Anything a teacher can open, taught live in the call they are in. Outside a class it is taught as a lesson file is
// (lib/lessonSession.ts): a lesson as it is, and anything else as a lesson with that one task in it. In a class's own call it goes into the
// class the way Add to a class puts it there, so its answers are the class's.

export type Chosen = { d: SharedDoc } | { media: ArchiveItem } | { lesson: { id: string; title: string } };
type Task = { title: string; instructions: string; content: JSONContent };

const TOOLS = ['map', 'chart', 'write', 'say', 'talk'];
/** Why this one can't be taught live in this call, or nothing. */
export function whyNot(x: Chosen, t: Pick<CallTeaching, 'way'>): string {
  if ('lesson' in x || 'media' in x) return '';
  const { d } = x, inClass = t.way === 'class';
  if (d.kind === 'lesson') return d.mode && !canTeachLive(d.mode) ? 'Made for printing. Change its type to teach it' : !inClass && !d.standaloneLesson ? 'Saved from a class. Teach it in that class’s call' : '';
  if (d.kind === 'minigame') { const game = gameInFile(d); return MINI_GAMES.some((g) => g.k === game.game) ? miniNeeds(game) : 'This game isn’t here any more'; }
  if (d.kind === 'flash') return '';
  if (TOOLS.includes(d.kind)) return (toolMissing(d.kind as ToolKind, d.tool) || ((d.kind === 'map' || d.kind === 'chart') && !d.tool?.figure ? 'Nothing on it yet' : '')) || (d.kind === 'talk' && !inClass ? 'Only in a call with a class' : '');
  if (d.kind === 'doc' || d.kind === 'pdf') return inClass ? 'In a class, add it to a lesson first' : '';
  if (d.kind === 'survey') return 'Share a survey with its own link';
  return 'Share your screen to show this one';
}

const one = (title: string, instructions: string, ...content: JSONContent[]): Task => ({ title, instructions, content: { type: 'doc', content: [...content, { type: 'paragraph' }] } });
const pictureNode = (src: string, alt: string): JSONContent => ({ type: 'paragraph', content: [{ type: 'picture', attrs: { id: newId(), src, alt, credit: '', size: 'l' } }] });

/** The one task a file is taught as. Its pictures and sounds are copied from where the file keeps them by the server. */
async function taskOf(x: { d: SharedDoc } | { media: ArchiveItem }, uid: string): Promise<Task> {
  if ('media' in x) {
    const { media } = x;
    return media.kind === 'image' ? one(media.name, '', pictureNode(`media:${await mediaIn(uid, media, `user:${uid}`)}`, media.name)) : mediaTask(media, uid, `user:${uid}`);
  }
  const { d } = x;
  if (d.kind === 'minigame') return one(d.title, 'Play the game.', gameNode(gameInFile(d)));
  if (d.kind === 'flash') { const task = await cardsTask(d); if (!task.content.content?.[0].attrs?.deck.cards.length) throw new Error('This set has no cards yet. Add some in My Files, then teach it.'); return task; }
  if (d.kind === 'pdf') {
    const info = (await getDoc(doc(db, 'sharedDocs', d.id, 'pdf', 'info'))).data();
    if (!info?.pages) throw new Error('We couldn’t open this PDF. Open it in My Files and try again.');
    return one(d.title, '', { type: 'pdfBlock', attrs: { src: 'file:' + d.id, pages: info.pages, title: d.title, first: 0 } });
  }
  if (d.kind === 'doc') {
    const start = await wordsOf(d.docKey);
    if (JSON.stringify(start ?? '').length > 400_000) throw new Error('This document is too long to work on in a call. Share it with the people in the call instead.');
    const node = newCollab();
    return one(d.title, 'Work on the document together.', { ...node, attrs: { ...node.attrs, docKey: newId() + newId(), title: d.title, scope: 'class', display: 'full', start, textSize: d.textSize ?? null } });
  }
  return taskFrom(d.kind as ToolKind, d.title, d.tool, 'look');
}
async function rowsOf(id: string): Promise<LessonRow[]> {
  const [rows, notes] = await Promise.all([getDocs(query(collection(db, 'sharedDocs', id, 'tasks'), orderBy('order'))), getDocs(collection(db, 'sharedDocs', id, 'taskNotes')).catch(() => null)]);
  const said = new Map(notes?.docs.map((n) => [n.id, { teacherNotes: String(n.get('text') ?? ''), teacherNotesDoc: (n.get('doc') as JSONContent | undefined) ?? null }]));
  return rows.docs.map((r) => ({ id: r.id, ...(r.data() as Omit<LessonRow, 'id'>), ...(said.get(r.id) ?? { teacherNotes: '' }) }));
}

/** Makes it ready and gives where it is. The call goes on meanwhile. */
export async function startInCall(x: Chosen, call: OpenCall, cls: ClassDoc | null, uid: string): Promise<{ classId: string; itemId: string }> {
  if (!cls) {
    if ('lesson' in x) throw new Error('This lesson belongs to a class.');
    if ('d' in x && x.d.kind === 'lesson') return lessonSessionApi('start', { call: callIds(call), fileId: x.d.id, kind: 'lesson' });
    const { title, instructions, content } = await taskOf(x, uid);
    return lessonSessionApi('start', { call: callIds(call), ...('d' in x ? { fileId: x.d.id, kind: x.d.kind } : { kind: x.media.kind }), task: { title, instructions, content: JSON.parse(JSON.stringify(content)) } });
  }
  const at = { classId: cls.id, className: cls.name, item: null };
  if ('lesson' in x) return { classId: cls.id, itemId: x.lesson.id };
  if ('media' in x) {
    if (x.media.kind !== 'image') return { classId: cls.id, itemId: (await addToLesson({ media: x.media, uid }, 'media', undefined, at, 'look')).itemId };
    const itemId = newId(), src = `media:${await mediaIn(uid, x.media, cls.id)}`;
    await addTask(cls.id, itemId, 0, 'task', one(x.media.name, '', pictureNode(src, x.media.name)));
    await addItem(cls.id, null, x.media.name, Date.now(), 'lesson', null, {}, itemId);
    return { classId: cls.id, itemId };
  }
  const { d } = x;
  if (d.kind === 'lesson') return { classId: cls.id, itemId: await addToClass(d.id, await rowsOf(d.id), cls, d.title, 'lesson', d.mode) };
  return { classId: cls.id, itemId: (await addToLesson(d, d.kind as ToolKind | 'flash' | 'minigame', d.tool, at, 'look')).itemId };
}
