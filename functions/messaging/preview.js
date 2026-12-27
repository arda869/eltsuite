// What a message says in the list of chats, a notification, an email or a search: its words, never a web address.
export const withoutAddress = (text) => String(text ?? '')
  .replace(/\bhttps?:\/\/\S+|\bwww\.\S+/gi, (at) => /[.,;:!?…]+$/.exec(at)?.[0] ?? '')
  .replace(/\s+([.,;:!?…])/g, '$1').replace(/\s+/g, ' ').trim();
/** The words, or what the message carries when it has none of its own. */
export const saidIn = (m) => {
  const words = withoutAddress(m?.text);
  if (/[\p{L}\p{N}\p{Emoji}]/u.test(words)) return words;
  const thing = m?.file?.title || m?.place?.title;
  return thing ? thing : m?.share ? `Shared “${m.share.title}”` : m?.blocks ? 'Sent a task element' : /https?:|www\./i.test(m?.text ?? '') ? 'Sent a link' : words || 'Sent a picture';
};
