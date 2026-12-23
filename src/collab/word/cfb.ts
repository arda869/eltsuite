// The container a locked Word file is kept in: an “OLE compound file”, a small file system in one file. Just what
// a locked file needs, both ways. ([MS-CFB]: 512-byte sectors to write; 512 or 4096 to read.)

const FREE = 0xffffffff, END = 0xfffffffe, FAT = 0xfffffffd, NONE = 0xffffffff;
export const isCompound = (b: Uint8Array) => [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every((x, i) => b[i] === x);

/** Every stream in a compound file by its path ("EncryptedPackage", "\x06DataSpaces/Version"). */
export function readCompound(b: Uint8Array): Map<string, Uint8Array> {
  if (!isCompound(b) || b.length < 1536) throw new Error('not a compound file');
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u32 = (o: number) => v.getUint32(o, true);
  const shift = v.getUint16(30, true), size = 1 << shift;
  if (shift !== 9 && shift !== 12) throw new Error('damaged file');
  const at = (n: number) => (n + 1) * size, most = Math.ceil(b.length / size);
  const fatSectors: number[] = [];
  for (let i = 0; i < 109; i++) { const s = u32(76 + i * 4); if (s < FAT) fatSectors.push(s); }
  for (let s = u32(68), k = 0; s < FAT && k < most; k++) { for (let i = 0; i < size / 4 - 1; i++) { const n = u32(at(s) + i * 4); if (n < FAT) fatSectors.push(n); } s = u32(at(s) + size - 4); }
  const fat = new Uint32Array(fatSectors.length * (size / 4));
  fatSectors.forEach((s, i) => { for (let k = 0; k < size / 4; k++) fat[(i * size) / 4 + k] = u32(at(s) + k * 4); });
  const follow = (first: number, table: Uint32Array, unit: number, read: (n: number) => Uint8Array, length = Infinity) => {
    const parts: Uint8Array[] = [];
    let got = 0, n = first;
    for (let k = 0; n < FAT && got < length; k++) { if (k > table.length || n >= table.length) throw new Error('damaged file'); parts.push(read(n)); got += unit; n = table[n]; }
    const out = new Uint8Array(Math.min(length, got));
    let o = 0; for (const p of parts) { out.set(p.subarray(0, Math.min(p.length, out.length - o)), o); o += p.length; if (o >= out.length) break; }
    if (length !== Infinity && out.length < length) throw new Error('damaged file');
    return out;
  };
  const sector = (n: number) => b.subarray(at(n), at(n) + size);
  const dir = follow(u32(48), fat, size, sector), dv = new DataView(dir.buffer), mini = follow(u32(60), fat, size, sector), miniFat = new Uint32Array(mini.buffer.slice(0, mini.length & ~3));
  type E = { name: string; type: number; left: number; right: number; child: number; start: number; size: number };
  const entry = (i: number): E => { const o = i * 128, len = Math.min(64, dv.getUint16(o + 64, true)); return { name: new TextDecoder('utf-16le').decode(dir.subarray(o, o + Math.max(0, len - 2))), type: dir[o + 66], left: dv.getUint32(o + 68, true), right: dv.getUint32(o + 72, true), child: dv.getUint32(o + 76, true), start: dv.getUint32(o + 116, true), size: dv.getUint32(o + 120, true) }; };
  const root = entry(0), small = follow(root.start, fat, size, sector, root.size), out = new Map<string, Uint8Array>(), seen = new Set<number>();
  const visit = (i: number, path: string) => {
    if (i === NONE || i * 128 >= dir.length || seen.has(i)) return;
    seen.add(i);
    const e = entry(i);
    visit(e.left, path); visit(e.right, path);
    if (e.type === 1) visit(e.child, `${path}${e.name}/`);
    if (e.type === 2) out.set(path + e.name, e.size > b.length ? new Uint8Array() : !e.size ? new Uint8Array() : e.size < 4096 ? follow(e.start, miniFat, 64, (n) => small.subarray(n * 64, n * 64 + 64), e.size) : follow(e.start, fat, size, sector, e.size));
  };
  visit(root.child, '');
  return out;
}

type Folder = { [name: string]: Uint8Array | Folder };
export function writeCompound(tree: Folder): Uint8Array {
  type Node = { name: string; type: number; left: number; right: number; child: number; start: number; size: number; data?: Uint8Array };
  const list: Node[] = [{ name: 'Root Entry', type: 5, left: NONE, right: NONE, child: NONE, start: END, size: 0 }];
  // Entries in a folder are a search tree: shorter names first, then by capital letters.
  const order = (a: string, b: string) => a.length - b.length || (a.toUpperCase() < b.toUpperCase() ? -1 : 1);
  const folder = (f: Folder): number => {
    const ids = Object.keys(f).sort(order).map((name) => { const x = f[name], data = x instanceof Uint8Array ? x : undefined; list.push({ name, type: data ? 2 : 1, left: NONE, right: NONE, child: NONE, start: data ? END : 0, size: data?.length ?? 0, data }); return list.length - 1; });
    for (const i of ids) if (!list[i].data) list[i].child = folder(f[list[i].name] as Folder);
    const tree = (a: number, b: number): number => { if (a >= b) return NONE; const m = (a + b) >> 1; list[ids[m]].left = tree(a, m); list[ids[m]].right = tree(m + 1, b); return ids[m]; };
    return tree(0, ids.length);
  };
  list[0].child = folder(tree);

  const sectors: Uint8Array[] = [], fat: number[] = [];
  const put = (data: Uint8Array): number => {
    if (!data.length) return END;
    const first = sectors.length, n = Math.ceil(data.length / 512);
    for (let i = 0; i < n; i++) { const s = new Uint8Array(512); s.set(data.subarray(i * 512, i * 512 + 512)); sectors.push(s); fat.push(i === n - 1 ? END : first + i + 1); }
    return first;
  };
  // Streams under 4096 bytes live together in one of 64-byte pieces.
  const small: number[] = [], miniFat: number[] = [];
  for (const e of list) if (e.data && e.data.length && e.data.length < 4096) {
    e.start = miniFat.length;
    const n = Math.ceil(e.data.length / 64);
    for (let i = 0; i < n; i++) miniFat.push(i === n - 1 ? END : miniFat.length + 1);
    for (let i = 0; i < n * 64; i++) small.push(e.data[i] ?? 0);
  }
  for (const e of list) if (e.data && e.data.length >= 4096) e.start = put(e.data);
  list[0].start = put(new Uint8Array(small)); list[0].size = small.length;
  const words = (w: number[], fill: number) => { const n = Math.ceil(w.length / 128) * 128, a = new Uint8Array(n * 4), d = new DataView(a.buffer); for (let i = 0; i < n; i++) d.setUint32(i * 4, w[i] ?? fill, true); return a; };
  const miniAt = put(words(miniFat, FREE)), miniN = Math.ceil(miniFat.length / 128);
  const dir = new Uint8Array(Math.ceil(list.length / 4) * 512), dv = new DataView(dir.buffer);
  for (let i = 0; i < dir.length / 128; i++) {
    const o = i * 128, e = list[i];
    dv.setUint32(o + 68, e?.left ?? NONE, true); dv.setUint32(o + 72, e?.right ?? NONE, true); dv.setUint32(o + 76, e?.child ?? NONE, true);
    if (!e) continue;
    for (let k = 0; k < e.name.length; k++) dv.setUint16(o + k * 2, e.name.charCodeAt(k), true);
    dv.setUint16(o + 64, (e.name.length + 1) * 2, true); dir[o + 66] = e.type; dir[o + 67] = 1;
    dv.setUint32(o + 116, e.start, true); dv.setUint32(o + 120, e.size, true);
  }
  const dirAt = put(dir), body = sectors.length;
  // The table of sectors covers itself, and the list of its own sectors when that is long.
  let fats = 0, more = 0;
  for (;;) { const f = Math.ceil((body + fats + more) / 128), d = f > 109 ? Math.ceil((f - 109) / 127) : 0; if (f === fats && d === more) break; fats = f; more = d; }
  for (let i = 0; i < fats; i++) fat.push(FAT);
  for (let i = 0; i < more; i++) fat.push(0xfffffffc);
  const table = words(fat, FREE), out = new Uint8Array(512 * (1 + body + fats + more)), h = new DataView(out.buffer);
  out.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  h.setUint16(24, 0x3e, true); h.setUint16(26, 3, true); h.setUint16(28, 0xfffe, true); h.setUint16(30, 9, true); h.setUint16(32, 6, true);
  h.setUint32(44, fats, true); h.setUint32(48, dirAt, true); h.setUint32(56, 4096, true); h.setUint32(60, miniN ? miniAt : END, true); h.setUint32(64, miniN, true);
  h.setUint32(68, more ? body + fats : END, true); h.setUint32(72, more, true);
  for (let i = 0; i < 109; i++) h.setUint32(76 + i * 4, i < fats ? body + i : FREE, true);
  sectors.forEach((s, i) => out.set(s, 512 * (i + 1)));
  out.set(table, 512 * (1 + body));
  for (let d = 0; d < more; d++) {
    const o = 512 * (1 + body + fats + d);
    for (let i = 0; i < 127; i++) { const n = 109 + d * 127 + i; h.setUint32(o + i * 4, n < fats ? body + n : FREE, true); }
    h.setUint32(o + 508, d === more - 1 ? END : body + fats + d + 1, true);
  }
  return out;
}
