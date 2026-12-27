import { ask, askText, tell } from './ask';
import { chatTitle, leaveGroup, renameGroup, type Chat } from './chat';
import { leavingMeans } from './groupMembers';
import { rowsWillMove } from './rowMotion';

// Looking after a group: in its pane on the right in People, or from its menu where there is no pane.
export async function renameTheGroup(c: Chat) {
  const was = chatTitle(c, '');
  const name = await askText('Rename the group', was, { ok: 'Rename' });
  if (name?.trim() && name.trim() !== was) await renameGroup(c, name).catch(() => tell('We couldn’t rename the group just now. Check your connection and try again.'));
}
export async function leaveTheGroup(c: Chat, me: string) {
  if (!(await ask(`Leave “${chatTitle(c, me)}”? You’ll stop getting its messages. ${leavingMeans(c, me)}`, { ok: 'Leave the group' }))) return false;
  rowsWillMove('.pp-row');
  await leaveGroup(c, me);
  return true;
}
