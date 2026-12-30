import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';

// A file or a folder of My Files in a class. The server says what is in it and reads it out (functions/learning/class-files-core.js):
// nothing of the teacher's files is opened to the class itself.

export type Thing = { id: string; kind: 'file' | 'pdf' | 'image' | 'audio' | 'video'; name: string; file: string; type: string; size: number; folder: string; link?: string };
const call = async <R>(data: Record<string, unknown>) => (await httpsCallable<Record<string, unknown>, R>(getFunctions(app, 'us-central1'), 'classFiles')(data)).data;
/** What the server said, when it has words for why not. */
export const fileWords = (e: unknown) => (e as { said?: string })?.said ?? (/(failed-precondition|permission-denied|invalid-argument|not-found)$/.test((e as { code?: string })?.code ?? '') && / /.test((e as Error).message) ? (e as Error).message : '');
export const giveFiles = async (what: { folder: string } | { id: string }, title: string, at: { classId: string; className?: string; topicId: string | null }) => (await call<{ itemId: string }>({ action: 'give', classId: at.classId, topicId: at.topicId, title, what })).itemId;
export const listThings = (classId: string, itemId: string, kind: 'file' | 'folder') => call<{ kind: 'file' | 'folder'; things: Thing[]; mine?: boolean; folder?: string }>({ action: 'list', classId, itemId, kind });
export const copyGiven = (fromClass: string, fromItem: string, classId: string, itemId: string) => call<{ copied: boolean }>({ action: 'copy', fromClass, fromItem, classId, itemId });
export const folderMoved = (from: string, to: string) => call({ action: 'moved', from, to });
/** All of one thing, whole. */
export async function readThing(classId: string, itemId: string, t: Pick<Thing, 'id' | 'link'>): Promise<Blob> {
  const part = (k: number) => call<{ data: string; parts: number; type: string }>({ action: 'read', classId, itemId, thing: t.id, part: k });
  const { fromBase64 } = await import('../pdf/pdfData'), first = await part(0), rest: Uint8Array[] = [];
  for (let k = 1; k < first.parts; k += 4) rest.push(...(await Promise.all(Array.from({ length: Math.min(4, first.parts - k) }, (_, i) => part(k + i)))).map((p) => fromBase64(p.data)));
  return new Blob([fromBase64(first.data), ...rest] as BlobPart[], { type: first.type });
}
