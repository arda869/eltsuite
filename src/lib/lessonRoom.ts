import { tell } from './ask';
import { PHONE } from './useMedia';

/** On a phone lessons are taught and looked at, not written. True there, once it has said so: the caller makes nothing. */
export function lessonNeedsRoom() {
  if (!window.matchMedia(PHONE).matches) return false;
  void tell('You need a computer or a tablet to write lessons. On your phone you can teach a lesson, look through it and mark your learners’ work.');
  return true;
}
