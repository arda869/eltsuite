// Lists the emoji pictures there are (public/emoji/<code>.svg) in public/emoji/have.json, which the app reads before
// it draws any: an emoji with no picture yet stays as the device's own character. Flags are always the device's own.
// `v` changes when a picture does, and goes in each picture's address so that browsers can keep them. In `codes` a “+”
// says that it is there in the five skin tones too, which keeps the list small. Part of the build; run it after adding pictures.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEACHING } from '../functions/emoji/teaching.js';

const root = fileURLToPath(new URL('../', import.meta.url)), folder = path.resolve(process.argv[2] ?? path.join(root, 'public/emoji'));
const codeOf = (e) => [...e].map((c) => c.codePointAt(0).toString(16)).filter((c) => c !== 'fe0f').join('-');
const flags = new Set(JSON.parse(await readFile(path.join(root, 'src/emoji/list.json'), 'utf8')).groups.find((g) => g.name === 'Flags').of.map((l) => codeOf(l.split('|')[0])));
const known = new Set([...(await readFile(path.join(root, 'test/fixtures/emoji/all.txt'), 'utf8')).split('\n').map((l) => l.split(' ')[0]).filter((c) => c && !flags.has(c)), ...TEACHING.map((e) => e.code)]);
const files = (await readdir(folder)).filter((f) => f.endsWith('.svg')).sort(), codes = files.map((f) => f.slice(0, -4)), hash = createHash('sha256');
for (const f of files) hash.update(f).update(await readFile(path.join(folder, f)));
const odd = codes.filter((c) => !known.has(c));
if (odd.length) console.warn(`Not the code of an emoji we draw, so never shown: ${odd.join(', ')}`);
const have = new Set(codes.filter((c) => known.has(c))), short = [], done = new Set(), tones = ['1f3fb', '1f3fc', '1f3fd', '1f3fe', '1f3ff'];
for (const c of have) {
  const all = tones.map((t) => c.replace(/^[\da-f]+/, (first) => first + '-' + t));
  if (/1f3f[b-f]/.test(c) || !all.every((x) => have.has(x))) continue;
  short.push(c + '+'); [c, ...all].forEach((x) => done.add(x));
}
const list = [...have].filter((c) => !done.has(c)).concat(short).sort();
await writeFile(path.join(folder, 'have.json'), JSON.stringify({ v: files.length ? hash.digest('hex').slice(0, 8) : '', codes: list.join(' ') }) + '\n');
console.log(`${have.size} of ${known.size} emoji have a picture.`);
