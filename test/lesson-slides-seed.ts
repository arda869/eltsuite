import { doc, setDoc } from './mock/firestore';
import { marketScript, richLesson } from './lesson-slides-lesson';

/** Half a second of a quiet tone, so the player has something to play. */
function tone() {
  const rate = 8000, n = rate / 2, wav = new Uint8Array(44 + n), view = new DataView(wav.buffer), put = (at: number, s: string) => [...s].forEach((c, i) => (wav[at + i] = c.charCodeAt(0)));
  put(0, 'RIFF'); view.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true); put(36, 'data'); view.setUint32(40, n, true);
  for (let i = 0; i < n; i++) wav[44 + i] = 128 + Math.round(20 * Math.sin(i / 6));
  return 'data:audio/wav;base64,' + btoa(String.fromCharCode(...wav));
}

/** The lesson of lesson-slides-lesson.ts in a class, with its recording, or as a file of the teacher's own. extra: more tasks. */
export async function seedSlidesLesson(classId: string, as: 'class' | 'file' = 'class', extra: Record<string, unknown>[] = []) {
  const db = {} as never, id = 'slideslesson', file = as === 'file', space = file ? 'user:teacher1' : classId;
  const home: [string, string, ...string[]] = file ? ['sharedDocs', id] : ['classes', classId, 'items', id];
  await setDoc(doc(db, ...home), file
    ? { owner: 'teacher1', ownerName: 'Teacher', title: 'The street that wakes up at nine', kind: 'lesson', standaloneLesson: true, docKey: 'slides-key', members: {}, memberIds: [], createdAt: Date.now(), updatedAt: Date.now() }
    : { type: 'lesson', title: 'The street that wakes up at nine', order: 510, hidden: false, locked: false, mode: 'f2f', createdAt: Date.now() });
  if (!file) {
    await setDoc(doc(db, 'classes', space, 'media', 'mMarket'), { kind: 'link', url: tone(), title: 'Three customers', size: 0, public: true, video: false, duration: 1, type: 'audio/wav' });
    await setDoc(doc(db, 'classes', space, 'mediaScripts', 'mMarket'), { script: marketScript.map((text, i) => ({ t: i, e: i + 1, text })) });
  }
  let order = 1;
  for (const { id: tid, notes, ...t } of [...richLesson(), ...extra] as { id: string; notes?: string }[]) {
    await setDoc(doc(db, ...home, 'tasks', tid), { hidden: false, locked: false, ...t, order: order++ });
    if (notes) await setDoc(doc(db, ...home, 'tasks', tid, 'private', 'notes'), { text: notes, doc: null });
  }
  return id;
}
