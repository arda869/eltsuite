// Makes again the Resource Hub's small pictures that no longer match the print. Used by scripts/hub-pictures.mjs,
// and by its test with a stand-in database and browser.
//
// It reads what is published and writes only the two pictures of it: resourceHubPreviews/{id} for teachers and
// resourceHubPublicPreviews/{id} for visitors. It never writes to a lesson, a draft or a published copy, so it
// can't change anything the owner made. A picture is made from the published copy, and only that.
export const PICTURES = { teachers: 'resourceHubPreviews', visitors: 'resourceHubPublicPreviews' };
const LARGEST = 1_000_000; // what one document can hold

/** Which pictures of an edition are not right any more: also one from before cards knew where to start on the page (`start`). `now` is what they should say. */
export function outOfDate(edition, now, saved, visitor) {
  const right = data => !!data && data.look === now.look && data.print === now.print;
  return {
    teachers: !(right(saved) && saved.edition === edition.edition && Array.isArray(saved.pages) && saved.pages.length > 0 && typeof saved.start === 'number'),
    visitors: !(right(visitor) && visitor.publishedAt === edition.publishedAt && typeof visitor.page === 'string'),
  };
}

/** @param {{ database: { editions(): Promise<any[]>, collections(): Promise<any[]>, picture(place: string, id: string): Promise<any>, save(edition: any, writes: Record<string, any>): Promise<boolean> },
 *   draw: { known(e: any): Promise<boolean>, now(e: any, c: any[]): Promise<any>, make(e: any, c: any[]): Promise<any> }, saving: boolean, say(line: string, kind?: string): any, time?: number }} options */
export async function refreshPictures({ database, draw, saving, say, time = Infinity }) {
  const start = Date.now(), done = { right: 0, made: 0, left: 0, failed: 0 };
  const [editions, collections] = await Promise.all([database.editions(), database.collections()]);
  // The newest first, in case there is no time for all of them.
  for (const edition of [...editions].sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0))) {
    const name = `“${edition.title}”`;
    try {
      if (!await draw.known(edition)) continue;
      if (Date.now() - start > time) { done.left++; continue; }
      const now = await draw.now(edition, collections);
      if (!now) continue; // no learner pages
      const [saved, visitor] = await Promise.all([database.picture(PICTURES.teachers, edition.id), database.picture(PICTURES.visitors, edition.id)]);
      const need = outOfDate(edition, now, saved, visitor);
      if (!need.teachers && !need.visitors) { done.right++; continue; }
      if (!saving) { done.made++; await say(`${name}: its picture ${saved ? 'doesn’t match the printed page any more' : 'was never made'}. It would be made again. Nothing was written.`); continue; }
      const made = await draw.make(edition, collections);
      const writes = { ...(need.teachers ? { [PICTURES.teachers]: made.saved } : {}), ...(need.visitors ? { [PICTURES.visitors]: made.visitor } : {}) };
      if (Object.values(writes).some(data => Buffer.byteLength(JSON.stringify(data)) > LARGEST)) throw new Error('The picture is too large to save.');
      if (await database.save(edition, writes)) { done.made++; await say(`${name}: ${saved ? 'its picture was made again' : 'its picture was made'} from the printed page.`, 'notice'); }
      else { done.left++; await say(`${name}: it was published again meanwhile, so its new picture stays.`); }
    } catch (error) {
      done.failed++;
      // A recording's title comes from the class that holds it, which a release doesn't open.
      await say(/outside/.test(String(error?.message)) ? `${name}: it has a sound or video, so its picture is made only when it is published by hand. Until then teachers’ browsers draw it.` : `${name}: we couldn’t make its picture. ${String(error?.message ?? error).split('\n')[0]} The Hub draws it when it is opened.`, 'warning');
    }
  }
  return done;
}
