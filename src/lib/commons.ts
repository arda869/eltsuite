// Free pictures from Wikimedia Commons, each with its credit line: for the picture window and flashcards.

export type WebPic = { id: string; title: string; thumb: string; url: string; credit: string; w?: number; h?: number };
const strip = (h = '') => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
export async function searchPictures(q: string, page = 1, kind: '' | 'illustration' | 'photograph' = ''): Promise<WebPic[]> {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  const filter = kind === 'illustration' ? ' filetype:drawing' : kind === 'photograph' ? ' filetype:bitmap' : '';
  const p = { action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: q + filter, gsrnamespace: '6', gsrlimit: '30', gsroffset: String((page - 1) * 30), prop: 'imageinfo', iiprop: 'url|size|extmetadata|mime', iiurlwidth: '1000', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|ObjectName' };
  for (const [k, v] of Object.entries(p)) u.searchParams.set(k, v);
  const r = await fetch(u.toString());
  if (!r.ok) throw new Error('search');
  type Info = { url: string; thumburl?: string; width: number; height: number; mime: string; extmetadata?: Record<string, { value: string }> };
  const j = (await r.json()) as { query?: { pages: Record<string, { pageid: number; title: string; index?: number; imageinfo?: Info[] }> } };
  return Object.values(j.query?.pages ?? {})
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .filter((x) => x.imageinfo?.[0]?.thumburl && /image\/(jpeg|png|svg|gif|webp)/.test(x.imageinfo[0].mime))
    .map((x) => {
      const i = x.imageinfo![0];
      const m = i.extmetadata ?? {};
      const name = strip(m.ObjectName?.value) || x.title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '');
      // Use the exact rendition returned by Commons; arbitrary thumbnail widths can fail.
      const big = i.thumburl!;
      const who = strip(m.Artist?.value);
      return { id: String(x.pageid), title: name, thumb: i.thumburl!, url: big, w: i.width, h: i.height, credit: `“${name}”${who ? ` by ${who}` : ''}, ${strip(m.LicenseShortName?.value) || 'see Wikimedia Commons'}, via Wikimedia Commons. Source: https://commons.wikimedia.org/?curid=${x.pageid}${m.LicenseUrl?.value ? '. Licence: '+strip(m.LicenseUrl.value) : ''}` };
    });
}
