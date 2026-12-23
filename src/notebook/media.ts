import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { imageToData } from '../lib/flash';
import { newKey } from './data';

// Pictures on a notebook's pages: classes/{c}/nbMedia/{id}, made small enough to open quickly for everyone.
// The page itself holds only `nb:{id}`. Learners can add them too, which a class's own media doesn't allow.

export type Kept = { src: string; w: number; h: number };
const known = new Map<string, Promise<string>>();
const keyOf = (classId: string, id: string) => `${classId}/${id}`;

const sizeOf = (url: string) => new Promise<{ w: number; h: number }>((ok, no) => { const i = new Image(); i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = no; i.src = url; });

/** Keeps a picture with the notebook. `saved` settles when it has reached the server. */
export async function keepPicture(classId: string, uid: string, pid: string, file: Blob): Promise<Kept & { saved: Promise<void> }> {
  let data = '';
  for (const max of [1400, 1000, 700]) { data = await imageToData(file, max); if (data.length < 690_000) break; }
  const size = await sizeOf(data), id = newKey();
  known.set(keyOf(classId, id), Promise.resolve(data));
  const saved = setDoc(doc(db, 'classes', classId, 'nbMedia', id), { by: uid, page: pid, type: 'image/jpeg', size: Math.round(data.length * 0.75), data, at: Date.now() });
  return { src: `nb:${id}`, ...size, saved };
}

async function load(classId: string, id: string): Promise<string> {
  // The page can reach another screen a moment before its picture does.
  for (let i = 0; i < 6; i++) {
    const s = await getDoc(doc(db, 'classes', classId, 'nbMedia', id)).catch((e) => { if (i === 5) throw e; return null; });
    if (s?.exists()) return s.data().data as string;
    await new Promise((r) => setTimeout(r, 800 * (i + 1)));
  }
  throw new Error('gone');
}
/** A picture's own data, or its address when it isn't kept with the notebook. */
export function pictureData(classId: string, src: string) {
  if (!src.startsWith('nb:')) return Promise.resolve(src);
  const k = keyOf(classId, src.slice(3));
  if (!known.has(k)) known.set(k, load(classId, src.slice(3)));
  return known.get(k)!.catch((e) => { known.delete(k); throw e; });
}
export function usePictureUrl(classId: string, src: string) {
  const [url, setUrl] = useState<string | null>(() => (src.startsWith('nb:') ? '' : src));
  useEffect(() => {
    if (!src.startsWith('nb:')) return setUrl(src);
    let on = true;
    pictureData(classId, src).then((u) => on && setUrl(u), () => on && setUrl(null));
    return () => { on = false; };
  }, [classId, src]);
  return url;
}
