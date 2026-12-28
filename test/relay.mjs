// A small relay (TURN, RFC 8656, over UDP) and the address that gives out passes for it, standing in for
// Cloudflare's: real browsers make real calls through it on this computer, and a test can cut the network,
// make it slow or lossy, and see how much went through. Only for tests: one machine, UDP, IPv4.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import dgram from 'node:dgram';
import http from 'node:http';
import { networkInterfaces } from 'node:os';

const COOKIE = 0x2112a442, REALM = 'relay.test';
const ip = () => Object.values(networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal)?.address ?? '127.0.0.1';
const A = { user: 0x6, integrity: 0x8, error: 0x9, channel: 0xc, lifetime: 0xd, peer: 0x12, data: 0x13, realm: 0x14, nonce: 0x15, relayed: 0x16, mapped: 0x20 };
const attr = (type, v) => { const b = Buffer.alloc(4 + Math.ceil(v.length / 4) * 4); b.writeUInt16BE(type, 0); b.writeUInt16BE(v.length, 2); v.copy(b, 4); return b; };
const xor = (host, port) => { const b = Buffer.alloc(8); b[1] = 1; b.writeUInt16BE(port ^ (COOKIE >>> 16), 2); b.writeUInt32BE((host.split('.').reduce((n, x) => n * 256 + Number(x), 0) ^ COOKIE) >>> 0, 4); return b; };
const unxor = (b) => { const n = (b.readUInt32BE(4) ^ COOKIE) >>> 0; return { host: [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.'), port: b.readUInt16BE(2) ^ (COOKIE >>> 16) }; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
function parse(b) {
  if (b.length < 20 || b.readUInt32BE(4) !== COOKIE) return null;
  const at = {}, end = 20 + b.readUInt16BE(2);
  for (let i = 20; i + 4 <= end && i + 4 <= b.length;) { const t = b.readUInt16BE(i), n = b.readUInt16BE(i + 2); at[t] ??= { v: b.subarray(i + 4, i + 4 + n), i }; i += 4 + Math.ceil(n / 4) * 4; }
  return { type: b.readUInt16BE(0), id: b.subarray(8, 20), at };
}
const keyOf = (user, pass) => createHash('md5').update(`${user}:${REALM}:${pass}`).digest();
function build(type, id, attrs, key) {
  let body = Buffer.concat(attrs);
  const head = Buffer.alloc(20); head.writeUInt16BE(type, 0); head.writeUInt32BE(COOKIE, 4); id.copy(head, 8);
  if (key) { head.writeUInt16BE(body.length + 24, 2); body = Buffer.concat([body, attr(A.integrity, createHmac('sha1', key).update(Buffer.concat([head, body])).digest())]); }
  head.writeUInt16BE(body.length, 2);
  return Buffer.concat([head, body]);
}

export async function startRelay() {
  const host = ip(), passes = new Map(), seats = new Map(), taken = [], asked = [];
  // The network: `cut` drops everything, `loss` a share of it, `delay` holds each packet back (ms), `most` bits a second for each seat.
  const net = { cut: false, loss: 0, delay: 0, most: 0 };
  let bytes = 0;
  const pass = (seat, n, go) => {
    if (net.cut || Math.random() < net.loss) return;
    let wait = net.delay;
    if (net.most && seat) { const now = Date.now(); seat.free = Math.max(now, seat.free ?? 0) + (n * 8000) / net.most; if (seat.free - now > 400) return; wait += seat.free - now; }
    if (wait) setTimeout(go, wait); else go();
  };
  const sock = dgram.createSocket('udp4');
  const reply = (r, b) => pass(null, b.length, () => sock.send(b, r.port, r.address));
  const deliver = (seat, from, data) => {
    const ch = seat.byPeer.get(`${from.address}:${from.port}`);
    if (!ch && !seat.allowed.has(from.address)) return;
    bytes += data.length;
    let b;
    if (ch) { b = Buffer.alloc(4 + data.length); b.writeUInt16BE(ch, 0); b.writeUInt16BE(data.length, 2); data.copy(b, 4); }
    else b = build(0x17, randomBytes(12), [attr(A.peer, xor(from.address, from.port)), attr(A.data, data)]);
    pass(seat, b.length, () => sock.send(b, seat.r.port, seat.r.address));
  };
  const drop = (k) => { const s = seats.get(k); if (s) { clearTimeout(s.timer); s.sock.close(); seats.delete(k); } };
  sock.on('message', (b, r) => {
    const k = `${r.address}:${r.port}`, seat = seats.get(k);
    if (net.cut) return;
    if (b[0] >= 0x40 && b[0] < 0x80) { // channel data
      const to = seat?.byChannel.get(b.readUInt16BE(0));
      if (to) { const data = b.subarray(4, 4 + b.readUInt16BE(2)); pass(null, data.length, () => seat.sock.send(data, to.port, to.host, () => {})); }
      return;
    }
    const m = parse(b);
    if (!m) return;
    if (m.type === 0x001) return reply(r, build(0x101, m.id, [attr(A.mapped, xor(r.address, r.port))]));
    if (m.type === 0x016) { // send indication
      const to = m.at[A.peer] && unxor(m.at[A.peer].v), data = m.at[A.data]?.v;
      if (seat && to && data && seat.allowed.has(to.host)) pass(null, data.length, () => seat.sock.send(data, to.port, to.host, () => {}));
      return;
    }
    const no = (code, why, more = []) => { const e = Buffer.concat([Buffer.from([0, 0, Math.floor(code / 100), code % 100]), Buffer.from(why)]); reply(r, build(m.type | 0x110, m.id, [attr(A.error, e), ...more])); };
    const ask = () => no(401, 'Unauthorized', [attr(A.realm, Buffer.from(REALM)), attr(A.nonce, Buffer.from('nonce'))]);
    if (!m.at[A.integrity] || !m.at[A.user]) return ask();
    const user = m.at[A.user].v.toString(), p = passes.get(user);
    if (!p || p.until < Date.now()) return ask();
    const upTo = Buffer.from(b.subarray(0, m.at[A.integrity].i)); upTo.writeUInt16BE(m.at[A.integrity].i - 20 + 24, 2);
    const key = keyOf(user, p.word);
    if (!timingSafeEqual(createHmac('sha1', key).update(upTo).digest(), m.at[A.integrity].v)) return ask();
    const yes = (attrs) => reply(r, build(m.type | 0x100, m.id, attrs, key));
    if (m.type === 0x003) {
      if (seat) return no(437, 'Allocation Mismatch');
      const s = { r, user, allowed: new Set(), byPeer: new Map(), byChannel: new Map(), sock: dgram.createSocket('udp4') };
      seats.set(k, s);
      s.sock.on('message', (d, from) => { if (!net.cut) deliver(s, from, d); });
      s.sock.bind(0, host, () => { s.timer = setTimeout(() => drop(k), 600_000); yes([attr(A.relayed, xor(host, s.sock.address().port)), attr(A.mapped, xor(r.address, r.port)), attr(A.lifetime, u32(600))]); });
      return;
    }
    if (!seat) return no(437, 'Allocation Mismatch');
    if (m.type === 0x004) { const life = m.at[A.lifetime]?.v.readUInt32BE(0) ?? 600; clearTimeout(seat.timer); if (!life) drop(k); else seat.timer = setTimeout(() => drop(k), 600_000); return yes([attr(A.lifetime, u32(life && 600))]); }
    if (m.type === 0x008) { seat.allowed.add(unxor(m.at[A.peer].v).host); return yes([]); }
    if (m.type === 0x009) { const to = unxor(m.at[A.peer].v), ch = m.at[A.channel].v.readUInt16BE(0); seat.allowed.add(to.host); seat.byPeer.set(`${to.host}:${to.port}`, ch); seat.byChannel.set(ch, to); return yes([]); }
    no(400, 'Bad Request');
  });
  await new Promise((f) => sock.bind(0, host, f));
  const port = sock.address().port;
  // The part of Cloudflare's API the server uses, with the same paths and answers.
  const web = http.createServer((q, a) => {
    a.setHeader('access-control-allow-origin', '*'); a.setHeader('access-control-allow-headers', '*');
    const say = (code, j) => { a.writeHead(code, { 'content-type': 'application/json' }); a.end(j ? JSON.stringify(j) : undefined); };
    if (q.method === 'OPTIONS') return say(204);
    let body = '';
    q.on('data', (x) => (body += x)).on('end', () => {
      asked.push(q.url);
      if (q.headers.authorization !== 'Bearer secret' || !q.url.startsWith('/key/credentials/')) return say(401, { errors: ['Unauthorized'] });
      const back = /\/credentials\/([^/]+)\/revoke$/.exec(q.url);
      if (back) { const user = decodeURIComponent(back[1]); passes.delete(user); taken.push(user); for (const [k, s] of seats) if (s.user === user) drop(k); return say(204); }
      const { ttl } = JSON.parse(body), user = randomBytes(12).toString('hex'), word = randomBytes(16).toString('hex');
      passes.set(user, { word, until: Date.now() + ttl * 1000 });
      say(201, { iceServers: [{ urls: [`stun:${host}:${port}`] }, { urls: [`turn:${host}:${port}?transport=udp`], username: user, credential: word }] });
    });
  });
  await new Promise((f) => web.listen(0, '127.0.0.1', f));
  return { address: `http://127.0.0.1:${web.address().port}/`, net, asked, taken, host, port, bytes: () => bytes, seats: () => seats.size, close: () => { for (const k of [...seats.keys()]) drop(k); sock.close(); web.close(); web.closeAllConnections?.(); } };
}
