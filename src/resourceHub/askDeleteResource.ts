import { ask } from '../lib/ask';

/** Before an activity or lesson goes from the Resource Hub: the same words in the list and on its own page. */
export const askDeleteResource = (name: string, kind: string, published: boolean, linked: boolean) => {
  const stays = published ? (linked ? 'Your lesson in My Files and the copies teachers made in Classes stay. ' : 'The copies teachers made in Classes stay. ') : linked ? 'Your lesson in My Files stays. ' : '';
  return ask(`Delete “${name}” from the Resource Hub? ${published ? 'It will be deleted for every teacher, with its details and history. ' : 'Its details go too. '}${stays}You can’t undo this.`, { ok: `Delete ${kind}`, danger: true });
};
