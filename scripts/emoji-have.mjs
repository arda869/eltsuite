// Lists the emoji pictures there are (public/emoji/<code>.svg) in public/emoji/have.json, which the app reads before
// it draws any: an emoji with no picture yet stays as the device's own character. `v` changes when a picture does, and
// goes in each picture's address so that browsers can keep them. Part of the build; run it after adding pictures.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url)), folder = path.resolve(process.argv[2] ?? path.join(root, 'public/emoji'));
const known = new Set((await readFile(path.join(root, 'test/fixtures/emoji/all.txt'), 'utf8')).split('\n').map((l) => l.split(' ')[0]));
const files = (await readdir(folder)).filter((f) => f.endsWith('.svg')).sort(), codes = files.map((f) => f.slice(0, -4)), hash = createHash('sha256');
for (const f of files) hash.update(f).update(await readFile(path.join(folder, f)));
const odd = codes.filter((c) => !known.has(c));
if (odd.length) console.warn(`Not the code of an emoji, so never drawn: ${odd.join(', ')}`);
const have = codes.filter((c) => known.has(c));
await writeFile(path.join(folder, 'have.json'), JSON.stringify({ v: files.length ? hash.digest('hex').slice(0, 8) : '', codes: have.join(' ') }) + '\n');
console.log(`${have.length} of ${known.size - 1} emoji have a picture.`);
