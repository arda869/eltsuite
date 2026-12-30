// The one place where the desk touches the real database: it reads, with the teacher's own rights, and nothing else.
// test/devices.test.mjs fails if anything in src/devices takes a function that writes.
import { collection, doc, getDoc, getDocs, limit, orderBy, query, Timestamp, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { freeze, type Cond, type Row } from './plain';

/** The record there, or null: nothing there, or not one this teacher may read. */
export async function readOne(path: string): Promise<Row | null> {
  try {
    const s = await getDoc(doc(db, path));
    return s.exists() ? (freeze(s.data()) as Row) : null;
  } catch { return null; }
}
const field = (path: string[]) => path.join('.');
const real = (v: unknown): unknown => (Array.isArray(v) ? v.map(real) : v && typeof v === 'object' && '__ts' in v ? Timestamp.fromMillis(Number(v.__ts)) : v);
export async function readMany(path: string, conds: Cond[]): Promise<[string, Row][]> {
  try {
    const s = await getDocs(query(collection(db, path), ...conds.map((c) => ('w' in c ? where(field(c.w[0]), c.w[1] as '==', real(c.w[2])) : 'o' in c ? orderBy(field(c.o[0]), c.o[1]) : limit(c.l)))));
    return s.docs.map((d) => [d.id, freeze(d.data()) as Row]);
  } catch { return []; }
}
