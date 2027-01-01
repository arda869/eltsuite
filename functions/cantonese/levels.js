// How well a phrase is known, in words, from how far it has come in the spacing (src/flash/evidence.ts: box 0 to 5).
// The app and the sheet say the same.
export const LEVELS = ['New', 'Learning', 'Known', 'Well known'];
/** 0 new, 1 learning, 2 known, 3 well known. */
export const levelOf = progress => (!progress?.seen ? 0 : progress.box >= 4 ? 3 : progress.box === 3 ? 2 : 1);
