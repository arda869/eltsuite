import type { MenuItem } from '../components/ContextMenu';
import { tell } from './ask';
import { PHONE } from './useMedia';

/** On a phone lessons are taught and looked at, not written. True there, once it has said so: the caller makes nothing. */
export function lessonNeedsRoom() {
  if (!window.matchMedia(PHONE).matches) return false;
  void tell('You need a computer or a tablet to write lessons. On your phone you can teach a lesson, look through it and mark your learners’ work.');
  return true;
}

/** A menu of things to make. On a phone what can be made there comes first; what needs a bigger screen is last and says so. */
export function roomLast(needs: MenuItem[], rest: MenuItem[]): MenuItem[] {
  if (!window.matchMedia(PHONE).matches) return [...needs, 'sep', ...rest];
  return [...rest, 'sep', ...needs.map((r) => (r === 'sep' ? r : { ...r, hint: 'On a computer or tablet', why: true }))];
}
