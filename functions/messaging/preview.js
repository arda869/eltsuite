// What a message says in the list of chats, a notification, an email or a search: its words, never a web address.
export const withoutAddress = (text) => String(text ?? '')
  .replace(/\bhttps?:\/\/\S+|\bwww\.\S+/gi, (at) => /[.,;:!?…]+$/.exec(at)?.[0] ?? '')
  .replace(/\s+([.,;:!?…])/g, '$1').replace(/\s+/g, ' ').trim();
/** A voice note in one line: its length, never what is said in it. */
export const voiceLine = (secs) => { const s = Math.max(1, Math.round(Number(secs) || 0)); return `Voice note · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** The words, or what the message carries when it has none of its own. */
export const saidIn = (m) => {
  if (m?.voice) return voiceLine(m.voice.secs);
  if (m?.att) return m.att.name;
  const words = withoutAddress(m?.text);
  if (/[\p{L}\p{N}\p{Emoji}]/u.test(words)) return words;
  const thing = m?.file?.title || m?.place?.title;
  return thing ? thing : m?.share ? `Shared “${m.share.title}”` : m?.blocks ? 'Sent a task element' : /https?:|www\./i.test(m?.text ?? '') ? 'Sent a link' : words || 'Sent a picture';
};
