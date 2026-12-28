import { useRef } from 'react';
import type { SharedDoc } from '../../lib/sharedDocs';
import { AddToLesson } from '../../tools/AddToLesson';
import { saveClassPdf } from '../pdfData';
import type { CopiesState } from './Copies';

// Add to a lesson, for a PDF: learners get its learner’s copy, made from the PDF as it is now, with a box to write in on
// each gap. The window is up at once, and Add waits for the copy.
export function AddPdfToLesson({ d, copies, onClose }: { d: SharedDoc; copies: CopiesState; onClose: () => void }) {
  const now = useRef(copies);
  now.current = copies;
  const learnersCopy = async () => {
    if (now.current.error) now.current.retry();
    for (let k = 0; k < 600; k++) {
      await new Promise((ok) => window.setTimeout(ok, k ? 200 : 0));
      if (now.current.out && !now.current.busy) return now.current.out.learner;
      if (k > 2 && now.current.error) break;
    }
    throw new Error('The learner’s copy could not be made.');
  };
  const make = async (classId: string, title: string) => {
    const copy = await learnersCopy(), places = await now.current.boxes(), src = 'media:' + (await saveClassPdf(classId, copy.bytes, copy.sizes, title));
    return { title, instructions: '', nodeId: '', content: { type: 'doc', content: [{ type: 'pdfBlock', attrs: { src, pages: copy.sizes, title, inLesson: true }, ...(places.length ? { content: places } : {}) }, { type: 'paragraph' }] } };
  };
  return <AddToLesson d={{ ...d, title: d.title || 'PDF' }} named make={make} onClose={onClose} />;
}
