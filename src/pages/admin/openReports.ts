import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';

/** How many reports wait for an answer: an organisation's, or the ELT Suite team's. */
export function useOpenReports(org?: string) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    return onSnapshot(query(collection(db, 'reports'), org ? where('org', '==', org) : where('suite', '==', true)), (s) => setN(s.docs.filter((d) => d.data().status === 'open').length), () => {});
  }, [org]);
  return n;
}
