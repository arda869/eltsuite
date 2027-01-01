import { useState } from 'react';
import { PdfHow, type PdfWay } from '../../beside/ways';
import type { SharedDoc } from '../../lib/sharedDocs';
import { AddToLesson } from '../../tools/AddToLesson';
import type { Into } from '../../tools/model';
import type { Place } from '../../tools/toLesson';
import { canGive, giveToClass, ownWords, putInLesson } from '../given/given';

// Add to a class, for a PDF: on its own there, to read or with a copy for each learner to write on, or in a lesson. Learners
// get the learner’s copy, made from the PDF as it is now, with a box to write in on each gap (none in a PDF to read). It goes
// the way a PDF given to a class goes: the server takes the answers out and looks through the copy before it is in the class.
// The window is up at once, and Add waits until the pages are read.
export function AddPdfToLesson({ d, into, boxes, onClose }: { d: SharedDoc; into?: Into; /** It has boxes or gaps to write in. */ boxes: boolean; onClose: () => void }) {
  // A PDF with boxes to write in starts with a copy for each learner. Its pages can still be opening, so until the teacher chooses.
  const [chosen, setWay] = useState<PdfWay | null>(null), way = chosen ?? (boxes ? 'copy' : 'read'), title = d.title || 'PDF';
  const made = async <T,>(run: () => Promise<T>) => {
    for (let k = 0; k < 300 && !canGive(d.id); k++) await new Promise((ok) => window.setTimeout(ok, 200));
    try { return await run(); }
    catch (e) { throw Object.assign(e as Error, { said: ownWords(e) }); }
  };
  return <AddToLesson d={{ ...d, title }} named into={into} onAdded={into?.fresh?.done} onClose={onClose} put={(place: Place, name) => made(() => putInLesson(d.id, place.classId, place.item?.id ?? '', name))}
    stand={{ dated: way === 'copy', more: <PdfHow way={way} set={setWay} />, give: async (at) => (await made(() => giveToClass(d.id, at.classId, { title: at.title || title, say: '', due: at.due, topicId: at.topicId, read: way === 'read' }))).itemId }} />;
}
