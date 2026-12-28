import type { SoundQuality } from '../lib/audioEncode';
import { addJobs, dropJob, setJob } from '../lib/fileJobs';
import type { Way } from '../lib/listeningWays';

// A recording whose editor was closed while it was still on its way to My Files. It goes on without the editor, with its
// place in the uploads panel, and its draft stays in this browser until it is there: so if the browser closes too, it
// goes on the next time ELT Suite is open (goOn.ts).

/** What its draft says about where it goes. */
export type Away = { classId: string; folder: string; quality: SoundQuality; way?: Way; /** Its file, when it has one. */ file?: { archiveId: string; v: number }; /** The sound is there; only its tracks are still to go. */ tracks?: boolean };

const going = new Set<{ id: () => string | undefined; run: Promise<unknown> }>();
/** Opening a recording that is still on its way waits for the rest of it, or it would open without its tracks. */
export const stillGoing = (mediaId: string): Promise<unknown> | undefined => [...going].find((g) => g.id() === mediaId)?.run;

/** run says whether it is all there. Tried again when the teacher asks, and when the connection comes back. */
export function goesOn(o: { name: string; mediaId: () => string | undefined; run: () => Promise<boolean>; why: () => string; done: () => void | Promise<void> }): Promise<void> {
  const [job] = addJobs([{ way: 'up', name: o.name, state: 'going' }]);
  let busy = false;
  const go = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    window.removeEventListener('online', go);
    setJob(job, { state: 'going', why: undefined, again: undefined });
    const run = o.run().catch((e) => { console.warn(e); return false; });
    const one = { id: o.mediaId, run };
    going.add(one);
    const ok = await run;
    going.delete(one);
    busy = false;
    if (ok) { dropJob(job); return void (await o.done()); }
    setJob(job, { state: 'failed', why: o.why(), again: () => void go() });
    window.addEventListener('online', go);
  };
  return go();
}
