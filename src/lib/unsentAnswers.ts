import { ask } from './ask';
import { mayLeave } from './askToLeave';
import { beforeLeaving } from './learningTab';
import { answersKept } from './responseSaveQueue';
import { thisDevice } from './useMedia';

/** Before a learner signs out: what can still go is sent. What can't would wait here until they sign in on this device
 *  and open the lesson again, so they are told. */
export async function maySignOut(uid: string | undefined) {
  if (!(await mayLeave())) return false;
  if (!uid || !answersKept(uid)) return true;
  if (navigator.onLine) {
    const sent = Promise.all([...beforeLeaving].map((f) => f())).then((all) => all.every((ok) => ok !== false), () => false);
    if (await Promise.race([sent, new Promise<boolean>((r) => window.setTimeout(() => r(false), 4000))])) return true;
  }
  return ask(`Sign out now? Some of your answers are only on this ${thisDevice()}. Your teacher can’t see them yet. Connect to the internet first to send them.`, { ok: 'Sign out', cancel: 'Stay', danger: false, stay: true });
}
