import { ask, tell } from './ask';
import { callStartError } from './calls';
import { chatError } from './chat';

const USUAL = 'Check your connection, then try again.';
/** A call couldn't start. When there is a reason, it is said. Otherwise the same window tries again. */
export async function callFailed(e: unknown, again: () => unknown, what = 'call') {
  const usual = `We couldn’t start the ${what}. ${USUAL}`, said = chatError(e, callStartError(e, usual));
  if (said !== usual) return tell(said);
  if (await ask(usual, { ok: 'Try again', cancel: 'Close', danger: false })) void again();
}
