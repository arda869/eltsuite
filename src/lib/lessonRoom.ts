import type { MenuItem } from '../components/ContextMenu';
import { tell } from './ask';
import { onPhone } from './useMedia';

/** On a phone lessons are looked at, not written. True there, once it has said so: the caller makes nothing. */
export function lessonNeedsRoom() {
  if (!onPhone()) return false;
  void tell('You need a computer or a tablet to write lessons. On your phone you can look through a lesson and mark your learners’ work.');
  return true;
}

/** Nothing starts a live lesson on a phone (the owner’s rule). True there, once it has said so. A lesson that is on already
 * opens there as anywhere, to go on with it or end it. */
export function teachNeedsRoom() {
  if (!onPhone()) return false;
  void tell('You need a computer or a tablet to teach live.');
  return true;
}

/** A menu of things to make. On a phone what can be made there comes first; what needs a bigger screen is last and says so. */
export function roomLast(needs: MenuItem[], rest: MenuItem[]): MenuItem[] {
  if (!window.matchMedia(PHONE).matches) return [...needs, 'sep', ...rest];
  return [...rest, 'sep', ...needs.map((r) => (r === 'sep' ? r : { ...r, hint: 'On a computer or tablet', why: true }))];
}
