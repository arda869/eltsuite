// A stand-in for Cloudflare's Realtime SFU: the same HTTP paths, answers and refusals as its documentation, with
// real WebRTC behind it, in a browser page of its own. What a person sends goes to that page once, and from there
// to each person who asked for it, in the size they asked for. Only for tests.
//   const sfu = await startSfu(browser)   { address, asked, calls(), close(), stop(session) }
import http from 'node:http';

// Runs in the page.
function sfuPage() {
  const all = new Map(), DOWN = { f: 1, h: 2, q: 4 };
  const no = (status, errorCode, errorDescription) => ({ status, body: { errorCode, errorDescription } });
  const gathered = (pc) => new Promise((yes) => { if (pc.iceGatheringState === 'complete') return yes(); setTimeout(yes, 1500); pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && yes()); });
  // A browser takes one size of a picture sent in three, so this asks for the largest and makes the others itself.
  const largest = (sdp) => sdp.split(/(?=^m=)/m).map((m) => (/^m=video/.test(m) && m.includes('a=mid:') ? m.replace(/\r\n$/, '\r\na=rid:f recv\r\na=simulcast:recv f\r\n') : m)).join('');
  const size = async (sub, rid) => { const p = sub.sender.getParameters(); if (!p.encodings?.length) return; p.encodings[0].scaleResolutionDownBy = DOWN[rid] ?? 1; p.encodings[0].maxBitrate = { f: 1_200_000, h: 450_000, q: 160_000 }[rid] ?? 1_200_000; await sub.sender.setParameters(p).catch(() => {}); };
  window.sfu = async (method, path, body) => {
    const [, id, what, more] = /^\/sessions\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(path) ?? [];
    if (id === 'new') { if (body) return no(400, 'invalid_request', 'No body here'); const h = () => Math.random().toString(16).slice(2, 10).padEnd(8, '0'), s = `${h()}-aaaa-4aaa-8aaa-${h()}aaaa`; all.set(s, { pc: new RTCPeerConnection({ bundlePolicy: 'max-bundle' }), pubs: new Map(), subs: new Map(), waits: false }); return { status: 201, body: { sessionId: s } }; }
    const s = all.get(id);
    if (!s) return no(410, 'session_error', 'No such session');
    if (s.pc.connectionState === 'failed' || s.pc.connectionState === 'closed') return no(410, 'session_error', 'Session closed');
    if (s.waits && !(what === 'renegotiate')) return no(406, 'session_error', 'An offer is waiting for its answer');
    if (what === 'renegotiate' && method === 'PUT') {
      if (!s.waits) return no(406, 'session_error', 'Nothing to answer');
      await s.pc.setRemoteDescription(body.sessionDescription); s.waits = false;
      for (const x of s.subs.values()) if (x.rid) await size(x, x.rid);
      return { status: 200, body: {} };
    }
    if (what !== 'tracks') return no(404, 'invalid_request', 'No such path');
    if (more === 'new' && method === 'POST') {
      if (body.sessionDescription) {
        s.busy = true;
        await s.pc.setRemoteDescription(body.sessionDescription);
        await s.pc.setLocalDescription(await s.pc.createAnswer());
        await gathered(s.pc);
        const tracks = body.tracks.map((t) => {
          const tr = s.pc.getTransceivers().find((x) => x.mid === t.mid);
          if (t.location !== 'local' || !tr) return { ...t, errorCode: 'invalid_track', errorDescription: 'No such line' };
          // Chromium passes a person's sound on only while something plays it.
          if (tr.receiver.track.kind === 'audio') { const a = new Audio(); a.muted = true; a.srcObject = new MediaStream([tr.receiver.track]); void a.play().catch(() => {}); (s.plays ??= []).push(a); }
          s.pubs.set(t.trackName, { track: tr.receiver.track, mid: t.mid, kind: tr.receiver.track.kind, simulcast: body.sessionDescription.sdp.includes('a=simulcast:send') });
          return { mid: t.mid, trackName: t.trackName };
        });
        const sdp = body.sessionDescription.sdp.includes('a=simulcast:send') ? s.pc.localDescription.sdp.split(/(?=^m=)/m).map((m) => { const mid = /a=mid:(\S+)/.exec(m)?.[1], asked = body.sessionDescription.sdp.split(/(?=^m=)/m).find((x) => new RegExp(`a=mid:${mid}\\r`).test(x)); return asked?.includes('a=simulcast:send') ? largest(m) : m; }).join('') : s.pc.localDescription.sdp;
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
      const out = tracks.map((x) => { if (!x.tr) return x; const rid = x.pub.kind === 'video' && x.pub.simulcast ? x.t.simulcast?.preferredRid ?? 'f' : null; s.subs.set(x.tr.mid, { sender: x.tr.sender, pub: x.pub, rid }); return { sessionId: x.t.sessionId, trackName: x.t.trackName, mid: x.tr.mid }; });
      return { status: 200, body: { requiresImmediateRenegotiation: true, sessionDescription: { type: 'offer', sdp: s.pc.localDescription.sdp }, tracks: out } };
    }
    if (more === 'update' && method === 'PUT') { for (const t of body.tracks) { const x = s.subs.get(t.mid); if (x?.rid) await size(x, (x.rid = t.simulcast.preferredRid)); } return { status: 200, body: { tracks: body.tracks.map((t) => (s.subs.has(t.mid) ? { mid: t.mid } : { mid: t.mid, errorCode: 'not_found_track_error' })) } }; }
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
      const body = text ? JSON.parse(text) : null, path = q.url.slice(4);
      const r = await page.evaluate(([m, p, b]) => window.sfu(m, p, b), [q.method, path, body]).catch((e) => ({ status: 500, body: { errorCode: 'stand_in', errorDescription: String(e.message).slice(0, 300) } }));
      asked.push({ method: q.method, path: path.replace(/[0-9a-f-]{36}/, '*'), session: /[0-9a-f-]{36}/.exec(path)?.[0], tracks: body?.tracks, status: r.status, error: r.body.errorCode, why: r.body.errorDescription });
      say(r.status, r.body);
    });
  });
  await new Promise((f) => web.listen(0, '127.0.0.1', f));
  return { address: `http://127.0.0.1:${web.address().port}/`, asked, close: async () => { web.close(); web.closeAllConnections?.(); await ctx.close(); } };
}
