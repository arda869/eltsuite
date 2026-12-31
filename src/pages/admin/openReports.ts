import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';

/** How many reports wait for an answer: an organisation's, the ELT Suite team's, or a teacher's own learners' (null: nobody's). */
export function useOpenReports(org?: string, teacher?: string | null) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    if (teacher === null) return;
    return onSnapshot(query(collection(db, 'reports'), teacher ? where('teachers', 'array-contains', teacher) : org ? where('org', '==', org) : where('suite', '==', true)), (s) => setN(s.docs.filter((d) => d.data().status === 'open').length), () => {});
  }, [org, teacher]);
  return n;
}
/** How many errors, or problems teachers told us about, nobody has answered yet. */
export const useOpenErrors = () => useOpen('appErrors'), useOpenProblems = () => useOpen('problemReports');
function useOpen(of: string) {
  const [n, setN] = useState(0);
  useEffect(() => onSnapshot(query(collection(db, of), where('state', '==', 'open'), limit(100)), (s) => setN(s.size), () => {}), [of]);
  return n;
}
