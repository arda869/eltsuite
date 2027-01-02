import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../lib/auth';
import { isLive, liveRef, type LiveState } from '../../lib/live';
import type { ClassDoc } from '../../lib/classes';
import type { Chat } from '../../lib/chat';
import { shutWords } from './shut';
import { isClassChat, mayCall, mayJoin, messageRules, useOrgShown, useWhyNot, type Kind, type MessageRules } from '../../lib/classRules';

/** A learner's own class, as it is now. Null for a teacher, and until it is known. */
export function useMyClass(): ClassDoc | null {
  const { profile } = useAuth(), classId = profile?.role === 'learner' ? profile.classId : '';
  const [c, setC] = useState<ClassDoc | null>(null);
  useEffect(() => {
    setC(null);
    if (classId) return onSnapshot(doc(db, 'classes', classId), (s) => setC(s.exists() ? ({ id: s.id, ...s.data() } as ClassDoc) : null), () => {});
  }, [classId]);
  return c;
}

/** What a learner's class allows in messages, as it is now. Null for a teacher, and until it is known. */
export function useMyMessageRules(): MessageRules | null {
  const c = useMyClass(), org = useOrgShown(c?.org);
  return !c || (c.org && !org) ? null : messageRules(c, org);
}

/** The online lesson this chat is beside now, if it is the class's chat: who can write, and when the lesson began. */
export function useLessonChat(c: Chat | undefined) {
  const [live, setLive] = useState<LiveState | null>(null), classId = c && isClassChat(c) ? c.classId ?? '' : '';
  useEffect(() => {
    setLive(null);
    if (classId) return onSnapshot(liveRef(classId), (s) => setLive((s.data() as LiveState | undefined) ?? null), () => setLive(null));
  }, [classId]);
  return isLive(live) && live!.chat ? { chat: live!.chat, since: live!.startedAt?.toMillis?.() ?? 0 } : null;
}

export type Talk = { words: string; can: (k: Kind) => boolean; lesson: ReturnType<typeof useLessonChat> };
/** Whether I can write in this chat, why not in words, and what I can send. Teachers can, unless the class chat is off. */
export function useTalk(c: Chat): Talk {
  const rules = useMyMessageRules(), lesson = useLessonChat(c), { words } = useWhyNot(rules, c, lesson?.chat);
  return { words: c.shut ? shutWords(c.shut) : c.off ? 'The class chat is off, so nobody can write here.' : words, lesson, can: (k) => !rules || !rules.no.includes(k) };
}
export function useMayCall(c: Chat) {
  const rules = useMyMessageRules(), { profile } = useAuth();
  return !c.shut && (profile?.role !== 'learner' || (!!rules && mayCall(rules, c)));
}
/** Whether I can join a call that is on here: in a class of under 13s, only one with a teacher. */
export function useMayJoin() {
  const rules = useMyMessageRules();
  return (c: Chat) => !rules || mayJoin(rules, c);
}
