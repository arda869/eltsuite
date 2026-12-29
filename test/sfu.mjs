// A stand-in for Cloudflare's Realtime SFU: the same HTTP paths, answers and refusals as its documentation, with
// real WebRTC behind it, in a browser page of its own. What a person sends goes to that page once, and from there
// to each person who asked for it, in the size they asked for. Only for tests.
//   const sfu = await startSfu(browser)   { address, asked, calls(), close(), stop(session) }
import http from 'node:http';

// Runs in the page.
function sfuPage() {
  const all = new Map();
  const no = (status, errorCode, errorDescription) => ({ status, body: { errorCode, errorDescription } });
  const gathered = (pc) => new Promise((yes) => { if (pc.iceGatheringState === 'complete') return yes(); setTimeout(yes, 1500); pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && yes()); });
  // Chromium sends a camera in three sizes on one line but takes only one size on a line. So this page is shown three
  // lines (q, h, f) in place of that one: the mark each packet carries, saying which size it is, is read as its line.
  const MID = 'urn:ietf:params:rtp-hdrext:sdes:mid', RID = 'urn:ietf:params:rtp-hdrext:sdes:rtp-stream-id', LAYERS = ['q', 'h', 'f'];
  const parts = (sdp) => sdp.split(/(?=^m=)/m), midOf = (m) => /^a=mid:(\S+)/m.exec(m)?.[1], off = (m) => /^m=\w+ 0 /.test(m), still = (m) => /^a=inactive\r?$/m.test(m),  drop = (m, re) => m.replace(re, '');
  const bundle = (head, mids) => head.replace(/^a=group:BUNDLE.*$/m, 'a=group:BUNDLE ' + mids.join(' '));
  // The offer as this page is shown it. `s.slots` keeps the order of its lines.
  const spread = (s, sdp) => {
    const [head, ...lines] = parts(sdp), slots = (s.slots ??= []), sims = (s.sims ??= new Set());
    lines.forEach((m, i) => { if (m.includes('a=simulcast:send')) sims.add(midOf(m)); const sim = sims.has(midOf(m)); if (sim ? !slots.some((x) => x.cam) : !slots.some((x) => x.i === i)) slots.push(sim ? { cam: true } : { i }); });
    const cam = lines.filter((m) => sims.has(midOf(m)) && !off(m) && !still(m)).at(-1), out = slots.flatMap((x) => {
      if (!x.cam) { const m = lines[x.i]; if (!sims.has(midOf(m))) x.last = drop(m, new RegExp(`^a=extmap:\\d+ (${MID}|${RID}|urn:ietf:params:rtp-hdrext:sdes:repaired-rtp-stream-id).*\\r\\n`, 'gm')); return [sims.has(midOf(m)) ? x.last.replace(/^(m=\w+) \d+/, '$1 0') : x.last]; }
      if (cam) x.last = LAYERS.map((l) => cam.replace(new RegExp(`^a=extmap:\\d+ (${MID}|urn:ietf:params:rtp-hdrext:sdes:repaired-rtp-stream-id).*\\r\\n`, 'gm'), '').replace(RID, MID).replace(/^a=(rid|simulcast|msid):.*\r\n/gm, '').replace(/^a=mid:.*$/m, `a=mid:${l}`).replace(/^a=sendonly$/m, `a=sendonly\r\na=msid:- camera-${l}`).replace(/\r?\r\n/g, '\r\n'));
      return cam ? x.last : x.last.map((m) => m.replace(/^a=sendonly$/m, 'a=inactive'));
    });
    return bundle(head, out.filter((m) => !off(m)).map(midOf)) + out.join('');
  };
  // And its answer, as the browser that sent the offer must see it.
  const gather = (s, sdp, offer) => {
    const [head, ...lines] = parts(sdp), theirs = parts(offer).slice(1), out = theirs.map((m) => {
      const mid = midOf(m);
      if (off(m)) return `m=${/^m=(\w+)/.exec(m)[1]} 0 UDP/TLS/RTP/SAVPF 96\r\nc=IN IP4 0.0.0.0\r\na=mid:${mid}\r\na=inactive\r\n`;
      if (!s.sims.has(mid)) return lines.find((x) => midOf(x) === mid);
      const midExt = new RegExp(`^a=extmap:(\\d+) ${MID}`, 'm').exec(m)?.[1];
      const m2 = lines.find((x) => midOf(x) === 'q').replace(new RegExp(`^(a=extmap:\\d+) ${MID}(.*)$`, 'm'), `$1 ${RID}$2\r\na=extmap:${midExt} ${MID}`).replace(/^a=mid:.*$/m, `a=mid:${mid}`).replace(/\r?\r\n/g, '\r\n').replace(/(\r\n)?$/, '\r\n');
      // A camera that is off now: its line stays, and nothing goes on it.
      return still(m) ? m2.replace(/^a=(recvonly|sendrecv|sendonly)\r?$/m, 'a=inactive\r').replace(/\r+\n/g, '\r\n') : m2 + LAYERS.map((l) => `a=rid:${l} recv\r\n`).join('') + `a=simulcast:recv ${LAYERS.join(';')}\r\n`;
    });
    return bundle(head, out.filter((m) => !off(m)).map(midOf)) + out.join('');
  };
  const quiet = (sdp) => sdp.replace(/^(a=fmtp:111 [^\r\n]*)/m, '$1;usedtx=1');
  // The size somebody asked for, or the next one there is.
  const which = (x) => { const p = x.pub; if (!p.layers) return p.track; const l = [x.rid, 'f', 'h', 'q'].slice(0, 4), from = l.indexOf(x.rid, 1), next = [x.rid, ...(from > 0 ? l.slice(from + 1) : ['q'])].find((k) => p.live?.[k]) ?? x.rid; x.now = next; return p.layers[next]; };
  const went = {}; // the sizes that really went out for a picture, by its name
  // Cloudflare passes a picture on as it came. This page has to make it again, so it may send fewer of them but never a smaller one.
  const size = async (sub) => { const t = which(sub); if (!sub.pub.closed && sub.sender.track !== t) await sub.sender.replaceTrack(t); if (sub.pub.live?.[sub.now]) for (const [name, p] of all.get(sub.from)?.pubs ?? []) if (p === sub.pub && !(went[name] ??= []).includes(sub.now)) went[name].push(sub.now); const p = sub.sender.getParameters(), most = { f: 1_300_000, h: 550_000, q: 220_000 }[sub.now] ?? 1_500_000; if (!p.encodings?.length || (p.encodings[0].maxBitrate === most && p.degradationPreference === 'maintain-resolution')) return; p.encodings[0].maxBitrate = most; p.degradationPreference = 'maintain-resolution'; await sub.sender.setParameters(p).catch(() => {}); };
  // What Cloudflare would have sent on: every packet of the size each person has, as its owner's browser made it.
  const meter = {}, was = new Map();
  let at = 0;
  window.sfuMeter = () => ({ seconds: at, sent: meter });
  window.sfuPassed = (name) => ({ sizes: went[name] ?? [], large: (went[name] ?? []).includes('f') ? 'f' : 'never' });
  setInterval(async () => {
    at++;
    const came = new Map();
    for (const [id, s] of all) {
      if (!s.pubs.size || s.pc.connectionState !== 'connected') continue;
      const by = {}; for (const r of (await s.pc.getStats()).values()) if (r.type === 'inbound-rtp') { const k = id + r.mid, n = (r.bytesReceived || 0) + (r.headerBytesReceived || 0) + 28 * (r.packetsReceived || 0), w = was.get(k) ?? 0; was.set(k, n); by[r.mid] = Math.max(0, n - w); }
      for (const p of s.pubs.values()) { if (p.closed) continue; if (p.layers) { p.live = Object.fromEntries(LAYERS.map((l) => [l, by[l] > 0])); p.came = { q: by.q ?? 0, h: by.h ?? 0, f: by.f ?? 0 }; } else p.came = by[p.mid] ?? 0; }
    }
    for (const [id, s] of all) for (const x of s.subs.values()) { if (x.pub.closed) continue; if (x.rid) await size(x).catch(() => {}); const m = (meter[id] ??= { audio: 0, video: 0, q: 0, h: 0, f: 0 }), n = x.pub.layers ? (x.pub.came?.[x.now] ?? 0) : (x.pub.came || 0); m[x.pub.kind] += n; if (x.pub.layers) { m[x.now] += n; } }
  }, 1000);
  window.sfu = async (method, path, body) => {
    const [, id, what, more] = /^\/sessions\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(path) ?? [];
    if (id === 'new') { if (body) return no(400, 'invalid_request', 'No body here'); const h = () => Math.random().toString(16).slice(2, 10).padEnd(8, '0'), s = `${h()}-aaaa-4aaa-8aaa-${h()}aaaa`; all.set(s, { pc: new RTCPeerConnection({ bundlePolicy: 'max-bundle' }), pubs: new Map(), subs: new Map(), waits: false }); return { status: 201, body: { sessionId: s } }; }
    const s = all.get(id);
    if (!s) return no(410, 'session_error', 'No such session');
    if (s.pc.connectionState === 'failed') s.pc.close(); // nothing more is made for it
    if (s.pc.connectionState === 'failed' || s.pc.connectionState === 'closed') return no(410, 'session_error', 'Session closed');
    if (s.waits && !(what === 'renegotiate')) return no(406, 'session_error', 'An offer is waiting for its answer');
    if (what === 'renegotiate' && method === 'PUT') {
      if (!s.waits) return no(406, 'session_error', 'Nothing to answer');
      await s.pc.setRemoteDescription({ type: 'answer', sdp: quiet(body.sessionDescription.sdp) }); s.waits = false;
      for (const x of s.subs.values()) if (x.rid) await size(x);
      return { status: 200, body: {} };
    }
    if (what !== 'tracks') return no(404, 'invalid_request', 'No such path');
    if (more === 'new' && method === 'POST') {
      if (body.sessionDescription) {
        const offer = body.sessionDescription.sdp;
        await s.pc.setRemoteDescription({ type: 'offer', sdp: spread(s, offer) });
        await s.pc.setLocalDescription(await s.pc.createAnswer());
        await gathered(s.pc);
        const tracks = body.tracks.map((t) => {
          const sim = s.sims.has(t.mid), line = (mid) => s.pc.getTransceivers().find((x) => x.mid === mid), tr = line(sim ? 'q' : t.mid);
          if (t.location !== 'local' || !tr) return { ...t, errorCode: 'invalid_track', errorDescription: 'No such line' };
          // Chromium passes a person's sound on only while something plays it.
          if (tr.receiver.track.kind === 'audio') { const a = new Audio(); a.muted = true; a.srcObject = new MediaStream([tr.receiver.track]); void a.play().catch(() => {}); (s.plays ??= []).push(a); }
          s.pubs.set(t.trackName, { track: tr.receiver.track, mid: t.mid, kind: tr.receiver.track.kind, ...(sim ? { layers: Object.fromEntries(LAYERS.map((l) => [l, line(l).receiver.track])) } : {}) });
          return { mid: t.mid, trackName: t.trackName };
        });
        const sdp = gather(s, s.pc.localDescription.sdp, offer);
        return { status: 200, body: { requiresImmediateRenegotiation: false, sessionDescription: { type: 'answer', sdp }, tracks } };
      }
      const tracks = body.tracks.map((t) => {
        const pub = all.get(t.sessionId)?.pubs.get(t.trackName);
        if (t.location !== 'remote' || !pub || pub.closed) return { ...t, errorCode: 'not_found_track_error', errorDescription: 'No such track' };
        const tr = s.pc.addTransceiver(pub.track, { direction: 'sendonly' });
        return { t, tr, pub };
      });
      if (!tracks.some((x) => x.tr)) return { status: 200, body: { requiresImmediateRenegotiation: false, tracks } };
      await s.pc.setLocalDescription(await s.pc.createOffer());
      await gathered(s.pc);
      s.waits = true;
      const out = tracks.map((x) => { if (!x.tr) return x; const rid = x.pub.layers ? x.t.simulcast?.preferredRid ?? 'f' : null; s.subs.set(x.tr.mid, { from: x.t.sessionId, sender: x.tr.sender, pub: x.pub, rid }); return { sessionId: x.t.sessionId, trackName: x.t.trackName, mid: x.tr.mid }; });
      return { status: 200, body: { requiresImmediateRenegotiation: true, sessionDescription: { type: 'offer', sdp: s.pc.localDescription.sdp }, tracks: out } };
    }
    if (more === 'update' && method === 'PUT') { for (const t of body.tracks) { const x = s.subs.get(t.mid); if (x?.rid) { x.rid = t.simulcast.preferredRid; await size(x); } } return { status: 200, body: { tracks: body.tracks.map((t) => (s.subs.has(t.mid) ? { mid: t.mid } : { mid: t.mid, errorCode: 'not_found_track_error' })) } }; }
    if (more === 'close' && method === 'PUT') {
      if (!body.force) return no(400, 'invalid_request', 'Only forced closing here');
      for (const t of body.tracks) {
        const sub = s.subs.get(t.mid);
        if (sub) { await sub.sender.replaceTrack(null); s.subs.delete(t.mid); }
        for (const pub of s.pubs.values()) if (pub.mid === t.mid) { pub.closed = true; for (const o of all.values()) for (const x of o.subs.values()) if (x.pub === pub) await x.sender.replaceTrack(null); }
      }
      return { status: 200, body: { requiresImmediateRenegotiation: false, tracks: body.tracks.map((t) => ({ mid: t.mid })) } };
    }
    return no(404, 'invalid_request', 'No such path');
  };
}

export async function startSfu(browser) {
  const ctx = await browser.newContext(), page = await ctx.newPage(), asked = [];
  await page.goto('about:blank');
  await page.evaluate(sfuPage);
  const web = http.createServer((q, a) => {
    a.setHeader('access-control-allow-origin', '*'); a.setHeader('access-control-allow-headers', '*'); a.setHeader('access-control-allow-methods', '*');
    const say = (code, j) => { a.writeHead(code, { 'content-type': 'application/json' }); a.end(JSON.stringify(j)); };
    if (q.method === 'OPTIONS') { a.writeHead(204); return a.end(); }
    let text = '';
    q.on('data', (x) => (text += x)).on('end', async () => {
      if (q.headers.authorization !== 'Bearer secret' || !q.url.startsWith('/app/')) return say(401, { errorCode: 'unauthorized', errorDescription: 'Wrong app or secret' });
      const body = text ? JSON.parse(text) : null, path = q.url.slice(4), at = Date.now();
      const r = await page.evaluate(([m, p, b]) => window.sfu(m, p, b), [q.method, path, body]).catch((e) => ({ status: 500, body: { errorCode: 'stand_in', errorDescription: String(e.message).slice(0, 300) } }));
      asked.push({ method: q.method, path: path.replace(/[0-9a-f-]{36}/, '*'), session: /[0-9a-f-]{36}/.exec(path)?.[0], tracks: body?.tracks, status: r.status, error: r.body.errorCode, why: r.body.errorDescription, at, ms: Date.now() - at });
      say(r.status, r.body);
    });
  });
  await new Promise((f) => web.listen(0, '127.0.0.1', f));
  return { passed: (name) => page.evaluate((n) => window.sfuPassed(n), name), meter: () => page.evaluate(() => window.sfuMeter()), address: `http://127.0.0.1:${web.address().port}/`, asked, close: async () => { web.close(); web.closeAllConnections?.(); await ctx.close(); } };
}
