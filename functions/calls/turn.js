// Cloudflare's relay (TURN): a call whose two ends can't reach each other, or mustn't see each other's
// internet address, goes through it. Only the server has the key. A browser gets a name and a password
// for one call, which stop working after `seconds`, or at once when they are taken back.
const HOST = 'https://rtc.live.cloudflare.com/v1/turn/keys/';

/** What went wrong with the relay's key, without anything from the answer in it. */
export class RelayError extends Error {
  constructor(status) {
    super(`The relay answered ${status || 'nothing'}.`);
    this.status = status;
  }
}

export function turnService({ keyId, token, fetcher = fetch, host = HOST }) {
  const ask = async (path, body) => {
    let r;
    // No answer at all, or trouble at the relay's own end, is often over a moment later: asked once more.
    for (let again = false; ; again = true) try {
      r = await fetcher(host + encodeURIComponent(keyId) + path, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(6000) });
      if (r.status < 500 || again) break;
    } catch {
      if (again) throw new RelayError(0);
    }
    if (!r.ok) throw new RelayError(r.status);
    return r;
  };
  return {
    async servers(seconds) {
      const got = await (await ask('/credentials/generate-ice-servers', { ttl: seconds })).json().catch(() => null);
      const ice = (Array.isArray(got?.iceServers) ? got.iceServers : []).map((s) => ({ urls: [s.urls].flat().filter((u) => typeof u === 'string'), ...(s.username ? { username: String(s.username), credential: String(s.credential) } : {}) })).filter((s) => s.urls.length);
      const user = ice.find((s) => s.username)?.username;
      if (!user) throw new RelayError(200);
      return { ice, user };
    },
    takeBack: (user) => ask(`/credentials/${encodeURIComponent(user)}/revoke`).then(() => true, () => false),
  };
}
