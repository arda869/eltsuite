// Cloudflare's Realtime SFU: in a class call each browser sends its sound and pictures once, to Cloudflare, and is
// sent the others' from there. Only the server has the app's secret, so every step of it is asked for here.
// A session is one connection of one browser: one to send with, one to be sent the others with.
const HOST = 'https://rtc.live.cloudflare.com/v1/apps/';

/** What went wrong at Cloudflare, without anything from the answer in it but its own short code. */
export class SfuError extends Error {
  constructor(status, code) {
    super(`The class call service answered ${status || 'nothing'}${code ? ` (${code})` : ''}.`);
    this.status = status;
    this.refused = [401, 403, 404].includes(status) && !/session|track/i.test(code ?? '');
  }
}
// The three sizes a camera is sent in, by the names the browser gives them (src/lib/ownRoom.ts).
export const RIDS = ['q', 'h', 'f'];
const rid = (layer) => RIDS[Math.max(0, Math.min(2, Math.round(Number(layer)) || 0))];
// If the size asked for isn't sent just now, the next one there is. Names in the order of the alphabet: f, h, q.
const sizes = (layer) => ({ preferredRid: rid(layer), priorityOrdering: 'asciibetical', ridNotAvailable: 'asciibetical' });

export function sfuService({ appId, token, fetcher = fetch, host = HOST, wait = 10000 }) {
  const ask = async (method, path, body) => {
    let r, j;
    try {
      r = await fetcher(host + encodeURIComponent(appId) + path, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(wait) });
      j = await r.json().catch(() => ({}));
    } catch {
      throw new SfuError(0);
    }
    const code = typeof j?.errorCode === 'string' ? j.errorCode.slice(0, 60) : '';
    if (!r.ok || code) throw new SfuError(r.status, code);
    return j;
  };
  const on = (s) => `/sessions/${encodeURIComponent(s)}`;
  const good = (j) => (Array.isArray(j.tracks) ? j.tracks : []).filter((t) => !t.errorCode);
  return {
    async open() {
      const s = (await ask('POST', '/sessions/new')).sessionId;
      if (typeof s !== 'string' || !s) throw new SfuError(200);
      return s;
    },
    /** `tracks`: [{ mid, trackName }]. Returns the answer and the names that are published. */
    async publish(s, offer, tracks) {
      const j = await ask('POST', on(s) + '/tracks/new', { sessionDescription: { type: 'offer', sdp: offer }, tracks: tracks.map((t) => ({ location: 'local', ...t })) });
      if (j.sessionDescription?.type !== 'answer') throw new SfuError(200);
      return { answer: j.sessionDescription.sdp, names: good(j).map((t) => t.trackName) };
    },
    /** `list`: [{ sessionId, trackName, layer? }]. Returns an offer to answer, and which line each one is on. */
    async take(s, list) {
      const j = await ask('POST', on(s) + '/tracks/new', { tracks: list.map(({ sessionId, trackName, layer }) => ({ location: 'remote', sessionId, trackName, ...(layer === undefined ? {} : { simulcast: sizes(layer) }) })) });
      return { offer: j.sessionDescription?.type === 'offer' ? j.sessionDescription.sdp : null, tracks: good(j).map((t) => ({ sessionId: t.sessionId, trackName: t.trackName, mid: String(t.mid) })) };
    },
    answer: (s, sdp) => ask('PUT', on(s) + '/renegotiate', { sessionDescription: { type: 'answer', sdp } }).then(() => true),
    layer: (s, list) => ask('PUT', on(s) + '/tracks/update', { tracks: list.map(({ mid, layer }) => ({ mid, simulcast: sizes(layer) })) }).then(() => true),
    /** Stops these lines at Cloudflare, whatever the browser does. */
    close: (s, mids) => (mids.length ? ask('PUT', on(s) + '/tracks/close', { tracks: mids.map((mid) => ({ mid })), force: true }) : Promise.resolve()).then(() => true),
  };
}
