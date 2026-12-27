// Stock pictures: finding them and copying one, against stand-ins for the two services. Nothing here reaches
// the internet: a request to anything but the stand-ins fails the test.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stockPictures, stockPictureCopy, fetchPicture, countUse, stockSearch, stockCopy, COPY_MAX } from './search.js';
import { STOCK_SERVICES } from './services.js';

globalThis.fetch = (url) => { throw Error('A test tried to reach a real service: ' + url); };
const KEY = 'fixture-good-stock-key-0000-7f2c', HOUR = 3600000, NOW = Date.UTC(2026, 11, 27, 9);
const teacher = { uid: 'teacher-1', token: { email: 'jo.bloggs@example.com', name: 'Jo Bloggs' } };
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000, 7)]);

function fakeDb(start = {}) {
  const documents = new Map(Object.entries({
    'users/teacher-1': { role: 'teacher' }, 'accounts/teacher-1': { org: 'school-9' }, 'orgs/school-9': { name: 'Hill School', policy: {} },
    'admin/stock': { services: { pixabay: { set: true, last4: '7f2c', checkedAt: 1 }, pexels: { set: false, last4: '', checkedAt: null } } }, ...start,
  }));
  const ref = (path) => ({ async get() { return { data: () => documents.get(path) }; }, async set(value) { documents.set(path, value); } });
  let queue = Promise.resolve();
  return { documents, doc: ref, runTransaction(work) {
    const run = queue.then(async () => { const writes = []; const out = await work({ get: (r) => r.get(), set: (r, v) => writes.push([r, v]) }); for (const [r, v] of writes) await r.set(v); return out; });
    queue = run.catch(() => {});
    return run;
  } };
}
const hit = (id, more = {}) => ({ id, tags: 'rain, window, weather, grey', user: 'Test Maker', pageURL: `https://pixabay.com/photos/rain-${id}/`, webformatURL: `https://pixabay.com/get/a${id}_640.jpg`, largeImageURL: `https://pixabay.com/get/a${id}_1280.jpg`, imageWidth: 4000, imageHeight: 3000, ...more });
const photo = (id) => ({ id, alt: 'Rain on a window', photographer: 'Other Maker', url: `https://www.pexels.com/photo/${id}/`, width: 3000, height: 2000, src: { medium: `https://images.pexels.com/photos/${id}/m.jpeg`, large2x: `https://images.pexels.com/photos/${id}/l.jpeg` } });

// The stand-in services: `sent` is every request that left the server.
function services({ status = 200, hits = [hit(1), hit(2)], totalHits = 90, picture = () => new Response(JPEG, { headers: { 'content-type': 'image/jpeg' } }) } = {}) {
  const sent = [], state = { status };
  const fetchImpl = async (address, init = {}) => {
    const url = new URL(address);
    sent.push({ url, init });
    if (url.origin + url.pathname === 'https://pixabay.com/api/') return state.status === 200 ? Response.json({ total: 5000, totalHits, hits }) : new Response('[ERROR]', { status: state.status });
    if (url.origin + url.pathname === 'https://api.pexels.com/v1/search') return Response.json({ photos: [photo(7)], next_page: 'x' });
    if (['pixabay.com', 'cdn.pixabay.com', 'images.pexels.com'].includes(url.hostname)) return picture(url, init);
    throw Error('A test tried to reach ' + url.hostname);
  };
  return { sent, state, fetchImpl };
}
function setup(options = {}) {
  const db = fakeDb(options.documents), stock = services(options.stock);
  let reads = 0;
  const deps = (now = NOW) => ({ now, fetchImpl: stock.fetchImpl, readSecret: async (slot) => { reads++; assert.match(slot, /^ELT_STOCK_/); return KEY; } });
  return {
    db, stock, reads: () => reads,
    search: (data, now, auth = teacher) => stockPictures(db, auth, data, deps(now)),
    copy: (data, now, auth = teacher) => stockPictureCopy(db, auth, data, deps(now)),
  };
}
const quietly = async (work) => { const kept = console.error, lines = []; console.error = (...a) => lines.push(a.join(' ')); try { await work(); } finally { console.error = kept; } return lines.join('\n'); };
const refusedWith = (promise, code, reason) => assert.rejects(promise, (e) => { assert.equal(e.code, code, e.message); assert.equal(e.details?.reason, reason); return true; });

test('a result is in our own shape, with its source and credit, and never the address of the full picture or the key', async () => {
  const { search } = setup();
  const { pictures, more } = await search({ words: 'rain' });
  assert.equal(more, true);
  assert.deepEqual(pictures[0], {
    id: '1', service: 'pixabay', source: 'Pixabay', from: pictures[0].from, title: 'rain, window, weather', by: 'Test Maker', page: 'https://pixabay.com/photos/rain-1/',
    thumb: 'https://pixabay.com/get/a1_340.jpg', w: 4000, h: 3000, credit: '“rain, window, weather” by Test Maker, Pixabay Content License, via Pixabay. Source: https://pixabay.com/photos/rain-1/',
  });
  const text = JSON.stringify(pictures);
  assert.equal(text.includes('_1280') || text.includes(KEY), false);
});

test('safe search is always on, whatever the browser asks, and nothing says who is searching', async () => {
  const { search, stock } = setup();
  await search({ words: '  Rain   in Leeds ', kind: 'drawing', page: 2, safesearch: 'false', key: 'other', uid: 'x' });
  assert.equal(stock.sent.length, 1);
  const { url, init } = stock.sent[0];
  assert.deepEqual(Object.fromEntries(url.searchParams), { key: KEY, q: 'rain in leeds', image_type: 'illustration', safesearch: 'true', per_page: '30', page: '2' });
  assert.equal(init.headers, undefined);
  assert.equal(init.redirect, 'error');
  for (const word of ['teacher-1', 'jo.bloggs', 'Bloggs', 'school-9', 'Hill']) assert.equal((url.href + JSON.stringify(init)).toLowerCase().includes(word.toLowerCase()), false, word);
});

test('the same words within 24 hours make one request; after that, another', async () => {
  const { search, stock, db, reads } = setup();
  await search({ words: 'rain' });
  await search({ words: ' RAIN ' }, NOW + 24 * HOUR - 1);
  assert.equal(stock.sent.length, 1);
  assert.equal(reads(), 1);
  await search({ words: 'rain', kind: 'photo' });
  assert.equal(stock.sent.length, 2);
  await search({ words: 'rain' }, NOW + 24 * HOUR);
  assert.equal(stock.sent.length, 3);
  // What we keep: no words, no person.
  const kept = [...db.documents].filter(([path]) => path.startsWith('stockSearches/'));
  assert.equal(kept.length, 2);
  for (const [path, doc] of kept) {
    assert.match(path, /^stockSearches\/[0-9a-f]{64}$/);
    assert.deepEqual(Object.keys(doc).sort(), ['at', 'expiresAt', 'more', 'pictures', 'service']);
    assert.equal(JSON.stringify(doc).includes('teacher-1'), false);
  }
  assert.equal(kept[0][1].expiresAt.toMillis(), kept[0][1].at + 24 * HOUR);
});

test('at the service’s limit nothing more is sent, and what we have kept still answers', async () => {
  const { search, stock, db } = setup();
  await search({ words: 'rain' });
  const limits = STOCK_SERVICES.find((s) => s.id === 'pixabay').limits;
  while (await countUse(db, 'stockUse/pixabay', limits, NOW));
  await quietly(() => refusedWith(search({ words: 'snow' }), 'resource-exhausted', 'busy'));
  assert.equal(stock.sent.length, 1);
  assert.equal((await search({ words: 'rain' })).pictures.length, 2);
});

test('no stretch of time holds more than the limit, across every edge', async () => {
  const db = fakeDb(), used = [];
  for (let now = NOW; now < NOW + 5 * 60000; now += 317) if (await countUse(db, 'stockUse/x', [{ ms: 60000, max: 90 }], now)) used.push(now);
  for (const from of used) assert.ok(used.filter((at) => at >= from && at < from + 60000).length <= 90);
  assert.ok(used.length > 90 * 4, String(used.length));
});

test('each teacher has 60 searches an hour, and another teacher is not held up', async () => {
  const { search, db } = setup({ documents: { 'users/teacher-2': { role: 'teacher' } } });
  for (let i = 0; i < 60; i++) await search({ words: 'rain' });
  await refusedWith(search({ words: 'rain' }), 'resource-exhausted', 'busy');
  await search({ words: 'rain' }, NOW, { uid: 'teacher-2', token: {} });
  await search({ words: 'rain' }, NOW + HOUR + HOUR / 6);
  assert.deepEqual(Object.keys(db.documents.get('stockTeacherUse/teacher-1')).sort(), ['counts', 'expiresAt']);
});

test('only teachers, signed in as themselves, with stock on in their organisation', async () => {
  const cases = [
    [null, {}, 'unauthenticated'],
    [{ uid: 'teacher-1', token: { proxyBy: 'owner' } }, {}, 'permission-denied'],
    [{ uid: 'teacher-1', token: { email: 'c1.ana@learners.lesson-lit.firebaseapp.com' } }, {}, 'permission-denied'],
    [teacher, { 'users/teacher-1': { role: 'learner' } }, 'permission-denied'],
    [teacher, { 'accounts/teacher-1': { suspended: true } }, 'permission-denied'],
    [teacher, { 'orgs/school-9': { policy: { stock: false } } }, 'permission-denied', 'off'],
  ];
  for (const [auth, documents, code, reason] of cases) {
    const { search, copy, stock } = setup({ documents });
    await refusedWith(search({ words: 'rain' }, NOW, auth), code, reason);
    await refusedWith(copy({ from: 'a'.repeat(64), id: '1' }, NOW, auth), code, reason);
    assert.equal(stock.sent.length, 0);
  }
  const { search, stock } = setup({ documents: { 'admin/stock': { services: {} } } });
  await refusedWith(search({ words: 'rain' }), 'failed-precondition', 'off');
  assert.equal(stock.sent.length, 0);
});

test('a service that is down, full or refuses the key: a plain line, and a log with no words, key or address', async () => {
  for (const [status, code, reason] of [[503, 'unavailable', 'unreachable'], [429, 'resource-exhausted', 'busy'], [400, 'unavailable', 'unreachable']]) {
    const { search, db } = setup({ stock: { status } });
    const log = await quietly(() => refusedWith(search({ words: 'umbrella' }), code, reason));
    assert.ok(log.includes('pixabay'));
    for (const word of ['umbrella', KEY, 'https://']) assert.equal(log.includes(word), false);
    assert.equal([...db.documents.keys()].some((path) => path.startsWith('stockSearches/')), false, 'a failure isn’t kept');
  }
});

test('with two services on, results alternate, and one that fails doesn’t hide the other', async () => {
  const on = { set: true, last4: 'aaaa', checkedAt: 1 };
  const { search, stock } = setup({ documents: { 'admin/stock': { services: { pixabay: on, pexels: on } } } });
  const { pictures } = await search({ words: 'rain' });
  assert.deepEqual(pictures.map((p) => p.source), ['Pexels', 'Pixabay', 'Pixabay']);
  assert.equal(pictures[0].credit, '“Rain on a window” by Other Maker, Pexels License, via Pexels. Source: https://www.pexels.com/photo/7/');
  stock.state.status = 503;
  await quietly(async () => assert.deepEqual((await search({ words: 'snow' })).pictures.map((p) => p.source), ['Pexels']));
  // Taking a service out of the list takes its results out, with no other change.
  const { db } = setup({ documents: { 'admin/stock': { services: { pixabay: on, pexels: on } } } });
  const one = await stockPictures(db, teacher, { words: 'rain' }, { now: NOW, services: STOCK_SERVICES.filter((s) => s.id !== 'pexels'), fetchImpl: services().fetchImpl, readSecret: async () => KEY });
  assert.ok(one.pictures.every((p) => p.source === 'Pixabay'));
});

test('odd input is refused, and an odd result is left out', async () => {
  const { search, stock } = setup({ stock: { hits: [hit(1, { webformatURL: 'https://evil.example/a_640.jpg' }), hit(2, { pageURL: 'javascript:alert(1)' }), hit('x'), hit(4, { user: '<b>Eve</b>' }), null], totalHits: 4 } });
  for (const data of [null, {}, { words: 'a' }, { words: 'x'.repeat(101) }, { words: 'rain', kind: 'video' }, { words: 'rain', page: 0 }, { words: 'rain', page: 17 }, { words: 'rain', page: '1' }]) await assert.rejects(search(data), { code: 'invalid-argument' });
  assert.equal(stock.sent.length, 0);
  const { pictures, more } = await search({ words: 'rain' });
  assert.equal(more, false);
  assert.deepEqual(pictures.map((p) => p.id), ['4']);
  assert.equal(/[<>]/.test(pictures[0].by), false);
});

test('a copy is the picture itself with its credit, fetched by our server without the key', async () => {
  const { search, copy, stock } = setup();
  const { pictures: [first] } = await search({ words: 'rain' });
  const got = await copy({ from: first.from, id: first.id });
  assert.deepEqual(got, { type: 'image/jpeg', data: JPEG.toString('base64'), title: first.title, credit: first.credit });
  const asked = stock.sent.at(-1);
  assert.equal(asked.url.href, 'https://pixabay.com/get/a1_1280.jpg');
  assert.equal(JSON.stringify(asked.init).includes(KEY), false);
  assert.equal(asked.init.headers, undefined);
});

test('a copy needs a search we kept, room in the account and a sane rate', async () => {
  const { search, copy, stock, db } = setup();
  const { pictures: [first] } = await search({ words: 'rain' });
  const sent = stock.sent.length;
  await assert.rejects(copy({ from: first.from, id: '1', url: 'https://evil.example/x.jpg', file: 'x' }, NOW + 24 * HOUR), { code: 'not-found' });
  await refusedWith(copy({ from: first.from, id: '99' }), 'not-found', 'old');
  await assert.rejects(copy({ from: '../users/teacher-1', id: '1' }), { code: 'invalid-argument' });
  db.documents.set('accounts/teacher-1', { over: true });
  await refusedWith(copy({ from: first.from, id: '1' }), 'resource-exhausted', 'space');
  db.documents.set('accounts/teacher-1', {});
  assert.equal(stock.sent.length, sent, 'nothing is fetched for any of these');
  for (let i = 0; i < 60; i++) await copy({ from: first.from, id: '1' });
  await refusedWith(copy({ from: first.from, id: '1' }), 'resource-exhausted', 'busy');
});

test('a picture is fetched only from the service’s own hosts, redirects included, and only if it is a picture of a sane size', async () => {
  const hosts = ['pixabay.com', 'cdn.pixabay.com'], asked = [];
  const from = (address, answers) => fetchPicture(address, hosts, async (url) => { asked.push(url); return answers[url]?.() ?? new Response('', { status: 404 }); }, 5000);
  const ok = () => new Response(JPEG, { headers: { 'content-type': 'image/jpeg' } });
  const go = (to) => () => new Response(null, { status: 302, headers: { location: to } });
  assert.equal((await from('https://pixabay.com/a', { 'https://pixabay.com/a': go('https://cdn.pixabay.com/b'), 'https://cdn.pixabay.com/b': ok })).type, 'image/jpeg');
  asked.length = 0;
  for (const to of ['https://evil.example/b', 'http://pixabay.com/b', 'https://pixabay.com:8443/b', 'https://pixabay.com.evil.example/b', 'http://169.254.169.254/x', 'https://u:p@pixabay.com/b']) {
    assert.equal(await from('https://pixabay.com/a', { 'https://pixabay.com/a': go(to), [to]: ok }), null, to);
    assert.equal(await from(to, { [to]: ok }), null, to);
  }
  assert.ok(asked.every((url) => url === 'https://pixabay.com/a'));
  assert.equal(await from('https://pixabay.com/a', { 'https://pixabay.com/a': go('https://pixabay.com/a') }), null, 'going round in circles stops');
  const answer = (body, headers) => from('https://pixabay.com/a', { 'https://pixabay.com/a': () => new Response(body, { headers }) });
  assert.equal(await answer('<html>', { 'content-type': 'text/html' }), null);
  assert.equal(await answer('<svg onload="x">', { 'content-type': 'image/svg+xml' }), null);
  assert.equal(await answer('<html>', { 'content-type': 'image/jpeg' }), null, 'the bytes have to be a picture too');
  assert.equal(await answer(Buffer.concat([JPEG, JPEG, JPEG]), { 'content-type': 'image/jpeg' }), null, 'too big');
  assert.equal(await answer(JPEG, { 'content-type': 'image/jpeg', 'content-length': '999999999' }), null, 'said to be too big');
  assert.ok(COPY_MAX <= 8 * 1024 * 1024);
});

test('a picture that can’t be fetched says so plainly', async () => {
  const { search, copy } = setup({ stock: { picture: () => { throw new TypeError('fetch failed for https://pixabay.com/get/x'); } } });
  const { pictures: [first] } = await search({ words: 'rain' });
  const log = await quietly(() => refusedWith(copy({ from: first.from, id: '1' }), 'unavailable', 'copy'));
  assert.equal(log.includes('https://'), false);
});

test('neither callable binds a key at deploy', () => {
  for (const callable of [stockSearch, stockCopy]) assert.deepEqual(callable.__endpoint.secretEnvironmentVariables ?? [], []);
});
