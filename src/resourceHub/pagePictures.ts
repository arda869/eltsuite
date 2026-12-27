import { currentOrg } from '../lib/admin';
import { worksheetPictures } from '../lib/pdfMake';
import { sheetCss } from '../lib/worksheetHtml';
import type { Density } from '../lib/worksheet';
import type { HubActivity, HubCollection } from './catalog';
import { pageStart } from './pageStart';
import { hubSheetLook, learnerSheetHtml } from './ResourceLessonPdf';

// Pictures of an activity's printed learner pages. Every small picture of a worksheet in the Resource Hub,
// signed in or not, is made here from the print document itself, so it can't look different from the page.
// The release makes them too (scripts/hub-pictures.mjs), with this same file.

/** `start` is where a card's picture begins on the first page (pageStart.ts); older saved pictures have none. */
export type PagePictures = { pages: string[]; count: number; start?: number };
/** Small pages for cards and lists: as wide as an A4 page on screen, so they stay sharp. */
const SMALL = { max: 2, pixelRatio: 1, quality: 0.8 };

const short = (text: string) => {
  let a = 5381, b = 52711;
  for (let index = 0; index < text.length; index++) { const code = text.charCodeAt(index); a = ((a << 5) + a) ^ code; b = ((b << 5) + b) ^ code; }
  return `${text.length}-${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
};
const looks = new Map<string, string>();
/** A fingerprint of how a page looks now: the print's own styles, with the colour it prints in. A saved
 *  picture with another one was made before the style changed, or prints in an organisation's own colour
 *  here, and is not used. `everyone` leaves out the organisation of the person who makes it. */
export function sheetLook(activity: HubActivity, collection: HubCollection | undefined, everyone = false): string {
  const options = hubSheetLook(activity, collection), brand = everyone ? undefined : currentOrg()?.brand;
  const key = [options.lessonStyle, options.accent, collection?.title, collection?.headerImage?.length, brand?.color, (brand?.wide || brand?.logo || '').length].join('|');
  let look = looks.get(key);
  if (!look) looks.set(key, look = short(sheetCss({ ...options, ownBrand: !everyone }) + '|' + (brand?.wide || brand?.logo || '') + '|' + (collection?.title ?? '') + '|' + (collection?.headerImage ?? '')));
  return look;
}
/** A fingerprint of the whole printed document, wherever it was made. */
export const sheetPrint = (html: string) => short(html.split(location.origin).join(''));

export async function drawPages(activity: HubActivity, collection: HubCollection | undefined, options: { max?: number; pixelRatio: number; quality: number; density?: Density }): Promise<PagePictures | null> {
  const html = await learnerSheetHtml(activity, collection, options.density);
  return html ? worksheetPictures(html, options, pageStart) : null;
}
export const drawSmallPages = (activity: HubActivity, collection: HubCollection | undefined) => drawPages(activity, collection, SMALL);

export type SavedPictures = PagePictures & { edition: number; madeAt: number; look: string; print: string };
/** The pictures to save for everyone: drawn without the organisation of the person making them. */
export async function picturesToSave(activity: HubActivity, collection: HubCollection | undefined, edition: number): Promise<SavedPictures | null> {
  const html = await learnerSheetHtml(activity, collection, 'cozy', true);
  if (!html) return null;
  const made = await worksheetPictures(html, SMALL, pageStart);
  return { ...made, edition, madeAt: Date.now(), look: sheetLook(activity, collection, true), print: sheetPrint(html) };
}
/** What the saved pictures should say, without drawing them: to tell whether they are still right. */
export async function picturesNow(activity: HubActivity, collection: HubCollection | undefined): Promise<{ look: string; print: string } | null> {
  const html = await learnerSheetHtml(activity, collection, 'cozy', true);
  return html ? { look: sheetLook(activity, collection, true), print: sheetPrint(html) } : null;
}
/** What signed-out visitors get: the first page only. */
export const publicPicture = (saved: SavedPictures, publishedAt: number) => ({ page: saved.pages[0], publishedAt, madeAt: saved.madeAt, look: saved.look, print: saved.print });
