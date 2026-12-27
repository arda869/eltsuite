// The stock services ELT Suite uses, in one place. Super Admin → Stock shows one row for each,
// the server keeps one key for each (functions/stock/keys.js), and the deploy makes one key slot
// for each (scripts/setup-stock-keys.mjs). To add or drop a service, change this list.
//
// check(key, fetch) makes ONE small search with safe search on and answers:
//   'ok'          the key works
//   'refused'     the service turned the key down
//   'unreachable' we couldn't tell (busy, down, too slow, no connection): nothing is saved
// A check never throws and never says more than that. It never logs or returns the key, the
// address or the service's reply: Pixabay's key travels in its address.
//
// pictures(key, { words, kind, page }, fetch) finds pictures (functions/stock/search.js) and answers
// { pictures, more } in our own shape, or throws a StockError: 'busy' (the service's limit) or
// 'unreachable'. videos() does the same for short videos: the copy nearest 1280 × 720, and a tiny one to look at
// first. Both send the words, the kind and the page, and nothing about who asked. `file` is where
// our server can fetch the picture from; it never goes to a browser.
//
// What each service asks of us, read on 27 December 2026 (their API pages and terms), and how we meet it:
//   Pixabay  Say where results come from whenever they show: “From Pixabay” is under each one. The credit
//            is kept with the picture and printed with the lesson's other credits. Results may be shown from its addresses for a while, but a
//            picture that is used must be copied: stockCopy copies it. Keep each search for 24 hours:
//            stockSearches. At most 100 requests a minute for a key: we stop at 90. No mass downloads:
//            one picture at a time, chosen by a teacher, 60 an hour each. No competing service, and no
//            pictures passed on by themselves: search is one small part of making a lesson.
//   Pexels   A clear link to Pexels with results, and the photographer named where we can: the same line and
//            credit, with a link. 200 requests an hour and 20,000 a month: we stop at 180 and 19,000. Keep
//            searches, for about 24 hours. Not a copy of Pexels. Its API has no safe search setting.

export const CHECK_TIMEOUT_MS = 8000;

async function ask(fetchImpl, url, headers, timeoutMs) {
  try {
    // A redirect is never followed, so a key never travels on to another address.
    return await fetchImpl(url, { method: 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    return null;
  }
}
// Let go of a reply we don't read.
const drop = (response) => { try { void response.body?.cancel?.()?.catch?.(() => {}); } catch { /* nothing to free */ } };
const statusOf = (response) => (response && Number.isInteger(response.status) ? response.status : 0);

export async function checkPexels(key, fetchImpl = fetch, { timeoutMs = CHECK_TIMEOUT_MS } = {}) {
  const response = await ask(fetchImpl, 'https://api.pexels.com/v1/search?query=classroom&per_page=1', { Authorization: key }, timeoutMs);
  const status = statusOf(response);
  if (response) drop(response);
  if (status === 200) return 'ok';
  if (status === 401 || status === 403) return 'refused';
  return 'unreachable';
}

export async function checkPixabay(key, fetchImpl = fetch, { timeoutMs = CHECK_TIMEOUT_MS } = {}) {
  const url = 'https://pixabay.com/api/?key=' + encodeURIComponent(key) + '&q=classroom&per_page=3&safesearch=true';
  const response = await ask(fetchImpl, url, undefined, timeoutMs);
  const status = statusOf(response);
  if (status === 200) {
    const body = await Promise.resolve().then(() => response.json()).catch(() => null);
    return body !== null && typeof body === 'object' && !Array.isArray(body) ? 'ok' : 'unreachable';
  }
  if (status === 400 || status === 401 || status === 403) {
    // Pixabay answers a bad key in plain words. Read a little of them and keep none.
    const words = String(await Promise.resolve().then(() => response.text()).catch(() => '')).slice(0, 400);
    return /\bkey\b/i.test(words) && /invalid|missing|wrong|not valid/i.test(words) ? 'refused' : 'unreachable';
  }
  if (response) drop(response);
  return 'unreachable';
}

// ------------------------------------------------------------------ finding pictures
export const SEARCH_TIMEOUT_MS = 10000;
export const PER_PAGE = 30;
export class StockError extends Error {
  constructor(reason) { super('Stock search: ' + reason); this.reason = reason; }
}
const HOUR = 3600000, DAY = 24 * HOUR;
const plain = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
// One form for every credit, the same as Wikimedia Commons' (src/lib/commons.ts): the lesson's credits are read from it.
const creditLine = (title, by, licence, via, at) => `“${title}”${by ? ` by ${by}` : ''}, ${licence}, via ${via}. Source: ${at}`;
const size = (value) => (Number.isFinite(value) && value > 0 ? Math.round(value) : 0);
// An address the service gave us, only if it is a plain https one on a host we know.
export function addressOn(value, hosts) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password && hosts.includes(url.hostname) ? url.href : '';
  } catch { return ''; }
}

async function answerOf(fetchImpl, url, headers, timeoutMs) {
  const response = await ask(fetchImpl, url, headers, timeoutMs);
  const status = statusOf(response);
  if (status !== 200) {
    if (response) drop(response);
    throw new StockError(status === 429 ? 'busy' : 'unreachable');
  }
  const body = await Promise.resolve().then(() => response.json()).catch(() => null);
  if (body === null || typeof body !== 'object') throw new StockError('unreachable');
  return body;
}

const PIXABAY_HOSTS = Object.freeze(['pixabay.com', 'cdn.pixabay.com']);
export async function pixabayPictures(key, { words, kind = 'all', page = 1 }, fetchImpl = fetch, { timeoutMs = SEARCH_TIMEOUT_MS } = {}) {
  const url = new URL('https://pixabay.com/api/');
  const type = kind === 'photo' ? 'photo' : kind === 'drawing' ? 'illustration' : 'all';
  for (const [name, value] of Object.entries({ key, q: words, image_type: type, safesearch: 'true', per_page: PER_PAGE, page })) url.searchParams.set(name, String(value));
  const body = await answerOf(fetchImpl, url.href, undefined, timeoutMs);
  const pictures = (Array.isArray(body.hits) ? body.hits : []).flatMap((hit) => {
    const web = addressOn(hit?.webformatURL, PIXABAY_HOSTS), file = addressOn(hit?.largeImageURL, PIXABAY_HOSTS) || web, at = addressOn(hit?.pageURL, ['pixabay.com']);
    if (!web || !at || !/^\d+$/.test(String(hit.id))) return [];
    // Pixabay's pictures have words, not titles. Its address ending _340 is the same picture, 340 px tall.
    const by = plain(hit.user, 80), title = plain(String(hit.tags ?? '').split(',').slice(0, 3).join(', '), 120) || 'Picture';
    return [{
      id: String(hit.id), title, by, at, thumb: web.replace(/_640(?=\.\w+$)/, '_340'), file, w: size(hit.imageWidth), h: size(hit.imageHeight),
      credit: creditLine(title, by, 'Pixabay Content License', 'Pixabay', at),
    }];
  });
  // A search shows 500 pictures at most, and totalHits says so.
  return { pictures, more: page * PER_PAGE < (Number(body.totalHits) || 0) };
}

const PEXELS_HOSTS = Object.freeze(['images.pexels.com', 'videos.pexels.com']);
export async function pexelsPictures(key, { words, kind = 'all', page = 1 }, fetchImpl = fetch, { timeoutMs = SEARCH_TIMEOUT_MS } = {}) {
  if (kind === 'drawing') return { pictures: [], more: false }; // Pexels has photos only
  const url = new URL('https://api.pexels.com/v1/search');
  for (const [name, value] of Object.entries({ query: words, per_page: PER_PAGE, page })) url.searchParams.set(name, String(value));
  const body = await answerOf(fetchImpl, url.href, { Authorization: key }, timeoutMs);
  const pictures = (Array.isArray(body.photos) ? body.photos : []).flatMap((photo) => {
    const thumb = addressOn(photo?.src?.medium, ['images.pexels.com']), file = addressOn(photo?.src?.large2x, ['images.pexels.com']) || thumb, at = addressOn(photo?.url, ['www.pexels.com']);
    if (!thumb || !at || !/^\d+$/.test(String(photo.id))) return [];
    const by = plain(photo.photographer, 80), title = plain(photo.alt, 120) || 'Photo';
    return [{
      id: String(photo.id), title, by, at, thumb, file, w: size(photo.width), h: size(photo.height),
      credit: creditLine(title, by, 'Pexels License', 'Pexels', at),
    }];
  });
  return { pictures, more: !!body.next_page && pictures.length > 0 };
}

// A short video: the file nearest 1280 × 720 of those the service has, and the smallest to look at first.
const HD = 1280 * 720;
const nearest = (files) => [...files].sort((a, b) => Math.abs(a.w * a.h - HD) - Math.abs(b.w * b.h - HD))[0];
const smallest = (files) => [...files].sort((a, b) => a.w * a.h - b.w * b.h)[0];

export async function pixabayVideos(key, { words, page = 1 }, fetchImpl = fetch, { timeoutMs = SEARCH_TIMEOUT_MS } = {}) {
  const url = new URL('https://pixabay.com/api/videos/');
  for (const [name, value] of Object.entries({ key, q: words, video_type: 'all', safesearch: 'true', per_page: PER_PAGE, page })) url.searchParams.set(name, String(value));
  const body = await answerOf(fetchImpl, url.href, undefined, timeoutMs);
  const videos = (Array.isArray(body.hits) ? body.hits : []).flatMap((hit) => {
    const files = Object.values(hit?.videos ?? {}).flatMap((f) => { const file = addressOn(f?.url, PIXABAY_HOSTS); return file && size(f.width) && size(f.height) ? [{ file, w: size(f.width), h: size(f.height), bytes: size(f.size), thumb: addressOn(f.thumbnail, PIXABAY_HOSTS) }] : []; });
    const at = addressOn(hit?.pageURL, ['pixabay.com']), best = nearest(files), tiny = smallest(files), thumb = tiny?.thumb || best?.thumb;
    if (!best || !thumb || !at || !/^\d+$/.test(String(hit.id))) return [];
    const by = plain(hit.user, 80), title = plain(String(hit.tags ?? '').split(',').slice(0, 3).join(', '), 120) || 'Video';
    return [{ id: String(hit.id), title, by, at, thumb, preview: tiny.file, file: best.file, bytes: best.bytes, seconds: size(hit.duration), w: best.w, h: best.h, credit: creditLine(title, by, 'Pixabay Content License', 'Pixabay', at) }];
  });
  return { pictures: videos, more: page * PER_PAGE < (Number(body.totalHits) || 0) };
}

export async function pexelsVideos(key, { words, page = 1 }, fetchImpl = fetch, { timeoutMs = SEARCH_TIMEOUT_MS } = {}) {
  const url = new URL('https://api.pexels.com/videos/search');
  for (const [name, value] of Object.entries({ query: words, per_page: PER_PAGE, page })) url.searchParams.set(name, String(value));
  const body = await answerOf(fetchImpl, url.href, { Authorization: key }, timeoutMs);
  const videos = (Array.isArray(body.videos) ? body.videos : []).flatMap((video) => {
    const files = (Array.isArray(video?.video_files) ? video.video_files : []).flatMap((f) => { const file = f?.file_type === 'video/mp4' ? addressOn(f.link, PEXELS_HOSTS) : ''; return file && size(f.width) && size(f.height) ? [{ file, w: size(f.width), h: size(f.height), bytes: size(f.size) }] : []; });
    const at = addressOn(video?.url, ['www.pexels.com']), thumb = addressOn(video?.image, PEXELS_HOSTS), best = nearest(files);
    if (!best || !thumb || !at || !/^\d+$/.test(String(video.id))) return [];
    // Pexels gives a video no title: its address says what it shows (/video/rain-on-a-window-123/).
    const by = plain(video.user?.name, 80), slug = plain((/\/video\/([a-z0-9-]*?)-?\d+\/?$/.exec(new URL(at).pathname)?.[1] ?? '').replaceAll('-', ' '), 120), title = slug ? slug[0].toUpperCase() + slug.slice(1) : 'Video';
    return [{ id: String(video.id), title, by, at, thumb, preview: smallest(files).file, file: best.file, bytes: best.bytes, seconds: size(video.duration), w: best.w, h: best.h, credit: creditLine(title, by, 'Pexels License', 'Pexels', at) }];
  });
  return { pictures: videos, more: !!body.next_page && videos.length > 0 };
}

// hosts: where a picture or video may be fetched from, and nowhere else. limits: requests in any stretch of `ms`,
// a little under what the service allows. keepMs: how long a search's results are kept.
export const STOCK_SERVICES = Object.freeze([
  Object.freeze({
    id: 'pexels', name: 'Pexels', gives: 'Pictures and videos',
    keyUrl: 'https://www.pexels.com/api/', secret: 'ELT_STOCK_PEXELS_API_KEY', check: checkPexels,
    pictures: pexelsPictures, videos: pexelsVideos, hosts: PEXELS_HOSTS, keepMs: DAY,
    limits: Object.freeze([{ ms: HOUR, max: 180 }, { ms: 31 * DAY, max: 19000 }]),
  }),
  Object.freeze({
    id: 'pixabay', name: 'Pixabay', gives: 'Pictures, illustrations and videos',
    keyUrl: 'https://pixabay.com/api/docs/', secret: 'ELT_STOCK_PIXABAY_API_KEY', check: checkPixabay,
    pictures: pixabayPictures, videos: pixabayVideos, hosts: PIXABAY_HOSTS, keepMs: DAY,
    limits: Object.freeze([{ ms: 60000, max: 90 }]),
  }),
]);

// The names of the key slots, for the deploy's set-up and its tests.
export const STOCK_SECRETS = Object.freeze(STOCK_SERVICES.map((service) => service.secret));
