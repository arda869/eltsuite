import { collection, getDocs } from 'firebase/firestore';
import { db } from './firebase';
import { tell } from './ask';
import { chatError, openClassChat } from './chat';
import type { ClassDoc } from './classes';
import type { Learner } from './learners';

/** The class's own chat, named after it: every learner in it, and anyone who has joined since. Gives its address, or nothing if it couldn't be opened. */
export async function messageClass(user: { uid: string; displayName: string | null }, k: ClassDoc, roster?: Learner[]): Promise<string | undefined> {
  try {
    const learners = roster ?? (await getDocs(collection(db, 'classes', k.id, 'learners'))).docs.map((d) => ({ id: d.id, ...d.data() }) as Learner);
    const me = { key: user.uid, name: user.displayName || 'Teacher', role: 'teacher' as const };
    return `/people?c=${await openClassChat(me, k, learners.map((l) => ({ key: l.id, name: l.displayName, role: 'learner' as const, classId: k.id, authUid: l.authUid })))}`;
  } catch (e) {
    void tell(chatError(e, 'We couldn’t open the class chat just now. Check your connection and try again.'));
  }
}
