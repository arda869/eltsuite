// Free pictures from Wikimedia Commons, each with its credit line: for the picture window and flashcards.

/** `from`: the service, where a source has several. `by`: who made it, when the credit isn't shown whole. */
export type WebPic = { from?: string; by?: string; id: string; title: string; thumb: string; url: string; credit: string; w?: number; h?: number; /** What our server needs to fetch it (stock pictures). */ copy?: { from: string; id: string }; /** A video: how long it is, and a small copy to look at. */ seconds?: number; preview?: string };
const strip = (h = '') => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
export type PicKind = 'all' | 'photo' | 'drawing' | 'video';
/** `notes`: what to say about a library that couldn't be searched, when others could. */
export type Found = { pics: WebPic[]; more: boolean; notes?: string[] };
export async function searchPictures(q: string, page = 1, kind: PicKind = 'all'): Promise<Found> {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  const filter = kind === 'drawing' ? ' filetype:drawing' : kind === 'photo' ? ' filetype:bitmap' : '';
  const p = { action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: q + filter, gsrnamespace: '6', gsrlimit: '30', gsroffset: String((page - 1) * 30), prop: 'imageinfo', iiprop: 'url|size|extmetadata|mime', iiurlwidth: '1000', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|ObjectName' };
  for (const [k, v] of Object.entries(p)) u.searchParams.set(k, v);
  const r = await fetch(u.toString());
  if (!r.ok) throw new Error('search');
  type Info = { url: string; thumburl?: string; width: number; height: number; mime: string; extmetadata?: Record<string, { value: string }> };
  const j = (await r.json()) as { continue?: unknown; query?: { pages: Record<string, { pageid: number; title: string; index?: number; imageinfo?: Info[] }> } };
  const pics = Object.values(j.query?.pages ?? {})
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .filter((x) => x.imageinfo?.[0]?.thumburl && /image\/(jpeg|png|svg|gif|webp)/.test(x.imageinfo[0].mime))
    .map((x) => {
      const i = x.imageinfo![0];
      const m = i.extmetadata ?? {};
      const name = strip(m.ObjectName?.value) || x.title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '');
      // Use the exact rendition returned by Commons; arbitrary thumbnail widths can fail.
      const big = i.thumburl!;
      const who = strip(m.Artist?.value);
      return { from: 'Wikimedia Commons', by: who, id: String(x.pageid), title: name, thumb: i.thumburl!, url: big, w: i.width, h: i.height, credit: `“${name}”${who ? ` by ${who}` : ''}, ${strip(m.LicenseShortName?.value) || 'see Wikimedia Commons'}, via Wikimedia Commons. Source: https://commons.wikimedia.org/?curid=${x.pageid}${m.LicenseUrl?.value ? '. Licence: '+strip(m.LicenseUrl.value) : ''}` };
    });
  return { pics, more: !!j.continue };
}
