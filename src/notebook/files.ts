import { doc, getDoc, setDoc } from 'firebase/firestore';
import { atOnce } from '../lib/atOnce';
import { db } from '../lib/firebase';
import { b64, unb64 } from '../collab/provider';
import { extOf } from '../lib/fileStore';
import { saveBlob } from '../lib/worksheet';
import { newKey } from './data';

// Files on a notebook's pages, added by teachers for the class to download: classes/{c}/nbFiles/{id}_p{n}, in parts
// as elsewhere (lib/fileStore.ts). The page itself says the name, the size and how many parts there are.
export const FILE_MAX = 10 * 1024 * 1024;
const PART = 450 * 1024;
export type KeptFile = { file: string; name: string; type: string; bytes: number; parts: number };
const partRef = (classId: string, id: string, n: number) => doc(db, 'classes', classId, 'nbFiles', `${id}_p${n}`);

export async function keepFile(classId: string, uid: string, pid: string, f: File): Promise<KeptFile> {
  const bytes = new Uint8Array(await f.arrayBuffer()), id = newKey(), parts = Math.max(1, Math.ceil(bytes.length / PART));
  await atOnce(Array.from({ length: parts }), async (_, n) => {
    const part = bytes.subarray(n * PART, (n + 1) * PART);
    await setDoc(partRef(classId, id, n), { by: uid, page: pid, part: n, size: part.length, data: b64(part), at: Date.now() });
  }, 4);
  return { file: id, name: f.name.slice(0, 200), type: (f.type || 'application/octet-stream').slice(0, 120), bytes: bytes.length, parts };
}
export async function downloadFile(classId: string, f: KeptFile) {
  if (!(f.parts >= 1 && f.parts <= Math.ceil(FILE_MAX / PART))) throw new Error('not a kept file');
  const parts = await Promise.all(Array.from({ length: f.parts }, (_, n) => getDoc(partRef(classId, f.file, n))));
  const bytes = parts.map((p) => { if (!p.exists()) throw new Error('gone'); return unb64(String(p.get('data'))); });
  if (bytes.reduce((n, b) => n + b.length, 0) !== f.bytes) throw new Error('incomplete');
  saveBlob(f.name || 'file', new Blob(bytes as BlobPart[], { type: f.type }));
}
const ICONS: [string[], string][] = [[['mp3', 'wav', 'm4a', 'ogg'], 'mic'], [['mp4', 'mov', 'webm'], 'video'], [['pdf'], 'annotate']];
export const fileIcon = (name: string) => ICONS.find(([l]) => l.includes(extOf(name)))?.[1] ?? 'page';
