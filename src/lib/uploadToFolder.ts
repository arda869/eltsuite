import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { addJobs, jobOf, setJob } from './fileJobs';
import { inOrder, oneByOne } from './atOnce';
import { newDocInFolder, type SharedFolder } from './sharedDocs';
import { Stopped, uploadEach, uploadKind } from './uploadPlan';
import { saveUpload } from './uploadToFiles';

/** Files from the device into a shared folder or a folder of the organisation's. A PDF is one to write on, as in My Files.
 *  Everything else is kept there as the file it is. Each has its place in the panel, with Try again. */
export async function uploadToFolder(files: File[], f: SharedFolder, me: { uid: string; name: string }, open: (id: string) => void) {
  const ids = addJobs(files.map((x) => ({ way: 'up' as const, name: x.name, state: 'waiting' as const })));
  const one = async (file: File, id: number, turn?: () => Promise<unknown>, make?: <T>(create: () => Promise<T>) => Promise<T>): Promise<void> => {
    setJob(id, { state: 'going', part: undefined, why: undefined, again: undefined });
    let made = '';
    const at = (part: number) => { if (jobOf(id)?.state === 'stopped') throw new Stopped(); setJob(id, { part }); };
    const [left] = await uploadEach([file], async (x) => {
      made = (await saveUpload(x, uploadKind(x) === 'pdf' ? 'pdf' : 'other', { me, folder: '', picture: 'standard', sound: 'standard', at, turn, make, create: (kind, title, more) => newDocInFolder(f, me, kind, { title, more }), whose: f.org ? f.name : undefined })) || '';
    });
    if (left) return setJob(id, { state: 'failed', why: left.why.charAt(0).toUpperCase() + left.why.slice(1), again: left.never ? undefined : () => void one(file, id) });
    // Nobody has opened it yet, and people who can only read what is in this folder can’t put its pages in place.
    if (made && uploadKind(file) === 'pdf') await Promise.all([import('../pdf/startPages'), getDoc(doc(db, 'sharedDocs', made))]).then(([m, s]) => m.startPages({ id: made, title: '', ...s.data() })).catch((e) => console.warn('The pages were not put in place', e));
    setJob(id, { state: 'done', part: 1, open: () => open(made) });
  };
  const names = oneByOne(files.length);
  await inOrder(files, (x, i, turn) => one(x, ids[i], turn, (create) => names.step(i, create)).finally(() => names.past(i)));
}
