// Writes every drawing in scripts/emoji/draw to public/emoji/<code>.svg (shrink.mjs makes the file small). The code is the emoji's code points joined by '-', without fe0f. Run: node scripts/emoji/make.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SKINS } from './kit.mjs';
import { shrink } from './shrink.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '../../public/emoji');
export const GROUPS = [
  ['faces', 'Faces'], ['hands', 'Hands'], ['people', 'People'], ['animals', 'Animals'], ['food', 'Food and drink'],
  ['activities', 'Activities'], ['objects', 'Classroom and objects'], ['travel', 'Travel, places and weather'], ['symbols', 'Hearts and symbols'],
  ['teaching', 'Teaching'],
];
const LIMIT = 1200;

/** Every emoji as { code, name, group, svg }. A drawing that takes a skin tone is made in each tone it is asked for. */
export async function all() {
  const list = [];
  // ONLY=food,animals: just those files, to look at a group while others are still being drawn.
  const only = process.env.ONLY?.toLowerCase().split(',');
  for (const [file, title] of GROUPS) {
    if (only && !only.includes(file)) continue;
    const at = path.join(here, 'draw', file + '.mjs');
    if (!fs.existsSync(at)) continue;
    const drawings = (await import(at)).default;
    for (const [key, d] of Object.entries(drawings)) {
      const [, code, name] = key.match(/^([\da-f-]+) (.+)$/);
      const add = (c, body) => body && list.push({ code: c, name, group: title, svg: shrink(body) });
      if (typeof d === 'string') { add(code, d); continue; }
      add(code, d.draw(SKINS.honey));
      if (d.tones) for (const t of Object.keys(SKINS).slice(1)) add(code.replace(/^[\da-f]+/, (first) => first + '-' + t), d.draw(SKINS[t]));
    }
  }
  return list;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const list = await all();
  fs.mkdirSync(out, { recursive: true });
  const seen = new Set();
  let bytes = 0;
  for (const { code, name, svg } of list) {
    if (seen.has(code)) throw new Error('Drawn twice: ' + code);
    if (/fe0f/.test(code)) throw new Error('Leave fe0f out of ' + code);
    if (/ id=|<script|<text|<image|url\(|NaN|undefined/.test(svg)) throw new Error('Not allowed in ' + code + ' ' + name);
    seen.add(code);
    bytes += svg.length;
    if (svg.length > LIMIT) console.log(`Large: ${code} ${name}, ${svg.length} bytes`);
    fs.writeFileSync(path.join(out, code + '.svg'), svg);
  }
  if (!process.env.ONLY) for (const f of fs.readdirSync(out)) if (f.endsWith('.svg') && !seen.has(f.slice(0, -4))) fs.unlinkSync(path.join(out, f));
  console.log(`${list.length} emoji, ${Math.round(bytes / list.length)} bytes on average`);
}
