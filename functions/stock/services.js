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

export const STOCK_SERVICES = Object.freeze([
  Object.freeze({
    id: 'pexels', name: 'Pexels', gives: 'Pictures and videos',
    keyUrl: 'https://www.pexels.com/api/', secret: 'ELT_STOCK_PEXELS_API_KEY', check: checkPexels,
  }),
  Object.freeze({
    id: 'pixabay', name: 'Pixabay', gives: 'Pictures, illustrations and videos',
    keyUrl: 'https://pixabay.com/api/docs/', secret: 'ELT_STOCK_PIXABAY_API_KEY', check: checkPixabay,
  }),
]);

// The names of the key slots, for the deploy's set-up and its tests.
export const STOCK_SECRETS = Object.freeze(STOCK_SERVICES.map((service) => service.secret));
