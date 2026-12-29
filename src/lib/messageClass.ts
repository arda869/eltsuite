import { tell } from './ask';
import { chatError, openClassChat } from './chat';
import type { ClassDoc } from './classes';

/** The class's own chat: its teachers and every learner. Gives its address, or nothing if it couldn't be opened. */
export async function messageClass(user: { uid: string; displayName: string | null }, k: ClassDoc): Promise<string | undefined> {
  try {
    const id = await openClassChat({ key: user.uid, name: user.displayName || 'Teacher', role: 'teacher' }, k.id);
    if (id) return `/people?c=${id}`;
    void tell('The class chat is off. To turn it on, open Class settings, then Messages.');
  } catch (e) {
    void tell(chatError(e, 'We couldn’t open the class chat. Check your connection and try again.'));
  }
}
