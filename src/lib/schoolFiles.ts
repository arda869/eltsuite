import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { libName, useDrive, useMyOrg } from './admin';
import { useAuth } from './auth';
import { copyFile } from './copyFile';
import { db } from './firebase';
import { removeSharedDoc, uploaded, type SharedDoc } from './sharedDocs';

// The organisation's files, beside the teacher's own, wherever a file is chosen for a class.

/** The library's name and the files in it that this teacher can open and doesn't own. Nothing without an organisation. */
export function useSchoolFiles(kinds: SharedDoc['kind'][]): { name: string; files: SharedDoc[] } | undefined {
  const { user } = useAuth(), uid = user?.uid, org = useMyOrg(), drive = useDrive(org), wanted = kinds.join();
  const [all, setAll] = useState<SharedDoc[]>([]);
  useEffect(() => {
    if (!uid || !org) return setAll([]);
    let on = true;
    // Without them the window still has the teacher's own files.
    void getDocs(query(collection(db, 'sharedDocs'), where('memberIds', 'array-contains', uid))).then((s) => on && setAll(s.docs.map((x) => ({ ...(x.data() as SharedDoc), id: x.id })).filter((x) => x.owner !== uid && !!x.folder && !x.deletedAt && uploaded(x))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0))), () => {});
    return () => void (on = false);
  }, [uid, org?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    const inside = new Set((drive ?? []).map((f) => f.id)), files = all.filter((d) => inside.has(d.folder!) && wanted.split(',').includes(d.kind));
    return org && files.length ? { name: libName(org), files } : undefined;
  }, [all, drive, org, wanted]);
}

/** What the window says about a school file that a class can only have from the teacher's own My Files. */
export const COPY_FIRST = (title: string, school: string) => `“${title}” is in ${school}. A copy goes in My Files, and the class uses that copy.`;

/** A class can be given a document, a PDF, a file or a survey only by its owner, so the school's is copied into My Files first.
 *  One copy does for every class the window gives it to, and a copy no class got is taken away again. */
export function ownCopies(me: { uid: string; name: string }) {
  const made = new Map<string, { own: SharedDoc; used: boolean }>();
  return async <T,>(d: SharedDoc, give: (own: SharedDoc) => Promise<T>): Promise<T> => {
    if (d.owner === me.uid) return give(d);
    let c = made.get(d.id);
    if (!c) {
      const id = await copyFile(d, me, null);
      made.set(d.id, (c = { own: { ...((await getDoc(doc(db, 'sharedDocs', id))).data() as SharedDoc), id }, used: false }));
    }
    try {
      const got = await give(c.own);
      c.used = true;
      return got;
    } catch (e) {
      if (!c.used) { made.delete(d.id); await removeSharedDoc(c.own.id).catch(() => {}); }
      throw e;
    }
  };
}
