declare const __BUILD__: string;
/** This is the player inside a downloaded lesson (scripts/build-offline.mjs), not the app. */
export const IN_FILE = typeof __BUILD__ !== 'undefined' && __BUILD__ === 'offline';
