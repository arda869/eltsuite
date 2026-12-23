import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

// Search everything (src/search) keeps a file's words until the file says they are new. Reading a scan and
// changing its words both make new ones, often several at once, so the file is told once they settle.
const waiting = new Map<string, number>();
const tell = (id: string) => { window.clearTimeout(waiting.get(id)); waiting.delete(id); updateDoc(doc(db, 'sharedDocs', id), { searchAt: Date.now() }).catch(() => { /* told with the next change */ }); };
export function newWordsIn(id: string) {
  window.clearTimeout(waiting.get(id));
  waiting.set(id, window.setTimeout(() => tell(id), 2500));
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => [...waiting.keys()].forEach(tell));
