import type { SharedDoc } from '../../lib/sharedDocs';
import { AddToLesson } from '../../tools/AddToLesson';
import type { Place } from '../../tools/toLesson';
import { canGive, ownWords, putInLesson } from '../given/given';

// Add to a lesson, for a PDF: learners get the learner’s copy, made from the PDF as it is now, with a box to write in on
// each gap. It goes the way a PDF given to a class goes: the server takes the answers out and looks through the copy
// before it is in the lesson. The window is up at once, and Add waits until the pages are read.
export function AddPdfToLesson({ d, onClose }: { d: SharedDoc; onClose: () => void }) {
  const put = async (place: Place, title: string) => {
    for (let k = 0; k < 300 && !canGive(d.id); k++) await new Promise((ok) => window.setTimeout(ok, 200));
    try { return await putInLesson(d.id, place.classId, place.item?.id ?? '', title); }
    catch (e) { throw Object.assign(e as Error, { said: ownWords(e) }); }
  };
  return <AddToLesson d={{ ...d, title: d.title || 'PDF' }} named put={put} onClose={onClose} />;
}
