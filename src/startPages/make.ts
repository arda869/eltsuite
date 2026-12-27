import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { newSharedDoc, removeSharedDoc, type DocKind } from '../lib/sharedDocs';
import { saveStart } from '../lib/fileStore';
import { addRows } from '../lib/flash';
import { newMini } from '../minigames/model';
import { importLesson } from '../lib/textformat';
import { appendTasksFromImport } from '../lib/transfer';
import { FILE_LESSON } from '../lib/tasks';
import type { LessonMode } from '../lib/lessonMode';
import { saveFilePdf } from '../pdf/pdfData';
import { docHtml } from './docHtml';
import { pagePdf } from './pagePdf';
import type { ToolContent } from '../tools/model';
import type { StartTemplate } from './types';

const withSet = (t: Extract<StartTemplate, { app: 'minigames' }>) => { const g = newMini(t.game); return { ...g, items: t.items, settings: { ...g.settings, ...t.settings } }; };

export const KIND: Record<StartTemplate['app'], DocKind> = { lessons: 'lesson', collab: 'doc', pdf: 'pdf', minigames: 'minigame', maps: 'map', charts: 'chart', talks: 'talk', flashcards: 'flash', writing: 'write', pronunciation: 'say' };
const toolIn = (t: StartTemplate): ToolContent | undefined => (t.app === 'maps' || t.app === 'charts' ? { figure: t.figure() } : t.app === 'talks' ? { talk: t.talk } : t.app === 'writing' ? { write: t.write } : t.app === 'pronunciation' ? { say: t.say } : undefined);

/** Makes a new file from a template and returns its id. Nothing half made is left in the teacher's files. */
export async function makeFromTemplate(t: StartTemplate, owner: { uid: string; name: string }, mode: LessonMode = 'online'): Promise<string> {
  // Read first: a page that can't be drawn never makes a file.
  const bytes = t.app === 'pdf' ? await pagePdf(t.draw) : null;
  const id = await newSharedDoc(owner, KIND[t.app], t.app === 'pronunciation' ? t.title : t.app === 'charts' ? t.figure().title || t.name : t.name, '', t.app === 'lessons' ? { standaloneLesson: true, mode } : t.app === 'minigames' ? { mini: withSet(t), toOpen: true } : { tool: toolIn(t), toOpen: !['collab', 'flashcards', 'pdf'].includes(t.app) });
  try {
    if (t.app === 'lessons') {
      if (t.style) await updateDoc(doc(db, 'sharedDocs', id), { lessonStyle: t.style });
      await appendTasksFromImport(FILE_LESSON + id, '', importLesson(t.text).tasks, 0);
    } else if (t.app === 'collab') await saveStart(id, docHtml(t.content()));
    else if (t.app === 'flashcards') {
      await addRows(id, 0, t.items.map((i) => ({ word: i.w, meaning: i.c })));
      await updateDoc(doc(db, 'sharedDocs', id), { 'flash.brief': { n: t.items.length, first: t.items[0]?.w ?? '' } });
    }
    else if (t.app === 'pdf') await saveFilePdf(id, bytes!.bytes, bytes!.pages);
    return id;
  } catch (e) {
    await removeSharedDoc(id).catch(() => {});
    throw e;
  }
}
