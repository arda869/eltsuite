import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { ArchiveItem } from './archive';
import { kvGet, kvSet } from '../search/kv';

// The words said in a recording kept with a class: its script is beside the class's media, not on the
// file. Read once and kept on this computer until the recording changes; Ctrl+K uses the same words.
type Kept = { u: number; text: string };
export async function classScriptText(a: ArchiveItem) {
  const key = `s:${a.id}`, u = a.updatedAt || a.createdAt;
  const cached = await kvGet<Kept>(key);
  if (cached && cached.u === u) return cached.text;
  const d = await getDoc(doc(db, 'classes', a.home!.classId, 'mediaScripts', a.home!.mediaId));
  const text = ((d.get('script') ?? []) as { text?: string }[]).map((l) => l.text ?? '').join(' ');
  void kvSet(key, { u, text });
  return text;
}
export const needsClassScript = (a: ArchiveItem) => (a.kind === 'audio' || a.kind === 'video') && !a.script?.length && !!a.home && !a.home.classId.startsWith('user:');
