import { teachesNow } from '../learning/cover-rules.js';
export const id = value => typeof value === 'string' && /^[\w-]{1,150}$/.test(value);

/** Who may decide about a class's recordings: its teacher and its co-teachers. */
export const teachesIn = (cls, uid) => teachesNow(cls, uid);

// A recording in My Files says where its copies are (home, copies). The teacher writes that list, so each place
// is checked: only their own files and the classes they teach.
export function placesOf(row) {
  const out = new Map(Object.entries(row?.copies ?? {}));
  if (row?.home) out.set(row.home.classId, row.home.mediaId);
  return [...out].filter(([space, media]) => id(media) && id(String(space).replace(/^user:/, '')));
}
