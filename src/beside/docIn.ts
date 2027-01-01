import type { JSONContent } from '@tiptap/react';
import type { DocumentData } from 'firebase/firestore';
import type { CollabAttrs } from '../collab/CollabTask';

/** The document in a task: the one its Hand in is about, and the one a copy has. */
export function docIn(content?: JSONContent | null): CollabAttrs | null {
  if (content?.type === 'collab') return content.attrs?.docKey ? (content.attrs as CollabAttrs) : null;
  for (const n of content?.content ?? []) { const d = docIn(n); if (d) return d; }
  return null;
}
/** The document in this task is what is handed in (an upload with `doc`, from give.ts). */
export const docHandedIn = (content?: JSONContent | null): boolean => !!content && ((content.type === 'upload' && !!content.attrs?.doc) || (content.content ?? []).some(docHandedIn));
/** What a copy of the item says about its document: a new one when its words were copied too. */
export const copiedDoc = (item: DocumentData, content?: JSONContent | null) => { const a = item.tool === 'doc' ? docIn(content) : null; return a ? { docKey: a.docKey } : {}; };
