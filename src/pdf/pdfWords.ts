import { doc, getDoc, setDoc } from 'firebase/firestore';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { db } from '../lib/firebase';
import { kvGet, kvSet } from '../search/kv';
import { newWordsIn } from './searchNote';

// A PDF's own words, for Search everything, kept where a Collab document's are (index/text). They are written when a PDF is
// added, and when somebody who can change one opens it. A scanned page has none: its words are in `ocr` once it is read.
const MOST = 200_000;
async function ownWords(pdf: PDFDocumentProxy, going: () => boolean): Promise<string | null> {
  const out: string[] = [];
  for (let n = 1, size = 0; n <= pdf.numPages && size < MOST; n++) {
    if (!going()) return null;
    const { items } = await (await pdf.getPage(n)).getTextContent();
    const page = (items as { str?: string; hasEOL?: boolean }[]).map((i) => (i.str ?? '') + (i.hasEOL ? '\n' : '')).join('').replace(/[^\S\n]+/g, ' ').trim();
    if (page) { out.push(page); size += page.length; }
  }
  return out.join('\n').slice(0, MOST);
}
/** `as`: which state of the file these are the words of. In this browser they are read from each state once. */
export async function keepPdfWords(id: string, pdf: PDFDocumentProxy, as: string, going: () => boolean = () => true) {
  const key = `pw:${id}`;
  if ((await kvGet<string>(key)) === as) return;
  const text = await ownWords(pdf, going);
  if (text === null) return;
  const at = doc(db, 'sharedDocs', id, 'index', 'text'), had = String((await getDoc(at)).get('text') ?? '');
  if (had !== text) { await setDoc(at, { text, at: Date.now() }); newWordsIn(id); }
  await kvSet(key, as);
}
