import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { newSharedDoc, removeSharedDoc } from '../lib/sharedDocs';
import { saveStart } from '../lib/fileStore';
import { newMini } from '../minigames/model';
import { importLesson } from '../lib/textformat';
import { appendTasksFromImport } from '../lib/transfer';
import { FILE_LESSON } from '../lib/tasks';
import type { LessonMode } from '../lib/lessonMode';
import { saveFilePdf } from '../pdf/pdfData';
import { docHtml } from './docHtml';
import { pagePdf } from './pagePdf';
import type { StartTemplate } from './types';

const withSet = (t: Extract<StartTemplate, { app: 'minigames' }>) => { const g = newMini(t.game); return { ...g, items: t.items, settings: { ...g.settings, ...t.settings } }; };

/** Makes a new file from a template and returns its id. Nothing half made is left in the teacher's files. */
export async function makeFromTemplate(t: StartTemplate, owner: { uid: string; name: string }, mode: LessonMode = 'online'): Promise<string> {
  const kind = t.app === 'lessons' ? 'lesson' : t.app === 'collab' ? 'doc' : t.app === 'pdf' ? 'pdf' : 'minigame';
  // Read first: a page that can't be drawn never makes a file.
  const bytes = t.app === 'pdf' ? await pagePdf(t.draw) : null;
  const id = await newSharedDoc(owner, kind, t.name, '', t.app === 'lessons' ? { standaloneLesson: true, mode } : t.app === 'minigames' ? { mini: withSet(t) } : undefined);
  try {
    if (t.app === 'lessons') {
      if (t.style) await updateDoc(doc(db, 'sharedDocs', id), { lessonStyle: t.style });
      await appendTasksFromImport(FILE_LESSON + id, '', importLesson(t.text).tasks, 0);
    } else if (t.app === 'collab') await saveStart(id, docHtml(t.content()));
    else if (t.app === 'pdf') await saveFilePdf(id, bytes!.bytes, bytes!.pages);
    return id;
  } catch (e) {
    await removeSharedDoc(id).catch(() => {});
    throw e;
  }
}
