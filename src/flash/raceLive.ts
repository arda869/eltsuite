import { useEffect, useState } from 'react';
import { onValue, ref, remove, set, update } from 'firebase/database';
import { rtdb } from '../lib/firebase';
import type { Card, FlashConfig } from '../lib/flash';
import { promptOf, sidesOf } from './sides';
import { qKey, raceIsOn, type RaceCard, type RaceState } from './race';

// A Flashcards race while the teacher teaches live: the state is in the Realtime Database at
// sessions/{class}/race. Only the class's teachers write it (database.rules.json); each learner
// writes only their own answers, under race/answers/{uid}. The right answer is not in it until the
// teacher's screen reveals it, so a phone can't find it early.

const path = (classId: string) => `sessions/${classId}/race`;

export function useRace(classId: string) {
  const [r, setR] = useState<RaceState | null>(null);
  useEffect(() => {
    if (!classId) return;
    return onValue(ref(rtdb, path(classId)), (s) => setR(s.val() as RaceState | null), () => setR(null));
  }, [classId]);
  // A race left open long ago is over.
  return raceIsOn(r) ? r : null;
}
export const startRace = (classId: string, r: RaceState) => set(ref(rtdb, path(classId)), r);
export const patchRace = (classId: string, p: Record<string, unknown>) => update(ref(rtdb, path(classId)), { ...p, at: Date.now() });
export const endRace = (classId: string) => remove(ref(rtdb, path(classId)));
export const sendRaceAnswer = (classId: string, uid: string, learnerId: string, i: number, v: string) => set(ref(rtdb, `${path(classId)}/answers/${uid}/${qKey(i)}`), { v, t: Date.now(), l: learnerId });
// Who answered: each answer says its learner; the uid is only where it was written.
export const learnerOfAnswers = (r: Pick<RaceState, 'answers'> | null | undefined) => (uid: string): string | undefined => {
  const a = r?.answers?.[uid];
  return a ? Object.values(a).find((x) => x?.l)?.l : undefined;
};

// The cards of a set as a race asks them: the side learners see, and the side they choose. Pictures
// go to phones only as a web address (a picture kept inside the set stays off the live state).
export function raceCards(cfg: FlashConfig, cards: Card[], ask: 'back' | 'front'): RaceCard[] {
  return cards.map((c) => {
    const s = promptOf(sidesOf(cfg, c), ask);
    const pic = s.frontPic && /^https?:\/\//.test(s.frontPic) && s.frontPic.length < 2000 ? s.frontPic : undefined;
    return { id: c.id, prompt: s.front ?? '', answer: s.back ?? '', ...(pic ? { pic } : {}) };
  });
}
