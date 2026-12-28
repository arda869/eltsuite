import { DEFAULT_WAY, isWay, WAYS, type Way } from '../../functions/speech/ways.js';

// How people speak in a listening made with AI. The rules are shared with the server (functions/speech/ways.js).
export { DEFAULT_WAY, isWay, WAYS, type Way };
export const WAY_ABOUT: Record<Way, { how: string; use: string }> = {
  careful: { how: 'Slow and clear, with small pauses.', use: 'For new words and sounds.' },
  natural: { how: 'Words join together, but only one person speaks at a time.', use: 'For most listening tasks.' },
  messy: { how: 'Words run together, and people hesitate, cut in and talk over each other.', use: 'Practice for real conversations.' },
};
