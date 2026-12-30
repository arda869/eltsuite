import { tell } from './ask';
import { onPhone } from './useMedia';

/** Nothing starts a live lesson on a phone (the owner’s rule). True there, once it has said so. A lesson that is on already
 * opens there as anywhere, to go on with it or end it. */
export function teachNeedsRoom() {
  if (!onPhone()) return false;
  void tell('You need a computer or a tablet to teach live.');
  return true;
}
