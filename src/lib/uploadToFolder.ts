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
      made = (await saveUpload(x, uploadKind(x) === 'pdf' ? 'pdf' : 'other', { me, folder: '', picture: 'standard', sound: 'standard', at, turn, make, create: (kind, title, more) => newDocInFolder(f, me, kind, { title, more }), whose: f.name })) || '';
    });
    if (left) return setJob(id, { state: 'failed', why: left.why.charAt(0).toUpperCase() + left.why.slice(1), again: () => void one(file, id) });
    setJob(id, { state: 'done', part: 1, open: () => open(made) });
  };
  const names = oneByOne(files.length);
  await inOrder(files, (x, i, turn) => one(x, ids[i], turn, (create) => names.step(i, create)).finally(() => names.past(i)));
}
