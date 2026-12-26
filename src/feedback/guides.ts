import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { cleanGuide, markOutOf, READY_GUIDES, type Guide, type GuideKind } from '../../functions/ai/guides.js';
import { useMyOrg } from '../lib/admin';
import { useAuth } from '../lib/auth';
import { db } from '../lib/firebase';

// The guides a teacher can mark with: the ready-made ones, their school's, and their own. A saved guide is
// `guides/{id}`: a teacher's own has `owner`, a school's has `org` and its admins keep it. Learners never read one: a task
// carries only its name and what each criterion is out of.

export type KeptGuide = Guide & { owner: string | null; org: string | null };
export type GuideRow = { guide: Guide; about: string; /** The teacher can change it. */ mine?: KeptGuide };

const outOf = (g: Guide) => (g.scale === 'bands' ? `bands 0 to ${markOutOf(g)}` : `out of ${markOutOf(g)}`);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function useGuides(kind: GuideKind): { rows: GuideRow[]; admin: boolean; org: string | null; error: boolean } {
  const { user } = useAuth();
  const org = useMyOrg();
  const [own, setOwn] = useState<KeptGuide[]>([]), [school, setSchool] = useState<KeptGuide[]>([]), [error, setError] = useState(false);
  const uid = user?.uid, orgId = org?.id ?? null;
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(query(collection(db, 'guides'), where('owner', '==', uid)), (s) => { setError(false); setOwn(s.docs.map((x) => read(x.id, x.data()))); }, () => setError(true));
  }, [uid]);
  useEffect(() => {
    if (!uid || !orgId) { setSchool([]); return; }
    return onSnapshot(query(collection(db, 'guides'), where('org', '==', orgId)), (s) => setSchool(s.docs.map((x) => read(x.id, x.data()))), () => setSchool([]));
  }, [uid, orgId]);
  const admin = !!org && org.adminEmails.includes((user?.email ?? '').toLowerCase());
  const rows = useMemo(() => {
    const of = (l: KeptGuide[]) => l.filter((g) => g.kind === kind).sort((a, b) => a.name.localeCompare(b.name));
    return [
      ...READY_GUIDES.filter((g) => g.kind === kind).map((g): GuideRow => ({ guide: { ...cleanGuide(g), id: g.id }, about: g.about })),
      ...of(school).map((g): GuideRow => ({ guide: g, about: `Your school’s, ${outOf(g)}`, ...(admin ? { mine: g } : {}) })),
      ...of(own).map((g): GuideRow => ({ guide: g, about: cap(outOf(g)), mine: g })),
    ];
  }, [kind, own, school, admin]);
  return { rows, admin, org: orgId, error };
}
const read = (id: string, d: Record<string, unknown>): KeptGuide => ({ ...cleanGuide({ ...d, id }), owner: (d.owner as string) ?? null, org: (d.org as string) ?? null });

/** Saves a guide of the teacher's own, or their school's, and gives its id. */
export async function saveGuide(g: Omit<KeptGuide, 'id'> & { id?: string }): Promise<string> {
  const { id, ...rest } = g, data = { ...JSON.parse(JSON.stringify(rest)), updatedAt: serverTimestamp() };
  if (id) { await setDoc(doc(db, 'guides', id), data); return id; }
  return (await addDoc(collection(db, 'guides'), data)).id;
}
export const deleteGuide = (id: string) => deleteDoc(doc(db, 'guides', id));
