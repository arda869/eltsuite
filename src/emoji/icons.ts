// The small drawings the app had before its emoji, and the emoji each one is now. Lessons, documents and messages keep
// the old names (an `icon` in the text, a reaction in a chat), so this table is read for ever: never take a line out.
export const OLD_ICONS: Record<string, [emoji: string, label: string]> = {
  smile: ['🙂', 'Smile'], grin: ['😃', 'Big smile'], wink: ['😉', 'Wink'], love: ['😍', 'Love it'], neutral: ['😐', 'Not sure'], think: ['🤔', 'Thinking'],
  wow: ['😮', 'Surprised'], sad: ['🙁', 'Sad'], laugh: ['😂', 'Laughing'], cool: ['😎', 'Cool'],
  thumbsup: ['👍', 'Thumbs up'], thumbsdown: ['👎', 'Thumbs down'], clap: ['👏', 'Well done'], wave: ['👋', 'Hello'], check: ['✅', 'Tick'], cross: ['❌', 'Cross'],
  question: ['❓', 'Question'], exclaim: ['❗', 'Important'], star: ['⭐', 'Star'], heart: ['❤️', 'Heart'], fire: ['🔥', 'On fire'], trophy: ['🏆', 'Trophy'], idea: ['💡', 'Idea'],
  book: ['📖', 'Read'], pen: ['✏️', 'Write'], speak: ['💬', 'Speak'], listen: ['🎧', 'Listen'], pair: ['🧑‍🤝‍🧑', 'Work in pairs'], group: ['👥', 'Group work'],
  clock: ['🕒', 'Time'], search: ['🔍', 'Look up'], target: ['🎯', 'Goal'], flag: ['🚩', 'Flag'],
  home: ['🏠', 'Home'], globe: ['🌍', 'World'], plane: ['✈️', 'Travel'], food: ['🍲', 'Food'], coffee: ['☕', 'Coffee'], music: ['🎵', 'Music'], camera: ['📷', 'Photo'],
  gift: ['🎁', 'Gift'], sun: ['☀️', 'Sunny'], rain: ['🌧️', 'Rainy'], money: ['💵', 'Money'], phone: ['📱', 'Phone'],
};
export const oldIcon = (key: string) => (Object.hasOwn(OLD_ICONS, key) ? OLD_ICONS[key] : undefined);
/** An emoji chosen as a reaction, by the old name when it has one, so it is counted with the ones already there. */
export const reactionKey = (emoji: string) => Object.keys(OLD_ICONS).find((k) => OLD_ICONS[k][0] === emoji) ?? emoji;
