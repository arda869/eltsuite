import * as Y from 'yjs';
import { readState, writeState } from '../collab/provider';
import { filePdfInfo } from './pdfData';

/** A PDF's pages are put in its shared text when somebody who can change it opens it (PdfFile.tsx). One that is shared
 *  before that showed an empty page to people who can only read it, so they are put there when it is made or shared. */
export async function startPages(d: { id: string; docKey?: string; title: string }): Promise<void> {
  if (!d.docKey || await readState(d.docKey, true)) return;
  const info = await filePdfInfo(d.id);
  if (!info) return;
  const doc = new Y.Doc(), block = new Y.XmlElement<Record<string, unknown> & { [k: string]: any }>('pdfBlock'); // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const [k, v] of Object.entries({ src: 'file:' + d.id, pages: info.pages, rev: info.rev ?? 0, title: d.title })) block.setAttribute(k, v);
  doc.getXmlFragment('default').insert(0, [block]);
  await writeState(d.docKey, Y.encodeStateAsUpdate(doc));
  doc.destroy();
}
