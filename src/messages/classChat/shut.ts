import { isClassChat } from '../../lib/classRules';
import type { Chat, Shut } from '../../lib/chat';

// A class was archived, deleted or restored on this device: its chats move to Past classes, or back, at once. Our server
// writes the same on each chat a moment later (`shut`, functions/messaging/class-shut.js), which is what everyone else sees.
const here = new Map<string, { why: Shut['why'] | ''; name: string; at: number }>(), FOR = 60_000;
export const CLASS_SHUT = 'll-class-shut';
export function classShut(classId: string, why: 'archived' | 'deleted' | '', name = '') {
  here.set(classId, { why, name, at: Date.now() });
  window.dispatchEvent(new Event(CLASS_SHUT));
}
/** A learner was removed from a class on this device: a chat with them can only be read from now on. */
const gone = new Map<string, { name: string; at: number }>();
export function learnerGone(learnerId: string, name: string) {
  gone.set(learnerId, { name, at: Date.now() });
  window.dispatchEvent(new Event(CLASS_SHUT));
}
const ofClass = (c: Chat) => isClassChat(c) || (c.members.length > 1 && c.members.some((k) => c.roles?.[k] === 'learner'));
/** The chat as it is on this device now. A chat whose teacher left still says who it was with. */
export function asShut(c: Chat): Chat {
  const mine = c.classId ? here.get(c.classId) : undefined;
  let shut = c.shut;
  if (mine && Date.now() - mine.at < FOR && ofClass(c) && shut?.why !== 'left') shut = !mine.why ? undefined : shut?.why === mine.why ? shut : { why: mine.why, name: mine.name };
  const left = c.kind === 'dm' && !shut && c.members.length > 1 ? c.members.find((k) => c.roles?.[k] === 'learner' && Date.now() - (gone.get(k)?.at ?? 0) < FOR) : undefined;
  if (left) shut = { why: 'removed', name: gone.get(left)!.name, who: c.names[left] ?? '' };
  return { ...c, shut, ...(shut && c.kind === 'dm' && c.was?.length ? { members: [...c.members, ...c.was] } : {}) };
}

/** In place of the writing box: why this chat can only be read. */
export function shutWords(s: Shut) {
  if (s.why === 'left') return `${s.who || 'Your teacher'} no longer teaches this class. You can read this chat, but nobody can write in it.`;
  if (s.why === 'removed') return `${s.who || 'This learner'} has left ${s.name || 'the class'}. You can read this chat, but nobody can write in it.`;
  if (s.why === 'archived') return 'This class is archived. You can read this chat, but nobody can write in it.';
  const day = s.why === 'deleted' && s.until ? new Date(s.until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : '';
  return `This class was deleted. You can read this chat${day ? ` until ${day}` : ''}, but nobody can write in it.`;
}
