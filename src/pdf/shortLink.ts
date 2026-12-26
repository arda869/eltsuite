// On its own, so that drawing a sheet (lib/sheetMedia.ts) doesn’t bring in the PDF editor and the database.
/** The words under a code: the whole address when it is short enough to type, or where it goes. */
export function shortLink(url: string) {
  const s = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  return s.length <= 34 ? s : s.split(/[/?#]/)[0];
}
