// A WebM the browser recorded has no length and no index, so other players can't show how long it is or skip
// through it. This writes both in, without touching the picture or the sound: the length goes in the file's
// Info, each part (Cluster) gets its size, and a list of the places to skip to (Cues) goes before them.

const ID = { segment: 0x18538067, info: 0x1549a966, tracks: 0x1654ae6b, cluster: 0x1f43b675, cues: 0x1c53bb6b, seek: 0x114d9b74, void: 0xec, tags: 0x1254c367, scale: 0x2ad7b1, duration: 0x4489, timecode: 0xe7, simple: 0xa3, group: 0xa0 };

type El = { id: number; start: number; data: number; end: number; open: boolean };

function readEl(b: Uint8Array, at: number, limit: number): El | null {
  if (at >= limit) return null;
  let n = 1;
  while (n <= 4 && !(b[at] & (0x80 >> (n - 1)))) n++;
  if (n > 4) return null;
  let id = 0;
  for (let i = 0; i < n; i++) id = id * 256 + b[at + i];
  let p = at + n, m = 1;
  while (m <= 8 && !(b[p] & (0x80 >> (m - 1)))) m++;
  if (m > 8) return null;
  let size = b[p] & ((0x80 >> (m - 1)) - 1), all = size === (0x80 >> (m - 1)) - 1;
  for (let i = 1; i < m; i++) { size = size * 256 + b[p + i]; all &&= b[p + i] === 0xff; }
  p += m;
  return { id, start: at, data: p, end: all ? limit : Math.min(limit, p + size), open: all };
}

const uint = (b: Uint8Array, e: El) => { let v = 0; for (let i = e.data; i < e.end; i++) v = v * 256 + b[i]; return v; };
const idBytes = (id: number) => { const o: number[] = []; for (let v = id; v; v = Math.floor(v / 256)) o.unshift(v % 256); return o; };
// Sizes are always written in eight bytes, so nothing moves when one changes.
const size8 = (n: number) => { const o = [1, 0, 0, 0, 0, 0, 0, 0]; for (let i = 7; i > 0; i--) { o[i] = n % 256; n = Math.floor(n / 256); } return o; };
const num = (n: number, len = 0) => { const o: number[] = []; do { o.unshift(n % 256); n = Math.floor(n / 256); } while (n); while (o.length < len) o.unshift(0); return o; };
const el = (id: number, data: number[]) => [...idBytes(id), ...size8(data.length), ...data];
const float8 = (n: number) => [...new Uint8Array(new Uint8Array(new Float64Array([n]).buffer).reverse())];

// A part: where it is in the file, and its time.
type Part = { start: number; data: number; end: number; time: number };

export async function withLength(blob: Blob, seconds: number): Promise<Blob> {
  if (!blob.type.includes('webm')) return blob;
  const b = new Uint8Array(await blob.arrayBuffer());
  const head = readEl(b, 0, b.length); // the EBML header
  const seg = head && readEl(b, head.end, b.length);
  if (!head || !seg || seg.id !== ID.segment) return blob;
  const kept: El[] = [], parts: Part[] = [];
  let info: El | null = null, at = seg.data;
  while (at < seg.end) {
    const e = readEl(b, at, seg.end);
    if (!e) break;
    if (e.id === ID.cluster) {
      // A part of unknown size ends where the next one starts.
      let time = 0, p = e.data;
      while (p < e.end) {
        const c = readEl(b, p, e.end);
        if (!c || [ID.cluster, ID.cues, ID.tags, ID.info, ID.tracks].includes(c.id)) break;
        if (c.id === ID.timecode) time = uint(b, c);
        p = c.end;
      }
      parts.push({ start: e.start, data: e.data, end: p, time });
      at = p;
      continue;
    }
    if (e.id === ID.info) info = e;
    else if (![ID.cues, ID.seek, ID.void].includes(e.id)) kept.push(e);
    at = e.end;
  }
  const tracks = kept.find((e) => e.id === ID.tracks);
  if (!info || !tracks || !parts.length) return blob;
  let scale = 1_000_000, picture = 1;
  const infoData: number[] = [];
  for (let p = info.data; p < info.end; ) {
    const c = readEl(b, p, info.end);
    if (!c) break;
    if (c.id === ID.scale) scale = uint(b, c);
    if (c.id !== ID.duration) infoData.push(...b.subarray(c.start, c.end));
    p = c.end;
  }
  infoData.push(...el(ID.duration, float8((seconds * 1e9) / scale)));
  // The picture's track number, for the list of places to skip to.
  for (let p = tracks.data; p < tracks.end; ) {
    const t = readEl(b, p, tracks.end);
    if (!t) break;
    let n = 1, kind = 0;
    for (let q = t.data; q < t.end; ) { const c = readEl(b, q, t.end); if (!c) break; if (c.id === 0xd7) n = uint(b, c); if (c.id === 0x83) kind = uint(b, c); q = c.end; }
    if (kind === 1) picture = n;
    p = t.end;
  }
  const infoOut = el(ID.info, infoData);
  const others = kept.filter((e) => e.id !== ID.tags || e.end < parts[0].start).map((e) => b.subarray(e.start, e.end));
  const othersLen = others.reduce((n, x) => n + x.length, 0);
  // Each entry of the list is always the same length, so where the parts start is known before it is written.
  const cueOf = (time: number, pos: number) => el(0xbb, [...el(0xb3, num(time, 4)), ...el(0xb7, [...el(0xf7, num(picture, 1)), ...el(0xf1, num(pos, 6))])]);
  const cuesLen = 4 + 8 + parts.length * cueOf(0, 0).length;
  let pos = infoOut.length + othersLen + cuesLen;
  const cues: number[] = [], out: BlobPart[] = [];
  for (const c of parts) {
    cues.push(...cueOf(c.time, pos));
    const top = new Uint8Array([...idBytes(ID.cluster), ...size8(c.end - c.data)]);
    out.push(top, b.subarray(c.data, c.end) as BlobPart);
    pos += top.length + (c.end - c.data);
  }
  return new Blob([
    b.subarray(0, head.end) as BlobPart,
    new Uint8Array([...idBytes(ID.segment), ...size8(pos)]),
    new Uint8Array(infoOut),
    ...(others as BlobPart[]),
    new Uint8Array(el(ID.cues, cues)),
    ...out,
  ], { type: blob.type });
}
