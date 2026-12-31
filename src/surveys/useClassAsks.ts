import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { keepKnown, lastKnown } from '../lib/lastKnown';
import { askedOf, type ClassAsk } from './store';

/** The surveys a learner's class is asked now, however they were sent, and the ones this learner has answered. The server
 *  says which (functions/surveys/core.js, surveysFor). It is asked only when the class has any: `items`, the ids of the
 *  surveys in the class's list, or the mark the server leaves beside the class. */
export function useClassAsks(classId: string, items: string[], on: boolean): ClassAsk[] {
  const name = `learner surveys ${classId}`, [asks, setAsks] = useState<ClassAsk[]>(() => lastKnown(name) ?? []), [mark, setMark] = useState(''), ids = items.join();
  useEffect(() => {
    setAsks(lastKnown(name) ?? []); setMark('');
    if (!on || !classId) return;
    return onSnapshot(doc(db, 'classes', classId, 'live', 'surveys'), (s) => { const open = (s.exists() && s.get('open')) || {}; setMark(Object.keys(open).sort().map((k) => `${k}.${open[k]}`).join()); }, () => {});
  }, [classId, on]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!on || !classId) return;
    if (!mark && !ids) return setAsks([]);
    let live = true;
    // Home works without it: a survey that can't be asked for just now has no mark, and its row still opens.
    askedOf(classId).then((l) => { if (live) setAsks(keepKnown(name, l)); }, () => {});
    return () => void (live = false);
  }, [classId, on, mark, ids]); // eslint-disable-line react-hooks/exhaustive-deps
  return asks;
}
