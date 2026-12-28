// Stock pictures and videos for teachers: stockSearch finds them, stockCopy brings the chosen one into ELT Suite.
// A picture for a lesson goes back to the browser, which saves it as it saves any picture. Anything for a video
// goes straight into the teacher's video library (videoAssets), as a file they upload there does.
// The services are in services.js and their keys in the server's key store (keys.js).
//
// - Teachers only, never learners, and not where their organisation has turned stock off.
// - A service gets the search words, the kind and the page. Nothing says who asked, or where they work.
// - The browser gets results in our own shape. It never gets a key or the address of the full picture.
// - The same search within 24 hours comes from the copy we keep (stockSearches). That holds a scrambled form
//   of the words and the results, never who searched.
// - stockUse counts requests to each service, and stockTeacherUse counts each teacher's, so we stop before a
//   limit. No browser can read any of these, and each goes by itself (firestore.indexes.json).
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { readSecret } from '../secrets/secret-manager.js';
import { STOCK_SERVICES, addressOn } from './services.js';
import { STOCK_FACTS_DOCUMENT } from './keys.js';

const HOUR = 3600000;
export const TEACHER_LIMIT = Object.freeze({ ms: HOUR, max: 60 });
// More searches than copies: the picture window searches by itself when the typing pauses.
export const SEARCH_LIMIT = Object.freeze({ ms: HOUR, max: 200 });
const WORDS_MAX = 100, PAGES_MAX = 16, KINDS = ['all', 'photo', 'drawing', 'video'];
export const COPY_MAX = 8 * 1024 * 1024, VIDEO_MAX = 100 * 1024 * 1024;
const COPY_TIMEOUT_MS = 20000, VIDEO_TIMEOUT_MS = 240000, HOPS = 2;
const PART = 450 * 1024; // the size of one part of a library file (src/video/library.ts and firestore.rules)

// details.reason tells the screen which of its own lines to show.
const problem = (code, reason, message) => new HttpsError(code, message, { reason });
const busy = () => problem('resource-exhausted', 'busy', 'Stock search is busy. Try again in a few minutes. Your own files are still here.');
const unreachable = () => problem('unavailable', 'unreachable', 'We couldn’t reach the stock library. Check your connection and try again.');
const noCopy = () => problem('unavailable', 'copy', 'We couldn’t add this picture. Try another one.');
const read = async (db, path) => (await db.doc(path).get()).data();

// Who may search: a teacher signed in as themselves, whose account isn't paused and whose organisation
// hasn't turned stock off (policy.stock, on unless it says false).
async function teacherOf(db, auth) {
  if (!auth?.uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const no = () => new HttpsError('permission-denied', 'Only teachers can search stock pictures.');
  if (auth.token?.proxyBy || String(auth.token?.email ?? '').toLowerCase().endsWith('@learners.lesson-lit.firebaseapp.com')) throw no();
  const [user, account] = await Promise.all([read(db, 'users/' + auth.uid), read(db, 'accounts/' + auth.uid)]);
  if (user?.role !== 'teacher' || account?.suspended === true) throw no();
  const org = typeof account?.org === 'string' && account.org ? await read(db, 'orgs/' + account.org) : null;
  if (org?.policy?.stock === false) throw problem('permission-denied', 'off', 'Stock pictures are off for your organisation. Its admins can turn them on in Rules.');
  return { uid: auth.uid, account };
}

// The services with a key, from the facts keys.js keeps.
async function servicesOn(db, services) {
  const facts = (await read(db, STOCK_FACTS_DOCUMENT))?.services ?? {};
  return services.filter((service) => facts[service.id]?.set === true && service.pictures).map((service) => ({ service, checkedAt: facts[service.id].checkedAt ?? 0 }));
}

// Count one use, unless it would pass a limit. Each stretch is counted in twelve parts and the part we are in is
// added to the twelve before it, so no stretch of that length ever holds more than `max`.
const PARTS = 12;
export async function countUse(db, path, limits, now = Date.now()) {
  const ref = db.doc(path);
  return db.runTransaction(async (transaction) => {
    const kept = (await transaction.get(ref)).data()?.counts ?? {}, counts = {};
    for (const { ms, max } of limits) {
      const part = Math.floor(now / (ms / PARTS));
      const live = Object.fromEntries(Object.entries(kept[ms] ?? {}).filter(([at]) => Number(at) >= part - PARTS));
      if (Object.values(live).reduce((sum, n) => sum + n, 0) >= max) return false;
      counts[ms] = { ...live, [part]: (live[part] ?? 0) + 1 };
    }
    transaction.set(ref, { counts, expiresAt: Timestamp.fromMillis(now + 2 * Math.max(...limits.map((limit) => limit.ms))) });
    return true;
  });
}

// A key stays in this server's memory for a few minutes. A new check (a changed key) reads it again.
const keysHeld = new Map();
const KEY_HELD_MS = 5 * 60000;
async function keyFor({ service, checkedAt }, deps, now) {
  const held = keysHeld.get(service.id);
  if (!deps.readSecret && held?.checkedAt === checkedAt && now - held.at < KEY_HELD_MS) return held.key;
  const key = await (deps.readSecret || readSecret)(service.secret);
  if (!deps.readSecret) keysHeld.set(service.id, { key, checkedAt, at: now });
  return key;
}

const searchId = (service, { words, kind, page }) => createHash('sha256').update(JSON.stringify([service.id, 'picture', kind, page, words])).digest('hex');

async function searchOne(db, on, ask, deps, now) {
  const { service } = on, id = searchId(service, ask), ref = db.doc('stockSearches/' + id);
  const kept = (await ref.get()).data();
  if (kept && kept.at + service.keepMs > now) return { id, pictures: kept.pictures, more: kept.more };
  const key = await keyFor(on, deps, now);
  if (!await countUse(db, 'stockUse/' + service.id, service.limits, now)) throw Object.assign(Error('limit'), { reason: 'busy' });
  const { pictures, more } = await (ask.kind === 'video' ? service.videos : service.pictures)(key, ask, deps.fetchImpl);
  await ref.set({ service: service.id, pictures, more, at: now, expiresAt: Timestamp.fromMillis(now + service.keepMs) });
  return { id, pictures, more };
}

export async function stockPictures(db, auth, data, deps = {}) {
  const now = deps.now ?? Date.now();
  const { uid } = await teacherOf(db, auth);
  const words = typeof data?.words === 'string' ? data.words.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase() : '';
  const kind = data?.kind ?? 'all', page = data?.page ?? 1;
  if (words.length < 2 || words.length > WORDS_MAX) throw problem('invalid-argument', 'words', 'Type a word or two to search for.');
  if (!KINDS.includes(kind) || !Number.isInteger(page) || page < 1 || page > PAGES_MAX) throw new HttpsError('invalid-argument', 'Choose what to search for.');
  const on = await servicesOn(db, deps.services || STOCK_SERVICES);
  if (!on.length) throw problem('failed-precondition', 'off', 'Stock pictures aren’t set up yet.');
  if (!await countUse(db, 'stockTeacherUse/' + uid, [SEARCH_LIMIT], now)) throw busy();
  const answers = await Promise.all(on.map((one) => searchOne(db, one, { words, kind, page }, deps, now).then(
    (found) => ({ service: one.service, ...found }),
    (error) => {
      // Which service and what kind of failure. Never the words, the key or an address.
      const reason = error?.reason === 'busy' ? 'busy' : 'unreachable';
      console.error('Stock search failed', JSON.stringify({ service: one.service.id, reason, store: error?.details?.credentialStatus ?? null }));
      return { reason };
    },
  )));
  const good = answers.filter((answer) => answer.pictures);
  if (!good.length) throw answers.some((answer) => answer.reason === 'busy') ? busy() : unreachable();
  // One from each service in turn, so neither is buried under the other.
  const pictures = [];
  for (let i = 0; i < Math.max(...good.map((answer) => answer.pictures.length)); i++) for (const { service, id, pictures: found } of good) {
    const picture = found[i];
    if (picture) pictures.push({ id: picture.id, service: service.id, source: service.name, from: id, title: picture.title, by: picture.by, page: picture.at, thumb: picture.thumb, w: picture.w, h: picture.h, credit: picture.credit, ...(kind === 'video' ? { seconds: picture.seconds, preview: picture.preview } : {}) });
  }
  return { pictures, more: page < PAGES_MAX && good.some((answer) => answer.more) };
}

// What the bytes really are, whatever the service says.
function typeOf(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return '';
}

// Open a file on the service's own hosts. Each step of a redirect must be on one of them too.
async function openFile(address, hosts, types, max, timeoutMs, fetchImpl) {
  const signal = AbortSignal.timeout(timeoutMs);
  let url = addressOn(address, hosts);
  for (let hop = 0; url && hop <= HOPS; hop++) {
    const response = await fetchImpl(url, { method: 'GET', redirect: 'manual', signal });
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get('location');
      await response.body?.cancel?.().catch?.(() => {});
      url = next ? addressOn(new URL(next, url).href, hosts) : '';
      continue;
    }
    const wrong = response.status !== 200 || !types.test(response.headers.get('content-type') ?? '');
    const big = Number(response.headers.get('content-length') ?? 0) > max;
    if (wrong || big || !response.body) { await response.body?.cancel?.().catch?.(() => {}); return big && !wrong ? 'big' : null; }
    return response.body;
  }
  return null;
}

export async function fetchPicture(address, hosts, fetchImpl = fetch, max = COPY_MAX) {
  const body = await openFile(address, hosts, /^image\/(jpeg|png|webp)\b/i, max, COPY_TIMEOUT_MS, fetchImpl);
  if (!body || body === 'big') return null;
  const parts = [];
  let total = 0;
  for await (const part of body) {
    total += part.length;
    if (total > max) return null; // leaving the loop lets go of the rest
    parts.push(part);
  }
  const bytes = Buffer.concat(parts), type = typeOf(bytes);
  return type ? { bytes, type } : null;
}

// How long an MP4 really is, from its own header (mvhd): the service says it in whole seconds.
export function mp4Seconds(bytes) {
  const at = bytes.indexOf('mvhd', 0, 'latin1') + 4;
  if (at < 4 || at + 32 > bytes.length) return 0;
  const long = bytes[at] === 1, scale = bytes.readUInt32BE(at + (long ? 20 : 12));
  const length = long ? Number(bytes.readBigUInt64BE(at + 24)) : bytes.readUInt32BE(at + 16);
  const seconds = scale ? length / scale : 0;
  return seconds > 0 && seconds <= 3600 ? seconds : 0;
}

// A file for a video goes into the teacher's video library in parts as it arrives, never whole in memory. The same
// item is kept once for each teacher: its place in the library is its service and number.
async function intoLibrary(db, uid, service, item, video, deps, now) {
  const ref = db.doc(`videoAssets/stock_${service.id}_${video ? 'v' : 'p'}${item.id}_${uid}`);
  const have = (await ref.get()).data();
  const answer = (a) => ({ asset: { id: ref.id, name: a.name, kind: a.kind, duration: a.duration, credit: a.credit } });
  if (have?.ready === true && have.owner === uid) return answer(have);
  const tooBig = () => problem('invalid-argument', 'big', 'This video is too big to add. Try a shorter one.');
  if (video && item.bytes > VIDEO_MAX) throw tooBig();
  let kept = 0, size = 0, seconds = 0, type = '';
  const write = async (bytes) => { await ref.collection('parts').doc(String(kept)).set({ data: bytes.toString('base64'), size: bytes.length }); kept++; };
  try {
    if (video) {
      const body = await openFile(item.file, service.hosts, /^(video\/mp4|application\/octet-stream)\b/i, VIDEO_MAX, VIDEO_TIMEOUT_MS, deps.fetchImpl ?? fetch);
      if (body === 'big') throw tooBig();
      if (!body) throw Error('no file');
      // temp: if this server stops half-way, what was written goes within a day (functions/video/convert.js).
      await ref.set({ owner: uid, ready: false, temp: true, createdAt: now });
      let wait = Buffer.alloc(0), edge = Buffer.alloc(0);
      for await (const chunk of body) {
        size += chunk.length;
        if (size > VIDEO_MAX) throw tooBig();
        wait = Buffer.concat([wait, chunk]);
        while (wait.length >= PART) {
          const part = wait.subarray(0, PART);
          if (!kept && part.subarray(4, 8).toString('latin1') !== 'ftyp') throw Error('not an MP4');
          // The header can lie across two parts.
          seconds ||= mp4Seconds(Buffer.concat([edge, part]));
          edge = Buffer.from(part.subarray(-64));
          await write(part);
          wait = Buffer.from(wait.subarray(PART));
        }
      }
      if (!kept && wait.subarray(4, 8).toString('latin1') !== 'ftyp') throw Error('not an MP4');
      if (wait.length) { seconds ||= mp4Seconds(Buffer.concat([edge, wait])); await write(wait); }
      type = 'video/mp4';
    } else {
      const got = await fetchPicture(item.file, service.hosts, deps.fetchImpl);
      if (!got) throw Error('no file');
      await ref.set({ owner: uid, ready: false, temp: true, createdAt: now });
      size = got.bytes.length;
      type = got.type;
      for (let at = 0; at < size; at += PART) await write(got.bytes.subarray(at, at + PART));
    }
    const asset = {
      owner: uid, ownerName: '', name: item.title, kind: video ? 'video' : 'image', type, size, parts: kept, duration: video ? seconds || item.seconds || 1 : 5,
      description: '', voice: '', org: '', readers: [], createdAt: now, ready: true, credit: item.credit,
      stock: { service: service.id, id: item.id, title: item.title, by: item.by, page: item.at, taken: now },
    };
    await ref.set(asset);
    return answer(asset);
  } catch (e) {
    await Promise.all(Array.from({ length: kept }, (_, i) => ref.collection('parts').doc(String(i)).delete())).then(() => ref.delete()).catch(() => {});
    throw e;
  }
}

// The teacher names a picture from a search we kept, never an address. The browser then saves the bytes the way it
// saves any picture, so its size counts towards their space there; with no room left, say so before fetching. A file in
// the video library has the same size field an upload has (scripts/space.mjs).
export async function stockPictureCopy(db, auth, data, deps = {}) {
  const now = deps.now ?? Date.now();
  const { uid, account } = await teacherOf(db, auth);
  if (typeof data?.from !== 'string' || !/^[0-9a-f]{64}$/.test(data.from) || typeof data.id !== 'string' || !/^\d{1,20}$/.test(data.id)) throw new HttpsError('invalid-argument', 'Choose a picture to add.');
  if (account?.over === true) throw problem('resource-exhausted', 'space', 'We couldn’t add this picture. You may not have enough space left. Delete something you don’t need, then add it again.');
  const kept = await read(db, 'stockSearches/' + data.from);
  const service = (await servicesOn(db, deps.services || STOCK_SERVICES)).map((one) => one.service).find((one) => one.id === kept?.service);
  const picture = service && kept.at + service.keepMs > now ? kept.pictures.find((one) => one.id === data.id) : undefined;
  if (!picture) throw problem('not-found', 'old', 'This search is a day old. Search again, then choose it.');
  if (!await countUse(db, 'stockTeacherUse/' + uid + '_copies', [TEACHER_LIMIT], now)) throw busy();
  if (data.to === 'video' || picture.preview) {
    if (data.to !== 'video') throw new HttpsError('invalid-argument', 'A stock video goes in a video.');
    try { return await intoLibrary(db, uid, service, picture, !!picture.preview, deps, now); }
    catch (e) {
      if (e instanceof HttpsError) throw e;
      console.error('Stock file could not be copied', JSON.stringify({ service: service.id, video: !!picture.preview }));
      throw problem('unavailable', 'copy', picture.preview ? 'We couldn’t add this video. Try another one.' : 'We couldn’t add this picture. Try another one.');
    }
  }
  let copy = null;
  try { copy = await fetchPicture(picture.file, service.hosts, deps.fetchImpl); }
  catch { /* said below */ }
  if (!copy) { console.error('Stock picture could not be copied', JSON.stringify({ service: service.id })); throw noCopy(); }
  return { type: copy.type, data: copy.bytes.toString('base64'), title: picture.title, credit: picture.credit };
}

// secrets: [] as in keys.js: a key is read from the key store when a search needs it. The copy needs no key.
export const stockSearch = onCall({ region: 'us-central1', secrets: [], maxInstances: 10, timeoutSeconds: 30 }, (req) => stockPictures(getFirestore(), req.auth, req.data));
export const stockCopy = onCall({ region: 'us-central1', secrets: [], maxInstances: 10, timeoutSeconds: 300, memory: '512MiB' }, (req) => stockPictureCopy(getFirestore(), req.auth, req.data));
